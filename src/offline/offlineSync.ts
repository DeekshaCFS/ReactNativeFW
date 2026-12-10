// src/offline/offlineSync.ts
//
// Java: SyncData/SyncOfflineDataFragment. Posts what was stored on the device for one task,
// in the same order Java does, removing each part once the server accepted it (so a retry after
// a later failure does not repost what already went through):
//   accept -> start/end -> before photos + note -> FSR checkpoints -> closure (tech notes,
//   devices, after photos, ...) -> payment -> documents

import { updateTaskStatus as updateTaskStatusApi } from '../api';
import { addPhotoBeforeTask, addTaskClosure } from '../api/task/taskService';
import { postChkpointData } from '../api/fsrManagement/fsrManagementService';
import { updateTaskWithEarnedAmount } from '../api/passbook/passbookService';
import { uploadTaskDoc } from '../api/taskList/taskListService';
import { getTaskListValidate } from '../api';
import { TASK_STATUS_ID } from '../constants/taskStatus';
import { isNetworkAvailable } from './networkQuality';
import { getPendingTask, getPendingTasks, removePendingSection, removePendingTask } from './offlineStore';
import { tr } from '../i18n/tr';

export type SyncResult = { ok: boolean; message: string };

/**
 * True when the server no longer has the task (deleted by the admin): ValidateTaskDetails
 * answers 201 "No Data Found." -- the same signal the accept flow uses. Any other answer, or a
 * network failure, means "unknown" and the task is kept.
 */
const isTaskDeletedOnServer = async (taskId: number, newTaskId: string, userId: number): Promise<boolean> => {
  try {
    const res = await getTaskListValidate({ Userid: userId, TaskId: taskId, NewTaskId: newTaskId });
    return res?.Code === '201' && String(res?.Message ?? '').toLowerCase() === 'no data found.';
  } catch {
    return false;
  }
};

/**
 * True when the server already shows the task as Completed. Any other answer, or a network
 * failure, means "unknown" and returns false, so nothing is skipped on a doubtful lookup.
 */
const isTaskCompletedOnServer = async (taskId: number, newTaskId: string, userId: number): Promise<boolean> => {
  try {
    const res = await getTaskListValidate({ Userid: userId, TaskId: taskId, NewTaskId: newTaskId });
    return res?.Code === '200' && Number(res?.ResultData?.TaskStatus) === TASK_STATUS_ID.Completed;
  } catch {
    return false;
  }
};

/**
 * Drops the stored work of tasks the admin has deleted so they disappear from the Sync screen.
 * Returns the task ids that were removed. Does nothing without a connection.
 */
export const purgeDeletedPendingTasks = async (userId?: number): Promise<{ taskId: number; newTaskId: string }[]> => {
  if (!(await isNetworkAvailable())) return [];
  const removed: { taskId: number; newTaskId: string }[] = [];
  for (const task of await getPendingTasks(userId)) {
    if (await isTaskDeletedOnServer(task.taskId, task.newTaskId, task.userId)) {
      await removePendingTask(task.taskId);
      removed.push({ taskId: task.taskId, newTaskId: task.newTaskId });
    }
  }
  return removed;
};

type ApiResponse = { Code?: string; Message?: string } | null | undefined;
type PendingTask = NonNullable<Awaited<ReturnType<typeof getPendingTask>>>;

// A failed SyncResult when the server did not accept the post, otherwise null. `lenient` treats a
// response with no Code as success (checkpoints and documents), as before.
const syncFailure = (res: ApiResponse, fallback: string, lenient = false): SyncResult | null => {
  const rejected = lenient ? !!res?.Code && res.Code !== '200' : res?.Code !== '200';
  return rejected ? { ok: false, message: res?.Message || fallback } : null;
};

// Posts one stored section and removes it once the server accepted it.
const syncSection = async (
  taskId: number,
  section: Parameters<typeof removePendingSection>[1],
  post: () => Promise<ApiResponse>,
  fallback: string,
  lenient = false,
): Promise<SyncResult | null> => {
  const failed = syncFailure(await post(), fallback, lenient);
  if (failed) return failed;
  await removePendingSection(taskId, section);
  return null;
};

const syncStatuses = async (taskId: number, statuses: NonNullable<PendingTask['statuses']>): Promise<SyncResult | null> => {
  for (const status of statuses) {
    const failed = syncFailure(await updateTaskStatusApi(status), 'Failed to sync the task status.');
    if (failed) return failed;
  }
  await removePendingSection(taskId, 'statuses');
  return null;
};

/**
 * No closure stored here means it was posted online. If the server already shows the task
 * Completed, the stored accept / start / end statuses are stale: replaying them would flip
 * the task back to Ongoing. Drop them and carry on with the rest (photos, checkpoints, ...).
 */
const dropStaleStatuses = async (taskId: number, task: PendingTask): Promise<void> => {
  const hasStatuses = !!task.accept || !!task.statuses?.length;
  if (task.closure || !hasStatuses) return;
  if (!(await isTaskCompletedOnServer(task.taskId, task.newTaskId, task.userId))) return;
  await removePendingSection(taskId, 'accept');
  await removePendingSection(taskId, 'statuses');
  delete task.accept;
  delete task.statuses;
};

// Replays every stored section in Java's order; stops at the first one the server rejects.
const syncStoredSections = async (taskId: number, task: PendingTask): Promise<SyncResult | null> => {
  const steps: [present: unknown, run: () => Promise<SyncResult | null>][] = [
    [task.accept, () => syncSection(taskId, 'accept', () => updateTaskStatusApi(task.accept!), 'Failed to sync the task status.')],
    [task.statuses?.length, () => syncStatuses(taskId, task.statuses!)],
    [task.beforePhotos, () => syncSection(taskId, 'beforePhotos', () => addPhotoBeforeTask(task.beforePhotos!), 'Failed to sync the before photos.')],
    [task.checkpoints?.length, () => syncSection(taskId, 'checkpoints', () => postChkpointData(task.checkpoints!), 'Failed to sync the checkpoints.', true)],
    [task.closure, () => syncSection(taskId, 'closure', () => addTaskClosure(task.closure!), 'Failed to sync the task closure.')],
    [task.payment, () => syncSection(taskId, 'payment', () => updateTaskWithEarnedAmount(task.payment!), 'Failed to sync the payment.')],
  ];
  for (const [present, run] of steps) {
    if (!present) continue;
    const failed = await run();
    if (failed) return failed;
  }

  if (task.documents?.Files?.length) {
    return syncFailure(await uploadTaskDoc(task.documents), 'Failed to sync the documents.', true);
  }
  return null;
};

export const syncPendingTask = async (taskId: number): Promise<SyncResult> => {
  const task = await getPendingTask(taskId);
  if (!task) return { ok: true, message: tr('Nothing to sync.') };

  if (await isTaskDeletedOnServer(task.taskId, task.newTaskId, task.userId)) {
    await removePendingTask(taskId);
    return { ok: false, message: tr('This task was removed by the admin, so its offline data was cleared.') };
  }

  await dropStaleStatuses(taskId, task);

  try {
    const failed = await syncStoredSections(taskId, task);
    if (failed) return failed;

    await removePendingTask(taskId);
    return { ok: true, message: tr('Task updated successfully.') };
  } catch (err: any) {
    return { ok: false, message: err?.response?.data?.Message || err?.message || 'Sync failed.' };
  }
};