// Draws one checklist field (Android: HandoverChecklist/FormRenderer).
import React, {useEffect, useRef, useState} from 'react';
import {Image, Pressable, StyleSheet, Text, TextInput, View} from 'react-native';
import Svg, {Path, Rect} from 'react-native-svg';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {SignaturePad, buildPathD, type SignaturePath} from '../SignaturePad';
import AppDateTimePicker from '../AppDateTimePicker';
import {
  PASS_FAIL, columnKind, equipmentColumn, isOther, isPassFailColumn, isQtyOptions,
  otherKey, prepareRows, qtyKey, serialColumn, type Answers, type ChecklistField,
} from '../../utils/checklistForm';
import {withKeys, withPositionKeys} from '../../utils/listKeys';
import {COLORS} from '../../theme/theme';
import {ms, sp} from '../../utils/responsive';
import {tr} from '../../i18n/tr';

type Change = (key: string, value: unknown) => void;

const Tick = ({label, on, round, onPress}: {label: string; on: boolean; round?: boolean; onPress: () => void}) => {
  const shape = round ? 'radio-button' : 'checkbox';
  const off = round ? 'radio-button-off' : 'square-outline';
  return (
    <Pressable style={styles.tickRow} onPress={onPress}>
      <Ionicons name={on ? shape === 'checkbox' ? 'checkbox' : 'radio-button-on' : off} size={ms(22)} color={on ? COLORS.primary : '#9CA3AF'} />
      <Text style={styles.tickText}>{label}</Text>
    </Pressable>
  );
};

const Segments = ({options, value, onSelect}: {options: string[]; value: string; onSelect: (v: string) => void}) => (
  <View style={styles.segments}>
    {options.map(option => (
      <Pressable
        key={option}
        style={[styles.segment, value === option && styles.segmentOn]}
        onPress={() => onSelect(value === option ? '' : option)}
      >
        <Text style={[styles.segmentText, value === option && styles.segmentTextOn]}>{option}</Text>
      </Pressable>
    ))}
  </View>
);

const DateInput = ({value, onChange}: {value: string; onChange: (v: string) => void}) => {
  const [open, setOpen] = useState(false);
  const [day, month, year] = value.split('/').map(Number);
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    <>
      <Pressable style={styles.input} onPress={() => setOpen(true)}>
        <Text style={value ? styles.valueText : styles.hintText}>{value || 'dd/mm/yyyy'}</Text>
      </Pressable>
      <AppDateTimePicker
        visible={open}
        mode="date"
        value={year ? new Date(year, month - 1, day) : new Date()}
        onCancel={() => setOpen(false)}
        onConfirm={date => {
          setOpen(false);
          onChange(`${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`);
        }}
      />
    </>
  );
};

const TextValue = ({kind, value, editable = true, onChange}: {
  kind: 'number' | 'date' | 'area' | 'text';
  value: string;
  editable?: boolean;
  onChange: (v: string) => void;
}) => {
  if (kind === 'date') return <DateInput value={value} onChange={onChange} />;
  return (
    <TextInput
      style={[styles.input, styles.valueText, kind === 'area' && styles.area, !editable && styles.locked]}
      value={value}
      editable={editable}
      multiline={kind === 'area'}
      keyboardType={kind === 'number' ? 'decimal-pad' : 'default'}
      onChangeText={onChange}
    />
  );
};

/** Keeps the drawn signature as a base64 PNG (the pad's strokes are copied to a hidden Svg). */
const SignatureValue = ({value, onChange, onDrawingChange}: {
  value: string;
  onChange: (v: string) => void;
  onDrawingChange: (drawing: boolean) => void;
}) => {
  const [paths, setPaths] = useState<SignaturePath[]>([]);
  const [size, setSize] = useState({width: 0, height: 0});
  const svgRef = useRef<any>(null);
  const restored = !!value && paths.length === 0;

  useEffect(() => {
    if (!paths.length) return undefined;
    const timer = setTimeout(() => svgRef.current?.toDataURL?.((data: string) => onChange(data)), 100);
    return () => clearTimeout(timer);
    // onChange is stable for a given field.
  }, [paths]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <View>
      {restored ? (
        <Image style={styles.signature} resizeMode="contain" source={{uri: `data:image/png;base64,${value}`}} />
      ) : (
        <SignaturePad
          paths={paths}
          onPathsChange={setPaths}
          onDrawingChange={onDrawingChange}
          onSizeChange={setSize}
        />
      )}
      <View style={styles.hidden} pointerEvents="none">
        <Svg ref={svgRef} width={size.width} height={size.height}>
          <Rect x={0} y={0} width={size.width} height={size.height} fill="#FFFFFF" />
          {withKeys(paths).map(({item, key}) => (
            <Path key={key} d={buildPathD(item.points)} stroke="#1C1C1E" strokeWidth={2.2} fill="none" />
          ))}
        </Svg>
      </View>
      <Pressable onPress={() => { setPaths([]); onChange(''); }}>
        <Text style={styles.link}>{tr('Clear')}</Text>
      </Pressable>
    </View>
  );
};

const ChoiceValue = ({field, name, answers, onChange}: {
  field: ChecklistField;
  name: string;
  answers: Answers;
  onChange: Change;
}) => {
  const multi = field.type === 'multi';
  const chosen = ([] as string[]).concat(answers[name] ?? []).filter(Boolean);
  if (isQtyOptions(field)) {
    const quantities: Record<string, string> = answers[qtyKey(name)] ?? {};
    return (
      <>
        {field.options.map(option => (
          <View key={option} style={styles.qtyRow}>
            <Text style={styles.tickText}>{option}</Text>
            <TextInput
              style={[styles.input, styles.valueText, styles.qtyInput]}
              placeholder={tr('Qty')}
              keyboardType="number-pad"
              value={quantities[option] ?? ''}
              onChangeText={text => {
                const next = {...quantities, [option]: text.replace(/\D/g, '')};
                onChange(qtyKey(name), next);
                onChange(name, field.options.filter(o => Number(next[o]) > 0));
              }}
            />
          </View>
        ))}
      </>
    );
  }
  const toggle = (option: string) => {
    if (!multi) return onChange(name, chosen[0] === option ? '' : option);
    return onChange(name, chosen.includes(option) ? chosen.filter(o => o !== option) : [...chosen, option]);
  };
  return (
    <>
      {field.options.map(option => (
        <Tick key={option} label={option} round={!multi} on={chosen.includes(option)} onPress={() => toggle(option)} />
      ))}
      {chosen.some(isOther) ? (
        <>
          <Text style={styles.help}>{tr('Other (please specify)')}</Text>
          <TextValue kind="area" value={answers[otherKey(name)] ?? ''} onChange={v => onChange(otherKey(name), v)} />
        </>
      ) : null}
    </>
  );
};

const TableValue = ({field, value, onChange}: {
  field: ChecklistField;
  value: string[][] | undefined;
  onChange: (rows: string[][]) => void;
}) => {
  const rows = prepareRows(field, value ?? []);
  const serial = serialColumn(field);
  const equipment = equipmentColumn(field);
  const full = equipment >= 0 && field.options.every(o => rows.some(r => r[equipment] === o));

  // Numbered tables send their first row even when nothing else is typed.
  useEffect(() => {
    if (serial >= 0 && !value) onChange(rows);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const setCell = (row: number, column: number, text: string) =>
    onChange(rows.map((cells, r) => (r === row ? cells.map((c, i) => (i === column ? text : c)) : cells)));

  const cell = (row: string[], r: number, column: string, c: number) => {
    if (column.endsWith('?')) {
      return <Tick label={column.slice(0, -1)} on={row[c] === 'true'} onPress={() => setCell(r, c, row[c] === 'true' ? '' : 'true')} />;
    }
    return (
      <>
        <Text style={styles.help}>{column}</Text>
        {isPassFailColumn(field, c) ? (
          <Segments options={PASS_FAIL} value={row[c]} onSelect={v => setCell(r, c, v)} />
        ) : null}
        {!isPassFailColumn(field, c) && c === equipment ? <Text style={styles.valueText}>{row[c]}</Text> : null}
        {!isPassFailColumn(field, c) && c !== equipment ? (
          <TextValue kind={columnKind(field, c)} value={row[c]} editable={c !== serial} onChange={v => setCell(r, c, v)} />
        ) : null}
      </>
    );
  };

  return (
    <>
      {withPositionKeys(rows).map(({item: row, key}, r) => (
        <View key={key} style={styles.tableRow}>
          <View style={styles.tableHeader}>
            <Text style={styles.tickText}>{`${field.label} ${r + 1}`}</Text>
            <Pressable onPress={() => onChange(rows.length > 1 ? rows.filter((_, i) => i !== r) : [])} hitSlop={10}>
              <Ionicons name="close" size={ms(20)} color="#6B7280" />
            </Pressable>
          </View>
          {field.columns.map((column, c) => (
            <View key={`${column}-${field.columnIds[c]}`}>{cell(row, r, column, c)}</View>
          ))}
        </View>
      ))}
      {full ? null : (
        <Pressable onPress={() => onChange(prepareRows(field, [...rows, field.columns.map(() => '')]))}>
          <Text style={styles.link}>{tr('+ Add row')}</Text>
        </Pressable>
      )}
    </>
  );
};

const ChecklistFieldView = ({field, name, answers, onChange, onDrawingChange}: {
  field: ChecklistField;
  name: string;
  answers: Answers;
  onChange: Change;
  onDrawingChange: (drawing: boolean) => void;
}) => {
  const value = answers[name];
  const label = field.required ? `${field.label} *` : field.label;
  if (field.type === 'ck') {
    return (
      <View style={styles.field}>
        <Tick label={label} on={value === true} onPress={() => onChange(name, value !== true)} />
      </View>
    );
  }
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      {field.help ? <Text style={styles.help}>{field.help}</Text> : null}
      {field.type === 'text' || field.type === 'number' || field.type === 'area' || field.type === 'date' ? (
        <TextValue kind={field.type} value={value ?? ''} onChange={v => onChange(name, v)} />
      ) : null}
      {field.type === 'chip' || field.type === 'multi' ? (
        <ChoiceValue field={field} name={name} answers={answers} onChange={onChange} />
      ) : null}
      {field.type === 'pf' ? <Segments options={PASS_FAIL} value={value ?? ''} onSelect={v => onChange(name, v)} /> : null}
      {field.type === 'sig' ? (
        <SignatureValue value={value ?? ''} onChange={v => onChange(name, v)} onDrawingChange={onDrawingChange} />
      ) : null}
      {field.type === 'table' ? <TableValue field={field} value={value} onChange={v => onChange(name, v)} /> : null}
    </View>
  );
};

export default ChecklistFieldView;

const styles = StyleSheet.create({
  field: {marginBottom: ms(16)},
  label: {fontSize: sp(14), fontWeight: '600', color: '#1F2937', marginBottom: ms(6)},
  help: {fontSize: sp(12), color: '#6B7280', marginBottom: ms(4), marginTop: ms(4)},
  input: {
    minHeight: ms(44),
    borderWidth: 1,
    borderColor: '#D0D5DD',
    borderRadius: ms(10),
    paddingHorizontal: ms(12),
    justifyContent: 'center',
    backgroundColor: COLORS.white,
  },
  area: {minHeight: ms(84), textAlignVertical: 'top'},
  locked: {backgroundColor: '#F3F4F6'},
  valueText: {fontSize: sp(14), color: '#111827'},
  hintText: {fontSize: sp(14), color: '#9CA3AF'},
  tickRow: {flexDirection: 'row', alignItems: 'center', gap: ms(8), paddingVertical: ms(6)},
  tickText: {flex: 1, fontSize: sp(14), color: '#1F2937'},
  segments: {flexDirection: 'row', borderWidth: 1, borderColor: '#D0D5DD', borderRadius: ms(10), overflow: 'hidden'},
  segment: {flex: 1, paddingVertical: ms(10), alignItems: 'center'},
  segmentOn: {backgroundColor: COLORS.primary},
  segmentText: {fontSize: sp(13), color: '#1F2937'},
  segmentTextOn: {color: COLORS.white, fontWeight: '600'},
  qtyRow: {flexDirection: 'row', alignItems: 'center', gap: ms(10), marginBottom: ms(8)},
  qtyInput: {width: ms(80)},
  signature: {height: 160, borderWidth: 1, borderColor: '#D0D5DD', borderRadius: ms(4), backgroundColor: COLORS.white},
  hidden: {position: 'absolute', left: -10000, top: 0},
  link: {fontSize: sp(13), color: COLORS.primary, fontWeight: '600', paddingVertical: ms(8)},
  tableRow: {borderWidth: 1, borderColor: '#E5E7EB', borderRadius: ms(10), padding: ms(10), marginBottom: ms(10)},
  tableHeader: {flexDirection: 'row', alignItems: 'center'},
});
