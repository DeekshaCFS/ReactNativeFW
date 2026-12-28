// src/components/HoloDatePickerDialog.tsx
//
// Java's DatePickerDialog(THEME_HOLO_LIGHT): month / day / year wheels with blue lines around
// the selected row, and a split Cancel | OK bar. Month and day wrap around like NumberPicker.
import React, {useEffect, useRef, useState} from 'react';
import {Pressable, ScrollView, StyleSheet, Text, View} from 'react-native';
import {useTranslation} from 'react-i18next';
import Modal from './AppModal';
import {ms, sp} from '../utils/responsive';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const ITEM_H = ms(60);
const LINE_GAP = ms(50);
const FIRST_YEAR = 1900;
const COPIES = 5; // a wrapping wheel repeats its labels and always rests on the middle copy

type WheelProps = {
  labels: string[];
  index: number;
  wrap?: boolean;
  /** Bumped on every change so the wheel repositions even when `index` stays the same. */
  revision: number;
  onChange: (index: number) => void;
};

function Wheel({labels, index, wrap = false, revision, onChange}: WheelProps) {
  const ref = useRef<ScrollView>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const count = labels.length;
  const offset = wrap ? Math.floor(COPIES / 2) * count : 0;
  const rows = wrap ? Array.from({length: count * COPIES}, (_, i) => labels[i % count]) : labels;
  const [live, setLive] = useState(offset + index);
  const dragging = useRef(false);
  const lastY = useRef(0);

  const place = () => {
    setLive(offset + index);
    ref.current?.scrollTo({y: (offset + index) * ITEM_H, animated: false});
  };

  useEffect(() => {
    const frame = setTimeout(place, 0);
    return () => clearTimeout(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, count, revision]);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  // Report the row the wheel came to rest on, once scrolling has stopped.
  // A finger resting mid-drag must not count as stopped, or the wheel would jump under it.
  const handleScroll = (y: number) => {
    lastY.current = y;
    const row = Math.min(rows.length - 1, Math.max(0, Math.round(y / ITEM_H)));
    setLive(row);
    if (timer.current) clearTimeout(timer.current);
    if (!dragging.current) {
      timer.current = setTimeout(() => onChange(row % count), 180);
    }
  };

  const startDrag = () => {
    dragging.current = true;
    if (timer.current) clearTimeout(timer.current);
  };

  const endDrag = () => {
    dragging.current = false;
    handleScroll(lastY.current);
  };

  return (
    <View style={styles.wheel}>
      <ScrollView
        ref={ref}
        onLayout={place}
        showsVerticalScrollIndicator={false}
        snapToInterval={ITEM_H}
        decelerationRate="fast"
        nestedScrollEnabled
        scrollEventThrottle={16}
        onScroll={e => handleScroll(e.nativeEvent.contentOffset.y)}
        onScrollBeginDrag={startDrag}
        onScrollEndDrag={endDrag}
        contentContainerStyle={styles.wheelContent}>
        {rows.map((label, i) => (
          // eslint-disable-next-line react/no-array-index-key
          <View key={i} style={styles.item}>
            <Text style={[styles.itemText, i !== live && styles.itemTextOff]}>{label}</Text>
          </View>
        ))}
      </ScrollView>
      <View pointerEvents="none" style={[styles.line, styles.lineTop]} />
      <View pointerEvents="none" style={[styles.line, styles.lineBottom]} />
    </View>
  );
}

type Props = {
  visible: boolean;
  value: Date;
  maximumDate: Date;
  onConfirm: (date: Date) => void;
  onCancel: () => void;
};

// Keeps the day inside the month and the date no later than the maximum.
const buildDate = (year: number, month: number, day: number, max: Date): Date => {
  const lastDay = new Date(year, month + 1, 0).getDate();
  const date = new Date(year, month, Math.min(day, lastDay));
  return date > max ? max : date;
};

export default function HoloDatePickerDialog({visible, value, maximumDate, onConfirm, onCancel}: Props) {
  const {t} = useTranslation();
  const [picked, setPicked] = useState({date: value, revision: 0});

  // Each time the dialog opens, start from the field's current value.
  useEffect(() => {
    if (visible) {
      setPicked(previous => ({date: value > maximumDate ? maximumDate : value, revision: previous.revision + 1}));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const {date, revision} = picked;
  const year = date.getFullYear();
  const month = date.getMonth();
  const day = date.getDate();
  const years = Array.from({length: maximumDate.getFullYear() - FIRST_YEAR + 1}, (_, i) => String(FIRST_YEAR + i));
  const days = Array.from({length: new Date(year, month + 1, 0).getDate()}, (_, i) => String(i + 1).padStart(2, '0'));

  const change = (nextYear: number, nextMonth: number, nextDay: number) =>
    setPicked(previous => ({
      date: buildDate(nextYear, nextMonth, nextDay, maximumDate),
      revision: previous.revision + 1,
    }));

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.overlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onCancel} />
        <View style={styles.dialog}>
          <View style={styles.wheels}>
            <Wheel
              labels={MONTHS}
              index={month}
              wrap
              revision={revision}
              onChange={next => next !== month && change(year, next, day)}
            />
            <Wheel
              labels={days}
              index={day - 1}
              wrap
              revision={revision}
              onChange={next => next !== day - 1 && change(year, month, next + 1)}
            />
            <Wheel
              labels={years}
              index={year - FIRST_YEAR}
              revision={revision}
              onChange={next => next !== year - FIRST_YEAR && change(FIRST_YEAR + next, month, day)}
            />
          </View>
          <View style={styles.buttons}>
            <Pressable style={styles.button} onPress={onCancel}>
              <Text style={styles.buttonText}>{t('cancel')}</Text>
            </Pressable>
            <View style={styles.buttonDivider} />
            <Pressable style={styles.button} onPress={() => onConfirm(date)}>
              <Text style={styles.buttonText}>OK</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center'},
  dialog: {width: '88%', maxWidth: ms(420), backgroundColor: '#F5F5F5', borderRadius: ms(2), elevation: 16},
  wheels: {flexDirection: 'row', justifyContent: 'center', gap: ms(16), paddingVertical: ms(16)},
  wheel: {width: ms(64), height: ITEM_H * 3},
  wheelContent: {paddingVertical: ITEM_H},
  item: {height: ITEM_H, alignItems: 'center', justifyContent: 'center'},
  itemText: {fontSize: sp(18), color: '#000'},
  itemTextOff: {color: '#999'},
  line: {position: 'absolute', left: 0, right: 0, height: ms(2), backgroundColor: '#6EC6EA'},
  lineTop: {top: ITEM_H + (ITEM_H - LINE_GAP) / 2},
  lineBottom: {top: ITEM_H + (ITEM_H - LINE_GAP) / 2 + LINE_GAP},
  buttons: {flexDirection: 'row', borderTopWidth: 1, borderTopColor: '#DDD', height: ms(54)},
  button: {flex: 1, alignItems: 'center', justifyContent: 'center'},
  buttonDivider: {width: 1, backgroundColor: '#DDD'},
  buttonText: {fontSize: sp(14), color: '#000'},
});
