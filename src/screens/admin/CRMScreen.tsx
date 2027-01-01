import {stampPhotoOnIos} from '../../utils/photoStamp';
import HowToVideo from '../../components/HowToVideo';
import { numpadAccessoryId } from '../../components/NumpadDoneBar';
// src/screens/admin/CRMScreen.tsx

import {useConfirmDelete} from '../../components/ConfirmDeleteDialog';
import { launchCameraWithPermission } from '../../utils/cameraPermission';
import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {useFocusEffect, useNavigation} from '@react-navigation/native';
import {ms, sp} from '../../utils/responsive';
import {COLORS} from '../../theme/theme';
import {ensureSuccess} from '../../utils/apiResponse';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { getCustomerTagList, getCustomerList, getStateList, getCityList, deleteCustomerDetails } from '../../api/customerList/customerListService';
import SearchPickerModal, {type PickerOption} from '../../components/SearchPickerModal';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {HEADER_CONTENT_HEIGHT} from '../../components/AppHeader';
import ContactBookButton from '../../components/ContactBookButton';
import {useContactPicker} from '../../hooks/useContactPicker';
import {
  ActivityIndicator,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import Modal from '../../components/AppModal';
import {
  launchImageLibrary,
  type Asset,
} from 'react-native-image-picker';
import RNFS from 'react-native-fs';
import {getEnquiryList, addEnquiry, updateEnquiry} from '../../api/customerInquiry/customerInquiryService';
import AppDateTimePicker from '../../components/AppDateTimePicker';
import type {EnquiryListResultData} from '../../api/customerInquiry/customerInquiry.types';
import type {CustomerListResultData, StateDTOResultData, CityDTOResultData} from '../../api/customerList/customerList.types';
import {getAdvanceServiceList} from '../../api/services/servicesService';
import type {ServiceTypeListDTOResultData} from '../../api/services/services.types';
import {getTaskTagList} from '../../api/task/taskService';
import type {TagListResultData} from '../../api/task/task.types';
import {getEnquiryFormUrl, getEnquiryQrImageUrl} from '../../config/urls';
import {getCurrentCountryCode} from '../../state/session';

type AddEnquiryRequest = {
  CustomerDetailsid?: number;
  CustomerName: string;
  MobileNumber: string;
  PreferableDate: string;
  PreferableTime: string;
  Address: string;
  State: string;
  City: string;
  PinCode: string;
  LocDescription: string;
  LocName?: string;
  Longitude?: string;
  latitude?: string;
  ServicesId?: number;
  TaskTagId?: number;
  TaskTagName?: string;
  TechnicalProblem?: string;
  TechnicalNote?: string;
  OwnerId: number;
  InquaryState: number;
  ImageFileBase64Str?: string;
  ImageFileName?: string;
  ImageFileBase64Str1?: string;
  ImageFileName1?: string;
  ImageFileBase64Str2?: string;
  ImageFileName2?: string;
  UserId: number;
  CreatedBy: number;
  UpdatedBy: number;
  IsActive?: boolean;
};

type UpdateCustomerInquiryRequest = {
  Address: string;
  CreatedBy: number;
  CustomerDetailsid?: number;
  CustomerName: string;
  EnquiryId: number;
  ImageFileBase64Str?: string;
  ImageFileBase64Str1?: string;
  ImageFileBase64Str2?: string;
  ImageFileName?: string;
  ImageFileName1?: string;
  ImageFileName2?: string;
  InquaryState?: number;
  IsActive?: boolean;
  LocDescription?: string;
  LocName?: string;
  LocationId?: number;
  Longitude?: string;
  MobileNumber: string;
  OwnerId: number;
  PinCode?: string;
  PreferableDate: string;
  PreferableTime: string;
  ReferenceId?: number;
  ServicesId?: number;
  TaskId?: number;
  TaskTagId?: number;
  TaskTagName?: string;
  TaskTypeId?: number;
  TechnicalNote?: string;
  TechnicalProblem?: string;
  UpdatedBy: number;
  UserId: number;
};

type CustomerLookupItem = CustomerListResultData & Record<string, unknown>;
type EnquiryListItem = EnquiryListResultData;
type StateItem = StateDTOResultData;
type CityItem = CityDTOResultData;
type TaskTag = TagListResultData;
type AdvanceServiceItem = ServiceTypeListDTOResultData & {
  children?: AdvanceServiceItem[] | null;
  Children?: AdvanceServiceItem[] | null;
};

import AddTaskModal, {type AddTaskInitialValues, taskStyles} from './AddTaskModal';
import OutlinedInput from '../../components/OutlinedInput';
import {useCloseOnKeyboardHide, closeSoon} from '../../hooks/useSuggestionDismiss';
import PlaceSearchModal from '../../components/PlaceSearchModal';
import {EnquiryIcon, InvoiceIcon, WhatsappIcon} from '../../components/FabIcons';
import CustomerDetailsScreen from './CustomerDetailsScreen';
import DealersTab from './DealersTab';
import EditCustomerModal from './EditCustomerModal';
import { type ServiceNode, type TaskTagOption, THEME_PRIMARY, getTodayDateString, getTaskStartTimeString, buildPhotoFileName, getStringField, getNumberField, extractArray, getCode, getMessage, isSuccessOrNoData, normalizePhone, formatPhoneWithCountryCode, encryptUserId, type CustomerOption, CUSTOMER_NAME_KEYS, CUSTOMER_ID_KEYS, CUSTOMER_PHONE_KEYS, CUSTOMER_ADDRESS_KEYS, CUSTOMER_STATE_KEYS, CUSTOMER_CITY_KEYS, CUSTOMER_PINCODE_KEYS, CUSTOMER_LANDMARK_KEYS, normalizeCustomerOption, filterCustomerOptions, type StateOption, type CityOption, normalizeStateOption, normalizeCityOption, filterLookupOptions, getEnquiryId, getEnquiryDisplayNo, getEnquiryCustomerName, getEnquiryAddress, getEnquiryPhone, getEnquiryDate, getEnquiryType, getEnquiryTechnicalProblem, getEnquirySpecialInstruction, getEnquiryCustomerId, getEnquiryState, getEnquiryCity, getEnquiryPinCode, getEnquiryLandmark, getEnquiryTime, getEnquiryServiceTypeId, getEnquiryServiceTypeName, getEnquiryTaskTagId, getEnquiryTaskTagName, getEnquiryLocationId, getEnquiryLongitude, getEnquiryLocDescription, getEnquiryLocName, getEnquiryInquaryState, getEnquiryReferenceId, getEnquiryTaskId, getEnquiryTaskTypeId, getEnquiryTechnicalNote, getEnquiryImageSlotSources, fetchImageAsBase64, buildServiceTree, filterServiceTree, normalizeTaskTag, styles } from './crmShared';
import {formatTimeHHMMSS} from '../../utils/timeFormat';
import TabStrip from '../../components/TabStrip';
import { showFailureMsg, showSuccessMsg, showToast } from '../../utils/toast';

import {useTranslation} from 'react-i18next';
import { showImageSourceDialog } from '../../components/ImageSourceHost';
import { tr } from '../../i18n/tr';
import { withKeys } from '../../utils/listKeys';
import {phoneWithCountryDigits, splitPhone} from '../../utils/phone';
import {PhonePrefixOverlay, phonePrefixPadding} from '../../components/PhonePrefix';
import {sanitizePhoneInput} from '../../utils/phone';
// Enquiry form: same Java dialog sheet / header / outlined-field metrics as the Add Task form
// (dialog_enquiry_new), layered over the CRM-wide styles.
const eq = {...styles, ...taskStyles};

// dialog_enquiry_details: 30dp-corner sheet, 20dp padding (+10dp top), 20sp service-name title,
// 22dp primary-tinted WhatsApp / call icons, 16sp label (background_gray) / value (light_gray)
// rows 16dp apart, rounded_button "+ ADD TASK", transparent Cancel.
const enquiryDetailStyles = {
  sheet: {
    backgroundColor: '#FFFFFF',
    width: '100%' as const,
    maxWidth: ms(560),
    alignSelf: 'center' as const,
    maxHeight: '94%' as const,
    borderTopLeftRadius: ms(30),
    borderTopRightRadius: ms(30),
    overflow: 'hidden' as const,
  },
  content: {
    padding: ms(20),
    paddingTop: ms(30),
  },
  header: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    marginBottom: ms(30),
  },
  title: {
    flex: 0.7,
    color: '#000000',
    fontSize: sp(20),
    marginBottom: ms(3),
  },
  headerActions: {
    flex: 0.3,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'space-around' as const,
  },
  callIcon: {
    width: ms(22),
    height: ms(22),
    tintColor: COLORS.primary,
  },
  row: {
    flexDirection: 'row' as const,
    alignItems: 'flex-start' as const,
    marginBottom: ms(16),
  },
  label: {
    flex: 0.4,
    color: COLORS.ink,
    fontSize: sp(16),
  },
  value: {
    flex: 0.6,
    paddingLeft: ms(3),
    color: COLORS.lightGray,
    fontSize: sp(16),
    textAlign: 'right' as const,
  },
  addTaskButton: {
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    backgroundColor: COLORS.primary,
    borderRadius: ms(34),
    height: ms(48),
    marginTop: ms(20),
    marginBottom: ms(20),
    elevation: 4,
  },
  addTaskText: {
    color: '#FFFFFF',
    fontSize: sp(18),
    fontWeight: '500' as const,
  },
};

// customer_list_fragment / customerlist_custom_new.
const customerListStyles = {
  addCustButton: {
    width: ms(70),
    paddingHorizontal: 0,
    borderRadius: ms(10),
  },
  filterRow: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'space-between' as const,
    paddingTop: ms(10),
    paddingHorizontal: ms(16),
    height: ms(40),
    backgroundColor: '#FFFFFF',
  },
  tagSpinner: {
    flex: 0.5,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'space-between' as const,
  },
  tagSpinnerText: {
    flexShrink: 1,
    color: '#000000',
    fontSize: sp(14),
  },
  tagSpinnerChevron: {
    color: COLORS.primary,
    fontSize: sp(20),
    marginLeft: ms(6),
  },
  refreshButton: {
    flex: 0.5,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'flex-end' as const,
  },
  refreshText: {
    color: COLORS.primary,
    fontSize: sp(13),
    fontWeight: '700' as const,
    marginRight: ms(5),
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: ms(10),
    margin: ms(8),
    paddingLeft: ms(20),
    paddingRight: ms(12),
    paddingTop: ms(10),
    paddingBottom: ms(12),
    elevation: 2,
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 3,
    shadowOffset: {width: 0, height: 1},
  },
  name: {
    color: COLORS.ink,
    fontSize: sp(15),
    fontWeight: '700' as const,
  },
  addressRow: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    marginTop: ms(16),
  },
  address: {
    flex: 1,
    color: COLORS.lightGray,
    fontSize: sp(12),
  },
  iconButton: {
    width: ms(44),
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  phoneIcon: {
    width: ms(20),
    height: ms(20),
    tintColor: '#000000',
  },
};

// "How to add enquiry ?" walkthrough (create and assign a customer's enquiry).
const ENQUIRY_VIDEO_ID = 'MwqZZtGqgfQ';

// "How to share enquiry URL ?" walkthrough (Java YouTubeGetLinkActivity).
const SHARE_LINK_VIDEO_ID = 'p3lM29vOg0E';

const enquiryStyles = {
  shareHowTo: {
    alignSelf: 'stretch' as const,
  },
  // Java image slots: 20dp-corner outlined boxes with a gray camera glyph.
  photoRow: {
    flexDirection: 'row' as const,
    gap: ms(8),
    marginBottom: ms(20),
  },
  photoBox: {
    flex: 1,
    height: ms(87),
    borderWidth: ms(1),
    borderColor: '#BDBDBD',
    borderRadius: ms(20),
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    overflow: 'hidden' as const,
  },
  addButton: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    backgroundColor: COLORS.primary,
    borderRadius: ms(34),
    height: ms(48),
    marginTop: ms(10),
    marginBottom: ms(20),
    elevation: 4,
  },
};

type CRMScreenProps = {
  ownerId: number;
  openAddEnquiryTrigger?: number;
  /** Show only the Add Enquiry form (no CRM lists), e.g. from a service's detail page. */
  addEnquiryOnly?: boolean;
  onAddEnquiryClose?: () => void;
};

type CRMTabKey = 'enquiries' | 'customers' | 'dealers';

type PhotoSlot = {
  uri: string;
  base64: string;
  fileName: string;
  isExistingRemote?: boolean;
} | null;

const getLookupLabel = (option: {name: string}) => option.name;

// Drop-down under the State / City field: spinner while loading, else the matching options.
const LookupSuggestionBox = ({show, text, loading, options, onSelect}: {
  show: boolean;
  text: string;
  loading: boolean;
  options: {id: number; name: string}[];
  onSelect: (option: any) => void;
}) => {
  if (!show || text.trim().length < 2 || (!loading && options.length === 0)) return null;
  return (
    <View style={eq.suggestionBox}>
      {loading ? (
        <ActivityIndicator color={THEME_PRIMARY} size="small" style={eq.suggestionLoader} />
      ) : (
        <ScrollView style={eq.suggestionScroll} nestedScrollEnabled keyboardShouldPersistTaps="handled">
          {options.map(option => (
            <TouchableOpacity key={option.id} style={eq.suggestionItem} onPress={() => onSelect(option)}>
              <Text numberOfLines={1} style={eq.suggestionItemText}>
                {getLookupLabel(option)}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}
    </View>
  );
};

// Existing-customer suggestions under the customer-name field (a spinner can sit above the list).
const CustomerSuggestionBox = ({show, loading, options, onSelect}: {
  show: boolean;
  loading: boolean;
  options: {id: number; name: string; phone?: string}[];
  onSelect: (option: any) => void;
}) => {
  if (!show || options.length === 0) return null;
  return (
    <View style={eq.suggestionBox}>
      {loading ? (
        <ActivityIndicator color={THEME_PRIMARY} size="small" style={eq.suggestionLoader} />
      ) : null}
      <ScrollView style={eq.suggestionScroll} nestedScrollEnabled keyboardShouldPersistTaps="handled">
        {options.map(option => (
          <TouchableOpacity key={option.id} style={eq.suggestionItem} onPress={() => onSelect(option)}>
            <Text style={eq.suggestionItemText}>{option.name}</Text>
            {option.phone ? <Text style={eq.suggestionItemSubText}>{option.phone}</Text> : null}
          </TouchableOpacity>
        ))}
      </ScrollView>
    </View>
  );
};

// Service-type / task-type picker button: shows the chosen label, else the placeholder.
const DropdownPill = ({label, placeholder, onPress}: {
  label?: string;
  placeholder: string;
  onPress: () => void;
}) => (
  <TouchableOpacity style={eq.dropdownPill} onPress={onPress}>
    <Text
      style={label ? eq.dropdownPillTextValue : eq.dropdownPillTextPlaceholder}
      numberOfLines={1}
    >
      {label || placeholder}
    </Text>
    <Ionicons name="chevron-down" style={eq.dropdownChevron} />
  </TouchableOpacity>
);

// Add / Update button content: spinner while submitting, else icon + label.
const SubmitEnquiryContent = ({submitting, label}: {submitting: boolean; label: string}) => {
  if (submitting) return <ActivityIndicator color="#FFFFFF" />;
  return (
    <>
      <View style={eq.addButtonIconWrap}>
        <EnquiryIcon size={ms(30)} color="#FFFFFF" />
      </View>
      <Text style={eq.darkAddButtonText}>{label}</Text>
    </>
  );
};

type EditingEnquiryExtra = {
  locationId: number;
  longitude: string;
  locDescription: string;
  locName: string;
  inquaryState: number;
  referenceId: number;
  taskId: number;
  taskTypeId: number;
  technicalNote: string;
};

// Everything the Add / Edit Enquiry form holds, passed to the payload builders below.
type EnquiryFormValues = {
  ownerId: number;
  customerId: number;
  customerName: string;
  phone: string;
  address: string;
  state: string;
  city: string;
  pinCode: string;
  landmark: string;
  enquiryDate: string;
  enquiryTime: string;
  technicalProblem: string;
  specialInstructions: string;
  photos: PhotoSlot[];
  placeCoords: {latitude: string; longitude: string} | null;
  selectedService: ServiceNode | null;
  selectedTaskTag: TaskTagOption | null;
};

const errorMessageOr = (error: unknown, fallback: string): string =>
  error instanceof Error ? error.message : fallback;

// Translation key of the first invalid / missing field, or null when the form can be submitted.
const findEnquiryFormError = (f: Pick<EnquiryFormValues, 'phone' | 'address' | 'state' | 'city' | 'pinCode' | 'landmark'>): string | null => {
  if (!f.phone.trim()) return 'please_enter_phone_number';
  if (!f.address.trim()) return 'please_enter_cust_address';
  if (!f.state.trim()) return 'please_select_state';
  if (!f.city.trim()) return 'please_select_city';
  if (!f.pinCode.trim()) return 'please_enter_pincode';
  if (!/^\d{6}$/.test(f.pinCode.trim())) return 'rn_please_enter_a_valid_6_digit_pin_code';
  if (!f.landmark.trim()) return 'please_enter_landmark';
  return null;
};

// On edit, an untouched remote photo is sent as undefined so the server keeps it.
const buildImageFields = (
  photo: PhotoSlot,
  suffix: '' | '1' | '2',
): Record<string, string | undefined> => {
  const base64Key = `ImageFileBase64Str${suffix}`;
  const nameKey = `ImageFileName${suffix}`;
  if (!photo) {
    return {[base64Key]: '', [nameKey]: ''};
  }
  if (photo.isExistingRemote && !photo.base64) {
    return {[base64Key]: undefined, [nameKey]: undefined};
  }
  return {[base64Key]: photo.base64 || '', [nameKey]: photo.fileName || ''};
};

// New-enquiry photos: always strings, empty when the slot is unused.
const buildNewPhotoFields = (photos: PhotoSlot[]) => ({
  ImageFileBase64Str: photos[0]?.base64 || '',
  ImageFileName: photos[0]?.fileName || '',
  ImageFileBase64Str1: photos[1]?.base64 || '',
  ImageFileName1: photos[1]?.fileName || '',
  ImageFileBase64Str2: photos[2]?.base64 || '',
  ImageFileName2: photos[2]?.fileName || '',
});

// Location / task fields an edit re-sends unchanged from the loaded enquiry.
const buildCarriedOverFields = (extra: EditingEnquiryExtra | null) => ({
  InquaryState: extra?.inquaryState || 1,
  LocDescription: extra?.locDescription || 'NA',
  LocName: extra?.locName || '',
  LocationId: extra?.locationId || 0,
  ReferenceId: extra?.referenceId || 0,
  TaskId: extra?.taskId || 0,
  TaskTypeId: extra?.taskTypeId || 0,
  TechnicalNote: extra?.technicalNote || '',
});

const buildEnquiryUpdatePayload = (
  f: EnquiryFormValues,
  enquiryId: number,
  extra: EditingEnquiryExtra | null,
): UpdateCustomerInquiryRequest => ({
  Address: f.address.trim(),
  CreatedBy: f.ownerId,
  CustomerDetailsid: f.customerId || 0,
  CustomerName: f.customerName.trim(),
  EnquiryId: enquiryId,
  ...buildImageFields(f.photos[0], ''),
  ...buildImageFields(f.photos[1], '1'),
  ...buildImageFields(f.photos[2], '2'),
  ...buildCarriedOverFields(extra),
  // What the user edited wins over the value carried over from the loaded enquiry.
  LocDescription: f.landmark.trim() || extra?.locDescription || 'NA',
  TechnicalNote: f.specialInstructions.trim(),
  IsActive: true,
  Longitude: f.placeCoords?.longitude || extra?.longitude || '',
  MobileNumber: f.phone.trim(),
  OwnerId: f.ownerId,
  PinCode: f.pinCode.trim(),
  PreferableDate: f.enquiryDate,
  PreferableTime: f.enquiryTime,
  ServicesId: f.selectedService?.id || 0,
  TaskTagId: f.selectedTaskTag?.id || 0,
  TaskTagName: f.selectedTaskTag?.label || '',
  TechnicalProblem: f.technicalProblem.trim(),
  UpdatedBy: f.ownerId,
  UserId: f.ownerId,
});

const buildEnquiryAddPayload = (f: EnquiryFormValues): AddEnquiryRequest => ({
  CustomerDetailsid: f.customerId || 0,
  CustomerName: f.customerName.trim(),
  MobileNumber: f.phone.trim(),
  PreferableDate: f.enquiryDate,
  PreferableTime: f.enquiryTime,
  Address: f.address.trim(),
  State: f.state.trim(),
  City: f.city.trim(),
  PinCode: f.pinCode.trim(),
  LocDescription: f.landmark.trim(),
  LocName: '',
  Longitude: f.placeCoords?.longitude || '',
  latitude: f.placeCoords?.latitude || '',
  ServicesId: f.selectedService?.id || 0,
  TaskTagId: f.selectedTaskTag?.id || 0,
  TaskTagName: f.selectedTaskTag?.label || '',
  TechnicalProblem: f.technicalProblem.trim(),
  TechnicalNote: f.specialInstructions.trim(),
  OwnerId: f.ownerId,
  InquaryState: 1,
  ...buildNewPhotoFields(f.photos),
  UserId: f.ownerId,
  CreatedBy: f.ownerId,
  UpdatedBy: f.ownerId,
  IsActive: true,
});

// The update endpoint reports rejections as a non-200 code in a normal response body.
const assertEnquiryUpdateAccepted = (response: unknown) => {
  const record =
    response && typeof response === 'object'
      ? (response as {code?: string; Code?: string; message?: string; Message?: string})
      : {};
  const code = getCode(record);
  if (code && code !== '200') {
    throw new Error(getMessage(record) || 'Server rejected the update. Please try again.');
  }
};

const CRMScreen = ({
  ownerId,
  openAddEnquiryTrigger,
  addEnquiryOnly = false,
  onAddEnquiryClose,
}: CRMScreenProps) => {
  const {t} = useTranslation();
  const {askDelete, deleteDialog} = useConfirmDelete();
  const insets = useSafeAreaInsets();
  const [activeTab, setActiveTab] = useState<CRMTabKey>('enquiries');

  const [enquiries, setEnquiries] = useState<EnquiryListItem[]>([]);
  const [isLoadingEnquiries, setIsLoadingEnquiries] = useState(false);
  const [isRefreshingEnquiries, setIsRefreshingEnquiries] = useState(false);
  const [enquiryError, setEnquiryError] = useState('');

  const [selectedEnquiry, setSelectedEnquiry] = useState<EnquiryListItem | null>(
    null,
  );
  const [isEnquiryDetailModalOpen, setIsEnquiryDetailModalOpen] =
    useState(false);

  const [isShareEnquiryModalOpen, setIsShareEnquiryModalOpen] =
    useState(false);
  const [isDownloadingQrCode, setIsDownloadingQrCode] = useState(false);
  const [qrPreviewPath, setQrPreviewPath] = useState<string | null>(null);

  const [customers, setCustomers] = useState<CustomerLookupItem[]>([]);
  const [isLoadingCustomers, setIsLoadingCustomers] = useState(false);
  const [isRefreshingCustomers, setIsRefreshingCustomers] = useState(false);
  const [customerError, setCustomerError] = useState('');
  const [selectedCustomer, setSelectedCustomer] =
    useState<CustomerLookupItem | null>(null);
  const [customerBeingEdited, setCustomerBeingEdited] =
    useState<CustomerLookupItem | null>(null);
  const [isEditCustomerModalOpen, setIsEditCustomerModalOpen] = useState(false);
  const [isAddCustomerModalOpen, setIsAddCustomerModalOpen] = useState(false);
  // Customer tag filter (Java's CustomerListFragment: spin_cust_tag -> getCustomerList(userID, custTagId)).
  const [customerTagFilter, setCustomerTagFilter] = useState<PickerOption | null>(null);
  const [customerTagOptions, setCustomerTagOptions] = useState<PickerOption[]>([]);
  const [isCustomerTagPickerOpen, setIsCustomerTagPickerOpen] = useState(false);
  const [isLoadingCustomerTags, setIsLoadingCustomerTags] = useState(false);

  const [searchText, setSearchText] = useState('');
  const [enquirySearchOpen, setEnquirySearchOpen] = useState(false);

  const [isAddEnquiryModalOpen, setIsAddEnquiryModalOpen] = useState(addEnquiryOnly);
  const enquirySubmitLock = useRef(false);
  const [isSubmittingEnquiry, setIsSubmittingEnquiry] = useState(false);
  const [editingEnquiryId, setEditingEnquiryId] = useState(0);
  const [editingEnquiryExtra, setEditingEnquiryExtra] = useState<EditingEnquiryExtra | null>(null);

  const [enquiryLocalOverrides, setEnquiryLocalOverrides] = useState<
    Record<
      number,
      {
        landmark: string;
        taskTagId: number;
        taskTagName: string;
        specialInstructions: string;
        photos: PhotoSlot[];
      }
    >
  >({});

  const [customerId, setCustomerId] = useState(0);
  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [enquiryDate, setEnquiryDate] = useState(getTodayDateString);
  const [enquiryTime, setEnquiryTime] = useState(getTaskStartTimeString);
  // Which enquiry date / time field the shared picker is editing.
  const [enquiryPicker, setEnquiryPicker] = useState<'date' | 'time' | null>(null);
  // Picker values from the stored strings (yyyy-mm-dd / HH:mm:ss), today or now when empty.
  const enquiryDateValue = (() => {
    const d = new Date(`${enquiryDate.trim()}T00:00:00`);
    return Number.isNaN(d.getTime()) ? new Date() : d;
  })();
  const enquiryTimeValue = (() => {
    const d = new Date();
    const match = /^(\d{1,2}):(\d{2})/.exec(enquiryTime.trim());
    if (match) d.setHours(Number(match[1]), Number(match[2]), 0, 0);
    return d;
  })();
  const [address, setAddress] = useState('');
  const [isPlaceSearchOpen, setIsPlaceSearchOpen] = useState(false);
  const [placeCoords, setPlaceCoords] = useState<{latitude: string; longitude: string} | null>(null);
  const [state, setStateValue] = useState('');
  const [city, setCity] = useState('');
  const [pinCode, setPinCode] = useState('');
  const [landmark, setLandmark] = useState('');
  const [technicalProblem, setTechnicalProblem] = useState('');
  const [specialInstructions, setSpecialInstructions] = useState('');
  const [photos, setPhotos] = useState<PhotoSlot[]>([null, null, null]);

  const [allCustomerOptions, setAllCustomerOptions] = useState<
    CustomerOption[]
  >([]);
  const [customerSuggestions, setCustomerSuggestions] = useState<
    CustomerOption[]
  >([]);
  const [isCustomerLoading, setIsCustomerLoading] = useState(false);
  const [showCustomerSuggestions, setShowCustomerSuggestions] =
    useState(false);
  const [showNumberSuggestions, setShowNumberSuggestions] = useState(false);
  // Where the customer was picked from. Once picked, neither dropdown opens again until the
  // user edits the name or the number.
  const [customerPickedFrom, setCustomerPickedFrom] = useState<'name' | 'number' | null>(null);

  const [stateId, setStateId] = useState(0);
  const [, setCityId] = useState(0);
  const [allStateOptions, setAllStateOptions] = useState<StateOption[]>([]);
  const [stateSuggestions, setStateSuggestions] = useState<StateOption[]>([]);
  const [isStateLoading, setIsStateLoading] = useState(false);
  const [showStateSuggestions, setShowStateSuggestions] = useState(false);

  const [allCityOptions, setAllCityOptions] = useState<CityOption[]>([]);
  const [citySuggestions, setCitySuggestions] = useState<CityOption[]>([]);
  const [isCityLoading, setIsCityLoading] = useState(false);
  const [showCitySuggestions, setShowCitySuggestions] = useState(false);

  const [serviceTree, setServiceTree] = useState<ServiceNode[]>([]);
  const [isServiceTypeModalOpen, setIsServiceTypeModalOpen] = useState(false);
  const [isServiceTypeLoading, setIsServiceTypeLoading] = useState(false);
  const [serviceTypeError, setServiceTypeError] = useState('');
  const [serviceTypeSearch, setServiceTypeSearch] = useState('');
  const [selectedService, setSelectedService] = useState<ServiceNode | null>(
    null,
  );

  const [taskTags, setTaskTags] = useState<TaskTagOption[]>([]);
  const [isTaskTagModalOpen, setIsTaskTagModalOpen] = useState(false);
  const [isTaskTagLoading, setIsTaskTagLoading] = useState(false);
  const [selectedTaskTag, setSelectedTaskTag] = useState<TaskTagOption | null>(
    null,
  );

  const [isAddTaskModalOpen, setIsAddTaskModalOpen] = useState(false);
  const [addTaskInitialValues, setAddTaskInitialValues] =
    useState<AddTaskInitialValues | null>(null);

  const {openContacts, contactPickerModal} = useContactPicker(contact => {
    setPhone(splitPhone(contact.phone).number);
    if (!customerName.trim()) {
      setCustomerName(contact.name);
    }
    setShowNumberSuggestions(false);
  });

  const fetchEnquiries = useCallback(
    async (refreshing = false) => {
      if (refreshing) {
        setIsRefreshingEnquiries(true);
      } else {
        setIsLoadingEnquiries(true);
      }
      setEnquiryError('');

      try {
        const response = await getEnquiryList({UserId: ownerId});
        if (!isSuccessOrNoData(response)) {
          throw new Error(getMessage(response) || 'Unable to load enquiries.');
        }
        setEnquiries(extractArray<EnquiryListItem>(response));
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : 'Unable to load enquiries right now.';
        setEnquiryError(message);
        setEnquiries([]);
      } finally {
        setIsLoadingEnquiries(false);
        setIsRefreshingEnquiries(false);
      }
    },
    [ownerId],
  );

  const openCustomerTagPicker = () => {
    setIsCustomerTagPickerOpen(true);
    if (customerTagOptions.length > 0 || isLoadingCustomerTags) {
      return;
    }
    setIsLoadingCustomerTags(true);
    getCustomerTagList({UserId: ownerId})
      .then(response => {
        const rows = extractArray<Record<string, unknown>>(response);
        setCustomerTagOptions(
          rows
            .map(row => ({
              id: getNumberField(row, ['customerTagId', 'CustomerTagId']),
              label: getStringField(row, ['customerTagName', 'CustomerTagName']),
            }))
            .filter(option => option.label),
        );
      })
      .catch(() => setCustomerTagOptions([]))
      .finally(() => setIsLoadingCustomerTags(false));
  };

  const fetchCustomers = useCallback(
    async (refreshing = false) => {
      if (refreshing) {
        setIsRefreshingCustomers(true);
      } else {
        setIsLoadingCustomers(true);
      }
      setCustomerError('');

      try {
        const response =
          await getCustomerList({
            UserId: ownerId,
            CustomerTagId: customerTagFilter?.id ?? 0,
          });
        if (!isSuccessOrNoData(response)) {
          throw new Error(getMessage(response) || 'Unable to load customers.');
        }
        const list = extractArray<CustomerLookupItem>(response);
        setCustomers(list);
        setAllCustomerOptions(
          list
            .map((item, index) => normalizeCustomerOption(item, index))
            .filter((option): option is CustomerOption => Boolean(option)),
        );
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : 'Unable to load customers right now.';
        setCustomerError(message);
        setCustomers([]);
      } finally {
        setIsLoadingCustomers(false);
        setIsRefreshingCustomers(false);
      }
    },
    [ownerId, customerTagFilter],
  );

  // Same refresh logic as the technician tabs: reload whenever the CRM tab gains focus (and
  // when the customer tag filter changes while it is focused).
  useFocusEffect(
    useCallback(() => {
      if (addEnquiryOnly) return;
      void fetchEnquiries();
      void fetchCustomers();
    }, [addEnquiryOnly, fetchEnquiries, fetchCustomers]),
  );

  // Re-tapping the CRM tab while already on it refreshes both lists and clears the tag filter.
  const crmNavigation = useNavigation();
  const refreshOnTabPressRef = useRef(() => {});
  refreshOnTabPressRef.current = () => {
    void fetchEnquiries(true);
    if (customerTagFilter) {
      // Changing the filter re-runs the focus effect above, which reloads the customers.
      setCustomerTagFilter(null);
    } else {
      void fetchCustomers(true);
    }
  };
  useEffect(() => {
    const unsubscribe = (crmNavigation as any).addListener('tabPress', () => {
      if (crmNavigation.isFocused()) {
        refreshOnTabPressRef.current();
      }
    });
    return unsubscribe;
  }, [crmNavigation]);

  const loadCustomerSuggestions = useCallback(
    async (query: string) => {
      const trimmedQuery = query.trim();
      if (trimmedQuery.length < 2) {
        setCustomerSuggestions([]);
        return;
      }

      if (allCustomerOptions.length > 0) {
        setCustomerSuggestions(
          filterCustomerOptions(allCustomerOptions, trimmedQuery),
        );
        return;
      }

      if (isCustomerLoading) {
        return;
      }

      setIsCustomerLoading(true);
      try {
        const response =
          await getCustomerList({
            UserId: ownerId,
            CustomerTagId: 0,
          });
        const normalized = extractArray<CustomerLookupItem>(response)
          .map((item, index) => normalizeCustomerOption(item, index))
          .filter((option): option is CustomerOption => Boolean(option));
        setAllCustomerOptions(normalized);
        setCustomerSuggestions(filterCustomerOptions(normalized, trimmedQuery));
      } catch {
        setCustomerSuggestions([]);
      } finally {
        setIsCustomerLoading(false);
      }
    },
    [allCustomerOptions, isCustomerLoading, ownerId],
  );

  useEffect(() => {
    const query = customerName.trim();
    if (!showCustomerSuggestions || query.length < 2) {
      setCustomerSuggestions([]);
      return;
    }

    if (allCustomerOptions.length > 0) {
      setCustomerSuggestions(filterCustomerOptions(allCustomerOptions, query));
      return;
    }

    const timeoutId = setTimeout(() => {
      void loadCustomerSuggestions(query);
    }, 300);

    return () => clearTimeout(timeoutId);
  }, [allCustomerOptions, customerName, loadCustomerSuggestions, showCustomerSuggestions]);

  const loadStateSuggestions = useCallback(
    async (query: string) => {
      if (allStateOptions.length > 0) {
        setStateSuggestions(filterLookupOptions(allStateOptions, query));
        setIsStateLoading(false);
        return;
      }

      if (isStateLoading) {
        return;
      }

      setIsStateLoading(true);
      try {
        const response = await getStateList();
        const normalized = extractArray<StateItem>(response)
          .map(normalizeStateOption)
          .filter(option => option.id > 0 && option.name);
        setAllStateOptions(normalized);
        setStateSuggestions(filterLookupOptions(normalized, query));
      } catch {
        setStateSuggestions([]);
      } finally {
        setIsStateLoading(false);
      }
    },
    [allStateOptions, isStateLoading],
  );

  const preloadStates = useCallback(() => {
    if (allStateOptions.length > 0 || isStateLoading) {
      return;
    }
    void loadStateSuggestions(state);
  }, [allStateOptions.length, isStateLoading, loadStateSuggestions, state]);

  useEffect(() => {
    const query = state.trim();
    if (!showStateSuggestions || query.length < 2) {
      setStateSuggestions([]);
      return;
    }

    if (allStateOptions.length > 0) {
      setStateSuggestions(filterLookupOptions(allStateOptions, query));
      return;
    }

    const timeoutId = setTimeout(() => {
      void loadStateSuggestions(query);
    }, 300);

    return () => clearTimeout(timeoutId);
  }, [allStateOptions, loadStateSuggestions, showStateSuggestions, state]);

  const loadCitySuggestions = useCallback(
    async (query: string, forStateId: number) => {
      if (!forStateId) {
        setCitySuggestions([]);
        return;
      }

      if (allCityOptions.length > 0) {
        setCitySuggestions(filterLookupOptions(allCityOptions, query));
        setIsCityLoading(false);
        return;
      }

      if (isCityLoading) {
        return;
      }

      setIsCityLoading(true);
      try {
        const response = await getCityList({
          UserId: ownerId,
          StateId: forStateId,
        });
        const normalized = extractArray<CityItem>(response)
          .map(normalizeCityOption)
          .filter(option => option.id > 0 && option.name);
        setAllCityOptions(normalized);
        setCitySuggestions(filterLookupOptions(normalized, query));
      } catch {
        setCitySuggestions([]);
      } finally {
        setIsCityLoading(false);
      }
    },
    [allCityOptions, isCityLoading, ownerId],
  );

  const preloadCities = useCallback(() => {
    if (!stateId) {
      return;
    }
    if (allCityOptions.length > 0 || isCityLoading) {
      return;
    }
    void loadCitySuggestions(city, stateId);
  }, [allCityOptions.length, city, isCityLoading, loadCitySuggestions, stateId]);

  useEffect(() => {
    const query = city.trim();
    if (!showCitySuggestions || !stateId || query.length < 2) {
      setCitySuggestions([]);
      return;
    }

    if (allCityOptions.length > 0) {
      setCitySuggestions(filterLookupOptions(allCityOptions, query));
      return;
    }

    const timeoutId = setTimeout(() => {
      void loadCitySuggestions(query, stateId);
    }, 300);

    return () => clearTimeout(timeoutId);
  }, [allCityOptions, city, loadCitySuggestions, showCitySuggestions, stateId]);

  const handleStateSelect = (option: StateOption) => {
    setStateId(option.id);
    setStateValue(option.name);
    setStateSuggestions([]);
    setShowStateSuggestions(false);

    setCity('');
    setCityId(0);
    setAllCityOptions([]);
    setCitySuggestions([]);
  };

  const handleCitySelect = (option: CityOption) => {
    setCityId(option.id);
    setCity(option.name);
    setCitySuggestions([]);
    setShowCitySuggestions(false);
  };

  // Back / tapping elsewhere hides the keyboard: close every auto-complete list with it.
  useCloseOnKeyboardHide(() => {
    setShowStateSuggestions(false);
    setShowCitySuggestions(false);
    setShowCustomerSuggestions(false);
    setShowNumberSuggestions(false);
  });

  // Typing a phone number suggests saved customers whose number contains the digits typed.
  const numberSuggestions = useMemo(() => {
    const digits = phone.replace(/\D/g, '');
    if (!showNumberSuggestions || customerPickedFrom !== null || digits.length < 3) {
      return [];
    }
    return allCustomerOptions
      .filter(option => option.phone.replace(/\D/g, '').includes(digits))
      .slice(0, 20);
  }, [allCustomerOptions, phone, showNumberSuggestions, customerPickedFrom]);

  const handleCustomerSelect = (customer: CustomerOption, source: 'name' | 'number') => {
    setCustomerPickedFrom(source);
    setShowNumberSuggestions(false);
    setCustomerId(customer.id);
    setCustomerName(customer.name);
    setPhone(splitPhone(customer.phone).number);
    setEnquiryDate(getTodayDateString());
    setEnquiryTime(getTaskStartTimeString());
    if (customer.address) {
      setAddress(customer.address);
    }
    setStateId(0);
    if (customer.state) {
      setStateValue(customer.state);
    }
    setCityId(0);
    setAllCityOptions([]);
    setCitySuggestions([]);
    if (customer.city) {
      setCity(customer.city);
    }
    if (customer.pinCode) {
      setPinCode(customer.pinCode);
    }
    if (customer.landmark) {
      setLandmark(customer.landmark);
    }
    setCustomerSuggestions([]);
    setShowCustomerSuggestions(false);
  };


  const loadServiceTypes = useCallback(() => {
    if (serviceTree.length > 0 || isServiceTypeLoading) {
      return;
    }
    setIsServiceTypeLoading(true);
    setServiceTypeError('');
    // Java: Services/GetAdvanceServiceListByUserId -- category > subcategory > service tree.
    getAdvanceServiceList({
      UserId: ownerId,
      SearchParam: '',
    })
      .then(response => {
        const items = extractArray<AdvanceServiceItem>(response);
        const tree = buildServiceTree(items);
        setServiceTree(tree);
        if (tree.length === 0) {
          try {
            console.warn(
              '[CRM Service Type] No service types resolved from response.',
              JSON.stringify(response),
            );
          } catch (e) {
            // ignore logging failures
          }
        }
      })
      .catch(error => {
        setServiceTree([]);
        const message =
          error instanceof Error
            ? error.message
            : 'Unable to load service types right now.';
        setServiceTypeError(message);
        try {
          console.warn('[CRM Service Type] Failed to load:', message);
        } catch (e) {
          // ignore logging failures
        }
      })
      .finally(() => setIsServiceTypeLoading(false));
  }, [isServiceTypeLoading, ownerId, serviceTree.length]);

  const loadTaskTags = useCallback(() => {
    if (taskTags.length > 0 || isTaskTagLoading) {
      return;
    }
    setIsTaskTagLoading(true);
    getTaskTagList({UserId: ownerId})
      .then(response => {
        const items = extractArray<TaskTag>(response);
        setTaskTags(
          items
            .map(normalizeTaskTag)
            .filter(option => option.label && option.label !== 'Task'),
        );
      })
      .catch(() => setTaskTags([]))
      .finally(() => setIsTaskTagLoading(false));
  }, [isTaskTagLoading, ownerId, taskTags.length]);

  const applyPickedPhoto = (slotIndex: number, asset: Asset) => {
    if (!asset.base64 || !asset.uri) {
      showToast(t('rn_unable_to_read_the_selected_photo_please_t'));
      return;
    }

    setPhotos(previous => {
      const next = [...previous];
      next[slotIndex] = {
        uri: asset.uri as string,
        base64: asset.base64 as string,
        fileName: asset.fileName || buildPhotoFileName(slotIndex),
        isExistingRemote: false,
      };
      return next;
    });
  };

  const capturePhotoFromCamera = async (slotIndex: number) => {
    const result = await launchCameraWithPermission({
      mediaType: 'photo',
      includeBase64: true,
      quality: 0.6,
      saveToPhotos: true,
    });
    if (result.didCancel) {
      return;
    }
    if (result.errorCode) {
      showToast(result.errorMessage || 'Unable to open camera.');
      return;
    }
    const asset = result.assets?.[0];
    if (asset) {
      applyPickedPhoto(slotIndex, await stampPhotoOnIos(asset, 'camera'));
    }
  };

  const pickPhotoFromGallery = async (slotIndex: number) => {
    const result = await launchImageLibrary({
      mediaType: 'photo',
      includeBase64: true,
      quality: 0.6,
      selectionLimit: 1,
    });
    if (result.didCancel) {
      return;
    }
    if (result.errorCode) {
      showToast(result.errorMessage || 'Unable to open gallery.');
      return;
    }
    const asset = result.assets?.[0];
    if (asset) {
      applyPickedPhoto(slotIndex, await stampPhotoOnIos(asset, 'gallery'));
    }
  };

  const handlePhotoBoxPress = (slotIndex: number) => {
    showImageSourceDialog(() => capturePhotoFromCamera(slotIndex), () => pickPhotoFromGallery(slotIndex));
  };

  const removePhoto = (slotIndex: number) => {
    setPhotos(previous => {
      const next = [...previous];
      next[slotIndex] = null;
      return next;
    });
  };

  const resetEnquiryForm = () => {
    setEditingEnquiryId(0);
    setEditingEnquiryExtra(null);
    setCustomerId(0);
    setCustomerName('');
    setPhone('');
    setEnquiryDate(getTodayDateString());
    setEnquiryTime(getTaskStartTimeString());
    setAddress('');
    setPlaceCoords(null);
    setStateValue('');
    setStateId(0);
    setCity('');
    setCityId(0);
    setAllCityOptions([]);
    setCitySuggestions([]);
    setStateSuggestions([]);
    setShowStateSuggestions(false);
    setShowCitySuggestions(false);
    setPinCode('');
    setLandmark('');
    setTechnicalProblem('');
    setSpecialInstructions('');
    setPhotos([null, null, null]);
    setSelectedService(null);
    setSelectedTaskTag(null);
    setServiceTypeSearch('');
    setCustomerSuggestions([]);
    setShowCustomerSuggestions(false);
    setCustomerPickedFrom(null);
  };

  const openAddEnquiryModal = () => {
    setIsAddEnquiryModalOpen(true);
  };

  useEffect(() => {
    if (openAddEnquiryTrigger) {
      setActiveTab('enquiries');
      openAddEnquiryModal();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openAddEnquiryTrigger]);

  const openEditEnquiryModal = (item: EnquiryListItem) => {
    resetEnquiryForm();

    const enquiryId = getEnquiryId(item);
    const override = enquiryLocalOverrides[enquiryId];

    setEditingEnquiryId(enquiryId);
    setCustomerId(getEnquiryCustomerId(item));
    setCustomerPickedFrom(getEnquiryCustomerId(item) > 0 ? 'name' : null);
    setCustomerName(getEnquiryCustomerName(item));
    setPhone(splitPhone(getEnquiryPhone(item)).number);
    setEnquiryDate(getEnquiryDate(item) || getTodayDateString());
    setEnquiryTime(formatTimeHHMMSS(getEnquiryTime(item)) || getTaskStartTimeString());
    setAddress(getEnquiryAddress(item));
    setPlaceCoords(null);
    setStateValue(getEnquiryState(item));
    setCity(getEnquiryCity(item));
    setPinCode(getEnquiryPinCode(item));
    setLandmark(getEnquiryLandmark(item) || override?.landmark || '');
    setTechnicalProblem(getEnquiryTechnicalProblem(item));
    setSpecialInstructions(
      getEnquirySpecialInstruction(item) || override?.specialInstructions || '',
    );

    const serviceTypeId = getEnquiryServiceTypeId(item);
    const serviceTypeName = getEnquiryServiceTypeName(item);
    setSelectedService(
      serviceTypeId || serviceTypeName
        ? {
            id: serviceTypeId,
            key: `selected-${serviceTypeId}`,
            label: serviceTypeName,
            children: [],
          }
        : null,
    );

    const taskTagId = getEnquiryTaskTagId(item) || override?.taskTagId || 0;
    const taskTagName =
      getEnquiryTaskTagName(item) || override?.taskTagName || '';
    setSelectedTaskTag(
      taskTagId || taskTagName
        ? {id: taskTagId, label: taskTagName}
        : null,
    );

    setEditingEnquiryExtra({
      locationId: getEnquiryLocationId(item),
      longitude: getEnquiryLongitude(item),
      locDescription: getEnquiryLocDescription(item),
      locName: getEnquiryLocName(item),
      inquaryState: getEnquiryInquaryState(item),
      referenceId: getEnquiryReferenceId(item),
      taskId: getEnquiryTaskId(item),
      taskTypeId: getEnquiryTaskTypeId(item),
      technicalNote: getEnquiryTechnicalNote(item),
    });

    const imageSlots = getEnquiryImageSlotSources(item);
    const hasAnyImageFromList = imageSlots.some(Boolean);
    setPhotos(
      hasAnyImageFromList
        ? imageSlots.map(slot =>
            slot
              ? {
                  uri: slot.uri,
                  base64: slot.base64,
                  fileName: slot.fileName,
                  isExistingRemote: slot.isRemoteUrl,
                }
              : null,
          )
        : override?.photos || [null, null, null],
    );

    imageSlots.forEach((slot, index) => {
      if (slot?.isRemoteUrl) {
        fetchImageAsBase64(slot.uri)
          .then(base64 => {
            if (!base64) {
              return;
            }
            setPhotos(previous => {
              const next = [...previous];
              const current = next[index];
              if (current && current.uri === slot.uri) {
                next[index] = {...current, base64, isExistingRemote: false};
              }
              return next;
            });
          })
          .catch(() => {});
      }
    });

    setIsAddEnquiryModalOpen(true);
  };

  const closeAddEnquiryModal = () => {
    setIsAddEnquiryModalOpen(false);
    resetEnquiryForm();
    // The host (Services) removes this screen on close. Doing that in the same moment the form
    // is dismissed leaves the native modal on screen on iPhone (the form "comes back" and each
    // Add creates another enquiry), so let the slide-out animation finish first.
    if (onAddEnquiryClose) {
      setTimeout(onAddEnquiryClose, Platform.OS === 'ios' ? 500 : 0);
    }
  };

  const handleAddEnquirySubmit = async () => {
    const validationKey = findEnquiryFormError({ phone, address, state, city, pinCode, landmark });
    if (validationKey) {
      showFailureMsg(t(validationKey));
      return;
    }

    // A ref, not just state: two quick taps can both pass before the state update lands.
    if (isSubmittingEnquiry || enquirySubmitLock.current) {
      return;
    }
    enquirySubmitLock.current = true;

    setIsSubmittingEnquiry(true);

    const isEditing = editingEnquiryId > 0;
    const form: EnquiryFormValues = {
      ownerId,
      customerId,
      customerName,
      phone,
      address,
      state,
      city,
      pinCode,
      landmark,
      enquiryDate,
      enquiryTime,
      technicalProblem,
      specialInstructions,
      photos,
      placeCoords,
      selectedService,
      selectedTaskTag,
    };

    try {
      if (isEditing) {
        const updateResponse = await updateEnquiry(
          buildEnquiryUpdatePayload(form, editingEnquiryId, editingEnquiryExtra),
        );
        assertEnquiryUpdateAccepted(updateResponse);
        setEnquiryLocalOverrides(previous => ({
          ...previous,
          [editingEnquiryId]: {
            landmark: landmark.trim(),
            taskTagId: selectedTaskTag?.id || 0,
            taskTagName: selectedTaskTag?.label || '',
            specialInstructions: specialInstructions.trim(),
            photos,
          },
        }));
        closeAddEnquiryModal();
        showSuccessMsg(t('rn_enquiry_updated_successfully'));
      } else {
        const addResponse = ensureSuccess(
          await addEnquiry(buildEnquiryAddPayload(form) as unknown as Parameters<typeof addEnquiry>[0]),
        );
        closeAddEnquiryModal();
        const apiMessage =
          typeof addResponse?.Message === 'string' ? addResponse.Message.trim() : '';
        showSuccessMsg(apiMessage || t('rn_enquiry_added_successfully'));
      }
      void fetchEnquiries();
    } catch (error) {
      const fallback = `Unable to ${isEditing ? 'update' : 'add'} enquiry right now.`;
      showFailureMsg(errorMessageOr(error, fallback) || 'Enquiry');
    } finally {
      enquirySubmitLock.current = false;
      setIsSubmittingEnquiry(false);
    }
  };

  const openEnquiryDetailModal = (item: EnquiryListItem) => {
    setSelectedEnquiry(item);
    setIsEnquiryDetailModalOpen(true);
  };

  const closeEnquiryDetailModal = () => {
    setIsEnquiryDetailModalOpen(false);
    setSelectedEnquiry(null);
  };

  const openAddTaskModal = () => {
    if (!selectedEnquiry) {
      return;
    }
    const enquiry = selectedEnquiry;
    const tagId = getEnquiryTaskTagId(enquiry);
    const tagName = getEnquiryTaskTagName(enquiry);
    setAddTaskInitialValues({
      title: getEnquiryType(enquiry),
      address: getEnquiryAddress(enquiry),
      state: getEnquiryState(enquiry),
      city: getEnquiryCity(enquiry),
      pinCode: getEnquiryPinCode(enquiry),
      landmark: getEnquiryLandmark(enquiry) || 'NA',
      customerName: getEnquiryCustomerName(enquiry),
      customerNumber: getEnquiryPhone(enquiry),
      taskTagId: tagId,
      taskTagName: tagName,
    });
    setIsEnquiryDetailModalOpen(false);
    setIsAddTaskModalOpen(true);
  };

  const getEnquiryFormShareUrl = () => getEnquiryFormUrl(encryptUserId(ownerId));

  const openShareEnquiryModal = () => {
    setIsShareEnquiryModalOpen(true);
  };

  const closeShareEnquiryModal = () => {
    setIsShareEnquiryModalOpen(false);
  };

  const handleCopyAndShareEnquiryLink = async () => {
    const url = getEnquiryFormShareUrl();
    try {
      await Share.share({
        message: url,
        url,
      });
    } catch {
      showFailureMsg(t('rn_unable_to_share_the_link_right_now'));
    }
  };

  const handleDownloadEnquiryQrCode = async () => {
    if (isDownloadingQrCode) {
      return;
    }
    const qrUrl = getEnquiryQrImageUrl(encryptUserId(ownerId));

    setIsDownloadingQrCode(true);
    try {
      const downloadDir = `${RNFS.ExternalDirectoryPath}/Download`;
      const dirExists = await RNFS.exists(downloadDir);
      if (!dirExists) {
        await RNFS.mkdir(downloadDir);
      }
      const filePath = `${downloadDir}/EnquiryFormQRCode_${Date.now()}.jpg`;

      const result = await RNFS.downloadFile({
        fromUrl: qrUrl,
        toFile: filePath,
      }).promise;

      if (result.statusCode && result.statusCode >= 200 && result.statusCode < 300) {
        if (Platform.OS === 'android') {
          showToast(t('rn_file_downloaded_successfully'));
        }
        setQrPreviewPath(filePath);
      } else {
        throw new Error('Download failed');
      }
    } catch {
      if (Platform.OS === 'android') {
        showToast(t('sownload_failed'));
      } else {
        showFailureMsg(t('rn_unable_to_download_qr_code_right_now'));
      }
    } finally {
      setIsDownloadingQrCode(false);
    }
  };

  const openCall = async (rawPhone: string) => {
    const normalizedPhone = normalizePhone(rawPhone);
    if (!normalizedPhone) {
      showToast(t('rn_phone_number_unavailable'));
      return;
    }
    const url = `tel:${normalizedPhone}`;
    try {
      const canOpen = await Linking.canOpenURL(url);
      if (canOpen) {
        await Linking.openURL(url);
      }
    } catch {
      showToast(t('rn_please_try_again_on_a_device'));
    }
  };

  // Java's list-row message icon (CRMFragment.onClick, imageView_message, for
  // both the enquiry and customer adapters) opens the native SMS composer
  // with the raw number -- it does NOT open WhatsApp. Only the enquiry
  // *details* dialog (EnquiryDialogNew.enquiryDetailsDialog) opens WhatsApp.
  const openSms = async (rawPhone: string) => {
    const normalizedPhone = normalizePhone(rawPhone);
    if (!normalizedPhone) {
      showToast(t('rn_phone_number_unavailable'));
      return;
    }
    const url = `sms:${normalizedPhone}`;
    try {
      const canOpen = await Linking.canOpenURL(url);
      if (canOpen) {
        await Linking.openURL(url);
      } else {
        showToast(t('rn_please_try_again_on_a_device'));
      }
    } catch {
      showToast(t('rn_please_try_again_later'));
    }
  };

  // Java (EnquiryDialogNew.enquiryDetailsDialog, imageViewMessage) prefixes
  // the number with the session's country code before building the wa.me
  // link -- e.g. countryCode "91" + number "9998887776" -> wa.me/919998887776.
  const openWhatsapp = async (rawPhone: string) => {
    const digitsOnly = splitPhone(rawPhone).number;
    if (!digitsOnly) {
      showToast(t('rn_whatsapp_number_unavailable'));
      return;
    }
    const normalizedPhone = phoneWithCountryDigits(rawPhone);
    const url = `https://wa.me/${normalizedPhone}`;
    try {
      const canOpen = await Linking.canOpenURL(url);
      if (canOpen) {
        await Linking.openURL(url);
      } else {
        showToast(t('rn_please_try_again_on_a_device'));
      }
    } catch {
      showToast(t('rn_please_try_again_later'));
    }
  };

  const filteredEnquiries = useMemo(() => {
    const query = searchText.trim().toLowerCase();
    if (!query) {
      return enquiries;
    }
    return enquiries.filter(item => {
      const name = getEnquiryCustomerName(item).toLowerCase();
      const no = getEnquiryDisplayNo(item).toLowerCase();
      return name.includes(query) || no.includes(query);
    });
  }, [enquiries, searchText]);

  const filteredCustomers = useMemo(() => {
    const query = searchText.trim().toLowerCase();
    if (!query) {
      return customers;
    }
    return customers.filter(item => {
      const record = item as Record<string, unknown>;
      const name = getStringField(record, CUSTOMER_NAME_KEYS).toLowerCase();
      const phoneVal = getStringField(
        record,
        CUSTOMER_PHONE_KEYS,
      ).toLowerCase();
      return name.includes(query) || phoneVal.includes(query);
    });
  }, [customers, searchText]);

  const renderEnquiryCard = ({item}: {item: EnquiryListItem}) => {
    const displayNo = getEnquiryDisplayNo(item);
    const name = getEnquiryCustomerName(item);
    const addressText = getEnquiryAddress(item);
    const phoneValue = getEnquiryPhone(item);
    const dateText = getEnquiryDate(item);

    return (
      <TouchableOpacity
        style={styles.card}
        activeOpacity={0.8}
        onPress={() => openEnquiryDetailModal(item)}
      >
        <View style={styles.cardRibbon}>
          <Text style={styles.cardRibbonText}>
            {displayNo ? `ENQUIRY #${displayNo}` : tr('ENQUIRY')}
          </Text>
        </View>
        <View style={styles.cardBody}>
          <View style={styles.cardTitleRow}>
            <Text style={styles.cardTitle} numberOfLines={1}>
              {name}
            </Text>
            {dateText ? <Text style={styles.cardDateText}>{dateText}</Text> : null}
          </View>
          <View style={styles.cardAddressRow}>
            <Text style={styles.cardSubtitle} numberOfLines={2}>
              {addressText}
            </Text>
            <TouchableOpacity
              style={styles.cardIconButton}
              onPress={() => openEditEnquiryModal(item)}>
              <Ionicons name="create-outline" style={styles.cardIconText} />
            </TouchableOpacity>
            <TouchableOpacity style={styles.cardIconButton} onPress={() => openSms(phoneValue)}>
              <Ionicons name="logo-whatsapp" style={styles.cardIconText} />
            </TouchableOpacity>
            <TouchableOpacity style={styles.cardIconButton} onPress={() => openCall(phoneValue)}>
              <Ionicons name="call-outline" style={styles.cardIconText} />
            </TouchableOpacity>
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  // customerlist_custom_new: 10dp-radius card (8dp margin), 15sp bold name, then a row with the
  // 12sp two-line address and the add-task / WhatsApp / call glyphs (20dp, black).
  const openAddTaskForCustomer = (item: CustomerLookupItem) => {
    const record = item as Record<string, unknown>;
    setAddTaskInitialValues({
      title: '',
      address: getStringField(record, CUSTOMER_ADDRESS_KEYS),
      state: getStringField(record, CUSTOMER_STATE_KEYS),
      city: getStringField(record, CUSTOMER_CITY_KEYS),
      pinCode: getStringField(record, CUSTOMER_PINCODE_KEYS),
      landmark: getStringField(record, CUSTOMER_LANDMARK_KEYS) || 'NA',
      customerName: getStringField(record, CUSTOMER_NAME_KEYS),
      customerNumber: getStringField(record, CUSTOMER_PHONE_KEYS),
      customerId: getNumberField(record, CUSTOMER_ID_KEYS) || undefined,
      taskTagId: 0,
      taskTagName: '',
    });
    setIsAddTaskModalOpen(true);
  };

  const renderCustomerCard = ({item}: {item: CustomerLookupItem}) => {
    const record = item as Record<string, unknown>;
    const name = getStringField(record, CUSTOMER_NAME_KEYS) || 'Customer';
    const addressText = getStringField(record, CUSTOMER_ADDRESS_KEYS);
    const phoneValue = getStringField(record, CUSTOMER_PHONE_KEYS);

    return (
      <TouchableOpacity
        style={customerListStyles.card}
        activeOpacity={0.8}
        onPress={() => setSelectedCustomer(item)}
      >
        <Text style={customerListStyles.name} numberOfLines={1}>
          {name}
        </Text>
        <View style={customerListStyles.addressRow}>
          <Text style={customerListStyles.address} numberOfLines={2}>
            {addressText}
          </Text>
          <TouchableOpacity
            style={customerListStyles.iconButton}
            onPress={() => openAddTaskForCustomer(item)}
          >
            <InvoiceIcon size={ms(20)} color="#000000" />
          </TouchableOpacity>
          <TouchableOpacity
            style={customerListStyles.iconButton}
            onPress={() => openSms(phoneValue)}
          >
            <WhatsappIcon size={ms(20)} color="#000000" />
          </TouchableOpacity>
          <TouchableOpacity
            style={customerListStyles.iconButton}
            onPress={() => openCall(phoneValue)}
          >
            <Image
              source={require('../../../assets/images/ic_phone.png')}
              style={customerListStyles.phoneIcon}
            />
          </TouchableOpacity>
        </View>
      </TouchableOpacity>
    );
  };

  const renderServiceNode = (node: ServiceNode, depth: number) => {
    return renderServiceNodeFor(
      node,
      depth,
      selectedService,
      selectedNode => {
        setSelectedService(selectedNode);
        setIsServiceTypeModalOpen(false);
        setServiceTypeSearch('');
      },
    );
  };

  const renderServiceNodeFor = (
    node: ServiceNode,
    depth: number,
    selected: ServiceNode | null,
    onSelect: (node: ServiceNode) => void,
  ) => {
    const isSelectable = depth >= 2; // Java: only services are tappable; categories stay headers

    return (
      <View key={node.key}>
        {isSelectable ? (
          <TouchableOpacity
            style={styles.serviceLeafRow}
            onPress={() => onSelect(node)}
          >
            <Text style={styles.serviceLeafBullet}>•</Text>
            <Text
              style={[
                styles.serviceLeafText,
                selected?.id === node.id ? styles.serviceLeafTextSelected : null,
              ]}
            >
              {node.label}
            </Text>
          </TouchableOpacity>
        ) : (
          <Text
            style={
              depth === 0 ? styles.serviceHeaderText : styles.serviceSubHeaderText
            }
          >
            {node.label}
          </Text>
        )}
        {node.children.map(child =>
          renderServiceNodeFor(child, depth + 1, selected, onSelect),
        )}
      </View>
    );
  };

  const displayedServiceTree = filterServiceTree(serviceTree, serviceTypeSearch);
  // Customer details render as an overlay (not an early return) so the enquiry detail / edit
  // modals below stay mounted and the cards in the Enquiry tab can open them, like Java.
  const renderCustomerFilter = () => (
    activeTab === 'customers' ? (
        <View style={customerListStyles.filterRow}>
          <TouchableOpacity style={customerListStyles.tagSpinner} onPress={openCustomerTagPicker}>
            <Text style={customerListStyles.tagSpinnerText} numberOfLines={1}>
              {customerTagFilter ? customerTagFilter.label : tr('Select Customer Tag')}
            </Text>
            <Ionicons name="chevron-down" style={customerListStyles.tagSpinnerChevron} />
          </TouchableOpacity>
          <TouchableOpacity
            style={customerListStyles.refreshButton}
            onPress={() => {
              if (customerTagFilter) {
                setCustomerTagFilter(null);
              } else {
                void fetchCustomers(true);
              }
            }}
          >
            <Text style={customerListStyles.refreshText}>{t('rn_refresh_list')}</Text>
            <Ionicons name="sync" size={ms(22)} color={COLORS.primary} />
          </TouchableOpacity>
        </View>
      ) : null
  );

  const renderList = () => {
    if (activeTab === 'enquiries') {
      if (isLoadingEnquiries) {
        return (
          <View style={styles.centerBox}>
            <ActivityIndicator color={THEME_PRIMARY} size="large" />
          </View>
        );
      }
      if (enquiryError) {
        return (
          <View style={styles.centerBox}>
            <Text style={styles.errorText}>{enquiryError}</Text>
          </View>
        );
      }
      return (
          <FlatList
            data={filteredEnquiries}
            keyExtractor={(item, index) =>
              String(getEnquiryId(item) || index)
            }
            renderItem={renderEnquiryCard}
            style={styles.enquiryList}
            contentContainerStyle={[styles.listContent, styles.listFill]}
            refreshControl={
              <RefreshControl
                refreshing={isRefreshingEnquiries}
                onRefresh={() => fetchEnquiries(true)}
                colors={[THEME_PRIMARY]}
              />
            }
            ListEmptyComponent={
              <View style={styles.centerBox}>
                <Image
                  source={require('../../../assets/images/noresultfound.png')}
                  style={styles.emptyImage}
                  resizeMode="contain"
                  accessibilityLabel={t('rn_no_enquiries_found')}
                />
              </View>
            }
          />
      );
    }
    if (isLoadingCustomers) {
      return (
        <View style={styles.centerBox}>
          <ActivityIndicator color={THEME_PRIMARY} size="large" />
        </View>
      );
    }
    if (customerError) {
      return (
        <View style={styles.centerBox}>
          <Text style={styles.errorText}>{customerError}</Text>
        </View>
      );
    }
    return (
        <FlatList
          data={filteredCustomers}
          keyExtractor={(item, index) => {
            const record = item as Record<string, unknown>;
            const id = getNumberField(record, CUSTOMER_ID_KEYS);
            return String(id || index);
          }}
          renderItem={renderCustomerCard}
          style={{backgroundColor: '#FFFFFF'}}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshingCustomers}
              onRefresh={() => fetchCustomers(true)}
              colors={[THEME_PRIMARY]}
            />
          }
          ListEmptyComponent={
            <View style={styles.centerBox}>
              <Text style={styles.emptyText}>{t('rn_no_customers_found')}</Text>
            </View>
          }
        />
    );
  };

  const customerDetailsOverlay = selectedCustomer ? (
    <View style={StyleSheet.absoluteFill}>
          <CustomerDetailsScreen
            ownerId={ownerId}
            customer={selectedCustomer as Record<string, unknown>}
            onBack={() => setSelectedCustomer(null)}
            onEnquiryPress={openEnquiryDetailModal}
            onEnquiryEdit={openEditEnquiryModal}
            onEnquiryCall={item => openCall(getEnquiryPhone(item))}
            onEnquiryWhatsapp={item => openSms(getEnquiryPhone(item))}
            onEdit={record => {
              setCustomerBeingEdited(record);
              setIsEditCustomerModalOpen(true);
            }}
            onDelete={record => {
              // CRMTaskAmcTabHostFragment.deleteCustomer (delete_customer_dialog).
              askDelete(tr('Do you want to delete this Customer ? It will delete all customer history.'), async () => {
                      try {
                        const response = await deleteCustomerDetails({
                          UserId: ownerId,
                          CustomerId: getNumberField(record, ['customerDetailsid', 'CustomerDetailsid']),
                        });
                        showSuccessMsg(response?.Message ?? 'Customer deleted.');
                        if (response?.Code === '200') {
                          setSelectedCustomer(null);
                          void fetchCustomers(true);
                        }
                      } catch (error) {
                        showFailureMsg(error instanceof Error ? error.message : tr('Unable to delete customer.'));
                      }
              });
            }}
          />
    </View>
  ) : null;


  return (
    <>
      {deleteDialog}
    <View style={[styles.screen, addEnquiryOnly ? {position: 'absolute', width: 1, height: 1, opacity: 0} : null]} pointerEvents={addEnquiryOnly ? 'none' : 'auto'}>
      {/* The hamburger/title/notification row used to be drawn here; it's
          now the shared AppHeader rendered once by AdminTabs above the tab
          bar. The tabs row below is offset by the header's height so it
          doesn't render underneath it. */}
      <View style={{ marginTop: insets.top + HEADER_CONTENT_HEIGHT }}>
        <TabStrip
          tabs={[
            { key: 'enquiries', label: tr('ENQUIRIES') },
            { key: 'customers', label: tr('CUSTOMERS') },
            { key: 'dealers', label: tr('DEALERS') },
          ]}
          active={activeTab}
          onChange={setActiveTab}
        />
      </View>

      <View style={[styles.searchRow, activeTab === 'dealers' ? {display: 'none'} : null]}>
        {activeTab === 'enquiries' && !enquirySearchOpen && !searchText ? (
          <View style={styles.searchCollapsed}>
            <TouchableOpacity
              onPress={() => setEnquirySearchOpen(true)}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel={tr('Search by Enq no., Customer name...')}>
              <Ionicons name="search" style={styles.searchIcon} />
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.searchInputWrap}>
            <Ionicons name="search" style={styles.searchIcon} />
            <TextInput
              style={styles.searchInput}
              placeholder={
                activeTab === 'enquiries'
                  ? tr('Search by Enq no., Customer name...')
                  : tr('Search by Customer name...')
              }
              placeholderTextColor={COLORS.lightGray}
              value={searchText}
              onChangeText={setSearchText}
              autoFocus={activeTab === 'enquiries'}
            />
            <TouchableOpacity
              onPress={() => {
                setSearchText('');
                setEnquirySearchOpen(false);
              }}>
              <Ionicons name="close" style={styles.searchClearIcon} />
            </TouchableOpacity>
          </View>
        )}
        {activeTab === 'enquiries' ? (
          <>
            <TouchableOpacity
              style={styles.addEnquiryButton}
              onPress={openAddEnquiryModal}
            >
              <Text style={styles.addEnquiryButtonText}>{t('plus_enq')}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.linkIconButton}
              onPress={openShareEnquiryModal}
            >
              <Image source={require('../../../assets/images/ic_get_link.png')} style={styles.linkIcon} />
            </TouchableOpacity>
          </>
        ) : (
          <TouchableOpacity
            style={[styles.addEnquiryButton, customerListStyles.addCustButton]}
            onPress={() => setIsAddCustomerModalOpen(true)}
          >
            <Text style={styles.addEnquiryButtonText}>{t('add_cust').toUpperCase()}</Text>
          </TouchableOpacity>
        )}
      </View>

      {renderCustomerFilter()}

      {/* Dealers: UI only for now (own search row and add button). */}
      {activeTab === 'dealers' ? <DealersTab /> : renderList()}

      <SearchPickerModal
        visible={isCustomerTagPickerOpen}
        title={t('rn_select_customer_tag')}
        options={customerTagOptions}
        loading={isLoadingCustomerTags}
        emptyText="No customer tags found."
        onSelect={option => {
          setCustomerTagFilter(option);
          setIsCustomerTagPickerOpen(false);
          void fetchCustomers();
        }}
        onClose={() => setIsCustomerTagPickerOpen(false)}
      />

      <EditCustomerModal
        visible={isAddCustomerModalOpen}
        ownerId={ownerId}
        customer={null}
        mode="add"
        onClose={() => setIsAddCustomerModalOpen(false)}
        onUpdated={() => {
          setIsAddCustomerModalOpen(false);
          void fetchCustomers(true);
        }}
      />

      <Modal
        visible={isAddEnquiryModalOpen}
        animationType="slide"
        transparent
        onRequestClose={closeAddEnquiryModal}
      >
        <View style={eq.modalOverlay}>
          <View style={eq.modalSheet}>
            <View style={eq.modalHeader}>
              <Text style={eq.modalHeaderTitle}>
                {editingEnquiryId ? tr('Edit Enquiry') : tr('Enquiry')}
              </Text>
              <TouchableOpacity onPress={closeAddEnquiryModal}>
                <Ionicons name="close" style={eq.modalCloseIcon} />
              </TouchableOpacity>
            </View>

            <KeyboardAvoidingView
              style={eq.modalFlex}
              behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            >
              <ScrollView
                contentContainerStyle={eq.modalScrollContent}
                keyboardShouldPersistTaps="handled"
              >
                <HowToVideo label={t('haddenquiry')} videoId={ENQUIRY_VIDEO_ID} />

                <View style={[eq.fieldWrap, eq.customerFieldWrap]}>
                  <OutlinedInput
                    style={eq.pillInput}
                    placeholder={t('customer_name')}
                    placeholderTextColor={COLORS.lightGray}
                    value={customerName}
                    onChangeText={text => {
                      setCustomerPickedFrom(null);
                      setCustomerName(text);
                      setShowCustomerSuggestions(true);
                      setShowNumberSuggestions(false);
                    }}
                    onFocus={() => {
                      setShowCustomerSuggestions(true);
                      setShowNumberSuggestions(false);
                    }}
                    onBlur={() => closeSoon(() => setShowCustomerSuggestions(false))}
                  />
                  <CustomerSuggestionBox
                    show={showCustomerSuggestions && customerPickedFrom === null}
                    loading={isCustomerLoading}
                    options={customerSuggestions}
                    onSelect={customer => handleCustomerSelect(customer, 'name')}
                  />
                </View>

                <View style={[eq.fieldWrap, eq.customerFieldWrap, {zIndex: 25, elevation: 25}]}>
                  <View>
                    <OutlinedInput
                      style={[eq.pillInput, {paddingRight: ms(52), paddingLeft: phonePrefixPadding(ms(14))}]}
                      placeholder={t('star_phone_number')}
                      placeholderTextColor={COLORS.lightGray}
                      value={phone}
                      onChangeText={text => {
                        text = sanitizePhoneInput(text);
                        setCustomerPickedFrom(null);
                        setPhone(text);
                        setShowNumberSuggestions(true);
                        setShowCustomerSuggestions(false);
                        // the customer list is fetched lazily; start it as soon as digits are typed
                        if (allCustomerOptions.length === 0 && text.replace(/\D/g, '').length >= 3) {
                          void loadCustomerSuggestions(text);
                        }
                      }}
                      onFocus={() => {
                        setShowNumberSuggestions(true);
                        setShowCustomerSuggestions(false);
                      }}
                      onBlur={() => closeSoon(() => setShowNumberSuggestions(false))}
                      keyboardType="number-pad"
                      inputAccessoryViewID={numpadAccessoryId("number-pad")}
                      maxLength={12}
                    />
                    <PhonePrefixOverlay left={ms(14)} />
                    <ContactBookButton onPress={openContacts} style={eq.phonebookButton} />
                    {contactPickerModal}
                  </View>
                  {numberSuggestions.length > 0 ? (
                    <View style={eq.suggestionBox}>
                      <ScrollView
                        style={eq.suggestionScroll}
                        nestedScrollEnabled
                        keyboardShouldPersistTaps="handled"
                      >
                        {numberSuggestions.map(option => (
                          <TouchableOpacity
                            key={`${option.id}-${option.phone}`}
                            style={eq.suggestionItem}
                            onPress={() => handleCustomerSelect(option, 'number')}
                          >
                            <Text style={eq.suggestionItemText}>{option.phone}</Text>
                            <Text style={eq.suggestionItemSubText}>{option.name}</Text>
                          </TouchableOpacity>
                        ))}
                      </ScrollView>
                    </View>
                  ) : null}
                </View>

                <View style={[eq.fieldRow, eq.dateRow]}>
                  <View style={eq.halfField}>
                    <Pressable onPress={() => setEnquiryPicker('date')}>
                      <View pointerEvents="none">
                        <OutlinedInput
                          style={eq.pillInput}
                          placeholder={t('star_date')}
                          placeholderTextColor={COLORS.lightGray}
                          value={enquiryDate}
                          editable={false}
                        />
                      </View>
                    </Pressable>
                  </View>
                  <View style={eq.halfField}>
                    <Pressable onPress={() => setEnquiryPicker('time')}>
                      <View pointerEvents="none">
                        <OutlinedInput
                          style={eq.pillInput}
                          placeholder={t('star_time')}
                          placeholderTextColor={COLORS.lightGray}
                          value={enquiryTime}
                          editable={false}
                        />
                      </View>
                    </Pressable>
                  </View>
                </View>
                <AppDateTimePicker
                  visible={enquiryPicker !== null}
                  mode={enquiryPicker === 'time' ? 'time' : 'date'}
                  value={enquiryPicker === 'time' ? enquiryTimeValue : enquiryDateValue}
                  onConfirm={picked => {
                    const pad = (n: number) => String(n).padStart(2, '0');
                    if (enquiryPicker === 'time') {
                      setEnquiryTime(`${pad(picked.getHours())}:${pad(picked.getMinutes())}:${pad(picked.getSeconds())}`);
                    } else {
                      setEnquiryDate(`${picked.getFullYear()}-${pad(picked.getMonth() + 1)}-${pad(picked.getDate())}`);
                    }
                    setEnquiryPicker(null);
                  }}
                  onCancel={() => setEnquiryPicker(null)}
                />

                <View style={eq.fieldWrap}>
                  {/* Java: tapping the address opens the full-screen Google Places search. */}
                  <Pressable onPress={() => setIsPlaceSearchOpen(true)}>
                    <View pointerEvents="none">
                      <OutlinedInput
                        style={eq.pillInput}
                        placeholder={t('star_customer_address')}
                        placeholderTextColor={COLORS.lightGray}
                        value={address}
                        editable={false}
                      />
                    </View>
                  </Pressable>
                </View>

                <View style={[eq.fieldRow, eq.stateCityFieldRow]}>
                  <View style={[eq.halfField, eq.stateFieldWrap]}>
                    <OutlinedInput
                      style={eq.pillInput}
                      placeholder={t('state')}
                      placeholderTextColor={COLORS.lightGray}
                      value={state}
                      onChangeText={text => {
                        setStateValue(text);
                        setStateId(0);
                        setShowStateSuggestions(true);
                      }}
                      onFocus={() => {
                        setShowCitySuggestions(false);
                        setShowStateSuggestions(true);
                        preloadStates();
                      }}
                      onBlur={() => closeSoon(() => setShowStateSuggestions(false))}
                    />
                    <LookupSuggestionBox
                      show={showStateSuggestions}
                      text={state}
                      loading={isStateLoading}
                      options={stateSuggestions}
                      onSelect={handleStateSelect}
                    />
                  </View>
                  <View style={[eq.halfField, eq.cityFieldWrap]}>
                    <OutlinedInput
                      style={eq.pillInput}
                      placeholder={t('cityy')}
                      placeholderTextColor={COLORS.lightGray}
                      value={city}
                      onChangeText={text => {
                        setCity(text);
                        setCityId(0);
                        setShowCitySuggestions(true);
                      }}
                      onFocus={() => {
                        if (!stateId) {
                          showFailureMsg(t('rn_please_select_a_state_first'));
                          return;
                        }
                        setShowStateSuggestions(false);
                        setShowCitySuggestions(true);
                        preloadCities();
                      }}
                      onBlur={() => closeSoon(() => setShowCitySuggestions(false))}
                    />
                    <LookupSuggestionBox
                      show={showCitySuggestions}
                      text={city}
                      loading={isCityLoading}
                      options={citySuggestions}
                      onSelect={handleCitySelect}
                    />
                  </View>
                </View>

                <View style={eq.fieldRow}>
                  <View style={eq.halfField}>
                    <OutlinedInput
                      style={eq.pillInput}
                      placeholder={t('pincode')}
                      placeholderTextColor={COLORS.lightGray}
                      value={pinCode}
                      onChangeText={text =>
                        setPinCode(text.replace(/\D/g, '').slice(0, 6))
                      }
                      keyboardType="number-pad"
                      inputAccessoryViewID={numpadAccessoryId("number-pad")}
                      maxLength={6}
                    />
                  </View>
                  <View style={eq.halfField} />
                </View>

                <View style={eq.fieldWrap}>
                  <OutlinedInput
                    style={eq.pillInput}
                    placeholder={t('star_landmark')}
                    placeholderTextColor={COLORS.lightGray}
                    value={landmark}
                    onChangeText={setLandmark}
                  />
                </View>

                <DropdownPill
                  label={selectedService?.label}
                  placeholder={tr('Select Service Type')}
                  onPress={() => {
                    loadServiceTypes();
                    setIsServiceTypeModalOpen(true);
                  }}
                />

                <DropdownPill
                  label={selectedTaskTag?.label}
                  placeholder={tr('Select Task Type')}
                  onPress={() => {
                    loadTaskTags();
                    setIsTaskTagModalOpen(true);
                  }}
                />

                <View style={eq.fieldWrap}>
                  <OutlinedInput
                    style={eq.pillInput}
                    placeholder={t('technical_problem')}
                    placeholderTextColor={COLORS.lightGray}
                    value={technicalProblem}
                    onChangeText={setTechnicalProblem}
                  />
                </View>

                <View style={eq.fieldWrap}>
                  <OutlinedInput
                    style={eq.pillInput}
                    placeholder={t('special_instructions')}
                    placeholderTextColor={COLORS.lightGray}
                    value={specialInstructions}
                    onChangeText={setSpecialInstructions}
                  />
                </View>

                <View style={enquiryStyles.photoRow}>
                  {withKeys(photos).map(({ item: photo, key: indexKey }, index) => (
                    <TouchableOpacity
                      key={indexKey}
                      style={enquiryStyles.photoBox}
                      onPress={() =>
                        photo ? removePhoto(index) : handlePhotoBoxPress(index)
                      }
                    >
                      {photo ? (
                        <Image
                          source={{uri: photo.uri}}
                          style={eq.photoPreview}
                        />
                      ) : (
                        <Ionicons name="camera-outline" size={ms(56)} color={COLORS.lightGray} />
                      )}
                    </TouchableOpacity>
                  ))}
                </View>

                <TouchableOpacity
                  style={enquiryStyles.addButton}
                  onPress={handleAddEnquirySubmit}
                  disabled={isSubmittingEnquiry}
                >
                  <SubmitEnquiryContent
                    submitting={isSubmittingEnquiry}
                    label={editingEnquiryId ? tr('UPDATE') : tr('ADD')}
                  />
                </TouchableOpacity>

                <TouchableOpacity onPress={closeAddEnquiryModal}>
                  <Text style={eq.cancelText}>{t('cancel')}</Text>
                </TouchableOpacity>
              </ScrollView>
            </KeyboardAvoidingView>
          </View>
        </View>
      </Modal>

      <PlaceSearchModal
        visible={isPlaceSearchOpen}
        onClose={() => setIsPlaceSearchOpen(false)}
        onSelect={place => {
          setAddress(place.address);
          setPlaceCoords({latitude: String(place.latitude), longitude: String(place.longitude)});
          setIsPlaceSearchOpen(false);
        }}
      />

      <Modal
        visible={isEnquiryDetailModalOpen}
        animationType="slide"
        transparent
        onRequestClose={closeEnquiryDetailModal}
      >
        <View style={styles.modalOverlay}>
          <View style={enquiryDetailStyles.sheet}>
            {selectedEnquiry ? (
              <ScrollView contentContainerStyle={enquiryDetailStyles.content}>
                <View style={enquiryDetailStyles.header}>
                  <Text style={enquiryDetailStyles.title} numberOfLines={2}>
                    {getEnquiryServiceTypeName(selectedEnquiry) || getEnquiryType(selectedEnquiry)}
                  </Text>
                  <View style={enquiryDetailStyles.headerActions}>
                    <TouchableOpacity
                      onPress={() => openWhatsapp(getEnquiryPhone(selectedEnquiry))}
                    >
                      <WhatsappIcon size={ms(22)} color={COLORS.primary} />
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => openCall(getEnquiryPhone(selectedEnquiry))}
                    >
                      <Image
                        source={require('../../../assets/images/ic_phone.png')}
                        style={enquiryDetailStyles.callIcon}
                      />
                    </TouchableOpacity>
                  </View>
                </View>

                  <View style={enquiryDetailStyles.row}>
                    <Text style={enquiryDetailStyles.label}>{t('rn_enquiry_no')}</Text>
                    <Text style={enquiryDetailStyles.value}>
                      #{getEnquiryDisplayNo(selectedEnquiry) || '-'}
                    </Text>
                  </View>
                  <View style={enquiryDetailStyles.row}>
                    <Text style={enquiryDetailStyles.label}>{t('pref_date')}</Text>
                    <Text style={enquiryDetailStyles.value}>
                      {getEnquiryDate(selectedEnquiry) || 'NA'}
                    </Text>
                  </View>
                  <View style={enquiryDetailStyles.row}>
                    <Text style={enquiryDetailStyles.label}>{t('customer_name')}</Text>
                    <Text style={enquiryDetailStyles.value}>
                      {getEnquiryCustomerName(selectedEnquiry)}
                    </Text>
                  </View>
                  <View style={enquiryDetailStyles.row}>
                    <Text style={enquiryDetailStyles.label}>{t('contact_number')}</Text>
                    <Text style={enquiryDetailStyles.value}>
                      {formatPhoneWithCountryCode(getEnquiryPhone(selectedEnquiry)) || 'NA'}
                    </Text>
                  </View>
                  <View style={enquiryDetailStyles.row}>
                    <Text style={enquiryDetailStyles.label}>{t('address')}</Text>
                    <Text style={enquiryDetailStyles.value}>
                      {getEnquiryAddress(selectedEnquiry) || 'NA'}
                    </Text>
                  </View>
                  <View style={enquiryDetailStyles.row}>
                    <Text style={enquiryDetailStyles.label}>{t('technical_problem')}</Text>
                    <Text style={enquiryDetailStyles.value}>
                      {getEnquiryTechnicalProblem(selectedEnquiry) || 'NA'}
                    </Text>
                  </View>
                  <View style={enquiryDetailStyles.row}>
                    <Text style={enquiryDetailStyles.label}>{t('special_instructions')}</Text>
                    <Text style={enquiryDetailStyles.value}>
                      {getEnquirySpecialInstruction(selectedEnquiry) || 'NA'}
                    </Text>
                  </View>

                <TouchableOpacity
                  style={enquiryDetailStyles.addTaskButton}
                  onPress={openAddTaskModal}
                >
                  <Text style={enquiryDetailStyles.addTaskText}>{t('title_add_task').toUpperCase()}</Text>
                </TouchableOpacity>

                <TouchableOpacity onPress={closeEnquiryDetailModal}>
                  <Text style={eq.cancelText}>{t('cancel')}</Text>
                </TouchableOpacity>
              </ScrollView>
            ) : null}
          </View>
        </View>
      </Modal>

      <Modal
        visible={isShareEnquiryModalOpen}
        animationType="slide"
        transparent
        onRequestClose={closeShareEnquiryModal}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.shareModalSheet}>
            <HowToVideo label={t('hgetlink')} videoId={SHARE_LINK_VIDEO_ID} style={enquiryStyles.shareHowTo} />
            <Text style={styles.shareModalSubtitle}>
              {t('click_to_copy_share')}
            </Text>

            <TouchableOpacity
              style={styles.shareModalPrimaryButton}
              onPress={handleCopyAndShareEnquiryLink}
            >
              <Text style={styles.shareModalPrimaryButtonText}>
                {t('click_to_copy').toUpperCase()}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.shareModalSecondaryButton}
              onPress={handleDownloadEnquiryQrCode}
              disabled={isDownloadingQrCode}
            >
              {isDownloadingQrCode ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.shareModalSecondaryButtonText}>
                  {t('QR_Code').toUpperCase()}
                </Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity onPress={closeShareEnquiryModal}>
              <Text style={styles.cancelText}>{t('cancel')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal
        visible={!!qrPreviewPath}
        animationType="fade"
        transparent
        onRequestClose={() => setQrPreviewPath(null)}
      >
        <View style={styles.centeredModalOverlay}>
          <View style={styles.qrPreviewSheet}>
            <Text style={styles.shareModalTitle}>{t('rn_enquiry_qr_code')}</Text>
            {qrPreviewPath ? (
              <Image
                source={{uri: `file://${qrPreviewPath}`}}
                style={styles.qrPreviewImage}
                resizeMode="contain"
              />
            ) : null}
            <Text style={styles.shareModalSubtitle}>
              {t('rn_qr_code_saved_to_your_device_storage')}
            </Text>
            <TouchableOpacity
              style={styles.shareModalPrimaryButton}
              onPress={async () => {
                if (!qrPreviewPath) {
                  return;
                }
                try {
                  await Share.share({url: `file://${qrPreviewPath}`});
                } catch {
                  // ignore share cancellation errors
                }
              }}
            >
              <Text style={styles.shareModalPrimaryButtonText}>{t('rn_share')}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setQrPreviewPath(null)}>
              <Text style={styles.cancelText}>{t('close')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal
        visible={isServiceTypeModalOpen}
        animationType="fade"
        transparent
        onRequestClose={() => setIsServiceTypeModalOpen(false)}
      >
        <Pressable
          style={styles.centeredModalOverlay}
          onPress={() => setIsServiceTypeModalOpen(false)}
        >
          <Pressable style={styles.serviceModalBox} onPress={() => {}}>
            <View style={styles.serviceSearchWrap}>
              <TextInput
                style={styles.serviceSearchInput}
                placeholder={t('rn_search_2')}
                placeholderTextColor="#757575"
                value={serviceTypeSearch}
                onChangeText={setServiceTypeSearch}
              />
              <Ionicons name="search-outline" size={ms(26)} color="#8a8f98" />
            </View>
            {isServiceTypeLoading ? (
              <ActivityIndicator
                color={THEME_PRIMARY}
                size="small"
                style={styles.suggestionLoader}
              />
            ) : (
              <ScrollView style={styles.serviceModalScroll}>
                {displayedServiceTree.map(node => renderServiceNode(node, 0))}
                {displayedServiceTree.length === 0 ? (
                  <Text style={styles.emptyText}>
                    {serviceTypeError || 'No service types found.'}
                  </Text>
                ) : null}
              </ScrollView>
            )}
          </Pressable>
        </Pressable>
      </Modal>

      {/* Java: dialog_searchable_spinner_tasktag -- the shared searchable dialog. */}
      <SearchPickerModal
        visible={isTaskTagModalOpen}
        title={t('select_task_tag')}
        options={taskTags}
        loading={isTaskTagLoading}
        emptyText="No task tags found."
        onSelect={option => {
          const tag = taskTags.find(t => t.id === option.id);
          if (tag) {
            setSelectedTaskTag(tag);
          }
          setIsTaskTagModalOpen(false);
        }}
        onClose={() => setIsTaskTagModalOpen(false)}
      />

      <EditCustomerModal
        visible={isEditCustomerModalOpen}
        ownerId={ownerId}
        customer={customerBeingEdited}
        onClose={() => setIsEditCustomerModalOpen(false)}
        onUpdated={updatedCustomer => {
          setIsEditCustomerModalOpen(false);
          setSelectedCustomer(updatedCustomer as CustomerLookupItem);
          void fetchCustomers(true);
        }}
      />

      <AddTaskModal
        visible={isAddTaskModalOpen}
        onClose={() => setIsAddTaskModalOpen(false)}
        ownerId={ownerId}
        initialValues={addTaskInitialValues}
      />
      {customerDetailsOverlay}
    </View>
    </>
  );
};


export default CRMScreen;