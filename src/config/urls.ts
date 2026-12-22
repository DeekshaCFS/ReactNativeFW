// src/config/urls.ts
// Single source of truth for the public enquiry form link.
// The host comes from WEB_BASE_URL in .env (HTTPS enforced in prod by config/env.ts).
import {WEB_BASE_URL} from './env';

const ENQUIRY_FORM_BASE = `${WEB_BASE_URL}/EnquiryForm/EnquiryForm?Node=`;

const QR_LOGO_URL =
  'https://play-lh.googleusercontent.com/y7A-hlJPYg9k_b1eSAkZlsIyxKIwjIkuDXK5k4CKblLhzTGPSr42algKOaNECMOdJ84';

export const getEnquiryFormUrl = (encryptedUserId: string) =>
  `${ENQUIRY_FORM_BASE}${encryptedUserId}`;

export const getEnquiryQrImageUrl = (encryptedUserId: string) =>
  'https://quickchart.io/qr' +
  `?text=${encodeURIComponent(getEnquiryFormUrl(encryptedUserId))}` +
  `&centerImageUrl=${encodeURIComponent(QR_LOGO_URL)}` +
  '&size=500';