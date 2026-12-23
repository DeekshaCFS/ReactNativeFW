// src/screens/technician/main/PaymentReceivedScreen.tsx

import {stampPhoto} from '../../../utils/photoStamp';
import { launchCameraWithPermission } from '../../../utils/cameraPermission';
import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  Pressable,
  ScrollView,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Image,
} from 'react-native';
import Modal from '../../../components/AppModal';
import { launchImageLibrary } from 'react-native-image-picker';
import QRCode from 'react-native-qrcode-svg';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { COLORS } from '../../../theme/theme';
import { scale, vs, sp, ms } from '../../../utils/responsive';
import { formatAmount, sanitizeDecimalInput } from '../../../utils/decimal';
import { getTaskClosureDetails } from '../../../api/taskList/taskListService';
import { getPgActivationStatus } from '../../../api/paymentGateway/paymentGatewayService';
import { getProfileDetails } from '../../../api/users/usersService';
import { updateTaskWithEarnedAmount } from '../../../api/passbook/passbookService';
import type { UpdateTaskWithEarnedAmountExcessDtl as ExcessAmountDetail } from '../../../api/passbook/passbook.types';
import type { TaskClosureMultipleItemAssigned as AddedItem } from '../../../api/taskList/taskList.types';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { TASK_STATUS_ID } from '../../../constants/taskStatus';
import type { TasksListResultData as Task } from '../../../api/task/task.types';
import { resetToTabsThen } from '../../../navigation/taskFlowNavigation';
import { getCurrentCurrencySymbol } from '../../../state/session';
import { showFailureMsg, showSuccessMsg, showToast } from '../../../utils/toast';
import { getNetworkQuality, isPostable } from '../../../offline/networkQuality';
import { savePendingTask, getPendingTask } from '../../../offline/offlineStore';
import DecimalInput from '../../../components/DecimalInput';
import { DEV_PG_KEYS } from '../../../payments/devPgKeys';

import { useTranslation } from 'react-i18next';
import { showImageSourceDialog } from '../../../components/ImageSourceHost';

import { withKeys, withPositionKeys } from '../../../utils/listKeys';
// Java (TechPaymentReceivedFragmentNew): first spinner is the mode, the type spinner only
// appears for Offline.
const PAYMENT_MODES = ['Select Payment Mode', 'Online', 'Offline'] as const;
const PAYMENT_TYPES = ['Select Payment Type', 'Cash', 'UPI', 'Online', 'NEFT', 'Cheque', 'Credit', 'Other'] as const;
const MODE_OFFLINE = 'Offline';
const MODE_ONLINE = 'Online';

const PAYMENT_RECEIVED_STATE = 3; // TaskState.PAYMENT_RECEIVED

// Java: DateUtils.getDate(now, "yyyyMMdd_HHmmss")
const proofFileTimestamp = () => {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
};

interface AdjustmentRow {
  description: string;
  amount: string;
}

const inferClosureAmount = (closure: any): number | null => {
  const inferred = closure?.WagesPerHours ?? closure?.TaskAmount ?? null;
  return inferred != null ? Number(inferred) : null;
};

// Java (getPG_ActivationStatus): active when ResultData carries both keys.
const getActiveGatewayName = (pg: any): string | null =>
  pg?.APIKey && pg?.SecretKey ? pg.PaymentGatewayName || 'Online Payment Gateway' : null;

// Java: Online mode posts "RazorPay"; Offline posts the chosen payment type.
const getTransactionType = (markPending: boolean, paymentMode: string, paymentType: string): string => {
  if (markPending) return 'Payment Pending';
  return paymentMode === MODE_ONLINE ? 'RazorPay' : paymentType;
};

// Java (UpdatePayment): the first excess row is the task amount itself, then one row per
// filled service -- for a "Payment Pending" close too.
const buildExcessRows = (
  task: Task,
  userId: number,
  now: string,
  taskAmount: number | null,
  adjustments: AdjustmentRow[],
): ExcessAmountDetail[] => {
  const excessRow = (description: string, amount: number): ExcessAmountDetail => ({
    Excess_Amount_Id: 0,
    TaskId: task.Id,
    Excess_Amount_Des: description,
    Excess_Amount: amount,
    IsActive: true,
    UserId: userId,
    CreatedBy: userId,
    CreatedDate: now,
    UpdatedBy: userId,
    UpdatedDate: now,
  });
  return [
    excessRow(task.Name ?? '', task.WagesPerHours ?? taskAmount ?? 0),
    ...adjustments
      .filter(row => row.amount.trim() !== '')
      .map(row => excessRow(row.description.trim(), Number(row.amount))),
  ];
};

// UPI / Online (offline mode) show the QR image and the "+ Add Proof of Payment" box.
const isProofPaymentType = (paymentMode: string, paymentType: string) =>
  paymentMode === MODE_OFFLINE && (paymentType === 'UPI' || paymentType === 'Online');

const getTaskCurrency = (symbol?: string | null) => (!symbol || symbol === 'Rs.' ? '\u20B9' : symbol);

const apiErrorMessage = (err: any, fallback: string): string =>
  err?.response?.data?.Message || err?.message || fallback;

const getOnlinePaymentParams = (task: Task, paymentBody: object, grandTotal: number, employeeName: string) => ({
  task,
  paymentBody,
  amount: Number(grandTotal),
  employeeName,
  customerName: task.CustomerName ?? '',
  customerContact: task.ContactNo ?? '',
});

// Java: an Offline-mode payment on a Poor link is stored on the device (RateModeTsk /
// Excess amount tables) and posted after the closure from the Sync screen.
const savePaymentOffline = (task: Task, userId: number, paymentBody: object) =>
  savePendingTask(
    { taskId: task.Id as number, newTaskId: task.NewTaskId ?? String(task.Id), userId },
    { payment: paymentBody as any },
  );

type PaymentBodyArgs = {
  task: Task;
  userId: number;
  markPending: boolean;
  earnedAmount: string;
  paymentMode: string;
  paymentType: string;
  grandTotal: number;
  discount: string;
  discountAmount: number;
  excessDtls: ExcessAmountDetail[];
  proofPhoto?: { base64?: string } | null;
};

const buildPaymentBody = ({
  task, userId, markPending, earnedAmount, paymentMode, paymentType,
  grandTotal, discount, discountAmount, excessDtls, proofPhoto,
}: PaymentBodyArgs) => ({
  Id: 0,
  EarningAmount: markPending ? 0 : Number(earnedAmount),
  TaskId: task.Id,
  UserId: userId,
  TaskState: PAYMENT_RECEIVED_STATE,
  TaskStatus: TASK_STATUS_ID.Completed,
  PaymentTransactionType: getTransactionType(markPending, paymentMode, paymentType),
  // Java sends mTextViewAmount's value here — items + Task Amount + adjustments
  // (unchanged from the base task amount when there are no items/adjustments).
  // With a discount this is the reduced total.
  NewWagePerHours: grandTotal,
  // Java only sets it when a discount was typed.
  ...(discount.trim() !== '' && { TaskDiscountedAmount: discountAmount }),
  Task_Excess_Amount_Dtls: excessDtls,
  // Only attach proof when it applies to the chosen payment type.
  ...(!markPending && proofPhoto && {
    QRCodeImageFileName: `${proofFileTimestamp()}_ProofOfPaymntImg_.jpg`,
    QRCodeImageFileBase64Str: proofPhoto.base64,
  }),
});

export default function PaymentReceivedScreen({ navigation, route }: any) {
  const { t } = useTranslation();
  const { task: routeTask } = route.params as {
    task: Task;
    elapsedSeconds?: number;
  };

  const [loadingContext, setLoadingContext] = useState(true);
  const [employeeName, setEmployeeName] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [taskAmount, setTaskAmount] = useState<number | null>(
    routeTask.WagesPerHours ?? null,
  );

  const [paymentMode, setPaymentMode] = useState<string>('');
  const [paymentType, setPaymentType] = useState<string>('');

  // Java (TechPaymentReceivedFragmentNew): an optional "Proof of Payment" photo is
  // offered for UPI / Online payments and posted as QRCodeImageFileName / ...Base64Str.
  const [proofPhoto, setProofPhoto] = useState<{ uri: string; base64: string } | null>(null);
  // Java (spinPaymntMode listener): UPI / Online -> QR image + "+ Add Proof of Payment";
  const showProofPicker = isProofPaymentType(paymentMode, paymentType);
  const [proofBoxOpen, setProofBoxOpen] = useState(false);
  // Discount, as an amount (not a percentage), for every payment method; deducted from the total.
  const [discount, setDiscount] = useState('');
  const [upiQrUri, setUpiQrUri] = useState('');
  const [paymentLink, setPaymentLink] = useState('');
  const [upiQrFailed, setUpiQrFailed] = useState(false);

  const pickProofPhoto = (source: 'camera' | 'gallery') => {
    const options = { mediaType: 'photo' as const, includeBase64: true, quality: 0.8 as const };
    const launch = source === 'camera' ? launchCameraWithPermission : launchImageLibrary;
    launch(options).then(async result => {
      const picked = result.assets?.[0];
      const asset = picked && (await stampPhoto(picked, source));
      if (asset?.uri && asset.base64) {
        setProofPhoto({ uri: asset.uri, base64: asset.base64 });
      }
    }).catch(() => {
      showFailureMsg(t('rn_could_not_load_the_photo_2'));
    });
  };

  const openProofPicker = () =>
    showImageSourceDialog(() => pickProofPhoto('camera'), () => pickProofPhoto('gallery'));

  const [earnedAmount, setEarnedAmount] = useState('');
  const [adjustments, setAdjustments] = useState<AdjustmentRow[]>([]);
  const [pickerOpen, setPickerOpen] = useState<'mode' | 'type' | null>(null);

  const [, setPgActive] = useState(false);
  const [, setPgName] = useState('');
  const currencySymbol = getCurrentCurrencySymbol();
  const taskCurrency = getTaskCurrency(currencySymbol);
  const actionButtonStyle = [styles.actionButton, submitting && styles.submitButtonDisabled];
  const totalCurrency = currencySymbol || 'Rs.';

  // Items used/added during task closure (Java: TaskClosure.MultipleItemAssigned,
  // rendered on TechPaymentReceivedFragmentNew as a Name / Qty / Price breakdown).
  const [addedItems, setAddedItems] = useState<AddedItem[]>([]);

  // ── Load context: closure detail (for reference amount) + gateway status ──
  useEffect(() => {
    void (async () => {
      try {
        const uid = await AsyncStorage.getItem('uid');
        const userId = Number(uid) || 0;
        setEmployeeName((await AsyncStorage.getItem('name')) ?? '');

        const results = await Promise.allSettled([
          getTaskClosureDetails({ UserId: userId, TaskID: routeTask.Id }),
          // Java (getPG_ActivationStatus) passes the logged-in user's own id.
          getPgActivationStatus({ UserId: userId }),
        ]);

        const [closureRes, pgRes] = results;

        const closure = closureRes.status === 'fulfilled' ? (closureRes.value.ResultData as any) : null;
        // Fall back to closure-derived amount if the task itself didn't carry WagesPerHours
        const inferred = taskAmount == null ? inferClosureAmount(closure) : null;
        if (inferred != null) setTaskAmount(inferred);

        // Java only folds the item total into the running total for non-quotation
        // tasks (getQuotationId() == 0) -- a quotation-based task's amount is the
        // quoted price alone.
        if (closure?.MultipleItemAssigned && !routeTask.QuotationId) {
          setAddedItems(closure.MultipleItemAssigned);
        }

        // Closure stored offline: the server has no closure for this task yet, so the items
        // come from the one kept on the device.
        if (!closure?.MultipleItemAssigned) {
          const pending = await getPendingTask(routeTask.Id as number);
          const stored = pending?.closure?.MultipleItemAssigned;
          if (stored && !routeTask.QuotationId) setAddedItems(stored as any);
        }

        const gatewayName = pgRes.status === 'fulfilled' ? getActiveGatewayName(pgRes.value.ResultData) : null;
        if (gatewayName) {
          setPgActive(true);
          setPgName(gatewayName);
        }
      } catch {
        // Non-fatal — screen still works with manual entry only
      } finally {
        setLoadingContext(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Java (getProfileDetails): choosing UPI loads the owner's QR code image.
  useEffect(() => {
    if (!isProofPaymentType(paymentMode, paymentType)) return;
    let active = true;
    void (async () => {
      try {
        const uid = Number(await AsyncStorage.getItem('uid')) || 0;
        const res = await getProfileDetails({ UserId: uid });
        const owner = res?.ResultData?.ownerAccountDetailsDto;
        if (active) {
          setUpiQrUri(owner?.QRCodeImage || '');
          setUpiQrFailed(false);
          setPaymentLink(owner?.PaymentLink || '');
        }
      } catch {
        if (active) {
          setUpiQrUri('');
          setPaymentLink('');
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [paymentMode, paymentType]);

  // Java: getTotal() -- sum(item.UsedItemQty * item.SalesPrice).
  const itemsTotal = useMemo(
    () => addedItems.reduce((sum, item) => sum + (item.UsedItemQty ?? 0) * (item.SalesPrice ?? 0), 0),
    [addedItems],
  );

  const servicesTotal = useMemo(
    () => adjustments.reduce((sum, row) => sum + (Number(row.amount) || 0), 0),
    [adjustments],
  );

  // Java: mTextViewAmount -- (items) + Task Amount + (services), shown as a
  // reference total and used as the "can't exceed this" ceiling on submit.
  const grossTotal = (taskAmount ?? 0) + itemsTotal + servicesTotal;
  const discountAmount = Math.max(Number(discount) || 0, 0);
  // The total shown (and the ceiling for the received amount) is the amount after the discount.
  // Java works from a %.3f string, so round to 3 decimals to avoid float noise (0.1 + 0.2) in the checks.
  const round3 = (n: number) => Math.round(n * 1000) / 1000;
  const grandTotal = round3(Math.max(grossTotal - discountAmount, 0));

  // ── Adjustment rows (Task_Excess_Amount_Dtls), capped at 5 ──
  const addAdjustmentRow = () => {
    if (adjustments.length >= 5) {
      showFailureMsg(t('rn_you_can_add_up_to_5_adjustment_entries'));
      return;
    }
    // Java: a new service row is only added once the previous one has been filled in.
    const last = adjustments[adjustments.length - 1];
    if (last && !last.description.trim() && !last.amount.trim()) {
      showFailureMsg(t('rn_please_enter_amount_and_description'));
      return;
    }
    setAdjustments(prev => [...prev, { description: '', amount: '' }]);
  };

  const updateAdjustmentRow = (index: number, field: keyof AdjustmentRow, value: string) => {
    setAdjustments(prev => {
      const next = [...prev];
      next[index] = { ...next[index], [field]: value };
      return next;
    });
  };

  const removeAdjustmentRow = (index: number) => {
    setAdjustments(prev => prev.filter((_, i) => i !== index));
  };

  // Java onClick checks on the received amount; shows the failure itself and returns false when one trips.
  const passesAmountChecks = (): boolean => {
    // nothing typed -> "Please enter the Amount Received!!".
    if (!earnedAmount.trim() || Number.isNaN(Number(earnedAmount))) {
      showFailureMsg(t('rn_please_enter_the_amount_received'));
      return false;
    }
    // Java: the received amount may not exceed the Total Task Amount shown (which already holds
    // the services and the discount); the field is cleared.
    if (round3(Number(earnedAmount)) > grandTotal) {
      showFailureMsg(t('rn_received_amount_can_not_be_greater_than_to'));
      setEarnedAmount('');
      return false;
    }
    return true;
  };

  const getPaymentModeError = (): string | null => {
    if (!paymentMode) return t('rn_select_payment_mode');
    if (paymentMode === MODE_OFFLINE && !paymentType) return t('rn_select_payment_type');
    const incomplete = adjustments.some(row => row.amount.trim() && !row.description.trim());
    return incomplete ? t('rn_please_enter_description') : null;
  };

  // ── Submit ──
  const handleSubmit = async (markPendingParam = false) => {
    if (!markPendingParam && !passesAmountChecks()) return;

    const markPending = markPendingParam || Number(earnedAmount) === 0;

    if (!markPending) {
      const modeError = getPaymentModeError();
      if (modeError) {
        showFailureMsg(modeError);
        return;
      }
    }

    try {
      setSubmitting(true);
      const uid = await AsyncStorage.getItem('uid');
      if (!uid) {
        showFailureMsg(t('rn_user_session_not_found_please_log_in_again'));
        return;
      }
      const userId = Number(uid);
      const now = new Date().toISOString();

      const excessDtls = buildExcessRows(routeTask, userId, now, taskAmount, adjustments);

      const paymentBody = buildPaymentBody({
        task: routeTask,
        userId,
        markPending,
        earnedAmount,
        paymentMode,
        paymentType,
        grandTotal,
        discount,
        discountAmount,
        excessDtls,
        proofPhoto: showProofPicker ? proofPhoto : null,
      });

      if (paymentMode === MODE_ONLINE && !markPending) {
        navigation.navigate('OnlinePaymentDetails', getOnlinePaymentParams(routeTask, paymentBody, grandTotal, employeeName));
        return;
      }

      // Java: an Offline-mode payment on a Poor link is stored on the device (RateModeTsk /
      // Excess amount tables) and posted after the closure from the Sync screen.
      if (!markPending && paymentMode === MODE_OFFLINE && !isPostable(await getNetworkQuality())) {
        await savePaymentOffline(routeTask, userId, paymentBody);
        showSuccessMsg(t('rn_payment_saved_offline_sync_it_from_the_tas'));
        resetToTabsThen(navigation, { name: 'DocumentUpload', params: { task: routeTask } });
        return;
      }

      const res = await updateTaskWithEarnedAmount(paymentBody);

      if (res.Code !== '200') {
        showFailureMsg(res.Message || 'Could not update payment.');
        return;
      }

      showSuccessMsg(t('rn_payment_recorded_and_the_task_has_been_clo'));
      // Java: after payment the Tasks tab is shown with the Document Upload sheet on top.
      resetToTabsThen(navigation, { name: 'DocumentUpload', params: { task: routeTask } });
    } catch (err: any) {
      showFailureMsg(apiErrorMessage(err, 'Something went wrong.'));
    } finally {
      setSubmitting(false);
    }
  };

  const checkPgActivation = async (): Promise<boolean> => {
    // DEV ONLY: lets the payment screens be tested before the account is activated on the backend.
    // devPgKeys.ts must hold test keys (rzp_test_...) for this to take effect.
    if (__DEV__ && DEV_PG_KEYS) {
      setPgActive(true);
      setPgName('Online Payment Gateway (dev)');
      return true;
    }
    try {
      const uid = await AsyncStorage.getItem('uid');
      const res = await getPgActivationStatus({ UserId: Number(uid) || 0 });
      const pg = res?.ResultData;
      const active = !!pg && !!pg.APIKey && !!pg.SecretKey; // same test as Java
      setPgActive(active);
      if (active) setPgName(pg?.PaymentGatewayName || 'Online Payment Gateway');
      if (__DEV__ && !active) console.warn('PG not active, response:', JSON.stringify(res));
      return active;
    } catch (err) {
      if (__DEV__) console.warn('PG activation check failed', err);
      setPgActive(false);
      return false;
    }
  };

  const selectMode = async (mode: string) => {
    setPickerOpen(null);

    if (mode === 'Select Payment Mode') {
      setPaymentMode('');
      setPaymentType('');
      return;
    }

    if (mode === MODE_OFFLINE) {
      setPaymentMode(MODE_OFFLINE);
      setPaymentType('');
      setProofBoxOpen(false);
      return;
    }

    // Online: check the account on every selection, as Java getPG_ActivationStatus() does
    const active = await checkPgActivation();
    if (!active) {
      showFailureMsg(t('rn_online_payment_mode_is_not_activated_for_y'));
      setPaymentMode('');
      setPaymentType('');
      return;
    }
    setPaymentMode(MODE_ONLINE);
    setPaymentType('');
    setProofBoxOpen(false);
  };

  if (loadingContext) {
    return (
      <View style={styles.loadingRoot}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* ── Task details ── */}
        <View style={[styles.card, styles.taskCard]}>
          <Text style={styles.taskName}>{routeTask.Name}</Text>
          <Text style={[styles.sectionTitle, { marginTop: vs(14) }]}>{t('task_details')}</Text>

          <View style={styles.itemLine}>
            <Text style={styles.taskname}>{routeTask.Name}</Text>
            <Text style={styles.taskAmount}>{taskCurrency} {formatAmount(taskAmount ?? 0)}</Text>
          </View>

          {withKeys(addedItems).map(({ item, key: idxKey }) => (
            <View key={idxKey} style={styles.itemRow}>
              <Text style={styles.itemName}>{item.ItemName}</Text>
              <Text style={styles.itemQty}>{item.UsedItemQty ?? 0}</Text>
              <Text style={styles.itemPrice}>
                {taskCurrency} {formatAmount((item.UsedItemQty ?? 0) * (item.SalesPrice ?? 0))}
              </Text>
            </View>
          ))}
        </View>

        {/* ── Services (Java: "+ Add Services", up to 5 description/amount rows) ── */}
        <View style={[styles.card, styles.tintedCard]}>
          <Text style={styles.sectionTitle}>{t('title_add_services')}</Text>

          {withPositionKeys(adjustments).map(({ item: row, key: indexKey }, index) => (
            <View key={indexKey} style={{ marginTop: vs(6) }}>
              <View style={styles.serviceHeader}>
                <Text style={styles.serviceNo}>#{index + 1}</Text>
                <Pressable onPress={() => removeAdjustmentRow(index)} hitSlop={8}>
                  <Ionicons name="close" size={scale(24)} color={COLORS.primary} />
                </Pressable>
              </View>
              <View style={styles.adjustmentRow}>
                <TextInput
                  style={[styles.pillInput, { flex: 1.3 }]}
                  placeholder={t('description')}
                  placeholderTextColor="#9CA3AF"
                  value={row.description}
                  onChangeText={v => updateAdjustmentRow(index, 'description', v)}
                />
                <DecimalInput
                  style={[styles.pillInput, { flex: 0.7 }]}
                  label={t('amount')}
                  placeholderTextColor="#9CA3AF"
                  value={row.amount}
                  onChangeText={v => updateAdjustmentRow(index, 'amount', sanitizeDecimalInput(v))}
                />
              </View>
            </View>
          ))}

          <Pressable onPress={addAdjustmentRow} style={styles.addRowButton}>
            <Text style={styles.addRowText}>{t('rn_add_services')}</Text>
          </Pressable>
        </View>

        {/* ── Payment mode / type ── */}
        <View style={styles.selectWrap}>
          <Pressable style={styles.selectBox} onPress={() => setPickerOpen('mode')}>
            <Text style={styles.selectText}>{paymentMode || 'Select Payment Mode'}</Text>
            <Ionicons name="chevron-down" size={scale(20)} color="#1d2536" />
          </Pressable>

          {paymentMode === MODE_OFFLINE && (
            <Pressable style={styles.selectBox} onPress={() => setPickerOpen('type')}>
              <Text style={styles.selectText}>{paymentType || 'Select Payment Type'}</Text>
              <Ionicons name="chevron-down" size={scale(20)} color="#1d2536" />
            </Pressable>
          )}

          {/* Java: UPI shows the owner's QR image (profile avatar until/unless it loads);
              Online shows a QR generated from the owner's payment link. */}
          {paymentMode === MODE_OFFLINE && paymentType === 'UPI' && (
            upiQrUri && !upiQrFailed ? (
              <Image
                source={{ uri: upiQrUri }}
                style={styles.qrImage}
                resizeMode="stretch"
                onError={() => setUpiQrFailed(true)}
              />
            ) : (
              <View style={[styles.qrImage, styles.avatarWrap]}>
                <Ionicons name="person-circle-outline" size={scale(120)} color="#9CA3AF" />
              </View>
            )
          )}
          {paymentMode === MODE_OFFLINE && paymentType === 'Online' && !!paymentLink && (
            <View style={styles.qrImage}>
              <QRCode value={paymentLink} size={scale(120)} />
            </View>
          )}
        </View>

        {/* ── Payment Details ── */}
        <View style={[styles.card, styles.tintedCard, { marginTop: vs(10) }]}>
          <Text style={[styles.sectionTitle, { marginTop: vs(5) }]}>{t('payment_details')}</Text>
          <View style={styles.detailsBox}>
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>{t('rn_total_task_amount')}</Text>
              <Text style={styles.totalCurrency}>{totalCurrency}</Text>
              <Text style={styles.totalValue}>{formatAmount(grandTotal)}</Text>
            </View>

            {/* Java: Discount first (shown for every payment mode), then Amount Received. The
                hint sits inside the pill ("Discount" / "Amount"). */}
            <View style={[styles.amountReceivedRow, { marginBottom: ms(20) }]}>
              <Text style={styles.amountReceivedLabel}>{t('discount_if_any')}</Text>
              <DecimalInput
                style={styles.amountReceivedInput}
                placeholder={t('discount')}
                placeholderTextColor="#9CA3AF"
                value={discount}
                onChangeText={text => {
                  // Java: a discount above the actual amount is refused and cleared.
                  if (Number(text) > grossTotal) {
                    showToast(t('rn_discount_cannot_be_greater_than_the_actual'));
                    setDiscount('');
                    return;
                  }
                  setDiscount(text);
                }}
              />
            </View>

            <View style={styles.amountReceivedRow}>
              <Text style={styles.amountReceivedLabel}>{t('rn_amount_received_2')}</Text>
              <DecimalInput
                style={styles.amountReceivedInput}
                placeholder={t('amount')}
                placeholderTextColor="#9CA3AF"
                value={earnedAmount}
                onChangeText={value => setEarnedAmount(sanitizeDecimalInput(value))}
                onBlur={() => {
                  if (earnedAmount.trim() && !Number.isNaN(Number(earnedAmount))) {
                    setEarnedAmount(formatAmount(earnedAmount));
                  }
                }}
              />
            </View>

            {showProofPicker && (
              <View style={styles.proofWrap}>
                {(proofBoxOpen || proofPhoto) && (
                  <Pressable style={styles.proofBox} onPress={openProofPicker}>
                    {proofPhoto ? (
                      <Image source={{ uri: proofPhoto.uri }} style={styles.proofImage} resizeMode="cover" />
                    ) : (
                      <Ionicons name="camera-outline" size={sp(44)} color="#848891" />
                    )}
                  </Pressable>
                )}
                {!proofPhoto && !proofBoxOpen && (
                  <Pressable onPress={() => setProofBoxOpen(true)}>
                    <Text style={styles.addRowText}>{t('rn_add_proof_of_payment')}</Text>
                  </Pressable>
                )}
              </View>
            )}
          </View>
        </View>

        {/* ── Actions (Java: Close Task for Offline, Make Payment for Online) ── */}
        {paymentMode === MODE_OFFLINE && (
          <Pressable
            style={actionButtonStyle}
            onPress={() => handleSubmit(false)}
            disabled={submitting}
          >
            {submitting ? (
              <ActivityIndicator color={COLORS.white} />
            ) : (
              <Text style={styles.actionButtonText}>{t('close_task').toUpperCase()}</Text>
            )}
          </Pressable>
        )}
        {paymentMode === MODE_ONLINE && (
          <Pressable
            style={actionButtonStyle}
            onPress={() => handleSubmit(false)}
            disabled={submitting}
          >
            <Text style={styles.actionButtonText}>{t('make_payment')}</Text>
          </Pressable>
        )}
      </ScrollView>

      {/* Mode / type picker */}
      <Modal visible={pickerOpen !== null} transparent animationType="fade" onRequestClose={() => setPickerOpen(null)}>
        <Pressable style={styles.overlay} onPress={() => setPickerOpen(null)} />
        <View style={styles.pickerModal}>
          {(pickerOpen === 'mode' ? PAYMENT_MODES : PAYMENT_TYPES).map(option => (
            <Pressable
              key={option}
              style={styles.pickerItem}
              onPress={() => {
                if (pickerOpen === 'mode') {
                  void selectMode(option);
                } else {
                  setPaymentType(option === 'Select Payment Type' ? '' : option);
                  setProofBoxOpen(false);
                  setPickerOpen(null);
                }
              }}
            >
              <Text style={styles.pickerItemText}>{option}</Text>
            </Pressable>
          ))}
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const DARK = '#1d2536';

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.white },
  loadingRoot: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FAFAFA' },
  scrollContent: { paddingTop: vs(12), paddingBottom: vs(40) },

  card: {
    backgroundColor: COLORS.white,
    borderRadius: scale(30),
    padding: scale(12),
    marginBottom: vs(12),
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
  },
  taskCard: { paddingBottom: vs(40), paddingTop: vs(10) },
  tintedCard: { backgroundColor: '#fff0f3' },

  taskName: { fontSize: sp(16), fontWeight: '700', color: DARK, textAlign: 'center' },
  sectionTitle: { fontSize: sp(15), fontWeight: '700', color: DARK },
  taskname: { fontSize: sp(13), fontWeight: '700', color: COLORS.primary },
  taskAmount: { fontSize: sp(13), fontWeight: '700', color: COLORS.success, marginTop: vs(4) },
  itemLine: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: scale(5), marginTop: vs(10) },
  // tech_multiple_item_price_child_row: three equal columns, 13sp.
  itemRow: { flexDirection: 'row', alignItems: 'center', marginTop: vs(10), marginBottom: vs(10), paddingVertical: scale(5), paddingHorizontal: scale(11) },
  itemName: { width: '33.33%', fontSize: sp(13), color: COLORS.charcoal },
  itemQty: { width: '33.33%', fontSize: sp(13), color: COLORS.charcoal, textAlign: 'center' },
  itemPrice: { width: '33.33%', fontSize: sp(13), color: COLORS.charcoal, textAlign: 'center' },

  serviceHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingLeft: scale(15), paddingVertical: vs(4) },
  serviceNo: { fontSize: sp(15), fontWeight: '700', color: COLORS.primary },
  adjustmentRow: { flexDirection: 'row', gap: scale(10), paddingHorizontal: scale(5) },
  pillInput: {
    height: vs(44),
    borderWidth: 1,
    borderColor: '#9CA3AF',
    borderRadius: scale(34),
    paddingHorizontal: scale(14),
    fontSize: sp(16),
    color: DARK,
    backgroundColor: COLORS.white,
  },
  addRowButton: { height: vs(30), marginTop: vs(10), alignItems: 'center', justifyContent: 'center' },
  addRowText: { color: COLORS.primary, fontSize: sp(18), fontWeight: '700' },

  selectWrap: { paddingHorizontal: scale(10), marginTop: vs(10), gap: vs(8) },
  selectBox: {
    height: vs(40),
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: '#9CA3AF',
    borderRadius: scale(10),
    paddingHorizontal: scale(12),
    marginHorizontal: scale(5),
  },
  selectText: { fontSize: sp(18), color: DARK },

  detailsBox: {
    marginTop: vs(5),
    paddingVertical: scale(20),
    paddingHorizontal: scale(16),
  },
  totalRow: { flexDirection: 'row', alignItems: 'center' },
  totalLabel: { flex: 1, fontSize: sp(13.5), color: '#6B7280' },
  totalCurrency: { fontSize: sp(13.5), color: '#6B7280', marginRight: scale(18) },
  totalValue: { fontSize: sp(18), fontWeight: '700', color: COLORS.success },
  amountReceivedRow: { flexDirection: 'row', alignItems: 'center', marginTop: vs(14) },
  amountReceivedLabel: { width: '60%', fontSize: sp(13.5), fontWeight: '700', color: COLORS.primary },
  amountReceivedInput: {
    flex: 1,
    marginLeft: ms(5),
    height: ms(40),
    borderWidth: 1,
    borderColor: '#9CA3AF',
    borderRadius: scale(34),
    paddingHorizontal: scale(14),
    fontSize: sp(16),
    color: DARK,
    backgroundColor: 'transparent',
  },
  proofWrap: { marginTop: vs(14), alignItems: 'center' },
  proofBox: {
    height: vs(100),
    width: scale(160),
    borderWidth: 1,
    borderColor: '#9CA3AF',
    borderRadius: scale(14),
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  proofImage: { width: '100%', height: '100%' },
  avatarWrap: { alignItems: 'center', justifyContent: 'center' },
  qrImage: { width: scale(170), height: scale(170), alignSelf: 'center', padding: scale(25) },

  actionButton: {
    backgroundColor: COLORS.primary,
    borderRadius: scale(34),
    paddingVertical: vs(14),
    alignItems: 'center',
    marginHorizontal: scale(40),
    marginTop: vs(30),
  },
  actionButtonText: { color: COLORS.white, fontSize: sp(18), fontWeight: '500' },
  submitButtonDisabled: { opacity: 0.6 },

  overlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.4)' },
  pickerModal: {
    position: 'absolute',
    top: '30%',
    alignSelf: 'center',
    width: '88%',
    maxWidth: ms(420),
    backgroundColor: COLORS.white,
    borderRadius: scale(8),
    paddingVertical: scale(6),
  },
  pickerItem: { paddingVertical: vs(14), paddingHorizontal: scale(16) },
  pickerItemText: { fontSize: sp(17), color: DARK },
});