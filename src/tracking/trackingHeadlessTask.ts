// src/tracking/trackingHeadlessTask.ts
//
// Handles one tick from the native side, on both platforms:
//   Android: headless task "FWTrackingTick" (index.js), started by TrackingForegroundService
//   iOS:     "FWTrackingTick" event (trackingEvents.ts), emitted by FWTracking.swift
//
//   location tick (every 2 min) -> Users/AddPathTravelledHistory + live location node
//                                  (sub-admin, manager, zone head: live location only)
//   device tick   (every 15 min) -> DeviceStatus/AddOrUpdateGPSBatteryStatus
//
// Path points that fail to upload (no network, server down) are kept in AsyncStorage and sent
// with the next location tick, the same way the Java app stores them in its local travelled-path
// table and auto-syncs them later.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { addTravelledPathHistory } from '../api/travelledPath/travelledPathService';
import type { TravelledPathPoint } from '../api/travelledPath/travelledPath.types';
import { addUpdateDeviceStatus } from '../api/deviceStatus/deviceStatusService';
import { getCurrentFix } from '../utils/locationPermision';
import { acceptFix } from './locationFilter';
import { putLiveLocation } from '../utils/firebaseLiveLocation';
import { trackingNative } from './trackingController';
import { pauseTracking } from './trackingSession';
import { needsCheckIn } from '../utils/userRole';

export type TrackingTick = {
  kind: 'location' | 'device';
  userId: string;
  taskId: number;
  batteryPercent: number;
  steps?: number; // steps counted today; -1 or missing when the sensor is unavailable
  gpsOn: boolean;
  timestamp: string; // epoch ms as a string
  latitude?: number; // iOS sends the native fix
  longitude?: number;
};

const PENDING_PATH_KEY = 'fw_tracking_pending_path';
const MAX_PENDING_POINTS = 500; // about 16 hours of 2-minute points

export default async function trackingTick(tick: TrackingTick): Promise<void> {
  // Covers every way a session can end, including expiry: send nothing for a signed-out user.
  const [[, token], [, uid]] = await AsyncStorage.multiGet(['token', 'uid']);
  if (!token || uid !== tick.userId) {
    await pauseTracking(tick.userId);
    return;
  }

  if (tick.kind === 'device') {
    await postDeviceStatus(tick);
  } else {
    await postLocation(tick);
  }
}

const DEVICE_STATUS_RETRY_DELAYS_MS = [0, 2000, 5000]; // headless task timeout is 30 s

const postDeviceStatus = async (tick: TrackingTick): Promise<void> => {
  for (let attempt = 0; attempt < DEVICE_STATUS_RETRY_DELAYS_MS.length; attempt++) {
    const delay = DEVICE_STATUS_RETRY_DELAYS_MS[attempt];
    if (delay > 0) {
      await new Promise<void>(resolve => setTimeout(resolve, delay));
    }
    try {
      await addUpdateDeviceStatus({
        Id: 0,
        UserId: Number(tick.userId),
        GPSOnOrOff: tick.gpsOn,
        BatteryPercentage: tick.batteryPercent,
        CreatedBy: 0,
        UpdatedBy: 0,
      });
      return;
    } catch (error) {
      console.log(`[tracking] device status failed (attempt ${attempt + 1}):`, error);
    }
  }
};

const currentFix = async (): Promise<{ latitude: number; longitude: number } | null> => {
  try {
    const fix = await getCurrentFix();
    if (!acceptFix(fix)) return null;
    return { latitude: fix.coords.latitude, longitude: fix.coords.longitude };
  } catch (error) {
    console.log('[tracking] no fix this tick:', error);
    return null;
  }
};

const loadPending = async (): Promise<TravelledPathPoint[]> => {
  try {
    const raw = await AsyncStorage.getItem(PENDING_PATH_KEY);
    return raw ? (JSON.parse(raw) as TravelledPathPoint[]) : [];
  } catch {
    return [];
  }
};

const savePending = async (points: TravelledPathPoint[]): Promise<void> => {
  try {
    if (points.length === 0) {
      await AsyncStorage.removeItem(PENDING_PATH_KEY);
    } else {
      await AsyncStorage.setItem(PENDING_PATH_KEY, JSON.stringify(points.slice(-MAX_PENDING_POINTS)));
    }
  } catch (error) {
    console.log('[tracking] could not save pending path points:', error);
  }
};

/** Sends the new point together with anything still waiting from earlier failed uploads. */
const sendPathPoint = async (point: TravelledPathPoint): Promise<void> => {
  const pending = await loadPending();
  const batch = [...pending, point];
  try {
    await addTravelledPathHistory(batch);
    if (pending.length > 0) await savePending([]);
  } catch (error) {
    console.log('[tracking] path history failed, keeping for retry:', error);
    await savePending(batch);
  }
};

// Read from storage: a background tick can run before the app has loaded the role.
const sendsTravelledPath = async (): Promise<boolean> => {
  const [[, role], [, groupId]] = await AsyncStorage.multiGet(['role', 'group_id']);
  return !needsCheckIn(role, groupId);
};

const postLocation = async (tick: TrackingTick): Promise<void> => {
  const fix =
    tick.latitude != null && tick.longitude != null
      ? { latitude: tick.latitude, longitude: tick.longitude }
      : await currentFix();
  if (!fix) return;

  const userId = Number(tick.userId);
  const { latitude, longitude } = fix;

  // Android's notification is updated from JS. iOS already updated its own.
  if (Platform.OS === 'android') {
    trackingNative?.reportLocation(tick.timestamp, latitude, longitude).catch(() => {});
  }

  const sendPath = await sendsTravelledPath();
  await Promise.all([
    sendPath && sendPathPoint({
      Latitude: String(latitude),
      Longitude: String(longitude),
      LocAddress: '',
      TaskId: 0, // Java stores path points with TaskId 0
      UserID: userId,
      CreatedBy: userId,
      CreatedDate: javaStyleDateTime(new Date(Number(tick.timestamp))),
      UpdatedBy: userId,
      UpdatedDate: '',
    }),
    putLiveLocation(userId, latitude, longitude, tick.steps),
  ]);
};

// Java: date (yyyy-MM-dd) + "T" + time (HH:mm:ss) + "Z", both in local time.
const javaStyleDateTime = (d: Date): string => {
  const pad = (n: number) => String(n).padStart(2, '0');
  const date = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const time = `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  return `${date}T${time}Z`;
};