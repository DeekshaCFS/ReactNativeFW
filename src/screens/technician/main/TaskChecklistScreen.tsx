// src/screens/technician/main/TaskChecklistScreen.tsx
// "Task checklists" opened from TaskClosure: the task's assigned checklists, and the form of the one
// tapped (Android: HandoverChecklist/HomeActivityHandoverChk and FormActivity).
import React, {useCallback, useEffect, useRef, useState} from 'react';
import {ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Ionicons from 'react-native-vector-icons/Ionicons';
import Modal from '../../../components/AppModal';
import ChecklistFieldView from '../../../components/checklist/ChecklistFields';
import {
  getAssignedChecklists, getChecklistTemplateDetails, getTaskChecklist, getTaskChecklistOverview,
  saveChecklistDraft, startTaskChecklist, submitChecklist, type AssignedChecklist,
} from '../../../api/checklist/checklistService';
import {
  answerKey, buildPayload, firstMissing, isSubmittedRow, overlayAnswers, percentDone, sectionCounts,
  serverPercent, toSchema, type Answers, type ChecklistSchema,
} from '../../../utils/checklistForm';
import {getCurrentUserId} from '../../../state/session';
import {showFailureMsg, showSuccessMsg} from '../../../utils/toast';
import {toUserMessage} from '../../../utils/userErrorMessage';
import {COLORS} from '../../../theme/theme';
import {ms, sp} from '../../../utils/responsive';
import {tr} from '../../../i18n/tr';

type Props = {visible: boolean; onClose: () => void; taskId: number};

type Status = {label: string; percent: number};

type OpenForm = {
  schema: ChecklistSchema;
  answers: Answers;
  responseId: number;
  userId: number;
  draftKey: string;
};

const userFor = async (item: AssignedChecklist) =>
  item.FieldWorkerUserID || getCurrentUserId() || Number(await AsyncStorage.getItem('uid')) || 0;

const draftKeyOf = (taskId: number, item: AssignedChecklist) =>
  `checklist_draft_${taskId}_${item.TaskChecklistID || item.TemplateID}`;

const loadStatus = async (taskId: number, item: AssignedChecklist): Promise<Status> => {
  const saved: any = await getTaskChecklist(taskId, item.TemplateID, await userFor(item));
  const row = saved?.Checklists?.find((c: any) => c.TaskChecklistID === item.TaskChecklistID);
  if (isSubmittedRow(row)) return {label: tr('Submitted'), percent: 100};
  const percent = row?.ResponseID > 0 && row?.ResponseStatus ? serverPercent(saved, item.TaskChecklistID) : null;
  return percent === null
    ? {label: tr('Not started'), percent: 0}
    : {label: `${tr('Draft')} · ${percent}%`, percent};
};

const TaskChecklistModal = ({visible, onClose, taskId}: Props) => {
  const [items, setItems] = useState<AssignedChecklist[]>([]);
  const [statuses, setStatuses] = useState<Record<number, Status>>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState<OpenForm | null>(null);
  const [openSection, setOpenSection] = useState(0);
  const [drawing, setDrawing] = useState(false);
  const opening = useRef(false);

  const load = useCallback(async () => {
    setBusy(true);
    setError('');
    try {
      const list = await getAssignedChecklists(taskId);
      setItems(list);
      list.forEach(item => {
        loadStatus(taskId, item)
          .then(status => setStatuses(all => ({...all, [item.TaskChecklistID]: status})))
          .catch(() => {});
      });
    } catch (err) {
      setError(toUserMessage(err, tr('Could not load the checklists.')));
    } finally {
      setBusy(false);
    }
  }, [taskId]);

  useEffect(() => {
    if (visible) {
      setForm(null);
      setStatuses({});
      load();
    }
  }, [visible, load]);

  const open = async (item: AssignedChecklist) => {
    if (opening.current) return;
    opening.current = true;
    setBusy(true);
    try {
      const userId = await userFor(item);
      const overview: any = await getTaskChecklistOverview(taskId, userId);
      const current = overview?.Checklists?.find((c: any) =>
        item.TaskChecklistID ? c.TaskChecklistID === item.TaskChecklistID : c.TemplateID === item.TemplateID,
      );
      if (isSubmittedRow(current)) {
        Alert.alert(tr('Already submitted'), tr('Checklist data has already been submitted.'));
        return;
      }
      const responseId = await startTaskChecklist(taskId, item.TemplateID, userId);
      const schema = toSchema(await getChecklistTemplateDetails(item.TemplateID, userId));
      const draftKey = draftKeyOf(taskId, item);
      const draft: Answers = JSON.parse((await AsyncStorage.getItem(draftKey)) || '{}');
      // The local draft is kept when the saved answers cannot be read.
      const saved = await getTaskChecklist(taskId, item.TemplateID, userId).catch(() => null);
      setOpenSection(0);
      setForm({schema, responseId, userId, draftKey, answers: overlayAnswers(schema, draft, saved, item.TaskChecklistID)});
    } catch (err) {
      showFailureMsg(toUserMessage(err, tr('Could not open this checklist.')));
    } finally {
      opening.current = false;
      setBusy(false);
    }
  };

  const setAnswer = useCallback((key: string, value: unknown) => {
    setForm(current => current && {...current, answers: {...current.answers, [key]: value}});
  }, []);

  const saveDraft = async (current: OpenForm, notify: boolean) => {
    await AsyncStorage.setItem(current.draftKey, JSON.stringify(current.answers));
    try {
      await saveChecklistDraft(current.responseId, current.userId, buildPayload(current.schema, current.answers));
      if (notify) showSuccessMsg(tr('Draft saved'));
    } catch (err) {
      if (notify) showFailureMsg(`${tr('Saved on this phone only.')} ${toUserMessage(err, '')}`);
    }
  };

  const closeForm = async () => {
    const current = form;
    setForm(null);
    if (current) {
      await saveDraft(current, false);
      load();
    }
  };

  const send = async (current: OpenForm) => {
    setBusy(true);
    try {
      const result = await submitChecklist(
        current.responseId, current.userId, buildPayload(current.schema, current.answers),
      );
      if (result.Success === false) {
        const lines = (result.ValidationErrors ?? [])
          .slice(0, 10)
          .map(e => `• ${e.SectionName ? `${e.SectionName} – ` : ''}${e.FieldLabel ?? ''}: ${e.Reason ?? ''}`);
        Alert.alert(tr("Can't submit yet"), [result.Message, ...lines].filter(Boolean).join('\n'));
        return;
      }
      await AsyncStorage.removeItem(current.draftKey);
      setForm(null);
      showSuccessMsg(result.Message || tr('Checklist submitted.'));
      load();
    } catch (err) {
      showFailureMsg(`${toUserMessage(err, tr('Could not submit.'))} ${tr('Your draft is saved.')}`);
    } finally {
      setBusy(false);
    }
  };

  const submit = async (current: OpenForm) => {
    const missing = firstMissing(current.schema, current.answers);
    if (missing) {
      setOpenSection(missing.section);
      showFailureMsg(`${tr('Required')}: ${missing.label}`);
      return;
    }
    await saveDraft(current, false);
    Alert.alert(tr('Confirm Submission'), tr('Are you sure you want to submit the checklist data?'), [
      {text: tr('Cancel'), style: 'cancel'},
      {text: tr('Yes, Submit'), onPress: () => send(current)},
    ]);
  };

  const next = (current: OpenForm) => {
    if (openSection >= current.schema.sections.length - 1) {
      submit(current);
      return;
    }
    saveDraft(current, false);
    setOpenSection(openSection + 1);
  };

  const renderList = () => (
    <ScrollView contentContainerStyle={styles.content}>
      {error ? <Text style={styles.empty} onPress={load}>{`${error}\n${tr('Tap to retry.')}`}</Text> : null}
      {!error && !busy && items.length === 0 ? <Text style={styles.empty}>{tr('No checklists assigned to this task.')}</Text> : null}
      {items.map(item => {
        const status = statuses[item.TaskChecklistID];
        return (
          <Pressable key={item.TaskChecklistID || item.TemplateID} style={styles.card} onPress={() => open(item)}>
            <View style={styles.flex}>
              <Text style={styles.cardTitle}>{item.TemplateName}</Text>
              {item.AssignedAt ? <Text style={styles.cardSub}>{`${tr('Assigned')} ${item.AssignedAt.slice(0, 10)}`}</Text> : null}
              <Text style={styles.cardStatus}>{status?.label ?? ''}</Text>
              <View style={styles.bar}>
                <View style={[styles.barFill, {width: `${status?.percent ?? 0}%`}]} />
              </View>
            </View>
            <Ionicons name="chevron-forward" size={ms(20)} color="#6B7280" />
          </Pressable>
        );
      })}
    </ScrollView>
  );

  const renderForm = (current: OpenForm) => {
    const {schema, answers} = current;
    const last = openSection >= schema.sections.length - 1;
    return (
      <>
        <Text style={styles.progressText}>{`${percentDone(schema, answers)}% ${tr('complete')}`}</Text>
        <ScrollView contentContainerStyle={styles.content} scrollEnabled={!drawing} keyboardShouldPersistTaps="handled">
          {schema.sections.map((section, s) => {
            const counts = sectionCounts(section, s, answers);
            return (
              <View key={section.title} style={styles.section}>
                <Pressable style={styles.sectionHeader} onPress={() => setOpenSection(openSection === s ? -1 : s)}>
                  <View style={styles.flex}>
                    <Text style={styles.cardTitle}>{section.title}</Text>
                    <Text style={styles.cardSub}>{`${counts.done} / ${counts.total}`}</Text>
                  </View>
                  <Ionicons name={openSection === s ? 'chevron-up' : 'chevron-down'} size={ms(20)} color="#6B7280" />
                </Pressable>
                {openSection === s
                  ? section.fields.map((field, f) => (
                      <ChecklistFieldView
                        key={field.fieldId}
                        field={field}
                        name={answerKey(s, f)}
                        answers={answers}
                        onChange={setAnswer}
                        onDrawingChange={setDrawing}
                      />
                    ))
                  : null}
              </View>
            );
          })}
        </ScrollView>
        <View style={styles.footer}>
          <Pressable style={[styles.button, styles.secondary]} disabled={busy} onPress={() => saveDraft(current, true)}>
            <Text style={styles.secondaryText}>{tr('Save draft')}</Text>
          </Pressable>
          <Pressable style={styles.button} disabled={busy} onPress={() => next(current)}>
            <Text style={styles.buttonText}>{last ? tr('Submit') : tr('Next')}</Text>
          </Pressable>
        </View>
      </>
    );
  };

  const back = form ? closeForm : onClose;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={back}>
      <View style={styles.screen}>
        <View style={styles.header}>
          <Pressable onPress={back} hitSlop={10}>
            <Ionicons name="arrow-back" size={ms(24)} color={COLORS.white} />
          </Pressable>
          <Text style={styles.headerTitle} numberOfLines={1}>{form ? form.schema.title : tr('Task checklists')}</Text>
        </View>
        {form ? renderForm(form) : renderList()}
        {busy ? <ActivityIndicator style={styles.loader} size="large" color={COLORS.primary} /> : null}
      </View>
    </Modal>
  );
};

export default TaskChecklistModal;

const styles = StyleSheet.create({
  screen: {flex: 1, backgroundColor: '#F5F6F8'},
  header: {flexDirection: 'row', alignItems: 'center', gap: ms(14), padding: ms(16), paddingTop: ms(44), backgroundColor: COLORS.primary},
  headerTitle: {flex: 1, fontSize: sp(18), fontWeight: '600', color: COLORS.white},
  content: {padding: ms(14), paddingBottom: ms(30)},
  flex: {flex: 1},
  empty: {textAlign: 'center', color: '#6B7280', fontSize: sp(14), marginTop: ms(40)},
  card: {flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.white, borderRadius: ms(12), padding: ms(14), marginBottom: ms(12)},
  cardTitle: {fontSize: sp(15), fontWeight: '600', color: '#111827'},
  cardSub: {fontSize: sp(12), color: '#6B7280', marginTop: ms(2)},
  cardStatus: {fontSize: sp(12), color: COLORS.primary, fontWeight: '600', marginTop: ms(6)},
  bar: {height: ms(4), borderRadius: ms(2), backgroundColor: '#E5E7EB', marginTop: ms(4), overflow: 'hidden'},
  barFill: {height: ms(4), backgroundColor: COLORS.primary},
  progressText: {fontSize: sp(12), color: '#6B7280', paddingHorizontal: ms(16), paddingTop: ms(10)},
  section: {backgroundColor: COLORS.white, borderRadius: ms(12), padding: ms(14), marginBottom: ms(12)},
  sectionHeader: {flexDirection: 'row', alignItems: 'center', marginBottom: ms(4)},
  footer: {flexDirection: 'row', gap: ms(10), padding: ms(14), backgroundColor: COLORS.white},
  button: {flex: 1, height: ms(46), borderRadius: ms(23), backgroundColor: COLORS.primary, alignItems: 'center', justifyContent: 'center'},
  buttonText: {fontSize: sp(15), fontWeight: '600', color: COLORS.white},
  secondary: {backgroundColor: COLORS.white, borderWidth: 1, borderColor: COLORS.primary},
  secondaryText: {fontSize: sp(15), fontWeight: '600', color: COLORS.primary},
  loader: {position: 'absolute', alignSelf: 'center', top: '50%'},
});
