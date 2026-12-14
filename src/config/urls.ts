// src/config/urls.ts
// Single source of truth for the public enquiry form link.
// TODO: set this to your production HTTPS host (or read it from env/config,
// e.g. react-native-config) instead of hardcoding it.
const ENQUIRY_FORM_BASE = 'http://192.169.3.8/EnquiryForm/EnquiryForm?Node=';

const QR_LOGO_URL =
  'https://play-lh.googleusercontent.com/y7A-hlJPYg9k_b1eSAkZlsIyxKIwjIkuDXK5k4CKblLhzTGPSr42algKOaNECMOdJ84';

export const getEnquiryFormUrl = (encryptedUserId: string) =>
  `${ENQUIRY_FORM_BASE}${encryptedUserId}`;

export const getEnquiryQrImageUrl = (encryptedUserId: string) =>
  'https://quickchart.io/qr' +
  `?text=${encodeURIComponent(getEnquiryFormUrl(encryptedUserId))}` +
  `&centerImageUrl=${encodeURIComponent(QR_LOGO_URL)}` +
  '&size=500';