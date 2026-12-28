// src/utils/completeLogin.ts
//
// Shared tail of every successful login (OTP verify, biometric/MPIN unlock, post-signup setup):
// persists the session, loads the profile name/contact, and tells RootNavigator to swap to the app.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { authEvents, AUTH_CHANGED } from './authEvents';
import { setWelcomeDue } from './welcome';
import { getProfileDetails } from '../api/users/usersService';
import { biometricLogin } from '../api/auth/loginService';
import { getAndroidId } from './deviceId';
import { setCurrentUserId, persistLoggedInUserId } from '../state/session';

export type LoginSession = {
  userId: number;
  token: string;
  role: string;
  ownerId: number;
  groupId?: number;
  mobile: string;
};

// `welcome`: show the welcome slides first (OTP login and signup, owner and sub-admin).
export const completeLogin = async (s: LoginSession, {welcome = false} = {}) => {
  setWelcomeDue(welcome, s.role, s.groupId);
  setCurrentUserId(s.userId);
  await persistLoggedInUserId(s.userId);
  await AsyncStorage.multiSet([
    ['uid',      String(s.userId)],
    ['token',    s.token],
    ['role',     s.role],
    ['group_id', String(s.groupId ?? 0)],
    ['username', s.mobile],
    ['owner_id', String(s.ownerId)],
  ]);
  authEvents.emit(AUTH_CHANGED);
  try {
    const response = await getProfileDetails({ UserId: s.userId });
    const profile = response?.ResultData;
    if (profile) {
      const fullName    = `${profile.FirstName ?? ''} ${profile.LastName ?? ''}`.trim();
      const contact     = profile.ContactNo ?? s.mobile;
      const countryCode = profile.CountryCode || (contact.length === 10 ? '+91' : '+1');
      await AsyncStorage.multiSet([
        ['name', fullName], ['contact', contact], ['country_code', countryCode],
      ]);
    }
  } catch {
    // profile is re-fetched by the app; don't fail the login over it
  }
};

// Java doTouchlessBioMetricLogin (LoginTouchlessActivity.userBioMetricAuth): same request as the OTP
// login, on its own route, and the token is used straight away -- no OTP screen. Returns null when the server
// doesn't know the account (caller sends the user to Signup).
export const fetchBiometricSession = async (loginId: string): Promise<LoginSession | null> => {
  const androidId = await getAndroidId();
  const response = await biometricLogin({
    UserName: loginId, Password: '', AndroidID: androidId, UserPreferredLanguage: 'en',
  });
  const r = response?.ResultData;
  if (response?.Code !== '200' || !r?.Token) return null;
  return {
    userId: r.UserID ?? 0, token: r.Token, role: r.UserGroupName ?? '',
    // ownerId: r.OwnerId ?? 0, mobile: loginId,
    groupId: r.UserGroupCode ?? 0, ownerId: r.OwnerId ?? 0, mobile: loginId,
  };
};
