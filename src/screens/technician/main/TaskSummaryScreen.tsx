// src/screens/technician/main/TaskSummaryScreen.tsx
import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Image,
  ActivityIndicator,
  ScrollView,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { COLORS } from '../../../theme/theme';
import { scale, vs, sp } from '../../../utils/responsive';
import { addTaskClosure, getBeforeAfterOnHoldTaskImages, updateReissuedItems } from '../../../api/task/taskService';
import { getAllChkpointInputformData } from '../../../api/fsrManagement/fsrManagementService';
import type { AllChkPointInputFormDTOResultData } from '../../../api/fsrManagement/fsrManagement.types';
import { getCurrentCountryCode, getCurrentCurrencySymbol, getCurrentUserProfile } from '../../../state/session';
import { getIsHNGClient } from '../../../api/users/usersService';
import type { TasksListResultData as Task, TaskClosureResultData as TaskClosurePayload, UpdateReIssuedItemsMultipleItemAssigned } from '../../../api/task/task.types';
import { resetToTabsThen } from '../../../navigation/taskFlowNavigation';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { showFailureMsg, showSuccessMsg } from '../../../utils/toast';
import { getNetworkQuality, isPostable } from '../../../offline/networkQuality';
import { savePendingTask, getPendingTask } from '../../../offline/offlineStore';
import { cachedFetch } from '../../../offline/offlineCache';
import { syncPendingTask } from '../../../offline/offlineSync';
import {useTranslation} from 'react-i18next';
import { tr } from '../../../i18n/tr';
import { withKeys } from '../../../utils/listKeys';
import {formatPhoneDisplay as formatPhoneCodeBar, phoneWithCountryDigits} from '../../../utils/phone';
interface SignaturePath {
  points: { x: number; y: number }[];
}

interface SummaryItem {
  name?: string;
  assignedQty: number;
  usedQty: number;
  price: number;
}

interface SummaryPreview {
  items?: SummaryItem[];
  workModeType: string;
  customerName: string;
  customerNumber: string;
  rating: number;
  ratingRemark: string;
  fieldPhotoUris: string[];
  customerPhotoUri?: string;
  techPhotoUri?: string;
  customerSignPaths: SignaturePath[];
  techSignPaths: SignaturePath[];
}

const buildPathD = (points: { x: number; y: number }[]) => {
  if (points.length < 2) return '';
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length; i++) d += ` L ${points[i].x} ${points[i].y}`;
  return d;
};

function SignaturePreview({ paths }: { paths: SignaturePath[] }) {
  const { t } = useTranslation();
  if (!paths.length) {
    return (
      <View style={styles.signatureEmpty}>
        <Text style={styles.signatureEmptyText}>{t('rn_no_signature')}</Text>
      </View>
    );
  }
  return (
    <View style={styles.signatureBox}>
      <Svg width="100%" height="100%" viewBox="0 0 400 200">
        {withKeys(paths).map(({ item: p, key: iKey }) => (
          <Path
            key={iKey}
            d={buildPathD(p.points)}
            stroke="#1C1C1E"
            strokeWidth={2.2}
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}
      </Svg>
    </View>
  );
}

function StarsReadOnly({ value }: { value: number }) {
  // Same star logic as StarRating on the Task Closure screen: full, half (0.5 steps) or empty.
  const getStarIcon = (star: number): string => {
    if (value >= star) return 'star';
    if (value >= star - 0.5) return 'star-half';
    return 'star-outline';
  };
  return (
    <View style={{ flexDirection: 'row', gap: scale(2) }}>
      {[1, 2, 3, 4, 5].map(star => (
        <Ionicons
          key={star}
          name={getStarIcon(star)}
          size={sp(18)}
          color={value >= star - 0.5 ? COLORS.primary : '#C0C0C0'}
        />
      ))}
    </View>
  );
}

type ClosurePayload = TaskClosurePayload;
type ReissueItems = UpdateReIssuedItemsMultipleItemAssigned[];

const apiErrorMessage = (err: any, fallback: string): string =>
  err?.response?.data?.Message || err?.message || fallback;

// Work stored earlier for this task must reach the server BEFORE the closure. Otherwise the Sync
// screen replays "Ongoing" after the task is already Completed and flips it back.
const flushEarlierWork = async (taskId: number): Promise<{ online: boolean; closurePosted: boolean }> => {
  const pending = await getPendingTask(taskId);
  if (!pending) return { online: true, closurePosted: false };

  const flushed = await syncPendingTask(taskId);
  // Could not send the earlier work: keep the order by storing the closure behind it.
  if (!flushed.ok) return { online: false, closurePosted: false };
  // A closure stored earlier was just sent by the flush; do not post it again.
  return { online: true, closurePosted: !!pending.closure };
};

// Java (SummaryDetailsFragment.updateReissuedItems): items added during the closure are first
// registered on the task via Task/UpdateReIssuedItems. The server answers with the ItemIssuedId of
// each, which replaces the one in the closure payload (matched by ItemId); closing with the
// picker's stock-record id fails with "id does not exist". False once a failure has been shown.
const registerReissuedItems = async (
  task: Task,
  uid: number,
  payload: ClosurePayload,
  addMoreItems: ReissueItems,
): Promise<boolean> => {
  try {
    const reissueRes = await updateReissuedItems({
      TaskId: task.Id as number,
      FieldWorkerUserId: uid,
      CreatedBy: uid,
      MultipleItemAssigned: addMoreItems,
    });
    if (reissueRes.Code !== '200') {
      showFailureMsg(reissueRes.Message || 'Unable to update items');
      return false;
    }
    const issued = reissueRes.ResultData?.MultipleItemAssigned ?? [];
    (payload.UsedItemDetailsDto ?? []).forEach(used => {
      const match = issued.find(i => i.ItemId === used.ItemId);
      if (match?.ItemIssuedId) used.ItemIssuedId = match.ItemIssuedId;
    });
    return true;
  } catch (err: any) {
    showFailureMsg(apiErrorMessage(err, 'Unable to update items'));
    return false;
  }
};

// Android: updateTask() -> updateTaskClosure API. False once a failure has been shown.
const postClosureDetails = async (payload: ClosurePayload): Promise<boolean> => {
  try {
    const closureRes = await addTaskClosure(payload);
    if (closureRes.Code !== '200') {
      showFailureMsg(closureRes.Message || 'Unknown error');
      return false;
    }
    return true;
  } catch (err: any) {
    showFailureMsg(apiErrorMessage(err, 'Closure Error'));
    return false;
  }
};

// Java (getHNGVerification): a failed lookup means "not HNG", same as Java.
const isHngClientUser = async (uid: string): Promise<boolean> => {
  try {
    const { data: hng } = await cachedFetch(`hng:${uid}`, () => getIsHNGClient({ UserId: Number(uid) }));
    return hng?.Code === '200';
  } catch {
    return false;
  }
};

// Java (SummaryDetailsFragment.button_submit_closure): on a Poor link the whole closure is stored on
// the device and posted later from the Sync screen; the flow then carries on as after an online
// closure. ok is false once a failure has been shown.
const storeOrPostClosure = async (
  task: Task,
  uid: string,
  payload: ClosurePayload,
  addMoreItems: ReissueItems,
): Promise<{ ok: boolean; online: boolean }> => {
  let online = isPostable(await getNetworkQuality());
  let closurePosted = false;
  if (online) ({ online, closurePosted } = await flushEarlierWork(task.Id as number));

  if (!online) {
    await savePendingTask(
      { taskId: task.Id as number, newTaskId: task.NewTaskId ?? String(task.Id), userId: Number(uid) },
      { closure: payload },
    );
    return { ok: true, online };
  }
  if (closurePosted) return { ok: true, online };

  if (addMoreItems.length > 0 && !(await registerReissuedItems(task, Number(uid), payload, addMoreItems))) {
    return { ok: false, online };
  }
  return { ok: await postClosureDetails(payload), online };
};

export default function TaskSummaryScreen({ navigation, route }: any) {
  const {t} = useTranslation();
  const { task, elapsedSeconds = 0, payload, preview, returnTo, addMoreItems = [] } = route.params as {
    returnTo?: { name: string; params?: any };
    task: Task;
    elapsedSeconds?: number;
    payload: TaskClosurePayload;
    preview: SummaryPreview;
    /** Items picked during closure that are not on the task yet (Java ADD_MORE_USED_ITEM). */
    addMoreItems?: UpdateReIssuedItemsMultipleItemAssigned[];
  };

  const [submitting, setSubmitting] = useState(false);
  const [beforePhotoUris, setBeforePhotoUris] = useState<string[]>([]);
  const [checkpointForm, setCheckpointForm] = useState<AllChkPointInputFormDTOResultData | null>(null);

  // Java (SummaryDetailsFragment.inIt): loads the saved checkpoint / input form
  // (FSRManagement/GetSavedSelectedCheckpoint) and the before-task photos
  // (TaskList/GetBeforeAfterAndHoldTaskFiles, before flag) to show on the summary.
  useEffect(() => {
    let active = true;
    void (async () => {
      const uid = Number(await AsyncStorage.getItem('uid'));
      // Warm the HNG flag so the post-closure routing works offline too.
      cachedFetch(`hng:${uid}`, () => getIsHNGClient({ UserId: uid })).catch(() => {});
      try {
        const res = await getAllChkpointInputformData({ UserId: uid, TaskId: task.Id });
        if (active && res?.Code === '200') setCheckpointForm(res.ResultData ?? null);
      } catch {
        // optional section
      }
      try {
        const res = await getBeforeAfterOnHoldTaskImages({
          userId: uid,
          taskId: task.Id,
          beforeImages: true,
          afterImages: false,
          onHoldImages: false,
        });
        const files = res?.ResultData?.FileLists ?? [];
        if (active) setBeforePhotoUris(files.map(f => f.FilePath || '').filter(Boolean));
      } catch {
        // optional section
      }
      // Started offline: the before photos are still on the device.
      try {
        const before = (await getPendingTask(task.Id as number))?.beforePhotos;
        const stored = [before?.DeviceInfoImagePath, before?.DeviceInfoImagePath1, before?.DeviceInfoImagePath2]
          .filter((b): b is string => !!b)
          .map(b => `data:image/jpeg;base64,${b}`);
        if (active && stored.length > 0) {
          setBeforePhotoUris(prev => (prev.length > 0 ? prev : stored));
        }
      } catch {
        // optional section
      }
    })();
    return () => {
      active = false;
    };
  }, [task.Id]);

  const countryCode = getCurrentCountryCode();
  const currencySymbol = getCurrentCurrencySymbol() || '₹';
  const techName = getCurrentUserProfile().userFirstName;
  const inputForm = checkpointForm?.lstInputText?.[0];
  const fsrForm = checkpointForm?.lstFSRManagement?.[0];
  const notes = payload.TechnicalNotedto ?? [];
  const devices = payload.DeviceInfoList ?? [];
  const items = preview.items ?? [];

  const handleSubmit = async () => {
    try {
      setSubmitting(true);
      const freshUid = await AsyncStorage.getItem('uid');
      if (!freshUid) {
        showFailureMsg(t('rn_user_session_not_found_please_log_in_again'));
        return;
      }

      // Java (SummaryDetailsFragment.button_submit_closure): on a Poor link the whole closure
      // (tech notes, devices, after photos, items, ...) is stored on the device and posted later
      // from the Sync screen; the flow then carries on exactly as after an online closure.
      const result = await storeOrPostClosure(task, freshUid, payload, addMoreItems);
      if (!result.ok) return;
      const { online } = result;

      // Java: Rate (2) and Not Applicable (3) tasks collect payment after closure.
      const isRateMode =
        task.TaskState === 2 &&
        ((task.PaymentMode ?? '').toLowerCase() === 'rate' && task.PaymentModeId === 2 ||
          (task.PaymentMode ?? '').toLowerCase() === 'not applicable' && task.PaymentModeId === 3);

      // Java: users under an HNG client always go to the payment screen after closure, whatever
      // the task's payment mode.
      const isHngClient = await isHngClientUser(freshUid);

      if (!online) showSuccessMsg(t('rn_task_saved_offline_sync_it_from_the_task_t'));

      if (isHngClient || isRateMode) {
        // The closure is already saved: back from Payment must not return to Summary,
        // where Submit would post the closure a second time.
        resetToTabsThen(navigation, { name: 'PaymentReceived', params: { task, elapsedSeconds } });
        return;
      }

      // Java: after a non-Rate, non-HNG closure the technician is offered the document
      // upload screen (skippable) before returning to the dashboard.
      if (online) showSuccessMsg(t('rn_the_task_has_been_closed_successfully'));
      resetToTabsThen(navigation, { name: 'DocumentUpload', params: { task } });
    } catch (err: any) {
      showFailureMsg(err?.message || 'Failed to close task');
    } finally {
      setSubmitting(false);
    }
  };

  const deviceUri = (v?: string) => {
    if (!v) {
      return '';
    }
    return /^(https?:|data:|file:)/.test(v) ? v : `data:image/jpeg;base64,${v}`;
  };

  return (
    <View style={styles.root}>
      <View style={styles.card}>
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>

          <Text style={styles.heading}>{t('field_photo')}</Text>
          <Text style={styles.subLabel}>{t('before')}</Text>
          <View style={styles.photoRow}>
            {beforePhotoUris.length > 0 ? (
              withKeys(beforePhotoUris).map(({ item: uri, key: iKey }) => (
                <Image key={iKey} source={{ uri }} style={styles.photoThumb} />
              ))
            ) : (
              <View style={[styles.photoThumb, styles.photoEmpty]} />
            )}
          </View>
          <Text style={styles.subLabel}>{t('after')}</Text>
          <View style={styles.photoRow}>
            {preview.fieldPhotoUris.length > 0 ? (
              withKeys(preview.fieldPhotoUris).map(({ item: uri, key: iKey }) => (
                <Image key={iKey} source={{ uri }} style={styles.photoThumb} />
              ))
            ) : (
              <View style={[styles.photoThumb, styles.photoEmpty]} />
            )}
          </View>

          <Text style={styles.workModeRow}>
            {t('work_mode')}  <Text style={styles.workModeValue}>{preview.workModeType}</Text>
          </Text>

          {items.length > 0 && (
            <>
              <Text style={styles.heading}>{t('rn_items')}</Text>
              <View style={styles.itemRow}>
                <Text style={[styles.tableHead, { flex: 2 }]}>{t('item')}</Text>
                <Text style={[styles.tableHead, styles.tableNum]}>{t('assigned')}</Text>
                <Text style={[styles.tableHead, styles.tableNum]}>{t('rn_used_2')}</Text>
                <Text style={[styles.tableHead, styles.tableNum]}>{t('price')}</Text>
              </View>
              {withKeys(items).map(({ item: it, key: iKey }) => (
                <View key={iKey} style={styles.itemRow}>
                  <Text style={[styles.greyText, { flex: 2 }]}>{it.name || '—'}</Text>
                  <Text style={[styles.greyText, styles.tableNum]}>{it.assignedQty}</Text>
                  <Text style={[styles.greyText, styles.tableNum]}>{it.usedQty}</Text>
                  <Text style={[styles.greyText, styles.tableNum]}>
                    {currencySymbol} {it.price.toFixed(3)}
                  </Text>
                </View>
              ))}
            </>
          )}

          {notes.length > 0 && (
            <>
              <Text style={styles.heading}>{t('technical_note')}</Text>
              {withKeys(notes).map(({ item: n, key: iKey }, i) => (
                <Text key={iKey} style={styles.noteText}>
                  {i + 1}. {n.TechnicalNote1}
                </Text>
              ))}
            </>
          )}

          {devices.length > 0 && (
            <>
              <Text style={styles.heading}>{t('device_list')}</Text>
              {withKeys(devices).map(({ item: d, key: iKey }) => (
                <View key={iKey} style={styles.deviceBlock}>
                  <Text style={styles.greyText}>{t('device') + ':'} {d.DeviceName}</Text>
                  <Text style={styles.greyText}>{t('company_model') + ':'} {d.ModelNumber}</Text>
                  {!!d.DeviceReading && (
                    <Text style={styles.greyText}>{t('device_reading') + ':'} {Number(d.DeviceReading).toFixed(1)}</Text>
                  )}
                  <View style={styles.deviceImgRow}>
                    {withKeys([d.DevicePhoto1, d.DevicePhoto2, d.DevicePhoto3].filter(Boolean)).map(({ item: img, key: jKey }) => (
                      <Image key={jKey} source={{ uri: deviceUri(img) }} style={styles.deviceThumb} />
                    ))}
                  </View>
                </View>
              ))}
            </>
          )}

          {!!inputForm?.lstInputTextCategoryDtos?.length && (
            <>
              <Text style={styles.heading}>{inputForm.Name || 'Input Form'}</Text>
              {withKeys(inputForm.lstInputTextCategoryDtos).map(({ item: c, key: iKey }) => (
                <View key={iKey} style={styles.deviceBlock}>
                  <Text style={styles.greyText}>{c.Name}</Text>
                  <Text style={styles.greyText}>{c.Description}</Text>
                </View>
              ))}
            </>
          )}

          {!!fsrForm?.lstFSRCategories?.length && (
            <>
              <Text style={styles.heading}>{fsrForm.FSRName || 'Checkpoints'}</Text>
              {withKeys(fsrForm.lstFSRCategories).map(({ item: cat, key: iKey }) => (
                <View key={iKey} style={styles.deviceBlock}>
                  <Text style={styles.categoryTitle}>{cat.CategoryName}</Text>
                  {withKeys((cat.lstCheckpointDTo ?? [])
                    .filter(c => c.FSRCategoryId === cat.CategoryId))
                    .map(({ item: c, key: jKey }) => (
                      <Text key={jKey} style={styles.greyText}>
                        {c.CheckpointName}
                        {c.SelectedCheckpointStatus?.CheckpointStatusName
                          ? `: ${c.SelectedCheckpointStatus.CheckpointStatusName}`
                          : ''}
                      </Text>
                    ))}
                </View>
              ))}
            </>
          )}

          <View style={styles.signRow}>
            <View style={styles.signCol}>
              <Text style={styles.signTitle}>{t('rn_cust_sign')}</Text>
              <SignaturePreview paths={preview.customerSignPaths} />
              <Text style={styles.greyText}>
                {t('name_title')}   <Text style={styles.darkText}>{preview.customerName || 'NA'}</Text>
              </Text>
              <Text style={styles.greyText}>
                {t('mobile_no_title')}  <Text style={styles.mobileText}>
                  {preview.customerNumber ? formatPhoneCodeBar(preview.customerNumber, countryCode) : tr('NA')}
                </Text>
              </Text>
              <View style={styles.ratingRow}>
                <StarsReadOnly value={preview.rating} />
                <Text style={styles.ratingText}>{preview.rating.toFixed(1)}</Text>
              </View>
              {!!preview.ratingRemark && <Text style={styles.greyText}>{preview.ratingRemark}</Text>}
            </View>
            <View style={styles.signCol}>
              <Text style={styles.signTitle}>{t('rn_tech_sign')}</Text>
              <SignaturePreview paths={preview.techSignPaths} />
                <Text style={styles.greyText}>
                  {t('name_title')}   <Text style={styles.darkText}>{techName}</Text>
                </Text>
            </View>
          </View>

          {returnTo && (
            <Pressable
              style={[styles.editBtn, submitting && { opacity: 0.6 }]}
              onPress={() => navigation.navigate(returnTo.name, returnTo.params)}
              disabled={submitting}
            >
              <Text style={styles.editBtnText}>{t('rn_edit_details')}</Text>
            </Pressable>
          )}

          <Pressable
            style={[styles.submitBtn,submitting && { opacity: 0.6 }]}
            onPress={handleSubmit}
            disabled={submitting}
          >
            {submitting ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.submitBtnText}>{t('submit').toUpperCase()}</Text>
            )}
          </Pressable>
        </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.primary },
  card: {
    flex: 1,
    marginTop: vs(6),
    backgroundColor: '#fff',
    borderTopLeftRadius: scale(28),
    borderTopRightRadius: scale(28),
    overflow: 'hidden',
  },
  scrollContent: { padding: scale(20), paddingBottom: vs(40) },

  heading: { fontSize: sp(18), fontWeight: '700', color: '#1F2937', marginTop: vs(18), marginBottom: vs(6) },
  subLabel: { fontSize: sp(17), color: '#1F2937', marginTop: vs(10), marginBottom: vs(8) },
  workModeRow: { fontSize: sp(18), color: '#1F2937', marginTop: vs(26) },
  workModeValue: { color: COLORS.primary },

  photoRow: { flexDirection: 'row', flexWrap: 'wrap', gap: scale(10) },
  photoThumb: {
    width: scale(110),
    height: scale(110),
    borderRadius: scale(22),
    borderWidth: 1.5,
    borderColor: '#9CA3AF',
    backgroundColor: '#F3F4F6',
  },
  photoEmpty: { backgroundColor: '#fff' },

  greyText: { fontSize: sp(12), color: '#6B7280', lineHeight: sp(22) },
  darkText: { color: '#4B5563' },
  noteText: { fontSize: sp(16), color: '#4B5563', marginLeft: scale(16), marginBottom: vs(4) },
  categoryTitle: { fontSize: sp(15), fontWeight: '700', color: '#374151' },

  tableHead: { fontSize: sp(13), color: '#374151', fontWeight: '600' },
  tableNum: { flex: 1, textAlign: 'right' },
  itemRow: { flexDirection: 'row', marginBottom: vs(4) },

  deviceBlock: { marginLeft: scale(10), marginBottom: vs(10) },
  deviceImgRow: { flexDirection: 'row', flexWrap: 'wrap', gap: scale(10), marginTop: vs(10) },
  deviceThumb: { width: scale(110), height: scale(110), borderRadius: scale(20), backgroundColor: '#F3F4F6' },

  signRow: { flexDirection: 'row', gap: scale(10), marginTop: vs(26) },
  signCol: { flex: 1 },
  signTitle: { fontSize: sp(18), fontWeight: '700', color: '#1F2937', marginBottom: vs(8) },
  mobileText: { color: COLORS.primary, textDecorationLine: 'underline', fontSize: sp(12) },
  ratingRow: { flexDirection: 'row', alignItems: 'center', gap: scale(10), marginTop: vs(4) },
  ratingText: { fontSize: sp(13), color: COLORS.primary, fontWeight: '500' },

  signatureBox: { height: vs(100), backgroundColor: '#fff', overflow: 'hidden', marginBottom: vs(10) },
  signatureEmpty: { height: vs(60), alignItems: 'center', justifyContent: 'center' },
  signatureEmptyText: { color: '#9CA3AF', fontSize: sp(12) },

  editBtn: {
    height: vs(50),
    borderRadius: scale(26),
    borderWidth: 1.5,
    borderColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: vs(24),
  },
  editBtnText: { color: COLORS.primary, fontSize: sp(18), fontWeight: '500' },
  submitBtn: {
    height: vs(50),
    borderRadius: scale(26),
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: vs(12),
  },
  submitBtnText: { color: '#fff', fontSize: sp(18), fontWeight: '500' },
});