// src/screens/admin/EditEmployeeModal.tsx
//
// Maps to Java's UM/EditEmpFragment (layout edit_emp_profile): loads the
// employee via UM_EmployeeList/GetEmployeeDetailsForUpdate, lets the owner
// change name, contact, designation / zone / manager, address, landmark,
// joining date, e-mail and KYC document, and posts
// UM_EmployeeList/UpdateEmployeeDetails.
import React, {useCallback, useEffect, useState} from 'react';
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import Modal from '../../components/AppModal';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {numpadAccessoryId} from '../../components/NumpadDoneBar';
import HoloDatePickerDialog from '../../components/HoloDatePickerDialog';
import {OutlinedInput, OutlinedSelect} from '../../components/OutlinedInput';
import {pick, types as pickerTypes} from '@react-native-documents/picker';
import RNFS from 'react-native-fs';
import SearchPickerModal, {type PickerOption} from '../../components/SearchPickerModal';
import PlaceSearchModal from '../../components/PlaceSearchModal';
import {COLORS} from '../../theme/theme';
import {ms, sp, useAppHeaderHeight} from '../../utils/responsive';
import {ensureSuccess} from '../../utils/apiResponse';
import {
  getEmpDetailsForEdit,
  getKycList,
  updateEmpDetails,
} from '../../api/umEmployeeList/umEmployeeListService';
import {getDesignationType} from '../../api/umDesignations/umDesignationsService';
import {getAllZoneList, getManagerListByServzone} from '../../api/umServiceZone/umServiceZoneService';
import {showFailureMsg, showSuccessMsg} from '../../utils/toast';
import {usePdfDownload} from '../../hooks/usePdfDownload';
import {useTranslation} from 'react-i18next';
import {tr} from '../../i18n/tr';
import { toText } from '../../utils/toText';
import {PhonePrefixOverlay, phonePrefixPadding} from '../../components/PhonePrefix';
import {sanitizePhoneInput, splitPhone} from '../../utils/phone';

type Props = {
  visible: boolean;
  ownerId: number;
  /** EmployeeNumber of the employee being edited. */
  employeeNumber: number;
  /** Names from the list row, shown until the owner picks something else. */
  designationName?: string;
  zoneName?: string;
  onClose: () => void;
  onUpdated: () => void;
};

type PickerKind = 'designation' | 'zone' | 'manager' | 'kyc';

const MAX_DOC_BYTES = 6 * 1024 * 1024;

const rows = <T,>(response: unknown): T[] => {
  const data = (response as {ResultData?: unknown} | null)?.ResultData;
  return Array.isArray(data) ? (data as T[]) : [];
};

// "2024-05-01T00:00:00" -> "01-05-2024" (Java shows dd-MM-yyyy).
const toDisplayDate = (value: unknown): string => {
  const text = toText(value).trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(text);
  return match ? `${match[3]}-${match[2]}-${match[1]}` : '';
};

// "01-05-2024" -> "2024-05-01T00:00:00"
const toApiDate = (value: string): string | undefined => {
  const match = /^(\d{2})-(\d{2})-(\d{4})$/.exec(value.trim());
  return match ? `${match[3]}-${match[2]}-${match[1]}T00:00:00` : undefined;
};

// "01-05-2024" -> Date for the calendar; today when the field is empty.
const toPickerDate = (value: string): Date => {
  const iso = toApiDate(value);
  return iso ? new Date(iso) : new Date();
};

const formatDate = (date: Date): string =>
  `${String(date.getDate()).padStart(2, '0')}-${String(date.getMonth() + 1).padStart(2, '0')}-${date.getFullYear()}`;

// Java's android:digits on the name fields: letters only.
const lettersOnly = (text: string) => text.replace(/[^A-Za-z]/g, '');

const EMAIL_PATTERN = /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/;

type FormValues = {
  firstName: string;
  lastName: string;
  hasContactNo: boolean;
  contactNo: string;
  email: string;
  joiningDate: string;
};

// Same checks as Java's EditEmpFragment btnUpdate; returns the translation key of the first one that fails.
const getFormErrorKey = ({firstName, lastName, hasContactNo, contactNo, email, joiningDate}: FormValues): string | null => {
  if (!firstName.trim()) return 'rn_please_enter_first_name';
  if (firstName.includes(' ')) return 'rn_space_is_not_allowed_in_first_name';
  if (!lastName.trim()) return 'rn_please_enter_last_name';
  if (lastName.includes(' ')) return 'rn_space_is_not_allowed_in_last_name';
  if (hasContactNo && !/^\d{10,12}$/.test(contactNo.trim())) return 'rn_please_enter_a_valid_contact_number';
  if (email.trim() && !EMAIL_PATTERN.test(email.trim())) return 'please_enter_valid_emailid';
  if (joiningDate.trim() && !toApiDate(joiningDate)) return 'rn_joining_date_must_be_dd_mm_yyyy';
  return null;
};

const toOption = (id: unknown, label: unknown): PickerOption => ({id: Number(id) || 0, label: toText(label)});

// Loads the list behind one of the four pickers (empty labels are dropped by the caller).
const fetchPickerOptions = async (
  kind: PickerKind,
  ownerId: number,
  userGroupCodeId: number,
  zoneId: number,
): Promise<PickerOption[]> => {
  switch (kind) {
    case 'designation': {
      const response = await getDesignationType({OwnerId: ownerId});
      return rows<{DesigationId?: number; DesigationName?: string; DesigationTypeId?: number}>(response)
        // Java lists only the designations whose type is the employee's role.
        .filter(row => !!row.DesigationTypeId && row.DesigationTypeId === userGroupCodeId)
        .map(row => toOption(row.DesigationId, row.DesigationName));
    }
    case 'zone': {
      const response = await getAllZoneList({UserId: ownerId});
      return rows<{ZoneServiceId?: number; ZoneName?: string}>(response).map(row => toOption(row.ZoneServiceId, row.ZoneName));
    }
    case 'manager': {
      const response = await getManagerListByServzone({UserId: ownerId, ServiceZoneId: zoneId});
      return rows<{EmployeeNumber?: number; FirstName?: string; LastName?: string}>(response).map(row =>
        toOption(row.EmployeeNumber, `${row.FirstName ?? ''} ${row.LastName ?? ''}`.trim()),
      );
    }
    default: {
      const response = await getKycList({UserId: ownerId});
      return rows<{DocTypeId?: number; DocTypeName?: string}>(response).map(row => toOption(row.DocTypeId, row.DocTypeName));
    }
  }
};

// A prefilled option carries a placeholder label until the user re-picks one; show that as empty.
const pillLabel = (option: PickerOption | null, placeholderLabel: string): string =>
  option?.label === placeholderLabel ? '' : option?.label ?? '';

const getPickerTitle = (picker: PickerKind | null): string => {
  switch (picker) {
    case 'designation':
      return tr('Select Designation');
    case 'zone':
      return 'Select Zone';
    case 'manager':
      return 'Select Manager';
    default:
      return 'Select Document';
  }
};

const getAttachmentLabel = (attachment: {name: string; ext: string} | null): string => {
  if (!attachment) {
    return tr('Choose .pdf, .jpeg, .jpg, .png, .xlsx, .txt, .zip, etc. max file size is 6 MB');
  }
  const extension = attachment.ext ? `.${attachment.ext}` : '';
  return `${attachment.name}${extension}`;
};

const optionOrNull = (id: unknown, label: string): PickerOption | null => (Number(id) ? {id: Number(id), label} : null);

const extractEmployeeData = (response: unknown): Record<string, unknown> =>
  (rows<Record<string, unknown>>(response)[0] ??
    (response as {ResultData?: Record<string, unknown>} | null)?.ResultData ??
    {}) as Record<string, unknown>;

const splitFileName = (name: string) => {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? {name: name.slice(0, dot), ext: name.slice(dot + 1)} : {name, ext: ''};
};

const isPickerCancel = (error: unknown) => {
  const code = (error as {code?: string} | null)?.code;
  return code === 'DOCUMENT_PICKER_CANCELED' || code === 'OPERATION_CANCELED';
};

const EditEmployeeModal: React.FC<Props> = ({
  visible,
  ownerId,
  employeeNumber,
  designationName = '',
  zoneName = '',
  onClose,
  onUpdated,
}) => {
  const {t} = useTranslation();
  const pdf = usePdfDownload();
  const insets = useSafeAreaInsets();
  const headerHeight = useAppHeaderHeight();
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  // Android only: the card drops its bottom-bar gap while typing. On iOS the ScrollView's
  // keyboard insets keep the focused field visible without moving the card.
  useEffect(() => {
    if (Platform.OS === 'ios') return;
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboardOpen(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardOpen(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [contactNo, setContactNo] = useState('');
  // Java shows Contact No only when the employee already has one (txtInputContactNo).
  const [hasContactNo, setHasContactNo] = useState(false);
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [placeSearchOpen, setPlaceSearchOpen] = useState(false);
  const [landmark, setLandmark] = useState('');
  const [joiningDate, setJoiningDate] = useState('');
  const [designation, setDesignation] = useState<PickerOption | null>(null);
  const [zone, setZone] = useState<PickerOption | null>(null);
  const [manager, setManager] = useState<PickerOption | null>(null);
  const [kycType, setKycType] = useState<PickerOption | null>(null);
  const [kycDocName, setKycDocName] = useState('');
  const [userGroupCodeId, setUserGroupCodeId] = useState(0);
  const [attachment, setAttachment] = useState<{name: string; base64: string; ext: string} | null>(null);

  const [picker, setPicker] = useState<PickerKind | null>(null);
  const [pickerOptions, setPickerOptions] = useState<PickerOption[]>([]);
  const [isPickerLoading, setIsPickerLoading] = useState(false);

  useEffect(() => {
    if (!visible || !employeeNumber) {
      return;
    }
    let active = true;
    setIsLoading(true);
    setAttachment(null);
    setKycType(null);
    setManager(null);
    getEmpDetailsForEdit({UserId: ownerId, EmployeeId: employeeNumber})
      .then(response => {
        if (!active) {
          return;
        }
        const data = extractEmployeeData(response);
        setFirstName(toText(data.FirstnameM));
        setLastName(toText(data.LastnameM));
        setHasContactNo(data.ContactNo != null && toText(data.ContactNo).trim() !== '');
        setContactNo(splitPhone(toText(data.ContactNo)).number);
        setEmail(toText(data.EmailId));
        setAddress(toText(data.EmpAddress));
        setLandmark(toText(data.LandMark));
        setJoiningDate(toDisplayDate(data.JoiningDate));
        setUserGroupCodeId(Number(data.UserGroupCodeId) || 0);
        setDesignation(optionOrNull(data.DesignationId, designationName || 'Designation'));
        setZone(optionOrNull(data.ServiceZoneMId, zoneName || 'Zone'));
        setManager(optionOrNull(data.ManagerId, 'Manager'));
        setKycType(optionOrNull(data.EmpDocType, toText(data.EmpDocument ?? 'Document')));
        setKycDocName(toText(data.EmpDocument));
      })
      .catch(error => {
        showFailureMsg(error instanceof Error ? error.message : tr('Unable to load employee details.'));
      })
      .finally(() => active && setIsLoading(false));
    return () => {
      active = false;
    };
    // designationName / zoneName only label the prefill; not reload triggers.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, ownerId, employeeNumber]);

  const openPicker = useCallback(
    async (kind: PickerKind) => {
      if (kind === 'manager' && !zone) {
        showFailureMsg(t('rn_please_select_a_zone_first'));
        return;
      }
      setPicker(kind);
      setPickerOptions([]);
      setIsPickerLoading(true);
      try {
        const options = await fetchPickerOptions(kind, ownerId, userGroupCodeId, zone?.id ?? 0);
        setPickerOptions(options.filter(option => option.label));
      } catch {
        setPickerOptions([]);
      } finally {
        setIsPickerLoading(false);
      }
    },
    [ownerId, userGroupCodeId, zone],
  );

  const handlePick = (option: PickerOption) => {
    if (picker === 'designation') {
      setDesignation(option);
    } else if (picker === 'zone') {
      setZone(option);
      setManager(null); // managers belong to a zone
    } else if (picker === 'manager') {
      setManager(option);
    } else if (picker === 'kyc') {
      setKycType(option);
      setKycDocName(option.label);
    }
    setPicker(null);
  };

  const attachFile = async () => {
    try {
      const [file] = await pick({type: [pickerTypes.allFiles]});
      if (!file) {
        return;
      }
      if (typeof file.size === 'number' && file.size > MAX_DOC_BYTES) {
        showFailureMsg(t('rn_file_size_must_be_6_mb_or_less'));
        return;
      }
      const base64 = await RNFS.readFile(file.uri, 'base64');
      setAttachment({...splitFileName(file.name || 'document'), base64});
    } catch (error) {
      if (!isPickerCancel(error)) {
        showFailureMsg(t('rn_unable_to_attach_this_file'));
      }
    }
  };

  const handleUpdate = async () => {
    const errorKey = getFormErrorKey({firstName, lastName, hasContactNo, contactNo, email, joiningDate});
    if (errorKey) {
      showFailureMsg(t(errorKey));
      return;
    }

    setIsSubmitting(true);
    try {
      ensureSuccess(
        await updateEmpDetails({
          FristName: firstName.trim(),
          LastName: lastName.trim(),
          ContactM: contactNo.trim(),
          EmailId: email.trim(),
          DesigationName: designation?.label,
          DesignationId: designation?.id ?? 0,
          ServiceZoneMId: zone?.id ?? 0,
          ManagerId: manager?.id ?? 0,
          UserGroupCode: userGroupCodeId,
          RoleAutoId: userGroupCodeId,
          EmpAddress: address.trim(),
          JoiningDate: toApiDate(joiningDate),
          CreatedBy: ownerId,
          UserId: ownerId,
          EmployeeNumber: employeeNumber,
          LandMark: landmark.trim(),
          LocationId: zone?.id ?? 0,
          EmpDocumentType: kycType?.id ?? 0,
          EmpDoc: kycDocName,
          ...(attachment
            ? {
                EmployeeDocumentBase64: attachment.base64,
                EmployeeDocumentName: attachment.name,
                EmployeeDocumentFileType: `.${attachment.ext}`,
              }
            : {}),
        } as unknown as Parameters<typeof updateEmpDetails>[0]),
      );
      showSuccessMsg(t('profile_updated_successfully'));
      onUpdated();
      onClose();
    } catch (error) {
      showFailureMsg(error instanceof Error ? error.message : tr('Unable to update profile.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  // bg_spinner: outlined pill with a down arrow.
  const pill = (value: string, placeholder: string, onPress: () => void) => (
    <TouchableOpacity style={styles.spinner} onPress={onPress}>
      <Text style={value ? styles.spinnerValue : styles.spinnerHint} numberOfLines={1}>
        {value || placeholder}
      </Text>
      <Ionicons name="chevron-down" size={ms(18)} color={COLORS.ink} />
    </TouchableOpacity>
  );

  // TextInputLayoutStyle: the hint floats onto the border once the field has text.
  const input = (
    value: string,
    onChangeText: (text: string) => void,
    placeholder: string,
    extra: Partial<React.ComponentProps<typeof TextInput>> = {},
  ) => (
    <OutlinedInput
      style={styles.input}
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor={COLORS.lightGray}
      {...extra}
    />
  );

  // Java's card leaves the toolbar and the bottom bar visible around it.
  const bottomBarHeight = Math.max(insets.bottom, ms(4)) + ms(58);

  // Same role rules as EditEmpFragment: sub-admin (7) hides designation, zone
  // and manager; zone head / HR / accountant (3, 5, 6) hide zone and manager;
  // manager (4) hides manager.
  const showDesignation = userGroupCodeId !== 7;
  const showZone = ![3, 5, 6, 7].includes(userGroupCodeId);
  const showManager = ![3, 4, 5, 6, 7].includes(userGroupCodeId);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? undefined : 'padding'}>
        {/* The gaps live on the card: KeyboardAvoidingView overwrites its own paddingBottom. */}
        <View style={[styles.card, {marginTop: headerHeight + ms(5), marginBottom: keyboardOpen ? 0 : bottomBarHeight}]}>
          <ScrollView keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets showsVerticalScrollIndicator={false}>
            <View style={styles.header}>
              <Text style={styles.headerTitle}>{t('edit_profile')}</Text>
              <TouchableOpacity onPress={onClose} hitSlop={12}>
                <Ionicons name="close" size={ms(28)} color="#fff" />
              </TouchableOpacity>
            </View>
            {isLoading ? (
              <ActivityIndicator style={styles.loader} color={COLORS.primary} size="large" />
            ) : (
              <View style={styles.body}>
                <Text style={[styles.section, styles.firstSection]}>{t('emp_details_title')}</Text>
                {input(firstName, text => setFirstName(lettersOnly(text)), 'First Name', {maxLength: 16, autoCapitalize: 'sentences'})}
                {input(lastName, text => setLastName(lettersOnly(text)), 'Last Name', {maxLength: 16, autoCapitalize: 'sentences'})}
                {hasContactNo && (
                  <View>
                    {input(contactNo, text => setContactNo(sanitizePhoneInput(text)), 'Contact No', {keyboardType: 'number-pad', inputAccessoryViewID: numpadAccessoryId('number-pad'), maxLength: 12, style: [styles.input, {paddingLeft: phonePrefixPadding(ms(16))}]})}
                    <PhonePrefixOverlay left={ms(16)} bottom={ms(26)} />
                  </View>
                )}
                {showDesignation && pill(pillLabel(designation, 'Designation'), 'Select Designation', () => openPicker('designation'))}
                {showZone && pill(pillLabel(zone, 'Zone'), 'Select Zone', () => openPicker('zone'))}
                {/* Java's manager spinner has no hint: it stays blank until one is picked. */}
                {showManager && pill(pillLabel(manager, 'Manager'), '', () => openPicker('manager'))}

                <Text style={styles.section}>{t('rn_other_details')}</Text>
                {/* tapping the address opens the Google Places search */}
                <OutlinedSelect label="Address" value={address} style={styles.input} onPress={() => setPlaceSearchOpen(true)} />
                {input(landmark, setLandmark, 'Landmark', {maxLength: 40})}
                <Pressable style={styles.dateField} onPress={() => setDatePickerOpen(true)}>
                  <Text style={joiningDate ? styles.dateValue : styles.dateHint}>{joiningDate || 'Joining Date'}</Text>
                  <Ionicons name="calendar-outline" size={ms(30)} color={COLORS.primary} />
                  {joiningDate ? <Text style={styles.floatLabel}>Joining Date</Text> : null}
                </Pressable>
                {input(email, setEmail, 'E-Mail ID', {keyboardType: 'email-address', autoCapitalize: 'none', maxLength: 40})}

                <Text style={styles.section}>{t('rn_kyc_details')}</Text>
                {pill(kycType?.label ?? '', 'Please Select Document', () => openPicker('kyc'))}
                <Text style={styles.section}>{t('rn_attach_file')}</Text>
                {/* Existing KYC document link (Java's docTinyUrl, Linkify'd), opened in-app. */}
                {/^https?:\/\//i.test(kycDocName) ? (
                  <Text style={styles.docLink} onPress={() => pdf.openFile(kycDocName, 'KYC_Document')}>
                    {kycDocName}
                  </Text>
                ) : null}
                <TouchableOpacity style={styles.uploadBox} onPress={attachFile}>
                  <Text style={styles.uploadText}>{getAttachmentLabel(attachment)}</Text>
                </TouchableOpacity>

                <TouchableOpacity style={styles.updateButton} onPress={handleUpdate} disabled={isSubmitting}>
                  {isSubmitting ? (
                    <ActivityIndicator color="#fff" size="small" />
                  ) : (
                    <Text style={styles.updateText}>{t('update').toUpperCase()}</Text>
                  )}
                </TouchableOpacity>
                <TouchableOpacity style={styles.cancelButton} onPress={onClose}>
                  <Text style={styles.cancelText}>{t('cancel')}</Text>
                </TouchableOpacity>
              </View>
            )}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>

      <HoloDatePickerDialog
        visible={datePickerOpen}
        value={toPickerDate(joiningDate)}
        maximumDate={new Date()}
        onConfirm={date => {
          setJoiningDate(formatDate(date));
          setDatePickerOpen(false);
        }}
        onCancel={() => setDatePickerOpen(false)}
      />
      <PlaceSearchModal
        visible={placeSearchOpen}
        onClose={() => setPlaceSearchOpen(false)}
        onSelect={place => {
          setAddress(place.address);
          setPlaceSearchOpen(false);
        }}
      />
      <SearchPickerModal
        visible={picker !== null}
        title={getPickerTitle(picker)}
        options={pickerOptions}
        loading={isPickerLoading}
        // dialog_searchable_spinner_designation: the white box is only as tall as its rows.
        wrapContent={picker === 'designation'}
        mutedTitle={picker === 'designation'}
        emptyText={picker === 'designation' ? '' : undefined}
        onSelect={handlePick}
        onClose={() => setPicker(null)}
      />

      {/* In-app download overlay and PDF viewer for the KYC document. */}
      {pdf.modals}
    </Modal>
  );
};

// Sizes follow edit_emp_profile.xml.
const styles = StyleSheet.create({
  screen: {flex: 1},
  card: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: ms(25),
    borderTopRightRadius: ms(25),
    overflow: 'hidden',
    elevation: 16,
  },
  header: {
    backgroundColor: '#353935',
    borderRadius: ms(20),
    height: ms(60),
    paddingLeft: ms(20),
    paddingRight: ms(22),
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerTitle: {color: '#fff', fontSize: sp(22)},
  loader: {marginVertical: ms(40)},
  body: {paddingHorizontal: ms(20), paddingBottom: ms(20)},
  section: {fontSize: sp(14), fontWeight: '700', color: '#000', marginLeft: ms(2), marginBottom: ms(14)},
  firstSection: {marginTop: ms(14), marginBottom: ms(20)},
  input: {
    borderWidth: 1,
    borderColor: '#949494',
    borderRadius: ms(24),
    paddingHorizontal: ms(16),
    paddingVertical: 0,
    height: ms(42),
    fontSize: sp(16),
    color: COLORS.ink,
    marginBottom: ms(26),
  },
  spinner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: COLORS.lightGray,
    borderRadius: ms(24),
    paddingHorizontal: ms(12),
    height: ms(40),
    marginBottom: ms(26),
  },
  spinnerValue: {flex: 1, fontSize: sp(14), color: COLORS.ink},
  spinnerHint: {flex: 1, fontSize: sp(14), color: '#686868'},
  dateField: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#949494',
    borderRadius: ms(24),
    paddingLeft: ms(16),
    paddingRight: ms(14),
    height: ms(42),
    marginBottom: ms(26),
  },
  dateValue: {fontSize: sp(16), color: COLORS.ink},
  dateHint: {fontSize: sp(16), color: COLORS.lightGray},
  floatLabel: {
    position: 'absolute',
    top: -ms(8),
    left: ms(14),
    paddingHorizontal: ms(4),
    backgroundColor: '#fff',
    fontSize: sp(12),
    color: COLORS.lightGray,
  },
  docLink: {fontSize: sp(16), color: '#1a73e8', textDecorationLine: 'underline', marginBottom: ms(10)},
  uploadBox: {borderWidth: 1, borderStyle: 'dashed', borderColor: '#A9A9A9', padding: ms(10), marginTop: ms(10)},
  uploadText: {fontSize: sp(16), color: '#000'},
  updateButton: {
    backgroundColor: '#353935',
    borderRadius: ms(34),
    height: ms(48),
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: ms(10),
    elevation: 3,
  },
  updateText: {color: '#fff', fontWeight: '500', fontSize: sp(18)},
  cancelButton: {alignSelf: 'center', paddingVertical: ms(14), paddingHorizontal: ms(20), marginTop: ms(20)},
  cancelText: {color: COLORS.primary, fontSize: sp(18), fontWeight: '500'},
});

export default EditEmployeeModal;