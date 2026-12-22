// src/components/MonthYearPickerDialog.tsx
//
// Port of Java's Util/MonthYearPickerDialog (layout dialog_month_year_picker):
// white 16dp-radius card with a bold "Select Month & Year" title, one or two
// NumberPicker-style wheels (3 visible rows, grey neighbours, divider lines
// around the selected row), then grey Cancel and primary OK buttons.
import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, Platform } from 'react-native';
import Modal from './AppModal';
import { COLORS } from '../theme/theme';
import { scale, sp, vs } from '../utils/responsive';

import {useTranslation} from 'react-i18next';
import { withKeys } from '../utils/listKeys';
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const ITEM_H = vs(60);
const WHEEL_W = scale(64);

type WheelProps = {
  labels: string[];
  index: number;
  onChange: (index: number) => void;
};

function Wheel({ labels, index, onChange }: WheelProps) {
  const ref = useRef<ScrollView>(null);
  const [live, setLive] = useState(index);

  useEffect(() => {
    setLive(index);
    // Position on the activated value once laid out.
    const t = setTimeout(() => ref.current?.scrollTo({ y: index * ITEM_H, animated: false }), 0);
    return () => clearTimeout(t);
  }, [index, labels.length]);

  const settle = (y: number) => {
    const i = Math.min(labels.length - 1, Math.max(0, Math.round(y / ITEM_H)));
    setLive(i);
    onChange(i);
  };

  return (
    <View style={styles.wheel}>
      <ScrollView
        ref={ref}
        showsVerticalScrollIndicator={false}
        snapToInterval={ITEM_H}
        decelerationRate="fast"
        nestedScrollEnabled
        scrollEventThrottle={16}
        onScroll={e => {
          const i = Math.round(e.nativeEvent.contentOffset.y / ITEM_H);
          if (i !== live && i >= 0 && i < labels.length) setLive(i);
        }}
        onMomentumScrollEnd={e => settle(e.nativeEvent.contentOffset.y)}
        onScrollEndDrag={e => {
          // Android fires no momentum event when a drag ends exactly on a snap point.
          if (Platform.OS === 'android') settle(e.nativeEvent.contentOffset.y);
        }}
        contentContainerStyle={{ paddingVertical: ITEM_H }}
      >
        {withKeys(labels).map(({ item: label, key: iKey }, i) => (
          <View key={iKey} style={styles.item}>
            <Text style={[styles.itemText, i === live ? styles.itemTextOn : styles.itemTextOff]}>{label}</Text>
          </View>
        ))}
      </ScrollView>
      <View pointerEvents="none" style={[styles.line, { top: ITEM_H + (ITEM_H - vs(50)) / 2 }]} />
      <View pointerEvents="none" style={[styles.line, { top: ITEM_H + (ITEM_H - vs(50)) / 2 + vs(50) }]} />
    </View>
  );
}

type Props = {
  visible: boolean;
  /** Java showYearOnly(): hides the month wheel. */
  yearOnly?: boolean;
  minYear: number;
  maxYear: number;
  activatedMonth: number; // 0-11
  activatedYear: number;
  /**
   * Optional: restrict the wheels to these month/year pairs (month 0-11). When set, the year
   * wheel lists only these years and the month wheel only the months allowed for the chosen year.
   * Omit it for the full 12-month, min..max year behaviour.
   */
  allowedMonths?: {month: number; year: number}[];
  title?: string;
  /** 'holo': Android's stock grey month/year dialog (Task tab) instead of the rounded white one. */
  variant?: 'default' | 'holo';
  onConfirm: (month: number, year: number) => void;
  onCancel: () => void;
};

export default function MonthYearPickerDialog({
  visible, yearOnly = false, minYear, maxYear, activatedMonth, activatedYear, allowedMonths,
  title = 'Select Month & Year', variant = 'default', onConfirm, onCancel,
}: Props) {
  const {t} = useTranslation();
  const holo = variant === 'holo';
  const years: string[] = allowedMonths
    ? [...new Set(allowedMonths.map(a => a.year))].sort((a, b) => a - b).map(String)
    : (() => {
        const list: string[] = [];
        for (let y = minYear; y <= maxYear; y++) list.push(String(y));
        return list;
      })();

  // Months selectable for a given year: all 12, or only the allowed ones.
  const monthsFor = (year: number): number[] =>
    allowedMonths
      ? allowedMonths.filter(a => a.year === year).map(a => a.month).sort((a, b) => a - b)
      : MONTHS.map((_, i) => i);

  // Keep the month valid for the year: if it isn't allowed there, use that year's latest month.
  const validMonthFor = (month: number, year: number): number => {
    const list = monthsFor(year);
    if (list.length === 0 || list.includes(month)) return month;
    return list[list.length - 1];
  };

  const yearIndexOf = (year: number): number => {
    const i = years.indexOf(String(year));
    return i >= 0 ? i : Math.max(0, Math.min(years.length - 1, year - minYear));
  };

  const [monthIdx, setMonthIdx] = useState(activatedMonth); // month number 0-11
  const [yearIdx, setYearIdx] = useState(yearIndexOf(activatedYear));

  // Re-seed whenever the dialog opens (Java builds a fresh dialog each time).
  useEffect(() => {
    if (visible) {
      const idx = yearIndexOf(activatedYear);
      setYearIdx(idx);
      setMonthIdx(validMonthFor(activatedMonth, Number(years[idx])));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const selectedYear = Number(years[yearIdx]);
  const monthNumbers = monthsFor(selectedYear);
  const monthLabels = monthNumbers.map(i => MONTHS[i]);
  const monthPos = Math.max(0, monthNumbers.indexOf(monthIdx));

  const onMonthWheel = (pos: number) => {
    const m = monthNumbers[pos];
    if (m !== undefined) setMonthIdx(m);
  };

  const onYearWheel = (i: number) => {
    setYearIdx(i);
    setMonthIdx(prev => validMonthFor(prev, Number(years[i])));
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.overlay}>
        {/* Backdrop is a sibling (not a parent) so it can't steal the wheels' scroll gestures. */}
        <Pressable style={StyleSheet.absoluteFill} onPress={onCancel} />
        <View style={holo ? styles.holoCard : styles.card}>
          {holo ? null : <Text style={styles.title}>{title}</Text>}
          <View style={styles.wheels}>
            {!yearOnly && (
              <View style={{ marginRight: scale(16) }}>
                <Wheel key={`m${visible}`} labels={monthLabels} index={monthPos} onChange={onMonthWheel} />
              </View>
            )}
            <Wheel key={`y${visible}`} labels={years} index={yearIdx} onChange={onYearWheel} />
          </View>
          {holo ? (
            <View style={styles.holoButtons}>
              <Pressable style={styles.holoBtn} onPress={onCancel}>
                <Text style={styles.holoBtnText}>{t('cancel')}</Text>
              </Pressable>
              <View style={styles.holoDivider} />
              <Pressable
                style={styles.holoBtn}
                onPress={() => onConfirm(yearOnly ? 0 : monthIdx, selectedYear)}>
                <Text style={styles.holoBtnText}>{t('qr_code_positive_button_know')}</Text>
              </Pressable>
            </View>
          ) : (
          <View style={styles.buttons}>
            <Pressable style={[styles.btn, { backgroundColor: COLORS.pickerCancel }]} onPress={onCancel}>
              <Text style={[styles.btnText, { color: COLORS.textBlack }]}>{t('cancel')}</Text>
            </Pressable>
            <Pressable
              style={[styles.btn, { backgroundColor: COLORS.primary }]}
              onPress={() => onConfirm(yearOnly ? 0 : monthIdx, selectedYear)}
            >
              <Text style={[styles.btnText, { color: COLORS.white }]}>{t('qr_code_positive_button_know')}</Text>
            </Pressable>
          </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center' },
  card: {
    width: scale(236),
    backgroundColor: COLORS.white,
    borderRadius: scale(16),
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: scale(20),
    alignItems: 'center',
  },
  // Stock Android (holo) month/year dialog: grey card, cyan wheel lines, flat Cancel | OK footer.
  holoCard: {
    width: scale(300),
    backgroundColor: '#F5F5F5',
    elevation: 8,
  },
  holoButtons: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: '#E0E0E0',
    marginTop: vs(20),
  },
  holoBtn: { flex: 1, height: vs(50), alignItems: 'center', justifyContent: 'center' },
  holoDivider: { width: 1, backgroundColor: '#E0E0E0' },
  holoBtnText: { fontSize: sp(16), color: COLORS.textBlack },
  title: { fontSize: sp(18), fontWeight: '700', color: COLORS.textBlack, marginBottom: vs(16) },
  wheels: { flexDirection: 'row', justifyContent: 'center', marginBottom: vs(20) },
  wheel: { width: WHEEL_W, height: ITEM_H * 3 },
  item: { height: ITEM_H, alignItems: 'center', justifyContent: 'center' },
  itemText: { fontSize: sp(16) },
  itemTextOn: { color: COLORS.textBlack },
  itemTextOff: { color: COLORS.midGray },
  line: { position: 'absolute', left: 0, right: 0, height: 2, backgroundColor: COLORS.midGray },
  buttons: { flexDirection: 'row', justifyContent: 'center' },
  btn: {
    minWidth: scale(88),
    height: vs(40),
    margin: scale(5),
    borderRadius: scale(4),
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 2,
  },
  btnText: { fontSize: sp(14), fontWeight: '500' },
});