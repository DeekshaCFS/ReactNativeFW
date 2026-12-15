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
import {pick, types as pickerTypes} from '@react-native-documents/picker';
import RNFS from 'react-native-fs';
import SearchPickerModal, {type PickerOption} from '../../components/SearchPickerModal';
import PlaceSearchModal from '../../components/PlaceSearchModal';
import {COLORS} from '../../theme/theme';
import {ms, sp, vs} from '../../utils/responsive';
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
  const text = String(value ?? '').trim();
  const match = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return match ? `${match[3]}-${match[2]}-${match[1]}` : '';
};

// "01-05-2024" -> "2024-05-01T00:00:00"
const toApiDate = (value: string): string | undefined => {
  const match = value.trim().match(/^(\d{2})-(\d{2})-(\d{4})$/);
  return match ? `${match[3]}-${match[2]}-${match[1]}T00:00:00` : undefined;
};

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

const toOption = (id: unknown, label: unknown): PickerOption => ({id: Number(id) || 0, label: String(label ?? '')});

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
      return rows<{DesigationId?: number; DesigationName?: string; UserGroupCodeId?: number}>(response)
        .filter(row => !userGroupCodeId || !row.UserGroupCodeId || row.UserGroupCodeId === userGroupCodeId)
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
        setFirstName(String(data.FirstnameM ?? ''));
        setLastName(String(data.LastnameM ?? ''));
        setHasContactNo(data.ContactNo != null && String(data.ContactNo).trim() !== '');
        setContactNo(String(data.ContactNo ?? '').replace('+91-', ''));
        setEmail(String(data.EmailId ?? ''));
        setAddress(String(data.EmpAddress ?? ''));
        setLandmark(String(data.LandMark ?? ''));
        setJoiningDate(toDisplayDate(data.JoiningDate));
        setUserGroupCodeId(Number(data.UserGroupCodeId) || 0);
        setDesignation(optionOrNull(data.DesignationId, designationName || 'Designation'));
        setZone(optionOrNull(data.ServiceZoneMId, zoneName || 'Zone'));
        setManager(optionOrNull(data.ManagerId, 'Manager'));
        setKycType(optionOrNull(data.EmpDocType, String(data.EmpDocument ?? 'Document')));
        setKycDocName(String(data.EmpDocument ?? ''));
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

  const pill = (value: string, placeholder: string, onPress: () => void) => (
    <TouchableOpacity style={styles.pill} onPress={onPress}>
      <Text style={value ? styles.pillValue : styles.pillPlaceholder} numberOfLines={1}>
        {value || placeholder}
      </Text>
      <Ionicons name="chevron-down" size={sp(16)} color="#8a8f98" />
    </TouchableOpacity>
  );

  const input = (
    value: string,
    onChangeText: (text: string) => void,
    placeholder: string,
    extra: Partial<React.ComponentProps<typeof TextInput>> = {},
  ) => (
    <TextInput
      style={styles.input}
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor="#9aa0a6"
      {...extra}
    />
  );

  // Same role rules as EditEmpFragment: sub-admin (7) hides designation, zone
  // and manager; zone head / HR / accountant (3, 5, 6) hide zone and manager;
  // manager (4) hides manager.
  const showDesignation = userGroupCodeId !== 7;
  const showZone = ![3, 5, 6, 7].includes(userGroupCodeId);
  const showManager = ![3, 4, 5, 6, 7].includes(userGroupCodeId);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.screen}>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>{t('edit_profile')}</Text>
          <TouchableOpacity onPress={onClose} hitSlop={12}>
            <Ionicons name="close" size={sp(24)} color="#fff" />
          </TouchableOpacity>
        </View>
        {isLoading ? (
          <ActivityIndicator style={styles.loader} color={COLORS.primary} size="large" />
        ) : (
          <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
              <Text style={styles.section}>{t('emp_details_title')}</Text>
              {input(firstName, setFirstName, 'First Name')}
              {input(lastName, setLastName, 'Last Name')}
              {hasContactNo && input(contactNo, setContactNo, 'Contact No', {keyboardType: 'phone-pad', maxLength: 12})}
              {showDesignation && pill(pillLabel(designation, 'Designation'), 'Select Designation', () => openPicker('designation'))}
              {showZone && pill(pillLabel(zone, 'Zone'), 'Select Zone', () => openPicker('zone'))}
              {showManager && pill(pillLabel(manager, 'Manager'), 'Select Manager', () => openPicker('manager'))}

              <Text style={styles.section}>{t('rn_other_details')}</Text>
              {/* tapping the address opens the Google Places search */}
              <Pressable onPress={() => setPlaceSearchOpen(true)}>
                <View pointerEvents="none">
                  {input(address, setAddress, 'Address', {editable: false})}
                </View>
              </Pressable>
              {input(landmark, setLandmark, 'Landmark')}
              {input(joiningDate, setJoiningDate, 'Joining Date (DD-MM-YYYY)')}
              {input(email, setEmail, 'E-Mail ID', {keyboardType: 'email-address', autoCapitalize: 'none'})}

              <Text style={styles.section}>{t('rn_kyc_details')}</Text>
              {pill(kycType?.label ?? '', 'Please Select Document', () => openPicker('kyc'))}
              <Text style={styles.label}>{t('rn_attach_file')}</Text>
              <TouchableOpacity style={styles.pill} onPress={attachFile}>
                <Text style={attachment ? styles.pillValue : styles.pillPlaceholder} numberOfLines={1}>
                  {getAttachmentLabel(attachment)}
                </Text>
              </TouchableOpacity>
              {/* Existing KYC document link (Java's docTinyUrl, Linkify'd), opened in-app. */}
              {/^https?:\/\//i.test(kycDocName) ? (
                <Text
                  style={styles.docLink}
                  numberOfLines={1}
                  onPress={() => pdf.openFile(kycDocName, 'KYC_Document')}>
                  {kycDocName}
                </Text>
              ) : null}

              <TouchableOpacity style={styles.updateButton} onPress={handleUpdate} disabled={isSubmitting}>
                {isSubmitting ? (
                  <ActivityIndicator color="#fff" size="small" />
                ) : (
                  <Text style={styles.updateText}>{t('update').toUpperCase()}</Text>
                )}
              </TouchableOpacity>
              <TouchableOpacity onPress={onClose}>
                <Text style={styles.cancelText}>{t('cancel')}</Text>
              </TouchableOpacity>
            </ScrollView>
          </KeyboardAvoidingView>
        )}
      </View>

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
        onSelect={handlePick}
        onClose={() => setPicker(null)}
      />

      {/* In-app download overlay and PDF viewer for the KYC document. */}
      {pdf.modals}
    </Modal>
  );
};

const styles = StyleSheet.create({
  flex: {flex: 1},
  screen: {flex: 1, backgroundColor: '#FFFFFF'},
  header: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: ms(16),
    paddingVertical: ms(14),
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerTitle: {color: '#fff', fontSize: sp(18), fontWeight: '700'},
  loader: {marginTop: vs(40)},
  body: {padding: ms(16), paddingBottom: vs(40)},
  section: {fontSize: sp(15), fontWeight: '700', color: COLORS.primary, marginTop: vs(8), marginBottom: vs(8)},
  label: {fontSize: sp(12), color: '#6B7280', marginBottom: vs(4)},
  input: {
    borderWidth: 1,
    borderColor: '#d5d7db',
    borderRadius: ms(24),
    paddingHorizontal: ms(16),
    height: ms(46),
    fontSize: sp(13),
    color: '#222',
    marginBottom: vs(12),
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#d5d7db',
    borderRadius: ms(24),
    paddingHorizontal: ms(16),
    height: ms(46),
    marginBottom: vs(12),
  },
  pillValue: {flex: 1, fontSize: sp(13), color: '#222'},
  pillPlaceholder: {flex: 1, fontSize: sp(13), color: '#9aa0a6'},
  docLink: {fontSize: sp(13), color: '#1a73e8', textDecorationLine: 'underline', marginTop: vs(6)},
  updateButton: {
    backgroundColor: COLORS.primary,
    borderRadius: ms(24),
    height: ms(48),
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: vs(12),
  },
  updateText: {color: '#fff', fontWeight: '700', fontSize: sp(14)},
  cancelText: {textAlign: 'center', color: '#6B7280', marginTop: vs(14), fontSize: sp(13)},
});

export default EditEmployeeModal;