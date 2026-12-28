// src/components/SearchPickerModal.tsx
//
// Centered searchable list picker (the RN equivalent of Java's
// dialog_searchable_spinner_* dialogs). Search can be local (filters `options`)
// or remote (`onSearch` fires, debounced, and the parent swaps `options`).

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import Modal from './AppModal';
import { getOpenModals, setPortalEntry } from './modalPortal';
import { COLORS } from '../theme/theme';
import { ms, scale, sp, vs } from '../utils/responsive';

export type PickerOption = { id: number; label: string };

type Props = {
  visible: boolean;
  title: string;
  options: PickerOption[];
  loading?: boolean;
  emptyText?: string;
  onSelect: (option: PickerOption) => void;
  onClose: () => void;
  /** Placeholder of the search box (Java dialogs use "Search..." or a per-dialog hint). */
  searchHint?: string;
  /** Remote search; when set, `options` is shown as-is instead of filtered locally. */
  onSearch?: (text: string) => void;
  /** Plain spinner-style list without the search box (Java's Spinner dropdowns). */
  hideSearch?: boolean;
  /** Java item/product dialogs list nothing until this many characters are typed. */
  minChars?: number;
  /** Red check next to the title (Java okbtn); `okRight` is its marginEnd in dp. */
  showOk?: boolean;
  okRight?: number;
  /** Dialog dismissed (check, outside tap, back) with text typed but nothing picked. */
  onDismissText?: (text: string) => void;
  /** Java dialog_searchable_spinner: window pinned to the top, box only as tall as its rows. */
  wrapContent?: boolean;
  /** Title in Java's default grey TextView colour instead of black. */
  mutedTitle?: boolean;
};

let pickerCount = 0;

// Java filters these lists with ArrayAdapter's default filter: the value, or any word in
// it, must START with the typed text (not merely contain it).
const filterByPrefix = (options: PickerOption[], query: string): PickerOption[] => {
  const q = query.trim().toLowerCase();
  if (!q) return options;
  return options.filter(o => {
    const v = o.label.toLowerCase();
    return v.startsWith(q) || v.split(' ').some(w => w.startsWith(q));
  });
};

type BoxStyleArgs = { wrapContent: boolean; minChars: number; hideSearch: boolean; fitsContent: boolean };

const getBoxStyle = ({ wrapContent, minChars, hideSearch, fitsContent }: BoxStyleArgs) => {
  if (wrapContent) return [styles.box, styles.boxInWindow, { height: undefined }];
  if (minChars > 0) {
    return [styles.box, styles.boxInWindow, fitsContent ? { height: undefined } : { height: '100%' as const }];
  }
  return [styles.box, hideSearch && styles.boxCompact];
};

const getListStyle = (wrapContent: boolean, hideSearch: boolean) => {
  if (wrapContent) return [styles.listCompact, { marginTop: 0 }];
  return hideSearch ? styles.listCompact : styles.list;
};

const SearchPickerModal: React.FC<Props> = ({
  visible,
  title,
  options,
  loading = false,
  emptyText = 'No results found.',
  onSelect,
  onClose,
  onSearch,
  searchHint = 'Search...',
  hideSearch = false,
  minChars = 0,
  showOk = false,
  okRight = 80,
  onDismissText,
  wrapContent = false,
  mutedTitle = false,
}) => {
  const [query, setQuery] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!visible) {
      setQuery('');
    }
  }, [visible]);

  useEffect(
    () => () => {
      if (timer.current) {
        clearTimeout(timer.current);
      }
    },
    [],
  );

  const shown = useMemo(() => {
    if (onSearch) return options;
    return query.trim().length < minChars ? [] : filterByPrefix(options, query);
  }, [onSearch, options, query, minChars]);

  const dismiss = () => {
    const typed = query.trim();
    if (onDismissText && typed) {
      onDismissText(typed);
    }
    onClose();
  };

  const handleChange = (text: string) => {
    setQuery(text);
    if (onSearch) {
      if (timer.current) {
        clearTimeout(timer.current);
      }
      timer.current = setTimeout(() => onSearch(text.trim()), 350);
    }
  };

  // Opened while another modal is already open (e.g. a form sheet): draw inside that modal,
  // because iPhone cannot present this as a second modal on top of it.
  const [pickerKey] = useState(() => `picker-${++pickerCount}`);
  const wasVisible = useRef(false);
  const openedInsideModal = useRef(false);
  if (visible && !wasVisible.current) openedInsideModal.current = getOpenModals().length > 0;
  wasVisible.current = visible;
  const portalMode = visible && openedInsideModal.current;

  const panel = (
      <Pressable style={styles.overlay} onPress={dismiss}>
        <View style={minChars > 0 || wrapContent ? styles.window : styles.windowAuto}>
        <Pressable
          style={getBoxStyle({ wrapContent, minChars, hideSearch, fitsContent: !loading && shown.length === 0 })}
          onPress={() => {}}
        >
          <View style={styles.titleRow}>
            <Text style={[styles.title, mutedTitle && styles.titleMuted]}>{title}</Text>
            {showOk ? (
              <Pressable style={[styles.ok, { right: ms(okRight) }]} onPress={dismiss} hitSlop={8}>
                <Ionicons name="checkmark-circle" size={ms(24)} color={COLORS.primary} />
              </Pressable>
            ) : null}
          </View>
          {hideSearch ? null : (
            <View style={styles.searchWrap}>
              <TextInput
                style={styles.searchInput}
                placeholder={searchHint}
                placeholderTextColor={COLORS.lightGray}
                value={query}
                onChangeText={handleChange}
                autoCorrect={false}
              />
            </View>
          )}
          {loading ? (
            <ActivityIndicator color={COLORS.primary} style={styles.loader} />
          ) : (
            <ScrollView
              style={getListStyle(wrapContent, hideSearch)}
              keyboardShouldPersistTaps="handled"
            >
              {shown.map(option => (
                <TouchableOpacity
                  key={option.id}
                  style={styles.item}
                  onPress={() => onSelect(option)}
                >
                  <Text style={[styles.itemText, wrapContent && styles.itemTextWrap]}>{option.label}</Text>
                </TouchableOpacity>
              ))}
              {shown.length === 0 && query.trim().length >= minChars ? (
                <Text style={styles.empty}>{emptyText}</Text>
              ) : null}
            </ScrollView>
          )}
        </Pressable>
        </View>
      </Pressable>
  );

  useEffect(() => {
    setPortalEntry(pickerKey, portalMode ? panel : null);
  });
  useEffect(() => () => setPortalEntry(pickerKey, null), [pickerKey]);

  return (
    <Modal visible={visible && !portalMode} animationType="fade" transparent onRequestClose={dismiss}>
      {panel}
    </Modal>
  );
};

// Java dialog_searchable_spinner_*: 800x1000px window (~74% wide, ~315dp tall as rendered), square white
// box with 16dp padding, 20sp bold title, red-bordered 10dp-radius search field, plain list
// rows (simple_list_item_1: 18sp, 48dp tall, no dividers).
const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  box: {
    width: '100%',
    height: vs(315),
    backgroundColor: COLORS.white,
    padding: scale(16),
  },
  // Java sets these dialogs to a 800x1000px window with the white content pinned to its top: the
  // box is as tall as its content while the list is empty and fills the window once it has rows.
  window: { width: '74%', maxWidth: ms(480), height: vs(381), justifyContent: 'flex-start' },
  windowAuto: { width: '74%', maxWidth: ms(480) },
  boxInWindow: { width: '100%', maxHeight: '100%' },
  boxCompact: { height: undefined, maxHeight: vs(315) },
  titleRow: { justifyContent: 'center' },
  title: { fontSize: sp(20), fontWeight: '700', color: COLORS.textBlack },
  titleMuted: { color: '#757575' },
  ok: { position: 'absolute' },
  searchWrap: {
    marginTop: vs(8),
    marginBottom: vs(8),
    borderWidth: 1,
    borderColor: COLORS.alertRed,
    borderRadius: scale(10),
    paddingHorizontal: scale(12),
    paddingVertical: vs(10),
  },
  searchInput: { fontSize: sp(18), color: COLORS.textBlack, padding: 0 },
  list: { flex: 1 },
  listCompact: { flexGrow: 0, marginTop: vs(8) },
  item: { minHeight: vs(48), justifyContent: 'center', paddingHorizontal: scale(16) },
  itemText: { fontSize: sp(18), color: COLORS.textBlack },
  itemTextWrap: { fontSize: sp(15) },
  loader: { marginVertical: vs(18) },
  empty: { textAlign: 'center', color: COLORS.lightGray, paddingVertical: vs(16), fontSize: sp(14) },
});

export default SearchPickerModal;