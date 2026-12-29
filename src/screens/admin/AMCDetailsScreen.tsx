import {getCurrentUserId} from '../../state/session';
import { numpadAccessoryId } from '../../components/NumpadDoneBar';
// src/screens/admin/AMCDetailsScreen.tsx

import ConfirmDeleteDialog from '../../components/ConfirmDeleteDialog';
import React, { useEffect, useState, useMemo } from 'react';
import ContactBookButton from '../../components/ContactBookButton';
import PhonePrefix from '../../components/PhonePrefix';
import { formatPhoneDisplay, phoneWithCountryDigits, sanitizePhoneInput, splitPhone } from '../../utils/phone';
import { useContactPicker } from '../../hooks/useContactPicker';
import {ms, sp, vs, DIALOG_FIT } from '../../utils/responsive';
import {ensureSuccess} from '../../utils/apiResponse';
import {formatAmount, sanitizeDecimalInput} from '../../utils/decimal';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Linking,
  Pressable,
  ActivityIndicator,
  TextInput,
  Image,
} from 'react-native';
import Modal from '../../components/AppModal';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { getAmcReportDetails, getAmcDetailsForEdit, putAmcDetails, deleteAmc, renewAmcDetails, getAmcRenewalDetails, getServiceOccurrenceList, getReminderModeList, getAmcUpcomingValidation } from '../../api/amc/amcService';
import SearchPickerModal, { type PickerOption } from '../../components/SearchPickerModal';
import AppDateTimePicker from '../../components/AppDateTimePicker';
import { getResultData, normalizeLookupOption } from './AMCDashboardScreen';
import type { AMCDetailsResultData, EditAMCDTOResultData, DeleteAMCResultData } from '../../api/amc/amc.types';
import { getCurrentCountryCode, getCurrentCurrencySymbol } from '../../state/session';
import { downloadAmcReport } from '../../api/report/reportService';
import type { AdminStackParamList } from '../../navigation/AdminStack';
import AddTaskModal, { type AddTaskInitialValues } from './AddTaskModal';
import { showFailureMsg, showSuccessMsg, showToast } from '../../utils/toast';
import { COLORS } from '../../theme/theme';
import { DeleteAccIcon } from '../../components/JavaIcons';
import BottomSheetDialog from '../../components/BottomSheetDialog';
import DecimalInput from '../../components/DecimalInput';
import PlaceSearchModal from '../../components/PlaceSearchModal';
import {usePdfDownload} from '../../hooks/usePdfDownload';
import {useTranslation} from 'react-i18next';
import {trf, tr} from '../../i18n/tr';
import { toUserMessage } from '../../utils/userErrorMessage';
import { withKeys } from '../../utils/listKeys';
import { toText } from '../../utils/toText';
type AMCDetailsScreenProps = NativeStackScreenProps<AdminStackParamList, 'AMCDetails'>;

const THEME_PRIMARY = '#d30035';
const THEME_GRAY_TEXT = '#525760';
const THEME_BORDER = '#E5E7EB';

const styles = StyleSheet.create({
  historyLink: {color: COLORS.primary, fontWeight: '600', textAlign: 'right', paddingVertical: ms(6)},
  // fragment_amc_details_new.xml: red background, white card with 30dp top corners.
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.primary,
    paddingTop: 10,
  },
  sheet: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    overflow: 'hidden',
  },
  scrollContent: {
    paddingHorizontal: 10,
    paddingTop: 10,
    paddingBottom: 30,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 10,
  },
  statusLabel: {
    flex: 0.4,
    paddingLeft: 5,
    fontSize: sp(14),
    fontWeight: 'bold',
  },
  iconsWrap: {
    flex: 0.6,
    flexDirection: 'row',
  },
  iconCell: {
    flex: 1,
    alignItems: 'flex-start',
  },
  actionIcon: {
    width: 24,
    height: 24,
    resizeMode: 'contain',
    tintColor: COLORS.primary,
  },
  titleCard: {
    backgroundColor: '#DEE3ED', // @color/amc_background
    borderRadius: 10,
    marginTop: 15,
    marginBottom: 15,
  },
  titleRow: {
    flexDirection: 'row',
  },
  titleLabel: {
    flex: 0.4,
    paddingLeft: 20,
    fontSize: sp(15),
    fontWeight: 'bold',
    color: COLORS.ink,
  },
  titleValue: {
    flex: 0.6,
    paddingLeft: 10,
    fontSize: sp(15),
    color: COLORS.ink,
  },
  sectionTitle: {
    marginBottom: 5,
    paddingLeft: 10,
    fontSize: sp(16),
    fontWeight: 'bold',
    color: COLORS.primary,
  },
  sectionBody: {
    paddingHorizontal: 10,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  detailLabel: {
    flex: 0.4,
    fontSize: sp(15),
    fontWeight: 'bold',
    color: COLORS.textBlack,
  },
  detailValue: {
    flex: 0.6,
    paddingLeft: 5,
    fontSize: sp(15),
    color: 'rgba(0,0,0,0.87)',
  },
  serviceBlock: {
    padding: 10,
  },
  delOuter: { padding: 20 },
  delMessage: {
    marginVertical: 20,
    textAlign: 'center',
    fontSize: sp(16),
    fontWeight: 'bold',
    color: COLORS.ink,
  },
  delButtons: { flexDirection: 'row', alignItems: 'center', padding: 20 },
  delNo: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: ms(48) },
  delNoText: { color: COLORS.lightGray, fontSize: sp(18) },
  delYes: {
    flex: 1,
    minHeight: ms(48),
    borderRadius: ms(34),
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  delYesText: { color: '#FFFFFF', fontSize: sp(18) },
  histRoot: { flex: 1, backgroundColor: '#FFFFFF' },
  histHeader: { height: 60, padding: 10, alignItems: 'center', justifyContent: 'center' },
  histTitle: { fontSize: sp(20), fontWeight: 'bold', color: COLORS.textBlack },
  histClose: { position: 'absolute', right: 10, top: 5, width: 50, height: 50, alignItems: 'center', justifyContent: 'center' },
  histAmcName: { marginLeft: 15, fontSize: sp(18), fontWeight: 'bold', color: COLORS.textBlack },
  histDivider: { height: 1, margin: 2, backgroundColor: COLORS.lightGray },
  histSubTitle: { alignSelf: 'center', marginTop: 5, fontSize: sp(18), fontWeight: 'bold', color: COLORS.textBlack },
  histTable: { flexDirection: 'row', marginTop: 5 },
  histHeadCol: { width: 120, backgroundColor: '#EEEEEE' },
  histHeadCell: {
    height: 50,
    lineHeight: 50,
    paddingLeft: 10,
    fontWeight: 'bold',
    color: COLORS.textBlack,
    fontSize: sp(14),
    borderTopWidth: 1,
    borderTopColor: '#A9A9A9',
  },
  histDataCol: { width: 160 },
  histDataCell: {
    height: 50,
    lineHeight: 50,
    paddingLeft: 10,
    fontSize: sp(15),
    color: COLORS.textBlack,
    borderTopWidth: 1,
    borderTopColor: '#A9A9A9',
  },
  serviceTitle: {
    fontSize: sp(16),
    fontWeight: 'bold',
    color: COLORS.textBlack,
    marginBottom: 5,
  },
  contentContainer: {
    flex: 1,
  },
  statusText: {
    fontSize: sp(14),
    fontWeight: '700',
    color: '#16A34A',
  },
  statusTextInactive: {
    color: THEME_GRAY_TEXT,
  },
  section: {
    marginHorizontal: ms(18),
    marginTop: ms(12),
    marginBottom: ms(8),
    paddingBottom: ms(8),
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: ms(5),
  },
  label: {
    fontSize: sp(14),
    fontWeight: '600',
    color: '#1F2937',
    flexBasis: '42%',
    flexShrink: 0,
  },
  value: {
    fontSize: sp(13),
    color: THEME_GRAY_TEXT,
    flex: 1,
    flexShrink: 1,
    textAlign: 'left',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: ms(16),
  },
  errorText: {
    fontSize: sp(14),
    color: THEME_PRIMARY,
    textAlign: 'center',
    marginBottom: ms(16),
  },
  retryButton: {
    backgroundColor: THEME_PRIMARY,
    paddingHorizontal: ms(24),
    paddingVertical: ms(10),
    borderRadius: ms(6),
  },
  retryButtonText: {
    color: '#FFFFFF',
    fontSize: sp(14),
    fontWeight: '600',
  },
  editModalRoot: {
    backgroundColor: COLORS.dialogDim,
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  editModalPanel: {
    backgroundColor: '#FFFFFF',
    width: '100%',
    maxWidth: ms(560),
    borderTopLeftRadius: ms(25),
    borderTopRightRadius: ms(25),
    maxHeight: '94%',
    overflow: 'hidden',
  },
  editModalHeader: {
    alignItems: 'center',
    backgroundColor: COLORS.statusOnHold,
    borderRadius: ms(20),
    flexDirection: 'row',
    height: ms(60),
    paddingHorizontal: ms(20),
  },
  editModalTitle: {
    color: '#FFFFFF',
    flex: 1,
    fontSize: sp(22),
    fontWeight: '500',
  },
  editModalClose: {
    alignItems: 'center',
    height: ms(36),
    justifyContent: 'center',
    width: ms(36),
  },
  editModalCloseText: {
    color: '#FFFFFF',
    fontSize: sp(22),
    fontWeight: '700',
  },
  editFormScroll: {
    backgroundColor: '#FFFFFF',
  },
  editFormContent: {
    paddingHorizontal: ms(20),
    paddingTop: ms(12),
    paddingBottom: ms(18),
  },
  editField: {
    marginBottom: ms(26),
  },
  // Java (dialog_add_amc_new.xml) pairs the date/number fields two to a row
  // (Activation Date+Time, Contract Date+No. of Services, etc.) instead of
  // stacking every field full-width -- this halves the form's height.
  editRow: {
    flexDirection: 'row',
    gap: ms(10),
  },
  editFieldHalf: {
    flex: 1,
    marginBottom: ms(26),
  },
  editSelectValue: {
    fontSize: sp(14),
    color: '#111827',
  },
  editSelectPlaceholder: {
    fontSize: sp(14),
    color: '#9CA3AF',
  },
  editSelectInput: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  editSelectText: {
    flex: 1,
    marginRight: ms(8),
  },
  editLabel: {
    color: '#374151',
    fontSize: sp(12),
    fontWeight: '700',
    marginBottom: ms(6),
  },
  // Phone-book icon inside the field, at its right edge (Java: 25dp, 15dp from the edge).
  editTrailing: {
    position: 'absolute',
    right: ms(15),
    top: 0,
    height: ms(41),
    justifyContent: 'center',
  },
  editPhoneRow: {flexDirection: 'row', alignItems: 'center', paddingRight: ms(48)},
  editPhoneInput: {flex: 1, color: '#000000', fontSize: sp(16), padding: 0, height: ms(40)},
  editInput: {
    borderColor: COLORS.lightGray,
    borderRadius: ms(34),
    borderWidth: ms(1),
    color: '#000000',
    fontSize: sp(16),
    height: ms(41),
    paddingHorizontal: ms(18),
    paddingVertical: 0,
  },
  editFloatLabel: {
    backgroundColor: '#FFFFFF',
    color: COLORS.lightGray,
    fontSize: sp(12),
    left: ms(14),
    paddingHorizontal: ms(4),
    position: 'absolute',
    top: -ms(8),
  },
  editWarrantyLabel: {
    color: COLORS.darkGray,
    flex: 1,
    fontSize: sp(14),
    marginLeft: ms(4),
  },
  editToggleRow: {
    alignItems: 'center',
    flexDirection: 'row',
    marginBottom: ms(26),
    minHeight: ms(30),
  },
  editToggle: {
    borderColor: COLORS.ink,
    borderRadius: ms(25),
    borderWidth: ms(1),
    flexDirection: 'row',
    height: ms(30),
    width: '45%',
    overflow: 'hidden',
  },
  editToggleOption: {
    alignItems: 'center',
    flex: 1,
    justifyContent: 'center',
  },
  editToggleOptionActive: {
    backgroundColor: COLORS.ink,
  },
  editToggleText: {
    color: COLORS.ink,
    fontSize: sp(14),
    fontWeight: '400',
  },
  editToggleTextActive: {
    color: '#FFFFFF',
  },
  editSaveButton: {
    alignItems: 'center',
    backgroundColor: THEME_PRIMARY,
    borderRadius: ms(34),
    height: ms(48),
    justifyContent: 'center',
    marginTop: ms(10),
    elevation: 4,
  },
  editSaveButtonDisabled: {
    opacity: 0.7,
  },
  editSaveButtonText: {
    color: '#FFFFFF',
    fontSize: sp(18),
    fontWeight: '500',
  },
  editCancelButton: {
    alignItems: 'center',
    height: ms(52),
    justifyContent: 'center',
  },
  editCancelButtonText: {
    color: THEME_PRIMARY,
    fontSize: sp(18),
    fontWeight: '500',
  },
  editLoadingPanel: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: ms(180),
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    paddingHorizontal: ms(20),
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: ms(12),
    padding: ms(16),
    ...DIALOG_FIT,
  },
  modalHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: ms(12),
  },
  modalTitle: {
    fontSize: sp(16),
    fontWeight: '700',
    color: '#1F2937',
  },
  modalCloseIcon: {
    fontSize: sp(18),
    color: THEME_GRAY_TEXT,
  },
  modalEmptyText: {
    textAlign: 'center',
    color: THEME_GRAY_TEXT,
    paddingVertical: ms(20),
  },
  historyRow: {
    borderBottomWidth: ms(1),
    borderBottomColor: THEME_BORDER,
    paddingVertical: ms(10),
  },
  historyRowLabel: {
    fontSize: sp(12),
    fontWeight: '700',
    color: THEME_PRIMARY,
    marginBottom: ms(2),
  },
  historyRowValue: {
    fontSize: sp(13),
    color: '#1F2937',
  },
  saveButton: {
    backgroundColor: THEME_PRIMARY,
    borderRadius: ms(24),
    height: ms(46),
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: ms(14),
  },
  saveButtonText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: sp(14),
  },
});

type EditFormData = {
  // set only when a new address is picked from Google Places; otherwise the saved ones are kept
  latitude?: string;
  longitude?: string;
  amcName: string;
  customerName: string;
  customerNumber: string;
  customerEmail: string;
  address: string;
  landmark: string;
  pinCode: string;
  productBrand: string;
  productName: string;
  serialNumber: string;
  underWarranty: boolean;
  activationDate: string;
  activationTime: string;
  contractDate: string;
  totalServices: string;
  amcAmount: string;
  receivedAmount: string;
  expiryDate: string;
  note: string;
  occurrenceId: number;
  reminderId: number;
};

const OCCURRENCE_ID_PATHS = [
  'ServiceOccuranceId',
  'ServiceOccuranceID',
  'ServiceOccurrenceId',
  'ServiceOccurrenceID',
  'AMCServiceOccuranceId',
  'AMCServiceOccuranceID',
  'AMCServiceOccuranceTypeId',
  'AMCServiceOccuranceTypeID',
  'ServiceOccuranceTypeId',
  'ServiceOccuranceTypeID',
];
const REMINDER_ID_PATHS = [
  'AMCSetReminderId',
  'AMCSetReminderID',
  'AMCSetReminderModeId',
  'AMCSetReminderModeID',
  'AMCSetReminderTypeId',
  'AMCSetReminderTypeID',
  'ReminderId',
  'ReminderID',
];
// Util/TaskStatus.java codes -> Constant.TaskCategories names (ServiceListAdapter).
const SERVICE_STATUS_LABELS: Record<number, string> = {1: 'Completed', 2: 'Rejected', 3: 'Ongoing', 4: 'InActive'};
const SERVICE_COUNT_OPTIONS: PickerOption[] = Array.from({length: 20}, (_, i) => ({id: i + 1, label: String(i + 1)}));

// Java layout_*_details.xml TableRow: bold label 40%, value 60% with 5dp left padding, 5dp between rows.
const DetailRow = ({label, value, first, valueColor}: {label: string; value?: string | number | null; first?: boolean; valueColor?: string}) => (
  <View style={[styles.detailRow, !first && {marginTop: 5}]}>
    <Text style={styles.detailLabel}>{label}</Text>
    <Text style={[styles.detailValue, valueColor ? {color: valueColor} : null]}>{value === undefined || value === null || value === '' ? tr('NA') : String(value)}</Text>
  </View>
);

const getNestedValue = (obj: Record<string, unknown>, path: string): unknown => {
  return path.split('.').reduce((current: any, part) => current?.[part], obj);
};

const getFirstValue = (obj: Record<string, unknown>, paths: string[]): unknown => {
  for (const path of paths) {
    const value = getNestedValue(obj, path);
    if (value !== null && value !== undefined && toText(value).trim() !== '') {
      return value;
    }
  }
  return undefined;
};

const formatDate = (rawDate: unknown): string => {
  if (!rawDate) return 'NA';
  const dateStr = toText(rawDate);
  try {
    const date = new Date(dateStr);
    if (Number.isNaN(date.getTime())) return dateStr;
    // en-GB gives DD/MM/YYYY; the rest of the app (EmployeeManagementScreen,
    // profile screens, etc.) normalizes this to DD-MM-YYYY, so match that.
    return date.toLocaleDateString('en-GB').replaceAll(/\//g, '-');
  } catch {
    return dateStr;
  }
};

const toDateInputValue = (rawDate: unknown): string => {
  if (!rawDate) return '';
  const dateText = toText(rawDate);
  if (/^\d{4}-\d{2}-\d{2}/.test(dateText)) {
    return dateText.slice(0, 10);
  }

  const date = new Date(dateText);
  if (Number.isNaN(date.getTime())) {
    return '';
  }

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const toApiDateValue = (dateText: string, fallback: unknown): string => {
  const trimmedDate = dateText.trim();
  const normalizedDate = trimmedDate
    ? toDateInputValue(trimmedDate) || trimmedDate.slice(0, 10)
    : toDateInputValue(fallback);
  if (!normalizedDate) {
    return new Date().toISOString();
  }

  return `${normalizedDate}T00:00:00`;
};

const toNumberValue = (value: unknown, fallback = 0): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const toRecord = (value: unknown): Record<string, unknown> => {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
};

const toEditableText = (value: string): string => {
  const trimmed = value.trim();
  return trimmed.toUpperCase() === 'NA' ? '' : trimmed;
};

const getNumberFromPaths = (
  obj: Record<string, unknown>,
  paths: string[],
  fallback = 0,
): number => toNumberValue(getFirstValue(obj, paths), fallback);

const readText = (obj: Record<string, unknown>, path: string): string =>
  toText(getFirstValue(obj, [path]));

const readNumber = (obj: Record<string, unknown>, path: string): number =>
  toNumberValue(getFirstValue(obj, [path]));

const errorMessageOr = (error: unknown, fallback: string): string =>
  error instanceof Error ? error.message : fallback;


// RenewAMC request body, copied from the AMC being renewed plus the new dates.
const buildRenewPayload = (
  sourceData: Record<string, unknown>,
  opts: { ownerId: number; amcsId: any; activationDate: string; contractDate: string; expiryDate: string },
): Parameters<typeof renewAmcDetails>[0] => {
  const productDetail = toRecord(getFirstValue(sourceData, ['ProductDetail', 'productDetail']));
  const customerDetail = toRecord(getFirstValue(productDetail, ['CustomerDetail', 'customerDetail']));
  const locationDetail = toRecord(getFirstValue(productDetail, ['Location', 'location']));
  return {
    AMCsId: 0,
    RenewalAMCsId: opts.amcsId,
    RootAMCsId: opts.amcsId,
    AMCName: readText(sourceData, 'AMCName'),
    AMCAmount: readNumber(sourceData, 'AMCAmount'),
    ReceivedAmount: 0,
    AMCNotes: readText(sourceData, 'AMCNotes'),
    AMCSetReminderId: readNumber(sourceData, 'AMCSetReminderId'),
    ServiceOccuranceId: readNumber(sourceData, 'ServiceOccuranceId'),
    TotalServices: readNumber(sourceData, 'TotalServices'),
    ActivationDate: opts.activationDate.trim(),
    ContractDate: opts.contractDate.trim(),
    ExpiryDate: opts.expiryDate.trim() || undefined,
    CreatedBy: opts.ownerId,
    UpdatedBy: opts.ownerId,
    UserId: opts.ownerId,
    CustomerId: readNumber(productDetail, 'CustomerId'),
    CustomerDetailsid: readNumber(customerDetail, 'CustomerDetailsid'),
    CustomerName: readText(customerDetail, 'CustomerName'),
    MobileNumber: splitPhone(readText(customerDetail, 'MobileNumber')).number,
    EmailId: readText(customerDetail, 'EmailId'),
    Address: readText(locationDetail, 'Address'),
    PinCode: readText(locationDetail, 'PinCode'),
    LocationId: readNumber(locationDetail, 'Id'),
    ProductDetailsId: readNumber(productDetail, 'ProductDetailsId'),
    ProductName: readText(productDetail, 'ProductName'),
    ProductBrand: readText(productDetail, 'ProductBrand'),
    ProductSerialNo: readText(productDetail, 'ProductSerialNo'),
    UnderWarranty: Boolean(getFirstValue(productDetail, ['UnderWarranty'])),
  };
};

// Ids and nested records the AMC update needs, resolved from the loaded AMC and the edit form.
const resolveAmcEditContext = (
  sourceData: Record<string, unknown>,
  form: EditFormData,
  opts: { ownerId: number; amcsId: unknown },
) => {
  const sourceRecord = sourceData as Record<string, unknown>;
  const productDetail = toRecord(getNestedValue(sourceRecord, 'ProductDetail'));
  const customerDetail = toRecord(
    getFirstValue(sourceData, [
      'ProductDetail.CustomerDetail',
      'ProductDetail.CustomerDetailInfoDto',
      'CustomerDetail',
      'CustomerDetailInfoDto',
    ]),
  );
  const locationDetail = toRecord(
    getFirstValue(sourceData, [
      'ProductDetail.Location',
      'ProductDetail.CustomerLocationInfoDto',
      'Location',
      'CustomerLocationInfoDto',
    ]),
  );
  const userId = opts.ownerId || toNumberValue(getFirstValue(sourceData, ['UserId', 'ProductDetail.UserId']));
  const amcId = getNumberFromPaths(sourceRecord, ['AMCsId', 'amCsId', 'Id', 'id'], toNumberValue(opts.amcsId));
  const customerId = getNumberFromPaths(sourceRecord, [
    'ProductDetail.CustomerId',
    'ProductDetail.CustomerDetail.CustomerDetailsid',
    'ProductDetail.CustomerDetail.CustomerDetailsId',
    'ProductDetail.CustomerDetailInfoDto.CustomerDetailsid',
    'ProductDetail.CustomerDetailInfoDto.CustomerDetailsId',
  ]);
  const customerLocationId = getNumberFromPaths(sourceRecord, [
    'ProductDetail.CustomerLocationId',
    'ProductDetail.Location.Id',
    'ProductDetail.Location.LocationId',
    'ProductDetail.CustomerLocationInfoDto.Id',
    'ProductDetail.CustomerLocationInfoDto.LocationId',
    'ProductDetail.CustomerLocationInfoDto.CustomerLocationId',
  ]);
  const productId = getNumberFromPaths(sourceRecord, [
    'ProductId',
    'ProductDetail.ProductDetailsId',
    'ProductDetail.ProductId',
  ]);
  const reminderId = form.reminderId || getNumberFromPaths(sourceRecord, REMINDER_ID_PATHS);
  const occurrenceId = form.occurrenceId || getNumberFromPaths(sourceRecord, OCCURRENCE_ID_PATHS);
  return {
    sourceRecord,
    productDetail,
    customerDetail,
    locationDetail,
    userId,
    amcId,
    customerId,
    customerLocationId,
    productId,
    reminderId,
    occurrenceId,
  };
};

type AmcEditContext = ReturnType<typeof resolveAmcEditContext>;

// PutAMC request body: the edited fields from the form, everything else carried over from the loaded AMC.
const buildAmcUpdatePayload = (
  form: EditFormData,
  sourceData: Record<string, unknown>,
  ctx: AmcEditContext,
): Partial<EditAMCDTOResultData> => {
  const { productDetail, customerDetail, locationDetail, userId, amcId, customerId, customerLocationId, productId, reminderId, occurrenceId } = ctx;
  return {
    AMCAmount: toNumberValue(form.amcAmount),
    AMCName: toEditableText(form.amcName),
    AMCNotes: toEditableText(form.note),
    AMCSetReminderId: reminderId,
    AMCsId: amcId,
    ActivationDate: toApiDateValue(form.activationDate, getFirstValue(sourceData, ['ActivationDate'])),
    ActivationTime: form.activationTime.trim() || toText(getFirstValue(sourceData, ['ActivationTime']) || '00:00'),
    ContractDate: toApiDateValue(form.contractDate, getFirstValue(sourceData, ['ContractDate'])),
    CreatedBy: toNumberValue(getFirstValue(sourceData, ['CreatedBy'])),
    CreatedDate: toApiDateValue(toText(getFirstValue(sourceData, ['CreatedDate']) || ''), new Date().toISOString()),
    ExpiryDate: toApiDateValue(form.expiryDate, getFirstValue(sourceData, ['ExpiryDate'])),
    ProductDetail: {
      CreatedBy: toNumberValue(productDetail.CreatedBy),
      CustomerId: customerId,
      CustomerLocationId: customerLocationId,
      CustomerDetail: {
        CreatedBy: toNumberValue(customerDetail.CreatedBy),
        CreatedDate: toApiDateValue(toText(customerDetail.CreatedDate || getFirstValue(sourceData, ['CreatedDate']) || ''), new Date().toISOString()),
        CustomerDetailsid: customerId,
        CustomerName: toEditableText(form.customerName),
        EmailId: toEditableText(form.customerEmail),
        IsActive: true,
        LocationId: toNumberValue(customerDetail.LocationId),
        MobileNumber: toEditableText(form.customerNumber),
        OwnerId: toNumberValue(customerDetail.OwnerId),
        UpdatedBy: toNumberValue(customerDetail.UpdatedBy),
        UserId: toNumberValue(customerDetail.UserId, userId),
      },
      Location: {
        Address: toEditableText(form.address),
        CreatedBy: toNumberValue(locationDetail.CreatedBy),
        Description: toEditableText(toText(locationDetail.Description || form.landmark)),
        Id: customerLocationId,
        IsActive: true,
        Longitude: toText(form.longitude ?? (locationDetail.Longitude || '')),
        Name: '',
        PinCode: form.pinCode.trim(),
        UpdatedBy: toNumberValue(locationDetail.UpdatedBy),
        latitude: toText(form.latitude ?? (locationDetail.latitude || locationDetail.Latitude || '')),
      },
      ProductBrand: toEditableText(form.productBrand),
      ProductDetailsId: productId,
      ProductName: toEditableText(form.productName),
      ProductSerialNo: toEditableText(form.serialNumber),
      UnderWarranty: form.underWarranty,
      UpdatedBy: toNumberValue(productDetail.UpdatedBy),
      UserId: toNumberValue(productDetail.UserId),
    },
    ProductId: productId,
    ReceivedAmount: toNumberValue(form.receivedAmount),
    ServiceOccuranceId: occurrenceId,
    TotalServices: parseInt(form.totalServices, 10) || 0,
    UpdatedBy: userId,
    UserId: userId,
  };
};

// Only the server's "allow to task assing" answer (code 200) opens Add Task.
const isAddTaskAllowed = (validation?: { Code?: unknown; Message?: unknown } | null): boolean =>
  validation?.Code === '200' && toText(validation?.Message).toLowerCase() === 'allow to task assing';

type AmcSummary = Partial<Record<'amcName' | 'address' | 'landmark' | 'customerName' | 'customerNumber' | 'productBrand' | 'serialNumber', string>>;

const buildAddTaskInitialValues = (
  sourceRecord: Record<string, unknown>,
  details: AmcSummary | null | undefined,
  customerId: number,
  amcServiceDetailsId: unknown,
) => ({
  title: toText(getFirstValue(sourceRecord, ['AMCName', 'ProductDetail.ProductName']) || details?.amcName || ''),
  address: String(details?.address || ''),
  state: '',
  city: String(details?.landmark || ''),
  pinCode: '',
  landmark: String(details?.landmark || 'NA'),
  customerName: String(details?.customerName || ''),
  customerNumber: String(details?.customerNumber || ''),
  taskTagId: 0,
  taskTagName: '',
  customerId,
  productBrand: String(details?.productBrand || ''),
  modelNumber: String(details?.serialNumber || ''),
  amcServiceDetailsId: toNumberValue(amcServiceDetailsId),
});

type EditPickerKey = 'services' | 'occurrence' | 'reminder';

// The picker modal's title and options for whichever picker is open (null when none is).
function getEditPickerConfig<C>(picker: EditPickerKey | null, configs: Record<EditPickerKey, C>): C | null {
  return picker ? configs[picker] : null;
}

// Current text of the date field being edited (empty when no field is open).
const getEditFieldText = (
  form: EditFormData | null,
  field: 'activationDate' | 'activationTime' | 'contractDate' | 'expiryDate' | null,
): string => (form && field ? form[field] : '');

// "Under warranty" No / Yes switch of the edit-AMC form.
const WarrantyToggle = ({ label, yesLabel, noLabel, underWarranty, onChange }: {
  label: string;
  yesLabel: string;
  noLabel: string;
  underWarranty: boolean;
  onChange: (value: boolean) => void;
}) => (
  <View style={styles.editToggleRow}>
    <Text style={styles.editWarrantyLabel}>{label}</Text>
    <View style={styles.editToggle}>
      <Pressable
        style={[styles.editToggleOption, !underWarranty ? styles.editToggleOptionActive : null]}
        onPress={() => onChange(false)}
      >
        <Text style={[styles.editToggleText, !underWarranty ? styles.editToggleTextActive : null]}>{noLabel}</Text>
      </Pressable>
      <Pressable
        style={[styles.editToggleOption, underWarranty ? styles.editToggleOptionActive : null]}
        onPress={() => onChange(true)}
      >
        <Text style={[styles.editToggleText, underWarranty ? styles.editToggleTextActive : null]}>{yesLabel}</Text>
      </Pressable>
    </View>
  </View>
);

const AMCDetailsScreen: React.FC<AMCDetailsScreenProps> = ({ route, navigation }) => {
  const {t} = useTranslation();
  const { amcItem, amcServiceDetailsId, amcsId, ownerId } = route.params || {};
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [amcData, setAmcData] = useState<AMCDetailsResultData | null>(null);
  
  // Edit Modal State
  const [editModalVisible, setEditModalVisible] = useState(false);
  // History (Java: amcHistoryDialog, fed by GetAMCRenewalDetails) and Renew
  // (Java: AMCDialog with fromWhere="Renewal", posts AddAMCRenewal).
  const [historyVisible, setHistoryVisible] = useState(false);
  const [deleteVisible, setDeleteVisible] = useState(false);
  // Server refusal of the delete (Java shows it as a toast; here it stays in the sheet).
  const [deleteRefusal, setDeleteRefusal] = useState<string | null>(null);
  const [placeSearchOpen, setPlaceSearchOpen] = useState(false);
  const [historyRows, setHistoryRows] = useState<Record<string, unknown>[]>([]);
  const [isHistoryLoading, setIsHistoryLoading] = useState(false);
  const [renewModalVisible, setRenewModalVisible] = useState(false);
  const [renewActivationDate, setRenewActivationDate] = useState('');
  const [renewContractDate, setRenewContractDate] = useState('');
  const [renewExpiryDate, setRenewExpiryDate] = useState('');
  // Which renew date field the shared picker is editing.
  const [renewDatePicker, setRenewDatePicker] = useState<'activation' | 'contract' | 'expiry' | null>(null);
  const [isRenewing, setIsRenewing] = useState(false);
  const [editLoading, setEditLoading] = useState(false);
  const [editFormData, setEditFormData] = useState<EditFormData | null>(null);
  const [occurrenceOptions, setOccurrenceOptions] = useState<PickerOption[]>([]);
  const [reminderOptions, setReminderOptions] = useState<PickerOption[]>([]);
  const [editPicker, setEditPicker] = useState<'services' | 'occurrence' | 'reminder' | null>(null);
  // Which edit-form date / time field the shared picker is editing.
  const [editDateTimeField, setEditDateTimeField] = useState<'activationDate' | 'activationTime' | 'contractDate' | 'expiryDate' | null>(null);
  const [editSourceData, setEditSourceData] = useState<Record<string, unknown> | null>(null);

  // Toolbar action state (Call / WhatsApp / Download / Add task / Delete)
  const [isDownloadingReport, setIsDownloadingReport] = useState(false);
  const [isDeletingAmc, setIsDeletingAmc] = useState(false);
  const [isAddTaskModalOpen, setIsAddTaskModalOpen] = useState(false);
  const [addTaskInitialValues, setAddTaskInitialValues] = useState<AddTaskInitialValues | null>(null);
  const pdf = usePdfDownload();

  useEffect(() => {
    void fetchAMCDetails();
  }, [amcServiceDetailsId, amcsId, ownerId]);

  const fetchAMCDetails = async () => {
    if (!ownerId) {
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const response = await getAmcReportDetails({
        OwnerId: ownerId,
        AMCsId: amcsId,
        AMCServiceDetailsId: amcServiceDetailsId,
      });

      const data = response.ResultData;

      if (data && typeof data === 'object') {
        setAmcData(data);
      } else {
        setError('No data received from server');
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to load AMC details';
      setError(message);
      console.warn('[AMC Details Error]', err);
    } finally {
      setLoading(false);
    }
  };

  const buildEditFormData = (data: Record<string, unknown>): EditFormData => ({
    amcName: toText(getFirstValue(data, ['AMCName', 'amcName']) || ''),
    customerName: toText(getFirstValue(data, [
      'ProductDetail.CustomerDetail.CustomerName',
      'ProductDetail.CustomerDetailInfoDto.CustomerName',
      'CustomerName',
    ]) || ''),
    customerNumber: toText(getFirstValue(data, [
      'ProductDetail.CustomerDetail.MobileNumber',
      'ProductDetail.CustomerDetailInfoDto.MobileNumber',
      'MobileNumber',
    ]) || ''),
    customerEmail: toText(getFirstValue(data, [
      'ProductDetail.CustomerDetail.EmailId',
      'ProductDetail.CustomerDetailInfoDto.EmailId',
      'EmailId',
    ]) || ''),
    address: toText(getFirstValue(data, [
      'ProductDetail.Location.Address',
      'ProductDetail.CustomerLocationInfoDto.Address',
      'Address',
    ]) || ''),
    landmark: toText(getFirstValue(data, [
      'ProductDetail.Location.Name',
      'ProductDetail.Location.Description',
      'ProductDetail.CustomerLocationInfoDto.City',
      'ProductDetail.CustomerLocationInfoDto.Description',
      'landmark',
    ]) || ''),
    pinCode: toText(getFirstValue(data, [
      'ProductDetail.Location.PinCode',
      'ProductDetail.CustomerLocationInfoDto.PinCode',
      'PinCode',
    ]) || ''),
    productBrand: toText(getFirstValue(data, ['ProductDetail.ProductBrand', 'ProductBrand']) || ''),
    productName: toText(getFirstValue(data, ['ProductDetail.ProductName', 'ProductName']) || ''),
    serialNumber: toText(getFirstValue(data, ['ProductDetail.ProductSerialNo', 'ProductSerialNo']) || ''),
    underWarranty: Boolean(getFirstValue(data, ['ProductDetail.UnderWarranty', 'UnderWarranty'])),
    activationDate: toDateInputValue(getFirstValue(data, ['ActivationDate'])),
    activationTime: toText(getFirstValue(data, ['ActivationTime']) || ''),
    contractDate: toDateInputValue(getFirstValue(data, ['ContractDate'])),
    totalServices: toText(getFirstValue(data, ['TotalServices']) || ''),
    amcAmount: toText(getFirstValue(data, ['AMCAmount', 'AMCAmountValue'])),
    receivedAmount: toText(getFirstValue(data, ['ReceivedAmount', 'ReceivedAmt'])),
    expiryDate: toDateInputValue(getFirstValue(data, ['ExpiryDate'])),
    note: toText(getFirstValue(data, ['AMCNotes', 'Note']) || ''),
    occurrenceId: getNumberFromPaths(data, OCCURRENCE_ID_PATHS),
    reminderId: getNumberFromPaths(data, REMINDER_ID_PATHS),
  });

  // Java's edit form: the customer number has a phone-book icon that fills the number (and name if empty).
  const { openContacts, contactPickerModal } = useContactPicker(contact => {
    setEditFormData(current =>
      current
        ? { ...current, customerNumber: sanitizePhoneInput(splitPhone(contact.phone).number), customerName: current.customerName.trim() ? current.customerName : contact.name }
        : current,
    );
  });

  const updateEditField = <K extends keyof EditFormData>(
    key: K,
    value: EditFormData[K],
  ) => {
    setEditFormData(current => (current ? { ...current, [key]: value } : current));
  };

  const submitRenewal = async () => {
    if (!renewActivationDate.trim() || !renewContractDate.trim()) {
      showFailureMsg(t('rn_please_enter_activation_and_contract_dates'));
      return;
    }
    const sourceData = (amcData || amcItem || {}) as Record<string, unknown>;
    setIsRenewing(true);
    try {
      ensureSuccess(
        await renewAmcDetails(
          buildRenewPayload(sourceData, { ownerId, amcsId, activationDate: renewActivationDate, contractDate: renewContractDate, expiryDate: renewExpiryDate }),
        ),
      );
      showSuccessMsg(t('rn_amc_renewed_successfully'));
      setRenewModalVisible(false);
      void fetchAMCDetails();
    } catch (error) {
      showFailureMsg(errorMessageOr(error, tr('Unable to renew AMC.')));
    } finally {
      setIsRenewing(false);
    }
  };

  // Occurrence / Reminder options for the edit form -- same lists the Add AMC
  // form uses (AMCDialog.editAMC receives serviceOccTypeList + reminderModeList).
  const loadEditLookups = async () => {
    if (occurrenceOptions.length && reminderOptions.length) {
      return;
    }
    try {
      const [occurrenceResponse, reminderResponse] = await Promise.all([
        getServiceOccurrenceList(),
        getReminderModeList(),
      ]);
      const toOptions = (rows: unknown[]) =>
        rows
          .map((row, index) => normalizeLookupOption(row as never, index))
          .filter((o): o is {id: number; name: string} => Boolean(o))
          .map(o => ({id: o.id, label: o.name}));
      setOccurrenceOptions(toOptions(getResultData(occurrenceResponse)));
      setReminderOptions(toOptions(getResultData(reminderResponse)));
    } catch (err) {
      console.warn('[AMC Edit Lookup Error]', err);
    }
  };

  const openEditModal = async () => {
    const editAmcsId = toNumberValue(amcsId || getFirstValue((amcData || amcItem || {}) as Record<string, unknown>, ['AMCsId', 'amCsId', 'Id', 'id']));
    const userId = ownerId || toNumberValue(getFirstValue((amcData || amcItem || {}) as Record<string, unknown>, ['UserId', 'userId']));

    if (!editAmcsId || !userId) {
      showFailureMsg(t('rn_no_data_available_for_editing'));
      return;
    }

    setEditLoading(true);
    try {
      const response = await getAmcDetailsForEdit({
        UserId: userId,
        AMCsId: editAmcsId,
      });
      const fetchedData = response.ResultData ? (response.ResultData as unknown as Record<string, unknown>) : (amcData as Record<string, unknown>);

      if (!fetchedData) {
        showFailureMsg(t('rn_no_edit_data_received_from_server'));
        return;
      }

      setEditSourceData(fetchedData);
      setEditFormData(buildEditFormData(fetchedData));
      void loadEditLookups();
      setEditModalVisible(true);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to load AMC edit data';
      showFailureMsg(message || 'Error');
    } finally {
      setEditLoading(false);
    }
  };

  const saveAMCChanges = async () => {
    const sourceData = (editSourceData || amcData) as Record<string, unknown> | null;
    if (!editFormData || !sourceData) return;

    setEditLoading(true);
    try {
      const ctx = resolveAmcEditContext(sourceData, editFormData, { ownerId, amcsId });
      const { amcId, customerId, customerLocationId, productId, reminderId, occurrenceId } = ctx;

      if (toNumberValue(editFormData.receivedAmount) > toNumberValue(editFormData.amcAmount)) {
        showFailureMsg(t('rn_received_amount_cannot_be_greater_than_ser'));
        return;
      }

      const missingFields = [
        [amcId, 'AMC id'],
        [customerId, 'Customer id'],
        [customerLocationId, 'Customer location id'],
        [productId, 'Product id'],
        [reminderId, 'Reminder id'],
        [occurrenceId, 'Occurrence id'],
      ].filter(([id]) => !id).map(([, name]) => name);

      if (missingFields.length > 0) {
        showFailureMsg(trf('Unable to update AMC. Missing {{field}}.', { field: missingFields.join(', ') }));
        return;
      }

      const payload = buildAmcUpdatePayload(editFormData, sourceData, ctx);

      ensureSuccess(await putAmcDetails(payload));

      showSuccessMsg(t('rn_amc_updated_successfully'));
      setEditModalVisible(false);
      setEditSourceData(null);
      // Refresh the details
      void fetchAMCDetails();
    } catch (err) {
      console.warn('[AMC Update Error]', err);
      showFailureMsg(errorMessageOr(err, 'Failed to update AMC') || 'Error');
    } finally {
      setEditLoading(false);
    }
  };

  const details = useMemo(() => {
    // Prioritize amcData from API, fallback to amcItem from navigation
    const dataSource = amcData || amcItem;
    
    if (!dataSource) {
      return null;
    }

    const data = dataSource as Record<string, unknown>;

    // Helper to get nested values
    const getValue = (paths: string[]): string => {
      for (const path of paths) {
        const value = getNestedValue(data, path);
        if (value !== null && value !== undefined) {
          const strVal = toText(value).trim();
          if (strVal && strVal !== 'null' && strVal !== 'undefined') {
            return strVal;
          }
        }
      }
      return 'NA';
    };

    const getBooleanLabel = (value: unknown): string => {
      if (typeof value === 'boolean') {
        return value ? 'Yes' : 'No';
      }
      if (typeof value === 'number') {
        return value === 1 ? 'Yes' : 'No';
      }
      if (typeof value === 'string') {
        const normalized = value.trim().toLowerCase();
        if (normalized === 'true' || normalized === '1') {
          return 'Yes';
        }
        if (normalized === 'false' || normalized === '0') {
          return 'No';
        }
      }
      return 'NA';
    };

    const getStatusText = (): string => {
      const status = getNestedValue(data, 'IsActive');
      if (typeof status === 'boolean') {
        return status ? 'Active' : 'Inactive';
      }
      if (typeof status === 'number') {
        return status === 1 ? 'Active' : 'Inactive';
      }
      if (typeof status === 'string') {
        const normalizedStatus = status.trim().toLowerCase();
        if (normalizedStatus === 'true' || normalizedStatus === '1') {
          return 'Active';
        }
        if (normalizedStatus === 'false' || normalizedStatus === '0') {
          return 'Inactive';
        }
        if (normalizedStatus) {
          return status.trim();
        }
      }
      return 'NA';
    };

    const serviceTasks = (Array.isArray(data.TaskDetails) ? data.TaskDetails : []) as Array<{
      TaskDate?: string;
      TaskTime?: string;
      TaskStatus?: number;
      TechnicianName?: string;
    }>;

    // Java (AMCDetailsFragment.setData): both "Contact No" and "Customer
    // Number" are the same CustomerDetailInfoDto.MobileNumber, DISPLAYED
    // prefixed with the session's country code ("+<code> <number>") -- same
    // split TaskDetailsScreen uses: the raw number for the `tel:` call
    // intent, the decorated one for display, and code-no-plus for WhatsApp.
    // The country code and the number are kept apart: the number is digits only, shown as "+91 | 9898909090".
    const rawMobileText = getValue(['ProductDetail.CustomerDetailInfoDto.MobileNumber', 'MobileNumber']);
    const hasMobile = !!rawMobileText && rawMobileText !== 'NA';
    const rawMobile = hasMobile ? splitPhone(rawMobileText).number || rawMobileText : rawMobileText;
    const mobileDisplay = hasMobile ? formatPhoneDisplay(rawMobileText) : rawMobileText;
    const mobileWhatsapp = hasMobile ? phoneWithCountryDigits(rawMobileText) || rawMobileText : rawMobileText;

    // Java prefixes amounts with the session's currency symbol ("₹" for
    // Rs., else the raw symbol) -- see AMCDetailsFragment.setData().
    const currencySymbol = getCurrentCurrencySymbol();
    const amountPrefix = currencySymbol === 'Rs.' ? '₹' : currencySymbol;
    const formatCurrencyAmount = (value: string) => {
      if (value === 'NA' || !amountPrefix) {
        return value;
      }
      return `${amountPrefix} ${value}`;
    };

    // Calculate remaining amount
    let remainingAmt = 'NA';
    const totalAmount = getNestedValue(data, 'AMCAmount');
    const receivedAmount = getNestedValue(data, 'ReceivedAmt');
    if (typeof totalAmount === 'number' && typeof receivedAmount === 'number') {
      const remaining = totalAmount - receivedAmount;
      remainingAmt = formatCurrencyAmount(formatAmount(remaining));
    }
    const serviceAmountRaw = getValue(['AMCAmount', 'ServiceAmount']);
    const serviceAmount = formatCurrencyAmount(
      serviceAmountRaw === 'NA' ? serviceAmountRaw : formatAmount(serviceAmountRaw),
    );

    const extractedDetails = {
      amcName: getValue(['AMCName', 'ProductDetail.ProductName']),
      contactNo: rawMobile,
      contactNoDisplay: mobileDisplay,
      contactNoWhatsapp: mobileWhatsapp,
      status: getStatusText(),
      customerName: getValue(['ProductDetail.CustomerDetailInfoDto.CustomerName', 'CustomerName']),
      customerNumber: mobileDisplay,
      customerEmail: getValue(['ProductDetail.CustomerDetailInfoDto.EmailId', 'EmailId']),
      address: getValue(['ProductDetail.CustomerLocationInfoDto.Address', 'ProductDetail.CustomerDetailInfoDto.Address']),
      // Java: AMCDetailsFragment reads Landmark from
      // ProductDetail.CustomerLocationInfoDto.Description (not City/landmark,
      // which this endpoint doesn't return).
      landmark: getValue(['ProductDetail.CustomerLocationInfoDto.Description', 'landmark']),
      productBrand: getValue(['ProductDetail.ProductBrand', 'BrandName']),
      productName: getValue(['ProductDetail.ProductName', 'ModelName']),
      serialNumber: getValue(['ProductDetail.ProductSerialNo', 'SerialNumber']),
      serviceAmount,
      remainingAmount: remainingAmt,
      underWarranty: getBooleanLabel(getNestedValue(data, 'ProductDetail.UnderWarranty') ?? getNestedValue(data, 'Warranty')),
      activationDate: formatDate(getNestedValue(data, 'ActivationDate')),
      contractDate: formatDate(getNestedValue(data, 'ContractDate')),
      expiryDate: formatDate(getNestedValue(data, 'ExpiryDate')),
      noOfServices: getValue(['TotalServices', 'ServiceCount']),
      // Java (AMCDetailsFragment.setTaskDetails) counts TaskDetails with TaskStatus == COMPLETED (1).
      serviceCompleted: serviceTasks.length
        ? String(serviceTasks.filter(t => Number(t.TaskStatus) === 1).length)
        : getValue(['AMCServiceDetailDto', 'ServiceCompleted']),
      reminder: getValue(['AMCSetReminderType', 'ReminderMode']),
      occurrence: getValue(['ServiceOccuranceType', 'OccurrenceType']),
      note: getValue(['AMCNotes', 'Note']),
      serviceTasks,
    };

    return extractedDetails;
  }, [amcData, amcItem]);

  // ---- Toolbar actions (migrated from AMCDetailsFragment.java) ----

  const getRawRecord = (): Record<string, unknown> =>
    (amcData || amcItem || {}) as Record<string, unknown>;

  const getResolvedAmcId = (): number =>
    toNumberValue(amcsId || getFirstValue(getRawRecord(), ['AMCsId', 'amCsId', 'Id', 'id']));

  const getResolvedUserId = (): number =>
    toNumberValue(ownerId || getFirstValue(getRawRecord(), ['UserId', 'userId']));

  const handleCallPress = () => {
    const phone = String(details?.contactNo || '').trim();
    if (!phone || phone.toUpperCase() === 'NA') {
      showToast(t('contact_no_is_not_available'));
      return;
    }
    Linking.openURL(`tel:${phone}`).catch(() => {
      showToast(t('rn_unable_to_open_the_dialer'));
    });
  };

  const handleWhatsAppPress = () => {
    const phone = String(details?.contactNoWhatsapp || '').trim();
    if (!phone || phone.toUpperCase() === 'NA') {
      showToast(t('contact_no_is_not_available'));
      return;
    }
    const digits = phone.replaceAll(/\D/g, '');
    Linking.openURL(`https://wa.me/${digits}`).catch(() => {
      showToast(t('rn_unable_to_open_whatsapp'));
    });
  };

    const handleDownloadPress = async () => {
      const downloadAmcId = getResolvedAmcId();
      const userId = getResolvedUserId();

      if (!downloadAmcId) {
        showToast(t('rn_amc_report_is_not_available'));
        return;
      }

      setIsDownloadingReport(true);
      try {
        const response = await downloadAmcReport({AMCsId: downloadAmcId, UserId: userId});
        if (response.Code === '200' && response.Message) {
          await pdf.openFile(response.Message, `AMC_Report_${downloadAmcId}`);
        } else {
          showFailureMsg(response.Message || 'Could not generate the AMC report.');
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Could not download the report.';
        showFailureMsg(toUserMessage(err, 'Could not download the report. Please try again.'));
      } finally {
        setIsDownloadingReport(false);
      }
    };

  const confirmDeleteAmc = async () => {
    const deleteAmcId = getResolvedAmcId();
    const userId = getResolvedUserId();

    if (!deleteAmcId) {
      showToast(t('rn_amc_id_is_not_available'));
      return;
    }

    setIsDeletingAmc(true);
    try {
      // The live endpoint (AMCs/DeleteAMCListByUserId) expects a JSON array of
      // {Id, UserId} entries, matching the Java call's List<DeleteAMC.ResultData>.
      const response = await deleteAmc(([{ Id: deleteAmcId, UserId: userId }] as unknown) as Partial<DeleteAMCResultData>);
      if (response.Code === '200') {
        showSuccessMsg(response.Message || 'AMC deleted successfully.');
        navigation.goBack();
      } else {
        setDeleteRefusal(response.Message || 'Could not delete this AMC.');
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not delete this AMC.';
      setDeleteRefusal(message || 'Error');
    } finally {
      setIsDeletingAmc(false);
    }
  };

  const handleDeletePress = () => {
    setDeleteVisible(true);
  };

  // Java (AMCDetailsFragment add-task icon) replaced its local expired /
  // upcoming-date checks with the server's AMCs/GetUpcommingValidationFromAmcId:
  // only "allow to task assing" opens Add Task; any other message is shown.
  const handleAddTaskPress = async () => {
    const sourceRecord = getRawRecord();
    const validationAmcId = toNumberValue(
      amcsId || getFirstValue(sourceRecord, ['AMCsId', 'amCsId', 'Id', 'id']),
    );
    try {
      const validation = await getAmcUpcomingValidation({OwnerId: ownerId, AMCId: validationAmcId});
      if (!isAddTaskAllowed(validation)) {
        showFailureMsg(String(validation?.Message ?? '') || 'Can not add task at this moment');
        return;
      }
    } catch (err) {
      showFailureMsg(errorMessageOr(err, tr('Can not add task at this moment')));
      return;
    }

    const customerId = getNumberFromPaths(sourceRecord, [
      'ProductDetail.CustomerId',
      'ProductDetail.CustomerDetailInfoDto.CustomerDetailsid',
      'ProductDetail.CustomerDetailInfoDto.CustomerDetailsId',
      'ProductDetail.CustomerDetail.CustomerDetailsid',
      'ProductDetail.CustomerDetail.CustomerDetailsId',
    ]);

    setAddTaskInitialValues(buildAddTaskInitialValues(sourceRecord, details, customerId, amcServiceDetailsId));
    setIsAddTaskModalOpen(true);
  };

  const renderEditInput = (
    label: string,
    value: string,
    onChangeText: (value: string) => void,
    options?: { keyboardType?: 'default' | 'numeric' | 'decimal-pad' | 'phone-pad' | 'email-address'; multiline?: boolean; half?: boolean; editable?: boolean; maxTotalDigits?: number; maxLength?: number; trailing?: React.ReactNode; phone?: boolean },
  ) => (
    <View style={options?.half ? styles.editFieldHalf : styles.editField}>
      {options?.phone ? (
        <View style={[styles.editInput, styles.editPhoneRow]}>
          <PhonePrefix />
          <TextInput
            style={styles.editPhoneInput}
            value={value}
            onChangeText={text => onChangeText(sanitizePhoneInput(text, options?.maxLength))}
            placeholder={label}
            placeholderTextColor={COLORS.lightGray}
            keyboardType="number-pad"
            inputAccessoryViewID={numpadAccessoryId('number-pad')}
            maxLength={options?.maxLength}
          />
        </View>
      ) : options?.keyboardType === 'decimal-pad' ? (
        <DecimalInput style={[styles.editInput]} value={value} onChangeText={onChangeText} maxTotalDigits={options?.maxTotalDigits} />
      ) : (
        <TextInput
          style={[styles.editInput]}
          value={value}
          onChangeText={onChangeText}
          placeholder={label}
          placeholderTextColor={COLORS.lightGray}
          keyboardType={options?.keyboardType || 'default'}
          inputAccessoryViewID={numpadAccessoryId(options?.keyboardType || 'default')}
          multiline={options?.multiline}
          editable={options?.editable}
          maxLength={options?.maxLength}
        />
      )}
      {options?.trailing ? <View style={styles.editTrailing}>{options.trailing}</View> : null}
      {value || options?.keyboardType === 'decimal-pad' ? <Text style={styles.editFloatLabel}>{label}</Text> : null}
    </View>
  );

  // Form values: dates as yyyy-mm-dd, time as HH:mm:ss (same as the Add AMC form sends).
  const pad2 = (n: number) => String(n).padStart(2, '0');
  const toYmd = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  const toHms = (d: Date) => `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
  const dateFromText = (value: string) => {
    const d = /^\d{4}-\d{2}-\d{2}$/.test(value.trim()) ? new Date(`${value.trim()}T00:00:00`) : new Date();
    return Number.isNaN(d.getTime()) ? new Date() : d;
  };
  const timeFromText = (value: string) => {
    const d = new Date();
    const match = /^(\d{1,2}):(\d{2})/.exec(value.trim());
    if (match) d.setHours(Number(match[1]), Number(match[2]), 0, 0);
    return d;
  };

  const renderEditSelect = (label: string, value: string, onPress: () => void, half?: boolean) => (
    <View style={half ? styles.editFieldHalf : styles.editField}>
      <Pressable style={[styles.editInput, styles.editSelectInput]} onPress={onPress}>
        <Text
          style={[value ? styles.editSelectValue : styles.editSelectPlaceholder, styles.editSelectText]}
          numberOfLines={1}
        >
          {value || label}
        </Text>
        <Ionicons name="chevron-down" size={16} color="#6B7280" />
      </Pressable>
    </View>
  );

  const editPickerConfig = getEditPickerConfig(editPicker, {
    services: {title: t('no_of_services'), options: SERVICE_COUNT_OPTIONS},
    occurrence: {title: t('service_occurrence'), options: occurrenceOptions},
    reminder: {title: t('reminder'), options: reminderOptions},
  });

  // Java shows the history only for a renewed AMC (RootAMCsId set).
  const rootAmcId = toNumberValue(getFirstValue(getRawRecord(), ['RootAMCsId', 'rootAMCsId']));

  const openHistory = async () => {
    setHistoryVisible(true);
    setIsHistoryLoading(true);
    try {
      const response = await getAmcRenewalDetails({UserId: getCurrentUserId() || ownerId, AmcsId: rootAmcId});
      const rows: unknown = response?.ResultData;
      setHistoryRows(Array.isArray(rows) ? (rows as Record<string, unknown>[]) : []);
    } catch (err) {
      showFailureMsg(toUserMessage(err, 'Could not load the renewal history.'));
    } finally {
      setIsHistoryLoading(false);
    }
  };

  const renderHistoryBody = () => {
    if (isHistoryLoading) {
      return <ActivityIndicator color={THEME_PRIMARY} style={{marginVertical: 24}} />;
    }
    if (historyRows.length === 0) {
      return <Text style={styles.modalEmptyText}>{t('rn_no_renewal_history_found')}</Text>;
    }
    return (
            <ScrollView>
              <View style={styles.histTable}>
                <View style={styles.histHeadCol}>
                  {['Sr.No', 'AMC ID', 'AMC Name', 'Created Date', 'Activation Date', 'Expiry Date', 'Services', 'Rs.Amount', 'Rs.Received'].map(h => (
                    <Text key={h} style={styles.histHeadCell}>{h}</Text>
                  ))}
                </View>
                <ScrollView horizontal>
                  {withKeys(historyRows).map(({ item: row, key: indexKey }, index: number) => {
                    const day = (v: unknown) => toText(v).split('T')[0];
                    const cells = [
                      String(index + 1),
                      'AMC' + toText(row.AMCsId ?? row.amcsId),
                      toText(row.AMCName ?? row.amcName),
                      day(row.CreatedDate ?? row.createdDate),
                      day(row.ActivationDate ?? row.activationDate),
                      day(row.ExpiryDate ?? row.expiryDate),
                      toText(row.TotalServices ?? row.totalServices),
                      formatAmount(row.AMCAmount ?? row.amcAmount),
                      formatAmount(row.ReceivedAmount ?? row.receivedAmount),
                    ];
                    return (
                      <View key={indexKey} style={styles.histDataCol}>
                        {withKeys(cells).map(({ item: c, key: iKey }, i) => (
                          <Text
                            key={iKey}
                            numberOfLines={1}
                            style={[
                              styles.histDataCell,
                              i === 0 && {textAlign: 'center'},
                              i === 1 && {color: COLORS.primary, fontWeight: 'bold'},
                            ]}
                          >
                            {c}
                          </Text>
                        ))}
                      </View>
                    );
                  })}
                </ScrollView>
              </View>
            </ScrollView>
    );
  };

  const renderEditForm = () => (
    editFormData ? (
              <ScrollView
                style={styles.editFormScroll}
                contentContainerStyle={styles.editFormContent}
                keyboardShouldPersistTaps="handled"
              >
                {/* Same field order as dialog_add_amc_new.xml (AMCDialog.editAMC). */}
                {renderEditInput('AMC Name *', editFormData.amcName, value => updateEditField('amcName', value))}
                {renderEditInput('Customer Name *', editFormData.customerName, value => updateEditField('customerName', value))}
                {renderEditInput('Customer Number *', editFormData.customerNumber, value => updateEditField('customerNumber', value), { phone: true, maxLength: 12, trailing: <ContactBookButton onPress={openContacts} /> })}
                {renderEditInput('Email ID', editFormData.customerEmail, value => updateEditField('customerEmail', value), { keyboardType: 'email-address' })}
                {/* Java: address is not focusable -- tapping opens Google Places search. */}
                <Pressable onPress={() => setPlaceSearchOpen(true)}>
                  <View pointerEvents="none">
                    {renderEditInput('Address *', editFormData.address, () => {}, { multiline: true, editable: false })}
                  </View>
                </Pressable>
                {renderEditInput('Landmark *', editFormData.landmark, value => updateEditField('landmark', value))}
                {renderEditInput('Brand Name *', editFormData.productBrand, value => updateEditField('productBrand', value))}
                {renderEditInput('Model Name *', editFormData.productName, value => updateEditField('productName', value))}
                {renderEditInput('Serial No. *', editFormData.serialNumber, value => updateEditField('serialNumber', value))}

                <WarrantyToggle
                  label={t('under_warranty')}
                  yesLabel={t('yes')}
                  noLabel={t('no')}
                  underWarranty={editFormData.underWarranty}
                  onChange={value => updateEditField('underWarranty', value)}
                />

                <View style={styles.editRow}>
                  {renderEditSelect('Activation Date *', editFormData.activationDate, () => setEditDateTimeField('activationDate'), true)}
                  {renderEditSelect('Time *', editFormData.activationTime, () => setEditDateTimeField('activationTime'), true)}
                </View>
                <View style={styles.editRow}>
                  {renderEditSelect('Contract Date *', editFormData.contractDate, () => setEditDateTimeField('contractDate'), true)}
                  {renderEditSelect('No. of Services', editFormData.totalServices, () => setEditPicker('services'), true)}
                </View>
                <View style={styles.editRow}>
                  {renderEditSelect(
                    'Occurrence',
                    occurrenceOptions.find(o => o.id === editFormData.occurrenceId)?.label ?? '',
                    () => setEditPicker('occurrence'),
                    true,
                  )}
                  {editFormData.underWarranty
                    ? null
                    : renderEditInput('Service Amount *', editFormData.amcAmount, value => updateEditField('amcAmount', sanitizeDecimalInput(value)), { keyboardType: 'decimal-pad', half: true, maxTotalDigits: 10 })}
                </View>
                <View style={styles.editRow}>
                  {renderEditSelect('Expiry Date', editFormData.expiryDate, () => setEditDateTimeField('expiryDate'), true)}
                  {renderEditSelect(
                    'Reminder',
                    reminderOptions.find(o => o.id === editFormData.reminderId)?.label ?? '',
                    () => setEditPicker('reminder'),
                    true,
                  )}
                </View>
                {editFormData.underWarranty
                  ? null
                  : renderEditInput('Received Amount', editFormData.receivedAmount, value => updateEditField('receivedAmount', sanitizeDecimalInput(value)), { keyboardType: 'decimal-pad' })}
                {renderEditInput('Note', editFormData.note, value => updateEditField('note', value), { multiline: true })}

                <Pressable
                  style={[styles.editSaveButton, editLoading ? styles.editSaveButtonDisabled : null]}
                  onPress={saveAMCChanges}
                  disabled={editLoading}
                >
                  {editLoading ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={styles.editSaveButtonText}>{t('update').toUpperCase()}</Text>
                  )}
                </Pressable>

                <Pressable
                  style={styles.editCancelButton}
                  onPress={() => setEditModalVisible(false)}
                  disabled={editLoading}
                >
                  <Text style={styles.editCancelButtonText}>{t('cancel')}</Text>
                </Pressable>
              </ScrollView>
            ) : (
              <View style={styles.editLoadingPanel}>
                <ActivityIndicator color={THEME_PRIMARY} />
              </View>
            )
  );

  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={THEME_PRIMARY} />
          <Text style={{ marginTop: vs(10), color: THEME_GRAY_TEXT }}>{t('rn_loading_amc_details')}</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (error) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.errorContainer}>
          <Text style={styles.errorText}>{error}</Text>
          <Pressable style={styles.retryButton} onPress={fetchAMCDetails}>
            <Text style={styles.retryButtonText}>{t('rn_retry')}</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  if (!details) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.errorContainer}>
          <Text style={styles.errorText}>{t('rn_no_amc_data_available')}</Text>
        </View>
      </SafeAreaView>
    );
  }

  const statusColor = details.status.toLowerCase() === 'active' ? COLORS.statusCompleted : COLORS.darkGray;

  return (
    <SafeAreaView style={styles.safeArea} edges={[]}>
      <View style={styles.sheet}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Status + action icons (Java: status 40%, icons 60% split in 7 slots). */}
        <View style={styles.statusRow}>
          <Text style={[styles.statusLabel, {color: statusColor}]}>{details.status}</Text>
          <View style={styles.iconsWrap}>
            <Pressable style={styles.iconCell} onPress={openEditModal} disabled={editLoading}>
              <Image source={require('../../../assets/images/fw_edit_task_icon.png')} style={styles.actionIcon} />
            </Pressable>
            <Pressable style={styles.iconCell} onPress={handleWhatsAppPress}>
              <Ionicons name="logo-whatsapp" size={24} color={COLORS.primary} style={styles.actionIcon} />
            </Pressable>
            <Pressable style={styles.iconCell} onPress={handleCallPress}>
              <Image source={require('../../../assets/images/ic_phone.png')} style={styles.actionIcon} />
            </Pressable>
            <Pressable style={styles.iconCell} onPress={handleDownloadPress} disabled={isDownloadingReport}>
              <Image source={require('../../../assets/images/ic_download.png')} style={styles.actionIcon} />
            </Pressable>
            <Pressable style={styles.iconCell} onPress={handleAddTaskPress}>
              <Image source={require('../../../assets/images/ic_plus.png')} style={styles.actionIcon} />
            </Pressable>
            <Pressable style={styles.iconCell} onPress={handleDeletePress} disabled={isDeletingAmc}>
              <DeleteAccIcon size={24} color={COLORS.primary} />
            </Pressable>
            <View style={styles.iconCell} />
          </View>
        </View>

        {/* AMC name / contact card (bg_amc_title). */}
        <View style={styles.titleCard}>
          <View style={[styles.titleRow, {marginTop: 10}]}>
            <Text style={styles.titleLabel}>{t('amc_name')}</Text>
            <Text style={styles.titleValue}>{details.amcName}</Text>
          </View>
          <View style={[styles.titleRow, {marginTop: 5, marginBottom: 10}]}>
            <Text style={styles.titleLabel}>{t('contact_no_hint')}</Text>
            <Text style={styles.titleValue}>{details.contactNoDisplay}</Text>
          </View>
        </View>

        <Text style={[styles.sectionTitle, {paddingTop: 5}]}>{t('customer_details')}</Text>
        <View style={styles.sectionBody}>
        <DetailRow label={t('customer_name')} value={details.customerName} first />
        <DetailRow label={t('customer_number')} value={details.customerNumber} />
        <DetailRow label={t('customer_email')} value={details.customerEmail} />
        <DetailRow label={t('address')} value={details.address} />
        <DetailRow label={t('landmark')} value={details.landmark} />
        </View>

        <Text style={[styles.sectionTitle, {marginTop: 20}]}>{t('product_details')}</Text>
        <View style={styles.sectionBody}>
        <DetailRow label={t('product_brand')} value={details.productBrand} first />
        <DetailRow label={t('product_name')} value={details.productName} />
        <DetailRow label={t('serial_number')} value={details.serialNumber} />
        <DetailRow label={t('service_amount')} value={details.serviceAmount} />
        <DetailRow label={t('remaining_amt')} value={details.remainingAmount} />
        <DetailRow label={t('under_warranty')} value={details.underWarranty} />
        </View>

        <Text style={[styles.sectionTitle, {marginTop: 20}]}>{t('amc_details')}</Text>
        <View style={styles.sectionBody}>
        {rootAmcId ? (
          <Pressable onPress={openHistory}>
            <Text style={styles.historyLink}>{tr('AMC History')}</Text>
          </Pressable>
        ) : null}
        <DetailRow label={t('activation_date')} value={details.activationDate} first />
        <DetailRow label={t('contract_date')} value={details.contractDate} />
        <DetailRow label={t('expiry_date')} value={details.expiryDate} />
        <DetailRow label={t('no_of_services')} value={details.noOfServices} />
        <DetailRow label={t('service_completed')} value={details.serviceCompleted} />
        <DetailRow label={t('reminder')} value={details.reminder} />
        <DetailRow label={t('service_occurrence')} value={details.occurrence} />
        <DetailRow label={t('status')} value={details.status} valueColor={statusColor} />
        <DetailRow label={t('note')} value={details.note} />
        </View>

        {/* Services Details (Java ServiceListAdapter -- service_details_custom.xml). */}
        <Text style={[styles.sectionTitle, {marginTop: 20}]}>
          {details.serviceTasks.length ? tr('Services Details') : tr('Services Details : NA')}
        </Text>
        {withKeys(details.serviceTasks).map(({ item: task, key: indexKey }, index) => (
          <View key={indexKey} style={styles.serviceBlock}>
            <Text style={styles.serviceTitle}>{trf('Service {{n}}', { n: index + 1 })}</Text>
            <DetailRow label={t('tech_name')} value={task.TechnicianName || 'NA'} first />
            <DetailRow label={t('date')} value={String(task.TaskDate ?? '').split('T')[0] || 'NA'} />
            <DetailRow label={t('time')} value={task.TaskTime || 'NA'} />
            <DetailRow label={t('status')} value={SERVICE_STATUS_LABELS[Number(task.TaskStatus)] ?? 'NA'} />
          </View>
        ))}
      </ScrollView>
      </View>

      <Modal visible={historyVisible} animationType="slide" transparent={false} onRequestClose={() => setHistoryVisible(false)}>
        <SafeAreaView style={styles.histRoot}>
          <View style={styles.histHeader}>
            <Text style={styles.histTitle}>{t('rn_amc_history')}</Text>
            <Pressable onPress={() => setHistoryVisible(false)} hitSlop={10} style={styles.histClose}>
              <Ionicons name="close" size={ms(28)} color={COLORS.ink} />
            </Pressable>
          </View>
          <Text style={styles.histAmcName}>{details?.amcName}</Text>
          <View style={styles.histDivider} />
          <Text style={styles.histSubTitle}>{t('rn_renewal_history_details')}</Text>
          {renderHistoryBody()}
        </SafeAreaView>
      </Modal>

      <Modal visible={renewModalVisible} animationType="slide" transparent onRequestClose={() => setRenewModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeaderRow}>
              <Text style={styles.modalTitle}>{t('rn_renew_amc')}</Text>
              <Pressable onPress={() => setRenewModalVisible(false)} hitSlop={10}>
                <Text style={styles.modalCloseIcon}>✕</Text>
              </Pressable>
            </View>
            <Text style={styles.label}>{t('rn_activation_date_yyyy_mm_dd')}</Text>
            <Pressable onPress={() => setRenewDatePicker('activation')}>
              <View pointerEvents="none">
                <TextInput
                  style={styles.editInput}
                  value={renewActivationDate}
                  editable={false}
                  placeholder={t('rn_yyyy_mm_dd')}
                />
              </View>
            </Pressable>
            <Text style={styles.label}>{t('rn_contract_date_yyyy_mm_dd')}</Text>
            <Pressable onPress={() => setRenewDatePicker('contract')}>
              <View pointerEvents="none">
                <TextInput
                  style={styles.editInput}
                  value={renewContractDate}
                  editable={false}
                  placeholder={t('rn_yyyy_mm_dd')}
                />
              </View>
            </Pressable>
            <Text style={styles.label}>{t('rn_expiry_date_yyyy_mm_dd')}</Text>
            <Pressable onPress={() => setRenewDatePicker('expiry')}>
              <View pointerEvents="none">
                <TextInput
                  style={styles.editInput}
                  value={renewExpiryDate}
                  editable={false}
                  placeholder={t('rn_yyyy_mm_dd')}
                />
              </View>
            </Pressable>
            <Pressable style={styles.saveButton} onPress={submitRenewal} disabled={isRenewing}>
              <Text style={styles.saveButtonText}>{isRenewing ? tr('RENEWING...') : tr('RENEW')}</Text>
            </Pressable>
          </View>
        </View>
        <AppDateTimePicker
          visible={renewDatePicker !== null}
          mode="date"
          value={(() => {
            const renewDateByPicker: Record<string, string> = {
              activation: renewActivationDate,
              contract: renewContractDate,
              expiry: renewExpiryDate,
            };
            const current = (renewDatePicker && renewDateByPicker[renewDatePicker]) || '';
            const d = new Date(`${current.trim()}T00:00:00`);
            return Number.isNaN(d.getTime()) ? new Date() : d;
          })()}
          onConfirm={picked => {
            const pad = (n: number) => String(n).padStart(2, '0');
            const text = `${picked.getFullYear()}-${pad(picked.getMonth() + 1)}-${pad(picked.getDate())}`;
            if (renewDatePicker === 'activation') setRenewActivationDate(text);
            else if (renewDatePicker === 'contract') setRenewContractDate(text);
            else if (renewDatePicker === 'expiry') setRenewExpiryDate(text);
            setRenewDatePicker(null);
          }}
          onCancel={() => setRenewDatePicker(null)}
        />
      </Modal>

      <Modal
        visible={editModalVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setEditModalVisible(false)}
      >
        <View style={styles.editModalRoot}>
          <View style={styles.editModalPanel}>
            <View style={styles.editModalHeader}>
              <Text style={styles.editModalTitle}>{t('rn_update_amc')}</Text>
              <Pressable
                style={styles.editModalClose}
                onPress={() => setEditModalVisible(false)}
                disabled={editLoading}
              >
                <Ionicons name="close" size={24} color="#fff" />
              </Pressable>
            </View>

            {renderEditForm()}
            {contactPickerModal}
            <PlaceSearchModal
              visible={placeSearchOpen}
              onClose={() => setPlaceSearchOpen(false)}
              onSelect={place => {
                setEditFormData(current =>
                  current
                    ? { ...current, address: place.address, latitude: String(place.latitude), longitude: String(place.longitude) }
                    : current,
                );
                setPlaceSearchOpen(false);
              }}
            />
            <AppDateTimePicker
              visible={editDateTimeField !== null}
              mode={editDateTimeField === 'activationTime' ? 'time' : 'date'}
              value={
                editDateTimeField === 'activationTime'
                  ? timeFromText(editFormData?.activationTime ?? '')
                  : dateFromText(getEditFieldText(editFormData, editDateTimeField))
              }
              onConfirm={picked => {
                if (editDateTimeField === 'activationTime') {
                  updateEditField('activationTime', toHms(picked));
                } else if (editDateTimeField) {
                  updateEditField(editDateTimeField, toYmd(picked));
                }
                setEditDateTimeField(null);
              }}
              onCancel={() => setEditDateTimeField(null)}
            />
            {editPickerConfig ? (
              <SearchPickerModal
                visible
                title={editPickerConfig.title}
                options={editPickerConfig.options}
                onClose={() => setEditPicker(null)}
                onSelect={option => {
                  if (editPicker === 'services') {
                    updateEditField('totalServices', String(option.id));
                  } else if (editPicker === 'occurrence') {
                    updateEditField('occurrenceId', option.id);
                  } else if (editPicker === 'reminder') {
                    updateEditField('reminderId', option.id);
                  }
                  setEditPicker(null);
                }}
              />
            ) : null}
          </View>
        </View>
      </Modal>

      {/* Java delete_amc_dialog.xml */}
      <ConfirmDeleteDialog
        visible={deleteVisible}
        message={t('rn_do_you_want_to_delete_this_amc_it_will_del')}
        onCancel={() => setDeleteVisible(false)}
        onConfirm={() => {
          setDeleteVisible(false);
          void confirmDeleteAmc();
        }}
      />

      <ConfirmDeleteDialog
        visible={deleteRefusal !== null}
        message={deleteRefusal ?? ''}
        cancelLabel={tr('Cancel')}
        confirmLabel={tr('Proceed').toUpperCase()}
        onCancel={() => setDeleteRefusal(null)}
        onConfirm={() => setDeleteRefusal(null)}
      />

      <AddTaskModal
        visible={isAddTaskModalOpen}
        onClose={() => setIsAddTaskModalOpen(false)}
        ownerId={ownerId || 0}
        initialValues={addTaskInitialValues}
      />
      {pdf.modals}
    </SafeAreaView>
  );
};

export default AMCDetailsScreen;