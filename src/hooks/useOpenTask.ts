// src/hooks/useOpenTask.ts
//
// Single implementation of "what happens when the technician taps a task", shared by
// Home (today's tasks) and the Task tab. Ports the tap handlers of the Java app's
// TechDashboardFragmentNew.recyclerViewOperations() / MainTaskFragmentNew (FIELDWORKER
// branch), which route on TaskStatus + TaskState:
//
//   state 0/1  InActive  -> accept (or "too early" / late-reject by date)
//   state 0/1  Ongoing   -> route map -> countdown
//   state 0/1  OnHold    -> resume prompt
//   state 2    Rate mode -> Payment if closure done, else Closure   (AMC -> Closure)
//   state 3    closure not done -> Closure, else "completed" message

import { useCallback } from 'react';
import type { TasksListResultData as Task } from '../api/task/task.types';
import { showFailureMsg } from '../utils/toast';

// Java: a task more than this many days in the past can no longer be accepted, only rejected.
const MAX_ACCEPT_AGE_DAYS = 3;

const isRateMode = (task: Task) =>
  (task.PaymentMode ?? '').toLowerCase() === 'rate' && task.PaymentModeId === 2;

interface Options {
  /**
   * Called for an InActive task older than MAX_ACCEPT_AGE_DAYS (Java:
   * TaskDialogNew.rejectInactive_OldTaskAtFW). The screen decides how to collect the
   * rejection reason and photos.
   */
  onLateInactive: (task: Task) => void;
  /**
   * Java shows the accept / resume dialog over the current list. When provided, the screen
   * hosts the dialog itself instead of navigating to the TaskTracking screen.
   */
  onOpenTracking?: (task: Task, options?: { resumeOnHold?: boolean }) => void;
}

const COMPLETED_MESSAGE = 'This task is completed and payment has been received.';

type Navigation = { navigate: (route: string, params?: object) => void };
type Handlers = Pick<Options, 'onLateInactive' | 'onOpenTracking'> & { navigation: Navigation };

// Java: Rate + closure already submitted -> Payment; otherwise (Rate without closure, or AMC) -> Closure.
const goToClosureOrPayment = (navigation: Navigation, task: Task) => {
  if (isRateMode(task) && task.TaskClosureStatus === true) {
    navigation.navigate('PaymentReceived', { task });
  } else {
    navigation.navigate('TaskClosure', { task });
  }
};

// PAYMENT_RECEIVED: closure still to do -> Closure, else the "completed" message.
const handlePaymentReceived = (navigation: Navigation, task: Task, closureNotDone: boolean) => {
  if (closureNotDone) {
    navigation.navigate('TaskClosure', { task });
  } else {
    showFailureMsg(COMPLETED_MESSAGE);
  }
};

const openOngoing = (navigation: Navigation, task: Task) => {
  switch (task.TaskState) {
    case 2: // ENDED_NO_PAYMENT
      goToClosureOrPayment(navigation, task);
      break;
    case 3: // PAYMENT_RECEIVED
      handlePaymentReceived(navigation, task, task.TaskClosureStatus !== true);
      break;
    case 4: // TASK_CLOSURE
      showFailureMsg('This task has already been closed.');
      break;
    default: // 0 NOT_STARTED, 1 STARTED_NOT_ENDED and anything unknown
      navigation.navigate('TaskRouteMap', { task });
  }
};

const openTracking = ({ navigation, onOpenTracking }: Handlers, task: Task, resumeOnHold = false) => {
  const extra = resumeOnHold ? { resumeOnHold: true } : undefined;
  if (onOpenTracking) onOpenTracking(task, extra);
  else navigation.navigate('TaskTracking', { task, ...extra });
};

const openInactive = (handlers: Handlers, task: Task) => {
  const taskDate = new Date(task.TaskDate ?? '');
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  taskDate.setHours(0, 0, 0, 0);
  const diffDays = Math.round((today.getTime() - taskDate.getTime()) / (1000 * 60 * 60 * 24));

  if (taskDate > today) {
    showFailureMsg("It's too early to accept this task!");
  } else if (diffDays > MAX_ACCEPT_AGE_DAYS) {
    handlers.onLateInactive(task);
  } else {
    openTracking(handlers, task);
  }
};

// InActive / OnHold tasks that have not started work. Returns false when the task is neither.
const openNotStarted = (handlers: Handlers, task: Task): boolean => {
  if (task.TaskStatus === 'InActive') {
    openInactive(handlers, task);
    return true;
  }
  if (task.TaskStatus === 'OnHold') {
    openTracking(handlers, task, true);
    return true;
  }
  return false;
};

// Any other status that has already ended work.
const openEndedWork = (navigation: Navigation, task: Task) => {
  if (task.TaskState === 2) {
    goToClosureOrPayment(navigation, task);
  } else if (task.TaskState === 3) {
    handlePaymentReceived(navigation, task, !task.TaskClosureStatus);
  }
};

const openTask = (handlers: Handlers, task: Task) => {
  const { navigation } = handlers;
  // ── Terminal states ──
  if (task.TaskStatus === 'Completed') {
    showFailureMsg(COMPLETED_MESSAGE);
    return;
  }
  if (task.TaskStatus === 'Rejected') {
    showFailureMsg('This task has been rejected.');
    return;
  }

  // ── Ongoing ──
  if (task.TaskStatus === 'Ongoing') {
    openOngoing(navigation, task);
    return;
  }

  // ── Not started (InActive / OnHold) ──
  const notStarted = task.TaskState === 0 || task.TaskState === 1;
  if (notStarted && openNotStarted(handlers, task)) return;

  openEndedWork(navigation, task);
};

export function useOpenTask(navigation: any, { onLateInactive, onOpenTracking }: Options) {
  return useCallback(
    (task: Task) => openTask({ navigation, onLateInactive, onOpenTracking }, task),
    [navigation, onLateInactive, onOpenTracking],
  );
}