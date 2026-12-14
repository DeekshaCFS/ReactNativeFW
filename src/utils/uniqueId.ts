// Collision-free ids for React keys, list rows and file names.
// Deliberately not random: these ids are never used for security, and a
// monotonic counter (plus the clock) can't collide, unlike a random number.
// This also avoids SonarQube S2245 (PRNG in a security context).

let seq = 0;

const nextSeq = (): number => {
  seq = (seq + 1) % 1_000_000;
  return seq;
};

/** String id, e.g. "1765712345678-1a". */
export const uniqueId = (): string => `${Date.now()}-${nextSeq().toString(36)}`;

/** Numeric id, unique even for several calls in the same millisecond. */
export const uniqueNumericId = (): number => Date.now() + (nextSeq() % 1000) / 1000;

/** 3-digit suffix (000-999) for file names that already carry a timestamp. */
export const uniqueSuffix = (): string => String(nextSeq() % 1000).padStart(3, '0');