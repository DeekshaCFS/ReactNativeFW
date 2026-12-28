// src/utils/welcome.ts
//
// Whether the welcome slides are due. Java opens them from the OTP and signup screens only,
// so reopening the app or unlocking with biometrics goes straight to the dashboard. Kept in
// memory: closing the app on the slides does not bring them back.

import { authEvents, AUTH_CHANGED } from './authEvents';
import { isOwnerOrAdmin, isSubAdmin } from './userRole';

let pending = false;

export const setWelcomeDue = (due: boolean, role?: string | null, groupId?: number | null) => {
  pending = due && (isOwnerOrAdmin(role, groupId) || isSubAdmin(role, groupId));
};

export const isWelcomePending = () => pending;

export const dismissWelcome = () => {
  pending = false;
  authEvents.emit(AUTH_CHANGED);
};
