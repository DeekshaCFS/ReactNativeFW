// src/tracking/trackingSession.ts
//
// Logout pauses tracking; the same user signing back in the same day resumes it.
// Java never cancels its tracking alarms on logout, but a logged-out app has no user id or
// token to report with. A different user signing in does not resume it.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { startTaskTracking, stopTaskTracking } from './trackingController';

const PAUSED_KEY = 'fw_tracking_paused';

type PausedTracking = { userId: string; date: string };

/** Stops tracking and, if it was running, remembers whose it was. */
export async function pauseTracking(userId: string | null): Promise<void> {
  const wasActive = await stopTaskTracking();
  if (!wasActive || !userId) return;
  const paused: PausedTracking = { userId, date: new Date().toDateString() };
  await AsyncStorage.setItem(PAUSED_KEY, JSON.stringify(paused));
}

/** Call once a user is signed in. Does nothing unless their tracking was paused today. */
export async function resumeTracking(): Promise<void> {
  const [[, raw], [, uid]] = await AsyncStorage.multiGet([PAUSED_KEY, 'uid']);
  if (!raw || !uid) return;
  const paused = JSON.parse(raw) as PausedTracking;
  const today = paused.date === new Date().toDateString();
  if (today && paused.userId !== uid) return;

  await AsyncStorage.removeItem(PAUSED_KEY);
  // The task id is not sent to the server (path points carry TaskId 0).
  if (today) await startTaskTracking(Number(uid), 0);
}
