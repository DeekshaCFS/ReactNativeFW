// Which GPS fixes are tracked (Android: GoogleLocationService.isValidLocation / onNewLocation).

const MAX_ACCEPTABLE_ACCURACY_M = 50;
const MAX_LOCATION_AGE_MS = 120_000;

export type Fix = {
  coords: {latitude: number; longitude: number; accuracy?: number | null};
  timestamp: number;
};

let lastAcceptedAt = 0;

/** True for a usable fix that is newer than the last one accepted. */
export const acceptFix = (fix: Fix, now = Date.now()): boolean => {
  const {latitude, longitude, accuracy} = fix.coords;
  if (!(latitude >= -90 && latitude <= 90 && longitude >= -180 && longitude <= 180)) return false;
  if (accuracy == null || accuracy > MAX_ACCEPTABLE_ACCURACY_M) return false;
  if (now - fix.timestamp > MAX_LOCATION_AGE_MS || fix.timestamp <= lastAcceptedAt) return false;
  lastAcceptedAt = fix.timestamp;
  return true;
};
