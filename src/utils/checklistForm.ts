// Checklist form logic, ported from Android's TemplateMapper, ApiAnswers, FormUtils,
// ChecklistProgress and FormActivity.buildDraft().
import type {ChecklistPayload} from '../api/checklist/checklistService';

export type FieldType =
  'text' | 'number' | 'area' | 'date' | 'ck' | 'chip' | 'multi' | 'pf' | 'sig' | 'table';

export interface ChecklistField {
  type: FieldType;
  fieldId: number;
  code: string;
  label: string;
  help: string;
  required: boolean;
  options: string[];
  optionIds: number[];
  checkboxGroup?: boolean;
  columns: string[]; // checkbox columns end with "?"
  columnTypes: string[];
  columnIds: number[];
}

export interface ChecklistSection {
  title: string;
  fields: ChecklistField[];
}

export interface ChecklistSchema {
  templateId: number;
  title: string;
  sections: ChecklistSection[];
}

export type Answers = Record<string, any>;

export const PASS_FAIL = ['Pass', 'Fail', 'N/A'];

export const answerKey = (section: number, field: number) => `${section}.${field}`;
export const otherKey = (key: string) => `${key}.other`;
export const qtyKey = (key: string) => `${key}.qty`;
export const isOther = (label: string) => label.trim().toLowerCase() === 'other';
/** NW_SWITCHING lists its options with a quantity each. */
export const isQtyOptions = (field: ChecklistField) =>
  field.type === 'multi' && field.code.toUpperCase() === 'NW_SWITCHING';

export const isFilled = (value: unknown): boolean => {
  if (value === null || value === undefined) return false;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') return value.trim().length > 0;
  if (Array.isArray(value)) return value.some(isFilled);
  return true;
};

const normalise = (type: unknown) => String(type ?? '').trim().toUpperCase().replace(/[_ ]/g, '');
const byOrder = (a: any, b: any) => (a.DisplayOrder ?? 0) - (b.DisplayOrder ?? 0);
const CHECK_TYPES = ['CHECKBOX', 'BOOLEAN', 'YESNO', 'TOGGLE', 'SWITCH'];
const isTrue = (value: unknown) => ['1', 'true', 'yes'].includes(String(value ?? '').trim().toLowerCase());

const optionText = (option: any): string =>
  typeof option === 'object' && option
    ? String(
        option.OptionLabel ?? option.Label ?? option.OptionText ?? option.Text ??
        option.OptionValue ?? option.Value ?? option.Name ?? '',
      )
    : String(option ?? '');

const optionId = (option: any): number =>
  Number(option?.OptionID ?? option?.OptionId ?? option?.ID ?? option?.Id ?? -1);

const toFieldType = (serverType: string, hasOptions: boolean): FieldType => {
  if (['NUMBER', 'DECIMAL', 'INTEGER', 'NUMERIC'].includes(serverType)) return 'number';
  if (['TEXTAREA', 'MULTILINE', 'LONGTEXT'].includes(serverType)) return 'area';
  if (['DATE', 'DATETIME'].includes(serverType)) return 'date';
  if (CHECK_TYPES.includes(serverType)) return hasOptions ? 'multi' : 'ck';
  if (['DROPDOWN', 'SELECT', 'RADIO', 'SINGLESELECT', 'CHOICE'].includes(serverType)) {
    return hasOptions ? 'chip' : 'text';
  }
  if (['MULTISELECT', 'CHECKBOXLIST', 'MULTICHOICE', 'MULTIPLECHOICE'].includes(serverType)) {
    return hasOptions ? 'multi' : 'text';
  }
  if (['PASSFAIL', 'PASSFAILNA'].includes(serverType)) return 'pf';
  if (serverType === 'SIGNATURE') return 'sig';
  if (['TABLE', 'GRID'].includes(serverType)) return 'table';
  return 'text';
};

const toField = (source: any, table: any): ChecklistField | null => {
  const options: any[] = (source.Options ?? []).filter((o: any) => optionText(o));
  const serverType = normalise(source.FieldType || 'TEXT');
  const field: ChecklistField = {
    type: toFieldType(serverType, options.length > 0),
    fieldId: Number(source.FieldID),
    code: String(source.FieldCode ?? ''),
    label: String(source.FieldLabel ?? ''),
    help: String(source.HelpText ?? ''),
    required: !!source.IsRequired,
    options: options.map(optionText),
    optionIds: options.map(optionId),
    checkboxGroup: CHECK_TYPES.includes(serverType),
    columns: [],
    columnTypes: [],
    columnIds: [],
  };
  if (field.type === 'table') {
    if (!table?.Columns?.length) return null;
    if (table.TableTitle) field.label = table.TableTitle;
    for (const column of [...table.Columns].sort(byOrder)) {
      const type = String(column.ColumnType ?? 'TEXT').trim().toUpperCase();
      const isCheck = ['CHECKBOX', 'BOOLEAN', 'YESNO', 'YES_NO'].includes(type);
      field.columns.push(isCheck ? `${column.ColumnName}?` : String(column.ColumnName ?? ''));
      field.columnTypes.push(type);
      field.columnIds.push(Number(column.ColumnID));
    }
  }
  return field;
};

export const toSchema = (template: any): ChecklistSchema => {
  const tables = new Map<number, any>((template?.Tables ?? []).map((t: any) => [t.FieldID, t]));
  const sections = [...(template?.Sections ?? [])].sort(byOrder).map((section: any) => ({
    title: String(section.SectionName ?? 'Section'),
    fields: [...(section.Fields ?? [])]
      .sort(byOrder)
      .map((field: any) => toField(field, tables.get(field.FieldID)))
      .filter((field): field is ChecklistField => !!field),
  }));
  return {
    templateId: Number(template?.TemplateID),
    title: String(template?.TemplateName ?? 'Checklist'),
    sections: sections.filter(section => section.fields.length > 0),
  };
};

// ─── Table helpers ───────────────────────────────────────────────────────────

export const isPassFailColumn = (field: ChecklistField, column: number) =>
  ['PASSFAIL', 'PASSFAILNA'].includes(normalise(field.columnTypes[column])) || field.columns[column] === 'P/F';

export const serialColumn = (field: ChecklistField) =>
  field.columns.findIndex(c => /^(s\.?\s*|sr\.?\s*)?no\.?$/i.test(c.trim()));

export const columnKind = (field: ChecklistField, column: number): 'number' | 'date' | 'area' | 'text' => {
  const type = field.columnTypes[column]?.toUpperCase();
  if (['NUMBER', 'DECIMAL', 'INTEGER', 'NUMERIC'].includes(type)) return 'number';
  if (['DATE', 'DATETIME'].includes(type)) return 'date';
  if (type === 'TEXTAREA') return 'area';
  const name = field.columns[column];
  if (name.toLowerCase() === 'target date') return 'date';
  return /(mbps|dbm|qty)/i.test(name) ? 'number' : 'text';
};

/** Column whose cells are fixed option labels (e.g. the equipment summary), or -1. */
export const equipmentColumn = (field: ChecklistField) => {
  if (!field.options.length) return -1;
  const named = field.columns.findIndex(c => c.toLowerCase().includes('equip'));
  if (named >= 0) return named;
  return field.columns.findIndex(
    (c, i) =>
      !c.endsWith('?') && i !== serialColumn(field) &&
      columnKind(field, i) === 'text' && !isPassFailColumn(field, i),
  );
};

/** Numbers the "No." column and hands each empty equipment cell the next unused option. */
export const prepareRows = (field: ChecklistField, rows: string[][]): string[][] => {
  const serial = serialColumn(field);
  const equipment = equipmentColumn(field);
  const copy = (rows.length ? rows : [field.columns.map(() => '')]).map(row =>
    field.columns.map((_, i) => String(row[i] ?? '')),
  );
  copy.forEach((row, index) => {
    if (serial >= 0) row[serial] = String(index + 1);
    if (equipment >= 0 && !row[equipment].trim()) {
      row[equipment] = field.options.find(o => !copy.some(r => r[equipment] === o)) ?? '';
    }
  });
  return copy;
};

// ─── Progress and validation ─────────────────────────────────────────────────

export const sectionCounts = (section: ChecklistSection, index: number, answers: Answers) => ({
  done: section.fields.filter((_, i) => isFilled(answers[answerKey(index, i)])).length,
  total: section.fields.length,
});

export const percentDone = (schema: ChecklistSchema, answers: Answers) => {
  let done = 0;
  let total = 0;
  schema.sections.forEach((section, i) => {
    const counts = sectionCounts(section, i, answers);
    done += counts.done;
    total += counts.total;
  });
  return total ? Math.round((done * 100) / total) : 0;
};

export const firstMissing = (schema: ChecklistSchema, answers: Answers) => {
  for (let s = 0; s < schema.sections.length; s++) {
    const field = schema.sections[s].fields.find(
      (f, i) => f.required && !isFilled(answers[answerKey(s, i)]),
    );
    if (field) return {section: s, label: field.label};
  }
  return null;
};

// ─── Server answers -> form ──────────────────────────────────────────────────

const passFail = (value: unknown): string => {
  const text = String(value ?? '').trim().toUpperCase().replace(/[ /]/g, '');
  if (['PASS', 'P', 'YES'].includes(text)) return 'Pass';
  if (['FAIL', 'F', 'NO'].includes(text)) return 'Fail';
  return ['NA', 'N.A.', 'NOTAPPLICABLE'].includes(text) ? 'N/A' : '';
};

const savedValue = (field: ChecklistField, answer: string, selected: any[], cells: any[]) => {
  if (field.type === 'ck') return isTrue(answer) || undefined;
  if (field.type === 'pf') return passFail(answer) || undefined;
  if (field.type === 'chip' || field.type === 'multi') {
    const labels = selected
      .map(o => field.options[field.optionIds.indexOf(o.OptionID)] ?? o.OptionLabel)
      .filter((label, i, all) => field.options.includes(label) && all.indexOf(label) === i);
    if (!labels.length) return undefined;
    return field.type === 'chip' ? labels[0] : labels;
  }
  if (field.type === 'table') {
    const rows = new Map<number, string[]>();
    [...cells]
      .sort((a, b) => a.RowOrder - b.RowOrder || a.TableRowID - b.TableRowID)
      .forEach(cell => {
        const column = field.columnIds.indexOf(cell.ColumnID);
        if (column < 0) return;
        if (!rows.has(cell.TableRowID)) rows.set(cell.TableRowID, field.columns.map(() => ''));
        const value = String(cell.CellValue ?? '');
        const isCheck = field.columns[column].endsWith('?');
        rows.get(cell.TableRowID)![column] = isCheck ? (isTrue(value) ? 'true' : '') : value;
      });
    const filled = [...rows.values()].filter(row => row.some(c => c.trim()));
    return filled.length ? filled : undefined;
  }
  if (field.type === 'sig') return undefined; // the server returns a file path, not the image
  return answer.trim() ? answer : undefined;
};

/** Lays the server's saved answers over the local draft. */
export const overlayAnswers = (
  schema: ChecklistSchema,
  draft: Answers,
  saved: any,
  taskChecklistId: number,
): Answers => {
  const answers = {...draft};
  const mine = (list: any[] | undefined) =>
    (list ?? []).filter(row => row.TaskChecklistID === taskChecklistId);
  const values = mine(saved?.Answers);
  const options = mine(saved?.SelectedOptions);
  const cells = mine(saved?.TableCells);
  schema.sections.forEach((section, s) =>
    section.fields.forEach((field, f) => {
      const answer = String(values.find(a => a.FieldID === field.fieldId)?.AnswerValue ?? '');
      const value = savedValue(
        field,
        answer,
        options.filter(o => o.FieldID === field.fieldId),
        cells.filter(c => c.FieldID === field.fieldId),
      );
      if (value === undefined) return;
      const key = answerKey(s, f);
      answers[key] = value;
      if ((field.type === 'chip' || field.type === 'multi') && answer.trim()) {
        if (([] as string[]).concat(value as string | string[]).some(isOther)) answers[otherKey(key)] = answer;
      }
    }),
  );
  return answers;
};

export const isSubmittedRow = (row: any) =>
  String(row?.ResponseStatus ?? row?.ChecklistStatus ?? '').trim().toLowerCase() === 'submitted' ||
  !!String(row?.SubmittedAt ?? '').trim();

/** Share of fields the server holds a value for, or null when it has no field list. */
export const serverPercent = (saved: any, taskChecklistId: number): number | null => {
  const mine = (list: any[] | undefined) =>
    (list ?? []).filter(row => row.TaskChecklistID === taskChecklistId);
  const fields = new Map<number, any>(mine(saved?.Sections).map(f => [f.FieldID, f]));
  if (!fields.size) return null;
  const answers = new Map<number, string>(mine(saved?.Answers).map(a => [a.FieldID, a.AnswerValue]));
  const chosen = new Set(mine(saved?.SelectedOptions).map(o => o.FieldID));
  const tables = new Set(mine(saved?.TableCells).filter(c => String(c.CellValue ?? '').trim()).map(c => c.FieldID));
  const signed = mine(saved?.Signatures).some(sig => String(sig.SignatureFilePath ?? '').trim());
  const done = [...fields.values()].filter(field => {
    const type = normalise(field.FieldType);
    if (type === 'SIGNATURE') return signed;
    if (type === 'TABLE' || type === 'GRID') return tables.has(field.FieldID);
    if (chosen.has(field.FieldID)) return true;
    const value = String(answers.get(field.FieldID) ?? '').trim();
    return CHECK_TYPES.includes(type) ? isTrue(value) : !!value;
  }).length;
  return Math.round((done * 100) / fields.size);
};

// ─── Form -> request ─────────────────────────────────────────────────────────

const signerRole = (field: ChecklistField) => {
  const text = `${field.code} ${field.label}`.toUpperCase();
  if (text.includes('ENGINEER')) return 'Engineer';
  return text.includes('CUSTOMER') || text.includes('CLIENT') ? 'Customer' : null;
};

const tablePayload = (field: ChecklistField, value: unknown) => {
  const toRow = (cells: string[], order: number) => ({
    RowOrder: order,
    Cells: field.columnIds.map((id, i) => ({
      ColumnID: id,
      CellValue: field.columns[i].endsWith('?') ? (cells[i] === 'true' ? '1' : '0') : cells[i] ?? '',
    })),
  });
  const rows = (Array.isArray(value) ? (value as string[][]) : [])
    .filter(row => row.some(c => String(c ?? '').trim()))
    .map((row, i) => toRow(row, i + 1));
  // One empty row, so the field is still sent.
  return rows.length ? rows : [toRow([], 1)];
};

export const buildPayload = (schema: ChecklistSchema, answers: Answers): ChecklistPayload => {
  const values = new Map<number, object>();
  const selectedOptions: object[] = [];
  const tableRows: object[] = [];
  const payload: ChecklistPayload = {
    AnswersJson: '[]',
    SelectedOptionsJson: '[]',
    TableRowsJson: '[]',
    EngineerSignerName: '',
    EngineerSignatureBase64: '',
    CustomerSignerName: '',
    CustomerSignatureBase64: '',
  };
  schema.sections.forEach((section, s) =>
    section.fields.forEach((field, f) => {
      const key = answerKey(s, f);
      const value = answers[key];
      const send = (text: string) =>
        values.set(field.fieldId, {FieldID: field.fieldId, FieldCode: field.code, Value: text});
      if (field.type === 'ck') {
        send(value === true ? '1' : '0');
      } else if (field.type === 'pf') {
        values.set(field.fieldId, {FieldID: field.fieldId, Value: passFail(value)});
      } else if (field.type === 'chip' || field.type === 'multi') {
        const chosen = ([] as string[]).concat(value ?? []).filter(v => v.trim());
        const idOf = (label: string) => field.optionIds[field.options.indexOf(label)];
        const other = chosen.some(isOther) ? String(answers[otherKey(key)] ?? '').trim() : '';
        const quantities = answers[qtyKey(key)] ?? {};
        selectedOptions.push({
          FieldID: field.fieldId,
          OptionIDs: chosen.map(idOf).filter(id => id > 0),
          ...(other ? {OtherText: other} : {}),
          ...(isQtyOptions(field)
            ? {OptionQuantities: chosen.map(label => ({OptionID: idOf(label), Qty: String(quantities[label] ?? '')}))}
            : {}),
        });
      } else if (field.type === 'table') {
        tableRows.push({FieldID: field.fieldId, FieldCode: field.code, Rows: tablePayload(field, value)});
      } else if (isFilled(value)) {
        const text = String(value);
        const role = signerRole(field);
        if (field.type === 'sig') {
          if (role && !payload[`${role}SignatureBase64`]) payload[`${role}SignatureBase64`] = text;
          else send(text);
          return;
        }
        send(text);
        const isName = `${field.code} ${field.label}`.toUpperCase().includes('NAME');
        if (field.type === 'text' && role && isName && !payload[`${role}SignerName`]) {
          payload[`${role}SignerName`] = text;
        }
      }
    }),
  );
  payload.AnswersJson = JSON.stringify([...values.values()]);
  payload.SelectedOptionsJson = JSON.stringify(selectedOptions);
  payload.TableRowsJson = JSON.stringify(tableRows);
  return payload;
};
