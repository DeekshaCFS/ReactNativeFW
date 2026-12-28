// src/utils/aadhaar.ts
//
// Ported from medtAadharCard's TextWatcher: insert a space after every 4 digits,
// capped at the 14-char "9999 9999 9999" format.
export const formatAadhar = (raw: string) => {
  const digits = raw.replaceAll(/\D/g, '').slice(0, 12);
  const groups = digits.match(/.{1,4}/g) ?? [];
  return groups.join(' ');
};
