// src/utils/crashReporting.ts
// Firebase Crashlytics wiring. Imported once from index.js.
// Native crashes are captured automatically; this adds uncaught JS errors
// and small helpers for non-fatal errors and user identification.
import crashlytics from '@react-native-firebase/crashlytics';

type GlobalErrorHandler = (error: Error, isFatal?: boolean) => void;

const errorUtils = (global as any).ErrorUtils;

if (errorUtils?.setGlobalHandler) {
  const previous: GlobalErrorHandler | undefined = errorUtils.getGlobalHandler?.();
  errorUtils.setGlobalHandler((error: Error, isFatal?: boolean) => {
    try {
      crashlytics().recordError(error);
    } catch {
      // never let reporting break the default handler
    }
    previous?.(error, isFatal);
  });
}

export function logError(error: unknown, context?: string): void {
  try {
    const err = error instanceof Error ? error : new Error(String(error));
    if (context) crashlytics().log(context);
    crashlytics().recordError(err);
  } catch {
    // ignore
  }
}

export function setCrashUser(userId: string | number | null | undefined): void {
  try {
    crashlytics().setUserId(userId == null ? '' : String(userId));
  } catch {
    // ignore
  }
}
