// src/hooks/useTaskStatus.ts

import { useState, useCallback, useRef } from 'react';
import { GetAllTaskListDTOResultData as Task } from '../api/task/task.types';
import { getTaskListValidate, updateTaskStatus as updateTaskStatusApi, postOnHoldTASKDetails } from '../api';
import { TASK_STATUS_ID } from '../constants/taskStatus';
import { nowAsJavaTime, distanceInWholeKm } from '../utils/taskStatus.utils';
import { fetchDrivingRoute } from '../utils/routing';
import { requestLocationPermission, getCurrentPosition, Coordinates } from '../utils/locationPermision';
import { getNetworkQuality, isPostable } from '../offline/networkQuality';
import { savePendingTask } from '../offline/offlineStore';

type ActionState = 'idle' | 'loading' | 'error';

export class TaskStatusAmbiguousError extends Error {
  constructor(message = 'Server error — task state is unknown') {
    super(message);
    this.name = 'TaskStatusAmbiguousError';
  }
}

interface UseTaskStatusReturn {
  actionState: ActionState;
  errorMessage: string | null;
  /**
   * True when the last accept/reject failed because the server no longer has the task
   * (ValidateTaskDetails -> 201 "No Data Found."). Java sends the user back to Home to
   * refresh; callers should do the same. A function (ref read) so it is current right
   * after the awaited call, before React re-renders.
   */
  wasTaskUnavailable: () => boolean;
  acceptTask: (task: Task, userId: number, responseCode?: string, isResume?: boolean) => Promise<Task | null>;
  /**
   * OnHold -> Ongoing. Java (TechDashboardFragmentNew.updateTask) validates the task, then
   * posts OnHoldTaskDetails with TaskStatus=3 and the note "OnHold To On-going" -- it does
   * not go through UpdateTaskStatus. Resolves to the task ready to continue (started
   * state), or null on failure.
   */
  resumeTask: (task: Task, userId: number) => Promise<Task | null>;
  rejectTask: (
    task: Task,
    userId: number,
    reason: string,
    photos?: { uri: string; base64?: string }[],
    note?: string
  ) => Promise<boolean>;
}

// Best-effort distance from the technician to the task location, in whole km
// (Java sends this as TotalDistance on accept). Never blocks or fails the accept.
const distanceToTaskKm = async (task: Task): Promise<number> => {
  try {
    const lat = parseFloat(task.Latitude ?? '');
    const lng = parseFloat(task.Longitude ?? '');
    if (!lat || !lng) return 0;

    const granted = await requestLocationPermission();
    if (!granted) return 0;

    const here = await Promise.race<Coordinates | null>([
      getCurrentPosition(),
      new Promise<null>(resolve => setTimeout(() => resolve(null), 5000)),
    ]);
    if (!here) return 0;

    const destination = { latitude: lat, longitude: lng };
    // Java posts the Google Directions leg distance; use the road route when available
    // and fall back to the straight-line distance.
    const route = await fetchDrivingRoute(here, destination, 4000);
    return route ? Math.round(route.distanceKm) : distanceInWholeKm(here, destination);
  } catch {
    return 0;
  }
};

// After an ambiguous 500, confirm via ValidateTaskDetails whether the task really is Ongoing.
const taskIsOngoing = async (task: Task, userId: number): Promise<boolean> => {
  try {
    const check = await getTaskListValidate({
      Userid: userId,
      TaskId: task.Id,
      NewTaskId: task.NewTaskId ?? '',
    });
    return check?.Code === '200' && check?.ResultData?.TaskStatus === TASK_STATUS_ID.Ongoing;
  } catch {
    return false;
  }
};

type Validation = { ok: true } | { ok: false; unavailable: boolean; message: string };

// ValidateTaskDetails: is the task still on the server? 201 "No Data Found." means the admin deleted it.
// `thrownFallback` is the message used when the request itself throws.
const validateTask = async (task: Task, userId: number, thrownFallback = 'Failed to validate task'): Promise<Validation> => {
  try {
    const validation = await getTaskListValidate({
      Userid: userId,
      TaskId: task.Id,
      NewTaskId: task.NewTaskId ?? '',
    });
    if (validation?.Code === '200') return { ok: true };

    const unavailable = validation?.Code === '201' && validation?.Message?.toLowerCase() === 'no data found.';
    return {
      ok: false,
      unavailable,
      message: unavailable ? 'This task is no longer available.' : validation?.Message ?? 'Task could not be validated',
    };
  } catch (err: any) {
    return { ok: false, unavailable: false, message: err?.message ?? thrownFallback };
  }
};

const ongoingTask = (task: Task, taskState: number): Task => ({
  ...task,
  TaskStatus: 'Ongoing',
  TaskStatusId: TASK_STATUS_ID.Ongoing,
  TaskState: taskState,
});

// A task with a response code needs the technician to type that same code.
const isResponseCodeInvalid = (task: Task, responseCode?: string): boolean => {
  if (!task.ResponseCode || Number(task.ResponseCode) === 0) return false;
  return !responseCode || Number(responseCode) !== Number(task.ResponseCode);
};

// Java (TaskDialogNew): on a Poor link the accept is stored on the device and the task carries on
// locally; it is posted later from the Sync screen.
const storeAcceptOffline = async (task: Task, userId: number, taskState: number, totalDistance: number) => {
  await savePendingTask(
    { taskId: task.Id as number, newTaskId: task.NewTaskId ?? String(task.Id), userId, taskName: task.Name },
    {
      accept: {
        TaskId: task.Id as number,
        UserId: userId,
        TaskStatus: TASK_STATUS_ID.Ongoing,
        TaskState: taskState,
        TotalDistance: totalDistance,
        RejectedTaskNotes: '',
        Time: nowAsJavaTime(),
      },
    },
  );
};

// Java only proceeds on Code "200"; anything else is returned as the error message, not swallowed.
const postAccept = async (task: Task, userId: number, taskState: number, totalDistance: number): Promise<string | null> => {
  const res = await updateTaskStatusApi({
    TaskId: task.Id,
    UserId: userId,
    TaskStatus: TASK_STATUS_ID.Ongoing,
    TaskState: taskState, // STARTED_NOT_ENDED vs NOT_STARTED
    TotalDistance: totalDistance,
    RejectedTaskNotes: '',
    Time: nowAsJavaTime(),
  });
  return res?.Code !== '200' ? res?.Message ?? 'Failed to accept task' : null;
};

const postReject = async (
  task: Task,
  userId: number,
  reason: string,
  photos?: { uri: string; base64?: string }[],
  note?: string,
): Promise<string | null> => {
  const Task_Rejected_Image_Dtls = (photos ?? [])
    .filter(p => !!p?.base64)
    .map(p => ({
      ImagePath: p.base64,
      TaskId: task.Id,
      RejectedBy: userId,
    }));

  const res = await updateTaskStatusApi({
    TaskId: task.Id,
    UserId: userId,
    TaskStatus: TASK_STATUS_ID.Rejected,
    TaskState: 0,
    TotalDistance: 0,
    RejectedTaskNotes: note ? `${reason} – ${note}` : reason,
    Time: nowAsJavaTime(),
    ...(Task_Rejected_Image_Dtls.length ? { Task_Rejected_Image_Dtls } : {}),
  });
  return res?.Code !== '200' ? res?.Message ?? 'Failed to reject task' : null;
};

export function useTaskStatus(): UseTaskStatusReturn {
  const [actionState, setActionState] = useState<ActionState>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const taskUnavailableRef = useRef(false);
  const wasTaskUnavailable = useCallback(() => taskUnavailableRef.current, []);

  const begin = useCallback(() => {
    setActionState('loading');
    setErrorMessage(null);
    taskUnavailableRef.current = false;
  }, []);

  const fail = useCallback((message: string) => {
    setActionState('error');
    setErrorMessage(message);
  }, []);

  const failValidation = useCallback(
    (validation: Extract<Validation, { ok: false }>) => {
      taskUnavailableRef.current = validation.unavailable;
      fail(validation.message);
    },
    [fail],
  );

  const acceptTask = useCallback(
    async (task: Task, userId: number, responseCode?: string, isResume = false): Promise<Task | null> => {
      begin();
      const taskState = isResume ? 1 : 0;
      const online = isPostable(await getNetworkQuality());

      if (online) {
        const validation = await validateTask(task, userId);
        if (!validation.ok) {
          failValidation(validation);
          return null;
        }
      }

      if (isResponseCodeInvalid(task, responseCode)) {
        fail('Please enter a valid response code');
        return null;
      }

      try {
        const totalDistance = await distanceToTaskKm(task);
        if (online) {
          const failure = await postAccept(task, userId, taskState, totalDistance);
          if (failure) {
            fail(failure);
            return null;
          }
        } else {
          await storeAcceptOffline(task, userId, taskState, totalDistance);
        }
      } catch (err: any) {
        const status = err?.status ?? err?.response?.status;

        // A 500 can come back even though the write went through. Don't assume:
        // ask the server for the task's real status before deciding.
        const wentThrough = status === 500 && (await taskIsOngoing(task, userId));
        if (!wentThrough) {
          fail(err?.message ?? 'Failed to accept task');
          return null;
        }
      }

      setActionState('idle');
      return ongoingTask(task, taskState);
    },
    [begin, fail, failValidation],
  );

  const resumeTask = useCallback(
    async (task: Task, userId: number): Promise<Task | null> => {
      begin();

      const validation = await validateTask(task, userId, 'Failed to resume task');
      if (!validation.ok) {
        failValidation(validation);
        return null;
      }

      try {
        const res = await postOnHoldTASKDetails({
          TaskId: task.Id,
          UserId: userId,
          OnHoldNotes: 'OnHold To On-going',
          TaskStatus: TASK_STATUS_ID.Ongoing,
        });

        if (res?.Code !== '200') {
          fail(res?.Message ?? 'Failed to resume task');
          return null;
        }

        setActionState('idle');
        // A task can only be put on hold after it was started, so it resumes as
        // STARTED_NOT_ENDED (Java's countdown screen shows "continue" for that state).
        return ongoingTask(task, 1);
      } catch (err: any) {
        fail(err?.message ?? 'Failed to resume task');
        return null;
      }
    },
    [begin, fail, failValidation],
  );

  const rejectTask = useCallback(
    async (
      task: Task,
      userId: number,
      reason: string,
      photos?: { uri: string; base64?: string }[],
      note?: string
    ): Promise<boolean> => {
      begin();

      const validation = await validateTask(task, userId);
      if (!validation.ok) {
        failValidation(validation);
        return false;
      }

      try {
        const failure = await postReject(task, userId, reason, photos, note);
        if (failure) {
          fail(failure);
          return false;
        }
        setActionState('idle');
        return true;
      } catch (err: any) {
        fail(err?.message ?? 'Failed to reject task');
        return false;
      }
    },
    [begin, fail, failValidation]
  );

  return { actionState, errorMessage, wasTaskUnavailable, acceptTask, resumeTask, rejectTask };
}