// src/screens/technician/drawer/RoutineServiceAcceptModal.tsx
//
// Android's TaskDialogNew.startTaskSelfCreation (dialog_accept_task_routine_service.xml):
// shown after a Routine Service lookup finds a customer. Lets the technician name the
// task, pick AMC/Rate and (if Rate) a wage, optionally pick an FSR, then creates the
// self-assigned task directly (no separate Add Task form).
import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TextInput, Pressable, ActivityIndicator, Linking } from 'react-native';
import Modal from '../../../components/AppModal';
import SearchPickerModal from '../../../components/SearchPickerModal';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { COLORS } from '../../../theme/theme';
import { ms, sp, scale, SHEET_FIT } from '../../../utils/responsive';
import { getFsrBindList } from '../../../api/fsrManagement/fsrManagementService';
import type { FSRBindListDTOResultData, RoutineServiceCustomerListDTOResultData } from '../../../api/fsrManagement/fsrManagement.types';
import { addTaskRoutineService, updateTaskStatus } from '../../../api/task/taskService';
import { getTaskListSearchNew } from '../../../api/taskList/taskListService';
import type { TasksListResultData as Task } from '../../../api/task/task.types';
import { TASK_STATUS_ID } from '../../../constants/taskStatus';
import { nowAsJavaTime } from '../../../utils/taskStatus.utils';
import { getCurrentUserId } from '../../../state/session';
import { showFailureMsg, showSuccessMsg, showToast } from '../../../utils/toast';
import DecimalInput from '../../../components/DecimalInput';

import {useTranslation} from 'react-i18next';
import { tr } from '../../../i18n/tr';
type PaymentMode = 'AMC' | 'Rate' | 'Not Applicable';
const PAYMENT_MODE_IDS: Record<string, number> = {AMC: 1, Rate: 2, 'Not Applicable': 3};

interface Props {
  visible: boolean;
  customer: RoutineServiceCustomerListDTOResultData | null;
  onClose: () => void;
  onCreated: () => void;
  navigation?: any;
  /** The technician picked one of the customer's existing tasks instead of typing a new name. */
  onOpenTask?: (task: Task) => void;
}

type SelfTaskArgs = {
  customer: Props['customer'];
  userId: number;
  taskName: string;
  paymentMode: string;
  wageValue: number;
  taskDate: string;
  time: string;
  fsrId?: number;
};

const buildSelfTaskPayload = ({ customer, userId, taskName, paymentMode, wageValue, taskDate, time, fsrId }: SelfTaskArgs) => (
  {
    Id: 0,
    Name: taskName,
    Description: customer?.Description ?? '',
    TaskStatus: TASK_STATUS_ID.InActive,
    TaskType: 1,
    TaskDate: taskDate,
    Time: time,
    LocationId: 0,
    CustomerName: customer?.CustomerName ?? '',
    ContactNo: customer?.MobileNumber ?? '',
    PaymentMode: paymentMode,
    PaymentModeId: PAYMENT_MODE_IDS[paymentMode],
    WagesPerHour: wageValue,
    UserId: userId,
    ItemId: 0,
    IsActive: true,
    CreatedBy: userId,
    UpdatedBy: userId,
    LocName: customer?.Address ?? '',
    latitude: '',
    Longitude: '',
    LocDescription: customer?.Description ?? '',
    Address: customer?.Address ?? '',
    PinCode: customer?.PinCode ?? '',
    LocIsActive: true,
    IsSuccessful: true,
    IsModelError: true,
    ItemQuantity: 0,
    AMCServiceDetailsId: 0,
    CustomerDetailsid: customer?.CustomerDetailsid,
    AudioFilePath: '',
    NewAddedTaskId: 0,
    Base64AudioString: '',
    OnHoldTaskId: 0,
    LeadId: 0,
    QuotationId: 0,
    BrandName: '',
    ModelNumber: '',
    FSRId: fsrId ?? 0,
  }
);

const validateTaskName = (name: string): string => {
  if (!name.trim()) return 'Please Enter Task Name';
  return /^\s/.test(name) ? 'Space is not allowed' : '';
};

// Wages are required for Rate tasks and optional for Not Applicable; AMC tasks are created with 0.
const validateWages = (paymentMode: string, wages: string): { error: string; value: number } => {
  if (paymentMode === 'AMC') return { error: '', value: 0 };
  if (paymentMode === 'Not Applicable') return { error: '', value: Number(wages) || 0 };
  if (!wages.trim()) return { error: 'Please Enter Rate', value: 0 };
  const value = Number(wages);
  if (!Number.isFinite(value) || value === 0) return { error: 'Please Enter valid Amount', value };
  return { error: '', value };
};

const pad2 = (n: number) => String(n).padStart(2, '0');

// Self tasks are dated today and start 15 minutes from now.
const getSelfTaskSchedule = (now: Date) => {
  const plusFifteen = new Date(now.getTime() + 15 * 60 * 1000);
  return {
    taskDate: `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}T00:00:00`,
    time: `${pad2(plusFifteen.getHours())}:${pad2(plusFifteen.getMinutes())}:${pad2(plusFifteen.getSeconds())}`,
  };
};

// Java (getTaskListForSelfTask -> navigateToStartTaskCountDown): find the new task by its
// name among the technician's Ongoing tasks so the start screen can be opened.
const findCreatedSelfTask = async (userId: number, searchName: string, newTaskId: unknown, now: Date) => {
  const list = await getTaskListSearchNew({
    UserId: userId,
    searchparam: searchName,
    TaskStatusID: TASK_STATUS_ID.Ongoing,
    TaskTypeID: 1,
    pageIndex: 1,
    TaskMonth: now.getMonth() + 1,
    TaskYear: now.getFullYear(),
    TaskTagId: 0,
    AllData: true,
  });
  // Names can repeat (Java takes the first hit by name); prefer the task we just created.
  const found = list?.ResultData ?? [];
  return found.find((t: Task) => t.Id === newTaskId) ?? found[0];
};

export default function RoutineServiceAcceptModal({ visible, customer, onClose, onCreated, navigation, onOpenTask }: Props) {
  const {t} = useTranslation();
  const [taskName, setTaskName] = useState('');
  const [taskNameError, setTaskNameError] = useState('');
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('AMC');
  const [wages, setWages] = useState('');
  const [wagesError, setWagesError] = useState('');
  const [fsrList, setFsrList] = useState<FSRBindListDTOResultData[]>([]);
  const [selectedFsr, setSelectedFsr] = useState<FSRBindListDTOResultData | null>(null);
  const [fsrPickerOpen, setFsrPickerOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  // Added on top of Java: the customer's existing tasks as a dropdown for "Task Name".
  const [customerTasks, setCustomerTasks] = useState<Task[]>([]);
  const [tasksLoading, setTasksLoading] = useState(false);
  const [taskPickerOpen, setTaskPickerOpen] = useState(false);
  const [pickedTask, setPickedTask] = useState<Task | null>(null);

  useEffect(() => {
    if (!visible) return;
    // Reset per Java's dialog defaults (AMC checked, everything else blank).
    setTaskName('');
    setTaskNameError('');
    setPaymentMode('AMC');
    setWages('');
    setWagesError('');
    setSelectedFsr(null);
    setPickedTask(null);
    setCustomerTasks([]);

    const userId = getCurrentUserId();
    // Tasks of this customer assigned to the technician: the task search (Java: TaskList/
    // AllTasksListByUserId, searchable by customer name) narrowed to this customer, keeping
    // only tasks that can still be worked on.
    if (customer?.CustomerName) {
      setTasksLoading(true);
      const now = new Date();
      getTaskListSearchNew({
        UserId: userId,
        searchparam: customer.CustomerName,
        TaskStatusID: 0,
        TaskTypeID: 0,
        pageIndex: 1,
        TaskMonth: now.getMonth() + 1,
        TaskYear: now.getFullYear(),
        TaskTagId: 0,
        AllData: true,
      })
        .then(res => {
          const rows = (res?.ResultData ?? []).filter(
            (t: Task) =>
              (customer.CustomerDetailsid ? t.CustomerDetailsid === customer.CustomerDetailsid : true) &&
              ['InActive', 'Ongoing', 'OnHold'].includes(t.TaskStatus ?? ''),
          );
          setCustomerTasks(rows);
        })
        .catch(() => setCustomerTasks([]))
        .finally(() => setTasksLoading(false));
    }
    getFsrBindList({ UserId: userId })
      .then(res => setFsrList(res.ResultData ?? []))
      .catch(() => setFsrList([]));
  }, [visible]);

  const handleCall = () => {
    const number = customer?.MobileNumber;
    if (!number) {
      showToast(t('contact_no_is_not_available'));
      return;
    }
    void Linking.openURL(`tel:${number}`);
  };

  const handleProceed = async () => {
    // Picked one of the customer's existing tasks: open it, nothing is created.
    if (pickedTask && taskName === pickedTask.Name) {
      onOpenTask?.(pickedTask);
      return;
    }

    const trimmedName = taskName;
    const nameError = validateTaskName(trimmedName);
    setTaskNameError(nameError);
    if (nameError) return;

    const { error: wagesError, value: wageValue } = validateWages(paymentMode, wages);
    setWagesError(wagesError);
    if (wagesError) return;

    const userId = getCurrentUserId();
    const now = new Date();
    const { taskDate, time } = getSelfTaskSchedule(now);

    try {
      setSubmitting(true);
      const res = await addTaskRoutineService(buildSelfTaskPayload({ customer, userId, taskName: trimmedName, paymentMode, wageValue, taskDate, time, fsrId: selectedFsr?.FSRId }));

      if (res?.Code !== '200') {
        showFailureMsg(res?.Message || 'Could not create the task.');
        return;
      }

      const newTaskId = res.ResultData?.NewAddedTaskId ?? res.ResultData?.Id;
      if (newTaskId) {
        // Java (updateTaskStatusRetroSelfTask): the freshly-created self task goes straight to
        // Ongoing with TaskState 0 (NOT_STARTED) so the Start button shows on the countdown screen.
        await updateTaskStatus({
          TaskId: newTaskId,
          UserId: userId,
          TaskStatus: TASK_STATUS_ID.Ongoing,
          TaskState: 0,
          TotalDistance: 0,
          Time: nowAsJavaTime(),
        });
      }

      showSuccessMsg(res?.Message || 'Task created successfully.');

      try {
        const created = await findCreatedSelfTask(userId, res.ResultData?.Name ?? trimmedName, newTaskId, now);
        onCreated();
        if (created && navigation) navigation.navigate('TaskExecution', { task: created });
      } catch {
        onCreated();
      }
    } catch (e: any) {
      showFailureMsg(e?.message || 'Could not create the task.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          {/* Java: imageView_cancel is a FrameLayout-gravity="end|top" circle that
              floats over the card's corner, with the title centered below/around it
              (not sharing a row) -- not a left-aligned title + inline icon row. */}
          <View style={styles.header}>
            <Text style={styles.title}>{t('rn_routine_service')}</Text>
          </View>
          <Pressable onPress={onClose} hitSlop={8} style={styles.closeButton}>
            <Ionicons name="close-circle" size={scale(30)} color={COLORS.primary} />
          </Pressable>

          <Text style={styles.sectionLabel}>{t('customer_details')}</Text>
          <Text style={styles.customerName}>{customer?.CustomerName}</Text>
          <View style={styles.addressRow}>
            <Text style={styles.addressText}>{customer?.Address}</Text>
            <Pressable onPress={handleCall} hitSlop={8}>
              <Ionicons name="call-outline" size={scale(20)} color={COLORS.primary} />
            </Pressable>
          </View>

          {/* Java always shows this section (no visibility=gone), even when blank.
              Not styles.addressText here: that style's flex:1 only makes sense
              inside addressRow's flex row -- standalone, it was collapsing
              this Text to zero height and silently hiding the landmark value. */}
          <Text style={styles.sectionLabel}>{t('landmark')}</Text>
          <Text style={styles.landmarkText}>{customer?.Description}</Text>

          <View style={[styles.input, styles.taskNameRow]}>
            <TextInput
              value={taskName}
              onChangeText={text => {
                setTaskName(text);
                if (pickedTask && text !== pickedTask.Name) setPickedTask(null);
                if (taskNameError) setTaskNameError('');
              }}
              placeholder={t('task_name')}
              placeholderTextColor="#9ca3af"
              style={styles.taskNameInput}
              maxLength={100}
              autoCapitalize="words"
            />
            {tasksLoading && <ActivityIndicator size="small" color={COLORS.primary} />}
            {!tasksLoading && customerTasks.length > 0 && (
              <Pressable onPress={() => setTaskPickerOpen(true)} hitSlop={10}>
                <Ionicons name="chevron-down" size={scale(20)} color="#111" />
              </Pressable>
            )}
          </View>
          {!!taskNameError && <Text style={styles.errorText}>{taskNameError}</Text>}

          <View>
            <View style={styles.segment}>
              <Pressable
                style={[styles.segmentBtn, paymentMode === 'AMC' && styles.segmentBtnActive]}
                onPress={() => { setPaymentMode('AMC'); setWages(''); setWagesError(''); }}
              >
                <Text style={[styles.segmentText, paymentMode === 'AMC' && styles.segmentTextActive]}>{t('rn_in_warranty')}</Text>
              </Pressable>
              <Pressable
                style={[styles.segmentBtn, paymentMode === 'Rate' && styles.segmentBtnActive]}
                onPress={() => setPaymentMode('Rate')}
              >
                <Text style={[styles.segmentText, paymentMode === 'Rate' && styles.segmentTextActive]}>{t('rn_out_of_warranty')}</Text>
              </Pressable>
              <Pressable
                style={[styles.segmentBtn, paymentMode === 'Not Applicable' && styles.segmentBtnActive]}
                onPress={() => { setPaymentMode('Not Applicable'); setWagesError(''); }}
              >
                <Text style={[styles.segmentText, paymentMode === 'Not Applicable' && styles.segmentTextActive]}>{t('rn_not_applicable')}</Text>
              </Pressable>
            </View>

            <DecimalInput
              value={wages}
              onChangeText={text => { setWages(text); if (wagesError) setWagesError(''); }}
              placeholder={({AMC: tr('Not Applicable In AMC Mode'), Rate: tr('Please Enter Amount'), 'Not Applicable': t('rn_optional')})[paymentMode]}
              placeholderTextColor="#9ca3af"
              editable={paymentMode !== 'AMC'}
              style={[styles.inputRate, paymentMode === 'AMC' && styles.inputDisabled]}
            />
          </View>
          {!!wagesError && <Text style={styles.errorText}>{wagesError}</Text>}

          <Pressable
            style={[styles.input, { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }]}
            onPress={() => setFsrPickerOpen(true)}
          >
            <Text style={{ color: selectedFsr ? '#111' : '#9ca3af', fontSize: sp(15) }}>
              {selectedFsr?.FSRName ?? 'Select FSR'}
            </Text>
            <Ionicons name="chevron-down" size={scale(18)} color="#111" />
          </Pressable>

          <Pressable
            style={[styles.proceedBtn, submitting && styles.proceedBtnDisabled]}
            onPress={handleProceed}
            disabled={submitting}
          >
            {submitting ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.proceedText}>{t('proceed').toUpperCase()}</Text>
            )}
          </Pressable>
        </View>
      </View>

      {/* Existing tasks of this customer. */}
      <SearchPickerModal
        visible={taskPickerOpen}
        title={t('rn_select_task')}
        searchHint="Search task"
        options={customerTasks.map((task, i) => ({ id: i, label: `${task.Name}  [${task.NewTaskId ?? task.Id}]` }))}
        onSelect={option => {
          const task = customerTasks[option.id];
          if (task) {
            setPickedTask(task);
            setTaskName(task.Name ?? '');
            setTaskNameError('');
          }
          setTaskPickerOpen(false);
        }}
        onClose={() => setTaskPickerOpen(false)}
      />

      {/* FSR picker -- Java dialog_searchable_spinner ("Select FSR"), the shared dialog. */}
      <SearchPickerModal
        visible={fsrPickerOpen}
        title={t('rn_select_fsr')}
        options={fsrList.map((item, idx) => ({ id: Number(item.FSRId) || idx + 1, label: String(item.FSRName ?? '') }))}
        onSelect={option => {
          const item = fsrList.find((it, idx) => (Number(it.FSRId) || idx + 1) === option.id && String(it.FSRName ?? '') === option.label);
          if (item) {
            setSelectedFsr(item);
          }
          setFsrPickerOpen(false);
        }}
        onClose={() => setFsrPickerOpen(false)}
      />
    </Modal>
  );
}

const styles = StyleSheet.create({
  taskNameRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 0 },
  taskNameInput: { flex: 1, height: '100%', fontSize: sp(15), color: '#111', padding: 0 },
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: { backgroundColor: '#fff', borderTopLeftRadius: ms(24), borderTopRightRadius: ms(24), padding: ms(20), ...SHEET_FIT },
  header: { alignItems: 'center', marginBottom: ms(12) },
  title: { fontSize: sp(22), fontWeight: '500', color: COLORS.primary, textAlign: 'center' },
  closeButton: { position: 'absolute', top: ms(8), right: ms(8) },
  sectionLabel: { fontSize: sp(14), color: '#8a8f98', fontWeight: '600', marginTop: ms(8) },
  customerName: { fontSize: sp(16), color: COLORS.textPrimary, marginTop: ms(2) },
  addressRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: ms(4) },
  addressText: { fontSize: sp(14), color: COLORS.textPrimary, flex: 1, marginRight: ms(8) },
  landmarkText: { fontSize: sp(14), color: COLORS.textPrimary, marginTop: ms(2) },
  input: {
    height: ms(48),
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: ms(24),
    paddingHorizontal: ms(14),
    fontSize: sp(15),
    color: '#111',
    marginTop: ms(14),
    justifyContent: 'center',
  },
  inputRate: {
    height: ms(48),
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: ms(24),
    paddingHorizontal: ms(14),
    fontSize: sp(15),
    color: '#111',
    marginTop: ms(14),
    justifyContent: 'center',
  },
  inputDisabled: { backgroundColor: '#f3f4f6', color: '#9ca3af' },
  errorText: { color: '#DC2626', fontSize: sp(12), marginTop: ms(4) },
  segment: {
    flexDirection: 'row',
    borderRadius: ms(24),
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#111',
    marginTop: ms(16),
    height: ms(45),
  },
  segmentBtn: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: ms(4) },
  segmentBtnActive: { backgroundColor: '#111' },
  segmentText: { fontSize: sp(14), fontWeight: '600', color: '#111', textAlign: 'center' },
  segmentTextActive: { color: '#fff' },
  proceedBtn: {
    marginTop: ms(20),
    height: ms(50),
    borderRadius: ms(30),
    backgroundColor: '#111',
    alignItems: 'center',
    justifyContent: 'center',
  },
  proceedBtnDisabled: { opacity: 0.6 },
  proceedText: { color: '#fff', fontSize: sp(16), fontWeight: '700', letterSpacing: 1 },

  overlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.4)' },
  fsrModal: {
    position: 'absolute',
    top: '30%',
    left: scale(24),
    right: scale(24),
    backgroundColor: '#fff',
    borderRadius: ms(14),
    padding: ms(14),
  },
  fsrItem: { paddingVertical: ms(12), borderTopWidth: 1, borderColor: '#eee' },
  fsrItemText: { fontSize: sp(14), color: COLORS.textPrimary },
});