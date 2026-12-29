// src/utils/phone.ts
//
// One place for phone numbers: the country code and the number are kept apart, the number
// is digits only, and it is shown as "+91 9898909090" in detail sheets (and "+91 |" in front of the number inside form fields).
import {getCurrentCountryCode} from '../state/session';

export const MAX_PHONE_DIGITS = 12;

export const digitsOnly = (value: unknown): string => String(value ?? '').replace(/\D/g, '');

/** Session country code (digits only, e.g. "91"); India's when the profile has not loaded yet. */
export const getCountryCodeDigits = (override?: string | null): string =>
  digitsOnly(override) || digitsOnly(getCurrentCountryCode()) || '91';

/**
 * Splits whatever the backend or a form holds ("9898909090", "+919898909090", "+91-9898909090",
 * "+4455666666") into the country code and the digits of the number. A leading "+" means the
 * country code was typed into the number, so it is dropped from it.
 */
export const splitPhone = (
  raw: unknown,
  countryCode?: string | null,
): {code: string; number: string} => {
  const text = String(raw ?? '').trim();
  const code = getCountryCodeDigits(countryCode);
  let number = digitsOnly(text);
  if (text.startsWith('+') && number.startsWith(code) && number.length > code.length) {
    number = number.slice(code.length);
  }
  return {code, number};
};

/** Value to keep in a phone field's state while typing: digits only, capped. */
export const sanitizePhoneInput = (value: string, maxLength = MAX_PHONE_DIGITS): string =>
  digitsOnly(value).slice(0, maxLength);

/** "+91 9898909090", or the text unchanged when it holds no digits ("NA", empty). */
export const formatPhoneDisplay = (raw: unknown, countryCode?: string | null): string => {
  const {code, number} = splitPhone(raw, countryCode);
  if (!number) {
    return String(raw ?? '').trim();
  }
  return `+${code} ${number}`;
};

/** Digits for wa.me and tel: links: country code followed by the number. */
export const phoneWithCountryDigits = (raw: unknown, countryCode?: string | null): string => {
  const {code, number} = splitPhone(raw, countryCode);
  return number ? `${code}${number}` : '';
};
