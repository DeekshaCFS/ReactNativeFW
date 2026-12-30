// src/screens/admin/DealersTab.tsx
//
// CRM > Dealers tab. UI only for now: the list lives in memory and nothing is sent to the
// server yet. Layout follows the Customers tab (search row with an add button, then cards)
// and the Add Dealer / Edit Dealer forms from the web portal.
import React, {useMemo, useState} from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import Modal from '../../components/AppModal';
import OutlinedInput from '../../components/OutlinedInput';
import {numpadAccessoryId} from '../../components/NumpadDoneBar';
import {PhonePrefixOverlay, phonePrefixPadding} from '../../components/PhonePrefix';
import {EnquiryIcon} from '../../components/FabIcons';
import {COLORS} from '../../theme/theme';
import {ms, sp} from '../../utils/responsive';
import {sanitizePhoneInput} from '../../utils/phone';
import {showFailureMsg, showSuccessMsg} from '../../utils/toast';
import {tr} from '../../i18n/tr';
import {taskStyles} from './AddTaskModal';
import {normalizePhone, styles as crmStyles} from './crmShared';

export type Dealer = {
  id: number;
  dealerName: string;
  dealerCode: string;
  contactPerson: string;
  phone: string;
  email: string;
  companyName: string;
  address: string;
  state: string;
  city: string;
  pincode: string;
  website: string;
};

type DealerForm = Omit<Dealer, 'id'>;

const EMPTY_FORM: DealerForm = {
  dealerName: '',
  dealerCode: '',
  contactPerson: '',
  phone: '',
  email: '',
  companyName: '',
  address: '',
  state: '',
  city: '',
  pincode: '',
  website: '',
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type FieldProps = {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  required?: boolean;
  phone?: boolean;
  multiline?: boolean;
  keyboardType?: 'default' | 'email-address' | 'number-pad' | 'url';
  maxLength?: number;
  half?: boolean;
};

const Field = ({label, value, onChangeText, required, phone, multiline, keyboardType = 'default', maxLength, half}: FieldProps) => {
  const text = required ? `${label} *` : label;
  const numeric = phone || keyboardType === 'number-pad';
  return (
    <View style={half ? styles.halfWrap : styles.fieldFull}>
      <OutlinedInput
        style={[
          taskStyles.pillInput,
          {paddingHorizontal: ms(14)},
          phone ? {paddingLeft: phonePrefixPadding(ms(14))} : null,
          multiline ? styles.multiline : null,
        ]}
        placeholder={text}
        placeholderTextColor={COLORS.lightGray}
        value={value}
        onChangeText={phone ? (v: string) => onChangeText(sanitizePhoneInput(v, maxLength ?? 12)) : onChangeText}
        keyboardType={phone ? 'number-pad' : keyboardType}
        inputAccessoryViewID={numeric ? numpadAccessoryId('number-pad') : undefined}
        maxLength={phone ? maxLength ?? 12 : maxLength}
        autoCapitalize={keyboardType === 'email-address' || keyboardType === 'url' ? 'none' : undefined}
        multiline={multiline}
      />
      {phone ? <PhonePrefixOverlay left={ms(14)} /> : null}
    </View>
  );
};

type DealerFormModalProps = {
  visible: boolean;
  dealer: Dealer | null; // null = add
  onClose: () => void;
  onSave: (form: DealerForm, id: number | null) => void;
};

const DealerFormModal = ({visible, dealer, onClose, onSave}: DealerFormModalProps) => {
  const isAdd = dealer === null;
  const [form, setForm] = useState<DealerForm>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  // Fill the form each time the sheet opens.
  React.useEffect(() => {
    if (!visible) return;
    setSaving(false);
    if (dealer) {
      const {id: _id, ...rest} = dealer;
      setForm(rest);
    } else {
      setForm(EMPTY_FORM);
    }
  }, [visible, dealer]);

  const set = (key: keyof DealerForm) => (text: string) => setForm(prev => ({...prev, [key]: text}));

  const submit = () => {
    if (!form.dealerName.trim()) return showFailureMsg(tr('Please enter dealer name'));
    if (!form.phone.trim()) return showFailureMsg(tr('Please enter phone number'));
    if (!form.email.trim()) return showFailureMsg(tr('Please enter email id'));
    if (!EMAIL_PATTERN.test(form.email.trim())) return showFailureMsg(tr('Please enter a valid email id'));
    if (!form.companyName.trim()) return showFailureMsg(tr('Please enter company name'));
    if (!form.address.trim()) return showFailureMsg(tr('Please enter address'));
    setSaving(true);
    onSave(form, dealer?.id ?? null);
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={taskStyles.modalSheet}>
          <View style={taskStyles.modalHeader}>
            <Text style={taskStyles.modalHeaderTitle}>{isAdd ? tr('Add Dealer') : tr('Edit Dealer')}</Text>
            <TouchableOpacity onPress={onClose}>
              <Ionicons name="close" style={taskStyles.modalCloseIcon} />
            </TouchableOpacity>
          </View>

          <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            <ScrollView contentContainerStyle={taskStyles.modalScrollContent} keyboardShouldPersistTaps="handled">
              <Text style={styles.sectionLabel}>{tr('Dealer Information')}</Text>

              <Field label={tr('Dealer Name')} required value={form.dealerName} onChangeText={set('dealerName')} />
              <Field label={tr('Dealer Code')} value={form.dealerCode} onChangeText={set('dealerCode')} />
              <Field label={tr('Contact Person')} value={form.contactPerson} onChangeText={set('contactPerson')} />
              <Field label={tr('Phone No.')} required phone value={form.phone} onChangeText={set('phone')} />
              <Field
                label={tr('Email ID')}
                required
                keyboardType="email-address"
                value={form.email}
                onChangeText={set('email')}
              />
              <Field label={tr('Company Name')} required value={form.companyName} onChangeText={set('companyName')} />
              <Field label={tr('Address')} required multiline value={form.address} onChangeText={set('address')} />

              <View style={styles.fieldRow}>
                <Field half label={tr('State')} value={form.state} onChangeText={set('state')} />
                <Field half label={tr('City')} value={form.city} onChangeText={set('city')} />
              </View>
              <View style={styles.fieldRow}>
                <Field
                  half
                  label={tr('Pincode')}
                  keyboardType="number-pad"
                  maxLength={6}
                  value={form.pincode}
                  onChangeText={text => set('pincode')(text.replace(/\D/g, ''))}
                />
                <Field half label={tr('Website')} keyboardType="url" value={form.website} onChangeText={set('website')} />
              </View>

              <TouchableOpacity style={styles.saveButton} onPress={submit} disabled={saving}>
                {saving ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <>
                    <View style={styles.saveButtonIconWrap}>
                      <EnquiryIcon size={ms(30)} color="#FFFFFF" />
                    </View>
                    <Text style={styles.saveButtonText}>{isAdd ? tr('ADD') : tr('UPDATE')}</Text>
                  </>
                )}
              </TouchableOpacity>

              <TouchableOpacity onPress={onClose}>
                <Text style={taskStyles.cancelText}>{tr('Cancel')}</Text>
              </TouchableOpacity>
            </ScrollView>
          </KeyboardAvoidingView>
        </View>
      </View>
    </Modal>
  );
};

const openCall = async (rawPhone: string) => {
  const phone = normalizePhone(rawPhone);
  if (!phone) return;
  try {
    await Linking.openURL(`tel:${phone}`);
  } catch {
    // No dialer (e.g. a simulator): nothing to do.
  }
};

export default function DealersTab() {
  const [dealers, setDealers] = useState<Dealer[]>([]);
  const [search, setSearch] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Dealer | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return dealers;
    return dealers.filter(d =>
      [d.dealerName, d.dealerCode, d.contactPerson, d.phone, d.companyName, d.email]
        .some(value => value.toLowerCase().includes(q)),
    );
  }, [dealers, search]);

  const openAdd = () => {
    setEditing(null);
    setFormOpen(true);
  };

  const openEdit = (dealer: Dealer) => {
    setEditing(dealer);
    setFormOpen(true);
  };

  const handleSave = (form: DealerForm, id: number | null) => {
    if (id === null) {
      setDealers(prev => [{id: Date.now(), ...form}, ...prev]);
      showSuccessMsg(tr('Dealer added successfully'));
    } else {
      setDealers(prev => prev.map(d => (d.id === id ? {id, ...form} : d)));
      showSuccessMsg(tr('Dealer updated successfully'));
    }
    setFormOpen(false);
  };

  const renderDealer = ({item}: {item: Dealer}) => {
    const subtitle = [item.dealerCode, item.contactPerson].filter(Boolean).join(' · ');
    const address = [item.address, item.city, item.state, item.pincode].filter(Boolean).join(', ');
    return (
      <TouchableOpacity style={styles.card} activeOpacity={0.8} onPress={() => openEdit(item)}>
        <Text style={styles.name} numberOfLines={1}>
          {item.dealerName}
        </Text>
        {subtitle ? (
          <Text style={styles.subtitle} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
        <View style={styles.addressRow}>
          <Text style={styles.address} numberOfLines={2}>
            {address}
          </Text>
          <TouchableOpacity style={styles.iconButton} onPress={() => openEdit(item)}>
            <Ionicons name="create-outline" size={ms(22)} color="#000000" />
          </TouchableOpacity>
          <TouchableOpacity style={styles.iconButton} onPress={() => openCall(item.phone)}>
            <Image source={require('../../../assets/images/ic_phone.png')} style={styles.phoneIcon} />
          </TouchableOpacity>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.root}>
      <View style={crmStyles.searchRow}>
        <View style={crmStyles.searchInputWrap}>
          <Ionicons name="search" style={crmStyles.searchIcon} />
          <TextInput
            style={crmStyles.searchInput}
            placeholder={tr('Search by Dealer name...')}
            placeholderTextColor={COLORS.lightGray}
            value={search}
            onChangeText={setSearch}
          />
          {search ? (
            <TouchableOpacity onPress={() => setSearch('')}>
              <Ionicons name="close" style={crmStyles.searchClearIcon} />
            </TouchableOpacity>
          ) : null}
        </View>
        <TouchableOpacity style={[crmStyles.addEnquiryButton, styles.addButton]} onPress={openAdd}>
          <Text style={crmStyles.addEnquiryButtonText}>{tr('+ DEALER')}</Text>
        </TouchableOpacity>
      </View>

      <FlatList
        data={filtered}
        keyExtractor={item => String(item.id)}
        renderItem={renderDealer}
        style={styles.list}
        contentContainerStyle={crmStyles.listContent}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          <View style={crmStyles.centerBox}>
            <Text style={crmStyles.emptyText}>{tr('No dealers found')}</Text>
          </View>
        }
      />

      <DealerFormModal
        visible={formOpen}
        dealer={editing}
        onClose={() => setFormOpen(false)}
        onSave={handleSave}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  list: {
    backgroundColor: '#FFFFFF',
  },
  // Like the Customers tab's add button, a little wider for the longer label.
  addButton: {
    width: ms(92),
    paddingHorizontal: 0,
    borderRadius: ms(10),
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
    fontWeight: '700',
  },
  subtitle: {
    color: COLORS.darkGray,
    fontSize: sp(12),
    marginTop: ms(4),
  },
  addressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: ms(12),
  },
  address: {
    flex: 1,
    color: COLORS.lightGray,
    fontSize: sp(12),
  },
  iconButton: {
    width: ms(44),
    alignItems: 'center',
    justifyContent: 'center',
  },
  phoneIcon: {
    width: ms(20),
    height: ms(20),
    tintColor: '#000000',
  },
  overlay: {
    flex: 1,
    backgroundColor: COLORS.dialogDim,
    justifyContent: 'flex-end',
  },
  flex: {
    flexShrink: 1,
  },
  sectionLabel: {
    fontSize: sp(14),
    fontWeight: '700',
    color: '#000000',
    marginLeft: ms(12),
    marginBottom: ms(14),
  },
  fieldFull: {
    marginBottom: ms(26),
  },
  fieldRow: {
    flexDirection: 'row',
    gap: ms(10),
  },
  halfWrap: {
    flex: 1,
    marginBottom: ms(26),
  },
  multiline: {
    height: ms(80),
    paddingTop: ms(12),
    textAlignVertical: 'top',
  },
  saveButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.primary,
    borderRadius: ms(34),
    height: ms(48),
    marginTop: ms(10),
    marginBottom: ms(20),
    elevation: 4,
  },
  saveButtonIconWrap: {
    position: 'absolute',
    left: ms(17),
  },
  saveButtonText: {
    color: '#FFFFFF',
    fontSize: sp(18),
    fontWeight: '500',
  },
});
