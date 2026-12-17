//src/screens/technician/main/TaskExecutionScreen.tsx
import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Pressable, TextInput, Image, ActivityIndicator, ScrollView, KeyboardAvoidingView, Platform } from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { COLORS } from '../../../theme/theme';
import { scale, vs, sp, wps, ms } from '../../../utils/responsive';
import { getCurrentUserProfile } from '../../../state/session';
import { placeTeleCmiCall } from '../../../utils/teleCmiCall';
import BottomSheetDialog, { FieldErrorDot, FieldErrorTip } from '../../../components/BottomSheetDialog';
import { UploadPhotoIcon } from '../../../components/DialogIcons';
import { isNetworkAvailable } from '../../../offline/networkQuality';
import { savePendingTask, getPendingTask } from '../../../offline/offlineStore';
import { cachedFetch, fsrCacheKey, refreshCustomFieldsCache } from '../../../offline/offlineCache';
import { getAllchkpointCategory } from '../../../api/fsrManagement/fsrManagementService';
import {
  getTaskById,
  addPhotoBeforeTask,
  updateTaskStatus,
  postOnHoldTASKDetails,
  getBeforeAfterOnHoldTaskImages,
} from '../../../api/task/taskService';
import type {
  TasksListResultData,
  TasksListMultipleItemAssigned,
  GetBeforeAfterOnHoldTaskImgDTOFileLists,
} from '../../../api/task/task.types';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { usePhotoSource } from '../../../hooks/usePhotoSource';
import Video, { VideoRef } from 'react-native-video';
import { TASK_STATUS_ID } from '../../../constants/taskStatus';
import { buildImagesPayload } from '../../../utils/imagePayload';
import { nowAsJavaTime } from '../../../utils/taskStatus.utils';
import { resetToTabsThen } from '../../../navigation/taskFlowNavigation';
import { showFailureMsg, showSuccessMsg, showToast } from '../../../utils/toast';

import {useTranslation} from 'react-i18next';
import ImageSourceDialog from '../../../components/ImageSourceDialog';
import { tr } from '../../../i18n/tr';
import { withKeys } from '../../../utils/listKeys';
type Task = TasksListResultData;
type AssignedItem = TasksListMultipleItemAssigned;

// Three photo boxes visible at a time, horizontally scrollable to reveal the rest.
const VISIBLE_PHOTO_BOXES = 3;
const PHOTO_ROW_GAP = scale(16);
const PHOTO_BOX_SIZE =
  Math.min(
    (wps(100) - scale(20) * 2 - PHOTO_ROW_GAP * (VISIBLE_PHOTO_BOXES - 1)) /
      VISIBLE_PHOTO_BOXES,
    scale(130),
  );

type ImageList = GetBeforeAfterOnHoldTaskImgDTOFileLists[];

const fetchTaskImageList = async (
  uid: string,
  taskId: Task['Id'],
  kind: 'beforeImages' | 'afterImages' | 'onHoldImages',
): Promise<ImageList> => {
  const res = await getBeforeAfterOnHoldTaskImages({
    userId: Number(uid),
    taskId,
    beforeImages: kind === 'beforeImages',
    afterImages: kind === 'afterImages',
    onHoldImages: kind === 'onHoldImages',
  });
  return res?.ResultData?.FileLists || [];
};

// Before / after / on-hold photos of a task, fetched in sequence.
const fetchAllTaskImages = async (uid: string, taskId: Task['Id']) => {
  const before = await fetchTaskImageList(uid, taskId, 'beforeImages');
  const after = await fetchTaskImageList(uid, taskId, 'afterImages');
  const hold = await fetchTaskImageList(uid, taskId, 'onHoldImages');
  return { before, after, hold };
};

// Before photos + note stored on the device (task started offline); null when there are none.
const readOfflineBeforeInfo = async (taskId: number) => {
  const before = (await getPendingTask(taskId))?.beforePhotos;
  if (!before) return null;
  const toUri = (b64?: string) => (b64 ? { uri: `data:image/jpeg;base64,${b64}`, base64: b64 } : null);
  const photos = [before.DeviceInfoImagePath, before.DeviceInfoImagePath1, before.DeviceInfoImagePath2]
    .map(toUri)
    .filter((x): x is { uri: string; base64: string } => !!x);
  return { photos, note: before.DeviceInfoNotes };
};

const secondsSince = (startedAt: number): number =>
  startedAt > 0 ? Math.max(0, Math.floor((Date.now() - startedAt) / 1000)) : 0;

// Java: the task was already started (or is on hold after having been started), so offer CONTINUE.
const canContinueTask = (task: Task): boolean =>
  !!task.StartDate && (task.TaskState === 1 || (task.TaskState === 0 && task.TaskStatus === 'OnHold'));

const getMainButtonLabel = (isRunning: boolean, showContinue: boolean): string => {
  if (isRunning) return tr('END TASK');
  return showContinue ? 'CONTINUE' : 'START';
};

const hasInstructionText = (description?: string | null): boolean =>
  !!description && description !== 'undefined' && description.trim() !== '';

const pad2 = (n: number) => String(n).padStart(2, '0');

// Stopwatch text: mm:ss, or hh:mm:ss once an hour has passed.
const formatStopwatch = (totalSeconds: number): string => {
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  const minSec = `${pad2(mins)}:${pad2(secs)}`;
  return hrs > 0 ? `${pad2(hrs)}:${minSec}` : minSec;
};

// Java: mPhotoName = "yyyyMMdd_HHmmss_<which>.jpg"
const buildBeforePhotoName = (now: Date): string =>
  `${now.getFullYear()}${pad2(now.getMonth() + 1)}${pad2(now.getDate())}_` +
  `${pad2(now.getHours())}${pad2(now.getMinutes())}${pad2(now.getSeconds())}_1.jpg`;

const base64At = (photos: { base64?: string }[], index: number): string => photos[index]?.base64 || '';

const hasBeforePhotos = (alwaysShow: boolean, photos: { uri?: string }[]): boolean =>
  alwaysShow || photos.some(p => p?.uri);

// Notes typed at start: server tracking detail first, then the route task, then what is stored locally.
const pickDisplayNote = (tracking: TasksListResultData | null, task: Task | undefined, localNote: string) =>
  tracking?.PreDeviceInfoDto?.DeviceInfoNotes || task?.PreDeviceInfoDto?.DeviceInfoNotes || localNote;

const busyLabel = (busy: boolean, busyText: string, text: string): string => (busy ? busyText : text);

export default function TaskExecutionScreen({ navigation, route }: any) {
  const {t} = useTranslation();
  const { task: routeTask } = route.params as { task: Task };

  const [uid, setUid] = useState<string | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [isRunning, setIsRunning] = useState(false);
  // Like Java's Chronometer, the timer is "now - base", so it keeps counting in the background.
  const startedAtRef = useRef(0);
  const resumingRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const [showUploadSheet, setShowUploadSheet] = useState(false);
  // Before-task row on the main screen (shows photos already on the task).
  const [photos, setPhotos] = useState<{ uri: string; base64?: string }[]>([]);
  // Start-task upload sheet. Always opens empty, as Java's dialog_before_task_photo does.
  const [uploadPhotos, setUploadPhotos] = useState<{ uri: string; base64?: string }[]>([]);
  const [note, setNote] = useState('');
  const [uploading, setUploading] = useState(false);

  const [showRejectSheet, setShowRejectSheet] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectPhotos, setRejectPhotos] = useState<{ uri: string; base64?: string }[]>([]);
  const [rejecting, setRejecting] = useState(false);
  const [rejectReasonError, setRejectReasonError] = useState(false);

  const [showOnHoldSheet, setShowOnHoldSheet] = useState(false);
  const [onHoldReason, setOnHoldReason] = useState('');
  const [onHoldPhotos, setOnHoldPhotos] = useState<{ uri: string; base64?: string }[]>([]);
  const [onHolding, setOnHolding] = useState(false);
  const [onHoldReasonError, setOnHoldReasonError] = useState(false);

  const [taskDetail, setTaskDetail] = useState<Task | null>(routeTask ?? null);
  const [trackingDetail, setTrackingDetail] = useState<TasksListResultData | null>(null);

  const [, setBeforeImages] = useState<GetBeforeAfterOnHoldTaskImgDTOFileLists[]>([]);
  const [, setAfterImages] = useState<GetBeforeAfterOnHoldTaskImgDTOFileLists[]>([]);
  const [, setHoldImages] = useState<GetBeforeAfterOnHoldTaskImgDTOFileLists[]>([]);
  const [, setTrackingLoading] = useState(false);

  const [showContinue, setShowContinue] = useState(false);

  // Java (TaskRequestItems_FW.setRefresh): after items are requested from the on-hold
  // dialog, the on-hold dialog opens again with what the user had already entered.
  useEffect(() => {
    if (route.params?.reopenOnHold) {
      setShowOnHoldSheet(true);
      navigation.setParams({ reopenOnHold: undefined });
    }
  }, [route.params?.reopenOnHold, navigation]);


  const [audioSource, setAudioSource] = useState<string | null>(null);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [audioLoading, setAudioLoading] = useState(false);
  const videoRef = useRef<VideoRef>(null);

  // Camera / gallery for the photo slots. The picker is launched only after the source dialog has
  // closed (usePhotoSource), which is what stops iOS from freezing on capture.
  type PhotoSlot = { uri: string; base64?: string };
  const photoSource = usePhotoSource<{
    setList: React.Dispatch<React.SetStateAction<PhotoSlot[]>>;
    index: number;
  }>((asset, { setList, index }) => {
    setList(prev => {
      const updated = [...prev];
      updated[index] = { uri: asset.uri!, base64: asset.base64 };
      return updated;
    });
  });

  useEffect(() => {
    if (isRunning) {
      const tick = () => setSeconds(secondsSince(startedAtRef.current));
      tick();
      timerRef.current = setInterval(tick, 1000);
    } else if (timerRef.current) {
      clearInterval(timerRef.current);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isRunning]);

  useEffect(() => {
    void AsyncStorage.getItem('uid').then(id => {
      if (id) setUid(id);
    });
  }, []);

  useEffect(() => {
    if (routeTask) {
      setTaskDetail(routeTask);

      // Java: chronometer shows 00:00 until START/CONTINUE; on continue it runs from
      // (now - StartDate).
      setSeconds(0);
      setIsRunning(false);
      startedAtRef.current = 0;

      if (canContinueTask(routeTask)) {
        setShowContinue(true);
      }
    }

    const fetchTrackingDetails = async () => {
      if (!uid || !routeTask?.Id) return;
      try {
        setTrackingLoading(true);
        const response = await getTaskById({ UserId: Number(uid), TaskID: routeTask.Id });
        const tracking = response?.ResultData?.[0] ?? null;

        console.log('trackingDetail', JSON.stringify(tracking, null, 2));

        setTrackingDetail(tracking);
      } catch (err: any) {
        // silent
      } finally {
        setTrackingLoading(false);
      }
    };

    const fetchTaskImages = async () => {
      if (!uid) return;
      try {
        const images = await fetchAllTaskImages(uid, routeTask.Id);
        setBeforeImages(images.before);
        if (images.before.length > 0) {
          setPhotos(images.before.map(f => ({ uri: f.FilePath || '' })));
        }
        setAfterImages(images.after);
        setHoldImages(images.hold);
      } catch (err: any) {
        // silent
      }
    };

    // Before photos + note stored on the device (started offline) are shown from there.
    const loadOfflineBeforePhotos = async () => {
      const offline = await readOfflineBeforeInfo(routeTask.Id as number);
      if (!offline) return;
      if (offline.photos.length > 0) setPhotos(offline.photos);
      if (offline.note) setNote(offline.note);
    };

    // Warm what the Closure screen needs while the network is still there (FSR checkpoints).
    const warmFsr = () => {
      if (!uid || !routeTask?.Id) return;
      void refreshCustomFieldsCache(Number(uid), routeTask.Id as number);
      cachedFetch(fsrCacheKey(uid, routeTask.Id as number), () => getAllchkpointCategory({ UserId: Number(uid), TaskId: routeTask.Id })).catch(() => {});
    };

    void fetchTrackingDetails();
    void fetchTaskImages();
    void loadOfflineBeforePhotos();
    warmFsr();

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [routeTask?.Id, uid]);

  const showBeforePhotos = hasBeforePhotos(isRunning || showContinue, photos);
  const displayNote = pickDisplayNote(trackingDetail, routeTask, note);

  const formatTime = () => formatStopwatch(seconds);

  const openPhotoPicker = (
    _list: { uri: string; base64?: string }[],
    setList: React.Dispatch<React.SetStateAction<{ uri: string; base64?: string }[]>>,
    index: number,
  ) => {
    photoSource.open({ setList, index });
  };

  const handleStart = () => {
    if (showContinue) {
      // Java: already-running task (STARTED_NOT_ENDED) just resumes the timer from
      // (now - StartDate). An on-hold task restarts from 0.
      if (routeTask.TaskState === 1 && routeTask.StartDate) {
        void resumeTimer();
        return;
      }
      setShowContinue(false);
      void startTask();
      return;
    }

    // Java: START always opens the before-task photo dialog (captureBeforeTaskPhotoDialog),
    // which starts with empty slots.
    setUploadPhotos([]);
    setShowUploadSheet(true);
  };

  // Unlike Java, which trusts the row it was opened from: the Task tab's list
  // (TaskList/AllTasksListByUserId) returns StartDate shifted by the time-zone offset (5 h 30 min
  // early in India), while Home's list does not. Read it from the single-task record instead.
  const resumeTimer = async () => {
    if (resumingRef.current) return;
    resumingRef.current = true;
    try {
      const userId = Number(uid || (await AsyncStorage.getItem('uid')));
      const record: any = await getTaskById({ UserId: userId, TaskID: routeTask.Id })
        .then(response => response?.ResultData?.[0])
        .catch(() => null); // offline: the row's value is all there is
      startedAtRef.current = Number(record?.StartDate || routeTask.StartDate);
      setSeconds(secondsSince(startedAtRef.current));
      setShowContinue(false);
      setIsRunning(true);
    } finally {
      resumingRef.current = false;
    }
  };

  const startTask = async () => {
    try {
      const response = await updateTaskStatus({
        TaskId: routeTask.Id,
        UserId: Number(uid),
        TaskStatus: TASK_STATUS_ID.Ongoing,
        TaskState: 1,
        Time: nowAsJavaTime(),
      });
      console.log('START RESPONSE', response);

      if (response?.Code === '200') {
        startedAtRef.current = Date.now();
        setSeconds(0);
        setShowContinue(false);
        setIsRunning(true);

        setTaskDetail(prev =>
          prev
            ? {
                ...prev,
                TaskState: 1,
              }
            : prev
        );
      } else {
        showFailureMsg(response?.Message || 'Failed to start task');
      }
    } catch (err: any) {
      console.log('START ERROR', err);
      showFailureMsg(err?.message || 'Failed to start task');
    }
  };

  const handleUploadAndStart = async () => {
    const presentPhotos = uploadPhotos.filter(p => p?.base64);
    if (presentPhotos.length === 0) {
      showFailureMsg(t('rn_please_add_capture_image'));
      return;
    }
    try {
      setUploading(true);

      const now = new Date();
      const photoName = buildBeforePhotoName(now);

      const photoBody = {
        DeviceInfoImageName: photoName,
        Images: buildImagesPayload(presentPhotos.map(p => p.base64)),
        DeviceInfoImagePath: base64At(presentPhotos, 0),
        DeviceInfoImagePath1: base64At(presentPhotos, 1),
        DeviceInfoImagePath2: base64At(presentPhotos, 2),
        DeviceInfoNotes: note,
        CreatedBy: Number(uid),
        TaskId: routeTask.Id,
      };

      // Java (CountdownTechFragmentNew): no network -> the before photos + note and the STARTED
      // status are stored on the device and the timer starts as usual; both sync later.
      if (!(await isNetworkAvailable())) {
        await savePendingTask(
          { taskId: routeTask.Id as number, newTaskId: routeTask.NewTaskId ?? String(routeTask.Id), userId: Number(uid), taskName: routeTask.Name },
          {
            beforePhotos: photoBody,
            statuses: [{
              TaskId: routeTask.Id as number,
              UserId: Number(uid),
              TaskStatus: TASK_STATUS_ID.Ongoing,
              TaskState: 1,
              RejectedTaskNotes: '',
              TotalDistance: 0,
              Time: nowAsJavaTime(),
            }],
          },
        );
        // Show the photos taken in the start sheet in the before-task row.
        setPhotos(presentPhotos);
        setShowUploadSheet(false);
        startedAtRef.current = Date.now();
        setSeconds(0);
        setShowContinue(false);
        setIsRunning(true);
        setTaskDetail(prev => (prev ? { ...prev, TaskState: 1 } : prev));
        return;
      }

      const response = await addPhotoBeforeTask(photoBody);

      if (response?.Code !== '200') {
        showFailureMsg(response?.Message || 'Could not upload photos');
        return;
      }

      // Show the photos taken in the start sheet in the before-task row.
      setPhotos(presentPhotos);
      setShowUploadSheet(false);
      await startTask();
    } catch (err: any) {
      showFailureMsg(err?.message || 'Could not upload photos');
    } finally {
      setUploading(false);
    }
  };

  const handleReject = async () => {
    // Java buttonUpload.onClick: reason (field error), then at least one image (toast).
    if (!rejectReason) {
      setRejectReasonError(true);
      return;
    }
    setRejectReasonError(false);

    const presentRejectPhotos = rejectPhotos.filter(p => p?.base64);
    if (presentRejectPhotos.length === 0) {
      showToast(t('rn_at_least_one_image_is_mandatory_to_reject__2'), true);
      return;
    }

    try {
      setRejecting(true);

      const taskRejectedImageDtls = presentRejectPhotos.map(p => ({
        ImagePath: p.base64,
        TaskId: routeTask.Id,
        RejectedBy: Number(uid),
      }));

      const response = await updateTaskStatus({
        TaskId: routeTask.Id,
        UserId: Number(uid),
        TaskStatus: 2, // TaskStatus.REJECTED
        TaskState: 0, // TaskState.NOT_STARTED
        RejectedTaskNotes: rejectReason.trim(),
        TotalDistance: 0,
        Time: nowAsJavaTime(),
        Task_Rejected_Image_Dtls: taskRejectedImageDtls,
      });

      if (response?.Code !== '200') {
        showFailureMsg(response?.Message || 'Failed to reject task');
        return;
      }

      setShowRejectSheet(false);
      setRejectReason('');
      setRejectPhotos([]);
      showToast(t('task_updated_successfully'), true);
      // Java returns to the Task tab after a rejection.
      navigation.navigate('Task');
    } catch (err: any) {
      showFailureMsg(err?.message || 'Failed to reject task');
    } finally {
      setRejecting(false);
    }
  };

  const handleOnHold = async () => {
    // Java buttonOnhold.onClick: reason (field error), then at least one image.
    if (!onHoldReason) {
      setOnHoldReasonError(true);
      return;
    }
    setOnHoldReasonError(false);

    const presentHoldPhotos = onHoldPhotos.filter(p => p?.base64);
    if (presentHoldPhotos.length === 0) {
      showFailureMsg(t('rn_at_least_one_image_is_mandatory_to_put_tas'));
      return;
    }

    try {
      setOnHolding(true);

      const response = await postOnHoldTASKDetails({
        Id: 0,
        TaskId: routeTask.Id,
        UserId: Number(uid),
        OnHoldNotes: onHoldReason.trim(),
        Pick1: onHoldPhotos[0]?.base64 || '',
        Pick2: onHoldPhotos[1]?.base64 || '',
        Pick3: onHoldPhotos[2]?.base64 || '',
        Images: buildImagesPayload(presentHoldPhotos.map(p => p.base64), true),
        // Java copies these from the task (resultData) rather than using "now".
        CreatedBy: routeTask.CreatedBy ?? Number(uid),
        CreatedDate: routeTask.CreatedDate ?? new Date().toISOString(),
        UpdatedBy: Number(routeTask.UpdatedBy ?? uid),
        UpdatedDate: routeTask.UpdatedDate ?? new Date().toISOString(),
        TaskStatus: 5,
      });

      if (response?.Code !== '200') {
        showFailureMsg(response?.Message || 'Failed to put task on hold');
        return;
      }

      setShowOnHoldSheet(false);
      setIsRunning(false);
      showToast(t('rn_status_updated_successfully'), true);
      navigation.navigate('Task');
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
    } catch (err: any) {
      showFailureMsg(err?.message || 'Failed to put task on hold');
    } finally {
      setOnHolding(false);
    }
  };

  const handleEndTask = async () => {
    setIsRunning(false);
    try {
      // Java: no network -> the ENDED status is stored on the device and the flow moves on to
      // Closure; it is posted from the Sync screen.
      const offlineEnd = !(await isNetworkAvailable());
      if (offlineEnd) {
        await savePendingTask(
          { taskId: routeTask.Id as number, newTaskId: routeTask.NewTaskId ?? String(routeTask.Id), userId: Number(uid), taskName: routeTask.Name },
          {
            statuses: [{
              TaskId: routeTask.Id as number,
              UserId: Number(uid),
              TaskStatus: TASK_STATUS_ID.Ongoing,
              TaskState: 2,
              RejectedTaskNotes: '',
              TotalDistance: 0,
              Time: nowAsJavaTime(),
            }],
          },
        );
      }
      const res: any = offlineEnd
        ? { Code: '200' }
        : await updateTaskStatus({
            TaskId: routeTask.Id,
            UserId: Number(uid),
            TaskStatus: TASK_STATUS_ID.Ongoing,
            TaskState: 2,
            Time: nowAsJavaTime(),
          });
      // Java only moves on to Closure after the server confirms ENDED_NO_PAYMENT.
      if (res?.Code !== '200') {
        setIsRunning(true);
        showFailureMsg(res?.Message || 'Could not end the task. Please try again.');
        return;
      }
    } catch (err: any) {
      // Keep the task running so the technician can retry instead of reaching
      // Closure while the server still thinks the task is in progress.
      setIsRunning(true);
      showFailureMsg(err?.message || 'Could not end the task. Please try again.');
      return;
    }
    showSuccessMsg(t('task_updated_successfully'));
    // Java sets TaskState = ENDED_NO_PAYMENT before opening Closure (HomeActivityNew
    // updateTaskStatus success). Closure derives Rate-mode handling from this state, so
    // it must not receive the stale pre-end task.
    const endedTask: Task = {
      ...routeTask,
      TaskStatus: 'Ongoing',
      TaskStatusId: TASK_STATUS_ID.Ongoing,
      TaskState: 2,
    };
    // The task has ended on the server: back from Closure goes to the tab bar, never to
    // this screen (where START would post TaskState 1 and regress the task).
    resetToTabsThen(navigation, {
      name: 'TaskClosure',
      params: { task: endedTask, elapsedSeconds: secondsSince(startedAtRef.current) },
    });
  };

  const handlePlayAudio = () => {
    const audioPath =
      taskDetail?.AudioFilePath ||
      routeTask.AudioFilePath;

    if (!audioPath) {
      showToast(t('rn_no_instruction_audio_is_attached_to_this_t'));
      return;
    }

    if (isPlayingAudio) {
      setIsPlayingAudio(false);
      return;
    }

    setAudioSource(audioPath);
    setAudioLoading(true);
    setIsPlayingAudio(true);
  };

  const handleCallCustomer = () => {
    // Java imageView_call (only shown with the TeleCMI module on): bridge the call via TeleCMI.
    void placeTeleCmiCall(taskDetail?.ContactNo ?? routeTask?.ContactNo);
  };

  const handleTaskInput = () => {
    navigation.navigate('TaskInput', { routeTask });
  };

  const MAX_PHOTOS = 12;

  // Java: HorizontalScrollView of 100dp boxes (textview_border_curved) 10dp apart.
  const renderPhotoSlots = (
    list: { uri: string; base64?: string }[],
    setList: React.Dispatch<React.SetStateAction<{ uri: string; base64?: string }[]>>,
  ) => (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.photoScroll}
      contentContainerStyle={styles.photoRow}
    >
      {Array.from({ length: MAX_PHOTOS }, (_, i) => i).map((i) => (
        <Pressable
          key={i}
          style={styles.photoBox}
          onPress={() => openPhotoPicker(list, setList, i)}
        >
          {list[i]?.uri ? (
            <Image source={{ uri: list[i].uri }} style={styles.photoThumb} />
          ) : (
            <Ionicons name="camera-outline" size={ms(56)} color={COLORS.lightGray} />
          )}
        </Pressable>
      ))}
    </ScrollView>
  );

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        style={styles.scrollArea}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Task name card (CardView 14dp margin, 10dp radius) */}
        <View style={styles.nameCard}>
          <Text style={styles.taskName}>{taskDetail?.Name || 'Task'}</Text>
        </View>

        <View style={styles.infoSection}>
          <Text style={styles.sectionTitle}>{t('instructions')}</Text>
          <Text style={styles.description}>
            {hasInstructionText(taskDetail?.Description) ? taskDetail?.Description : tr('NA')}
          </Text>

          {/* Java shows the call button only when the TeleCMI module is on. */}
          {getCurrentUserProfile().teleCmiModuleFlag === 'true' && (
            <Pressable style={styles.callBtn} onPress={handleCallCustomer}>
              <Image source={require('../../../../assets/images/ic_phone.png')} style={styles.callIcon} />
            </Pressable>
          )}

          {trackingDetail?.OnHoldTaskDtos?.OnHoldNotes && (
            <>
              <Text style={styles.sectionTitle}>{t('rn_on_hold_notes')}</Text>
              <Text style={styles.sectionValue}>{trackingDetail.OnHoldTaskDtos.OnHoldNotes}</Text>
            </>
          )}

          <Text style={styles.sectionTitle}>{t('item_assigned')}</Text>
          {taskDetail?.MultipleItemAssigned && taskDetail.MultipleItemAssigned.length > 0 ? (
            <View style={styles.itemsCard}>
              {withKeys(taskDetail.MultipleItemAssigned
                .filter((a: AssignedItem) => a.ItemName))
                .map(({ item: a, key: idxKey }, idx: number) => (
                  <View style={styles.itemRow} key={idxKey}>
                    <Text style={styles.itemText}>{idx + 1}. {a.ItemName}</Text>
                  </View>
                ))}
            </View>
          ) : (
            <Text style={styles.sectionValue}>{t('na')}</Text>
          )}

          {showBeforePhotos && (
            <>
              <Text style={[styles.sectionTitle, { marginTop: ms(10) }]}>
                {t('before_task')}
              </Text>
              {renderPhotoSlots(photos, setPhotos)}
            </>
          )}

          {displayNote ? (
            <>
              <Text style={[styles.sectionTitle, { marginTop: ms(15) }]}>{t('note')}</Text>
              <Text style={styles.sectionValue}>
                {displayNote}
              </Text>
            </>
          ) : null}
        </View>

        {/* linear_play_audio: bg_closure_border (34dp radius, #f4f4f4), 10dp above */}
        <View style={styles.audioCard}>
          <Text style={styles.audioText}>{t('rn_listen_your_instructions')}</Text>
          <Pressable style={styles.playBtn} onPress={handlePlayAudio} disabled={audioLoading}>
            {audioLoading ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <Ionicons name={isPlayingAudio ? 'stop-outline' : 'play-outline'} size={sp(22)} color="#fff" />
            )}
          </Pressable>
        </View>
      </ScrollView>

      {/* linear_start_task: bottom-anchored 30dp-radius card with the timer and action buttons */}
      <View style={styles.bottomPanel}>
        <Text style={styles.timer}>{formatTime()}</Text>

        <View style={styles.btnRow}>
          <Pressable style={[styles.btn, styles.reject]} onPress={() => setShowRejectSheet(true)}>
            <Text style={styles.btnText}>{t('reject_task').toUpperCase()}</Text>
          </Pressable>

          <Pressable style={[styles.btn, styles.onhold]} onPress={() => setShowOnHoldSheet(true)}>
            <Text style={styles.btnText}>{t('rn_on_hold')}</Text>
          </Pressable>

          <Pressable
            style={[styles.btn, isRunning ? styles.endTask : styles.start]}
            onPress={isRunning ? handleEndTask : handleStart}
          >
            <Text style={styles.btnText}>
              {getMainButtonLabel(isRunning, showContinue)}
            </Text>
          </Pressable>
        </View>

        <View style={styles.btnRow}>
          <Pressable style={[styles.btn, styles.onhold]} onPress={handleTaskInput}>
            <Text style={styles.btnText}>{t('rn_task_input')}</Text>
          </Pressable>
          <Pressable style={[styles.btn, styles.onhold]} onPress={() => navigation.navigate('ItemRequest', { routeTask })}>
            <Text style={styles.btnText}>{t('request_items').toUpperCase()}</Text>
          </Pressable>
        </View>
      </View>

      {/* PHOTO SOURCE PICKER MODAL */}
      <ImageSourceDialog {...photoSource.dialogProps} />

      {/* dialog_before_task_photo.xml */}
      {/* Java: setCancelable(false) -- only a successful upload dismisses it. */}
      <BottomSheetDialog visible={showUploadSheet} onRequestClose={() => {}}>
        <View style={styles.dlgHeader}>
          <UploadPhotoIcon size={ms(36)} />
          <View style={styles.dlgHeaderText}>
            <Text style={styles.dlgTitle}>{t('upload_photo')}</Text>
            <Text style={styles.dlgSub}>{t('please_take_the_picture_before_starting_the_task')}</Text>
          </View>
        </View>
        {renderPhotoSlots(uploadPhotos, setUploadPhotos)}
        <View style={styles.noteField}>
          <TextInput
            value={note}
            onChangeText={setNote}
            placeholder={t('note')}
            placeholderTextColor={COLORS.lightGray}
            style={styles.noteInput}
          />
        </View>
        <Pressable style={styles.dlgBtn} onPress={handleUploadAndStart} disabled={uploading}>
          <Text style={styles.dlgBtnText}>{busyLabel(uploading, tr('UPLOADING...'), tr('UPLOAD'))}</Text>
        </Pressable>
      </BottomSheetDialog>

      {/* dialog_reject_task_photo.xml */}
      <BottomSheetDialog
        visible={showRejectSheet}
        onRequestClose={() => { setShowRejectSheet(false); setRejectPhotos([]); setRejectReasonError(false); }}
        onClose={() => { setShowRejectSheet(false); setRejectPhotos([]); setRejectReason(''); setRejectReasonError(false); }}
      >
        <View style={styles.dlgHeader}>
          <UploadPhotoIcon size={ms(36)} />
          <View style={styles.dlgHeaderText}>
            <Text style={styles.dlgTitle}>{t('reject_task')}</Text>
            <Text style={styles.dlgSub}>{t('please_take_the_picture_before_rejecting_the_task')}</Text>
          </View>
        </View>
        <View style={styles.rejectPhotos}>
          {[0, 1, 2].map(i => (
            <Pressable
              key={i}
              style={[styles.rejectPhotoBox, i === 1 && { marginHorizontal: ms(20) }]}
              onPress={() => openPhotoPicker(rejectPhotos, setRejectPhotos, i)}
            >
              {rejectPhotos[i]?.uri ? (
                <Image source={{ uri: rejectPhotos[i].uri }} style={styles.photoThumb} />
              ) : (
                <Ionicons name="camera-outline" size={ms(56)} color={COLORS.lightGray} />
              )}
            </Pressable>
          ))}
        </View>
        <View style={styles.noteFieldWrap}>
          {rejectReasonError && <FieldErrorTip message={t('enter_reject_reason')} bottom={ms(43)} />}
          <View style={styles.noteField}>
            <TextInput
              value={rejectReason}
              onChangeText={t => { setRejectReason(t); if (t) setRejectReasonError(false); }}
              placeholder={t('reject_reason')}
              placeholderTextColor={COLORS.lightGray}
              style={styles.noteInput}
              maxLength={100}
            />
            {rejectReasonError && <FieldErrorDot />}
          </View>
        </View>
        <Pressable style={styles.dlgBtn} onPress={handleReject} disabled={rejecting}>
          <Text style={styles.dlgBtnText}>{busyLabel(rejecting, tr('REJECTING...'), tr('REJECT'))}</Text>
        </Pressable>
        <Pressable
          style={styles.dlgCancel}
          onPress={() => { setShowRejectSheet(false); setRejectPhotos([]); setRejectReasonError(false); }}
        >
          <Text style={styles.dlgCancelText}>{t('cancel')}</Text>
        </Pressable>
      </BottomSheetDialog>

      {/* dialog_on_hold.xml */}
      <BottomSheetDialog
        visible={showOnHoldSheet}
        onRequestClose={() => {}}
        onClose={() => { setShowOnHoldSheet(false); setOnHoldPhotos([]); setOnHoldReasonError(false); }}
      >
        <Text style={styles.holdTitle}>{t('rn_reason_for_holding_the_task')}</Text>
        <View style={styles.holdNoteWrap}>
          {onHoldReasonError && <FieldErrorTip message={t('rn_please_enter_the_reason')} bottom={ms(100) + ms(3)} />}
          <View style={styles.holdNote}>
            <TextInput
              value={onHoldReason}
              onChangeText={t => { setOnHoldReason(t); if (t) setOnHoldReasonError(false); }}
              placeholder={t('note')}
              placeholderTextColor={COLORS.lightGray}
              style={styles.noteInput}
              multiline
            />
            {onHoldReasonError && <FieldErrorDot />}
          </View>
        </View>
        {renderPhotoSlots(onHoldPhotos, setOnHoldPhotos)}
        <View style={styles.holdBtnRow}>
          <Pressable style={[styles.holdBtn, { backgroundColor: COLORS.statusOnHold }]} onPress={handleOnHold} disabled={onHolding}>
            <Text style={styles.dlgBtnText}>{busyLabel(onHolding, tr('SAVING...'), tr('PUT ON HOLD'))}</Text>
          </Pressable>
          <Pressable
            style={[styles.holdBtn, { backgroundColor: COLORS.primary }]}
            onPress={() => {
              setShowOnHoldSheet(false);
              navigation.navigate('ItemRequest', { routeTask, fromOnHold: true });
            }}
          >
            <Text style={styles.dlgBtnText}>{t('request_items').toUpperCase()}</Text>
          </Pressable>
        </View>
      </BottomSheetDialog>
      {audioSource && (
        <Video
          ref={videoRef}
          source={{ uri: audioSource }}
          style={{ width: 0, height: 0 }}
          paused={!isPlayingAudio}
          playInBackground={false}
          playWhenInactive={false}
          ignoreSilentSwitch="ignore"
          onLoad={() => setAudioLoading(false)}
          onEnd={() => { setAudioLoading(false); setIsPlayingAudio(false); setAudioSource(null); }}
          onError={() => {
            setAudioLoading(false);
            setIsPlayingAudio(false);
            setAudioSource(null);
            showToast(t('rn_unable_to_play_instruction_audio'));
          }}
        />
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  // dialog_before_task_photo / dialog_reject_task_photo / dialog_on_hold
  dlgHeader:     { flexDirection: 'row', alignItems: 'center', paddingHorizontal: ms(20), paddingTop: ms(20), paddingBottom: ms(20) },
  dlgHeaderText: { marginLeft: ms(8), flex: 1 },
  dlgTitle:      { fontSize: sp(18), color: COLORS.ink },
  dlgSub:        { fontSize: sp(10), color: COLORS.darkGray },
  photoScroll:   { marginHorizontal: ms(20) },
  photoRow:      { paddingHorizontal: ms(10), paddingVertical: ms(10), gap: ms(10) },
  photoBox:      { width: ms(100), height: ms(100), borderWidth: 1, borderColor: COLORS.lightGray, borderRadius: ms(15), alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  photoThumb:    { width: '100%', height: '100%' },
  rejectPhotos:  { flexDirection: 'row', paddingHorizontal: ms(20), paddingVertical: ms(10) },
  rejectPhotoBox:{ flex: 1, height: ms(100), borderWidth: 1, borderColor: COLORS.lightGray, borderRadius: ms(15), alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  noteFieldWrap: { marginHorizontal: -ms(20) },
  noteField:     { height: ms(40), borderWidth: 1, borderColor: COLORS.lightGray, borderRadius: ms(34), justifyContent: 'center', marginHorizontal: ms(30), marginTop: ms(16), paddingLeft: ms(18), paddingRight: ms(40) },
  noteInput:     { fontSize: sp(16), color: COLORS.ink, padding: 0 },
  dlgBtn:        { height: ms(48), marginHorizontal: ms(20), marginTop: ms(30), marginBottom: ms(20), borderRadius: ms(34), backgroundColor: COLORS.primary, alignItems: 'center', justifyContent: 'center', elevation: 4 },
  dlgBtnText:    { color: '#fff', fontSize: sp(18), fontWeight: '500' },
  dlgCancel:     { height: ms(48), alignItems: 'center', justifyContent: 'center', marginBottom: ms(10) },
  dlgCancelText: { color: COLORS.primary, fontSize: sp(18) },
  holdTitle:     { fontSize: sp(18), color: COLORS.ink, marginLeft: ms(28), marginTop: ms(30), marginBottom: ms(10) },
  holdNoteWrap:  { marginHorizontal: ms(20), marginBottom: ms(8) },
  holdNote:      { height: ms(100), borderWidth: 1, borderColor: COLORS.lightGray, borderRadius: ms(15), justifyContent: 'center', paddingHorizontal: ms(18) },
  holdBtnRow:    { flexDirection: 'row', paddingHorizontal: ms(20), marginTop: ms(30), marginBottom: ms(25) },
  holdBtn:       { flex: 1, height: ms(48), margin: ms(5), borderRadius: ms(34), alignItems: 'center', justifyContent: 'center', elevation: 4 },
  root:          { flex: 1, backgroundColor: COLORS.primary },
  scrollArea:    { flex: 1, marginTop: vs(10), backgroundColor: '#fff', borderTopLeftRadius: ms(30), borderTopRightRadius: ms(30) },
  scrollContent: { padding: ms(10), paddingBottom: ms(190) },

  nameCard:      { margin: ms(14), padding: ms(10), borderRadius: ms(10), backgroundColor: '#fff', elevation: 3, shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 4, shadowOffset: { width: 0, height: 1 } },
  taskName:      { fontSize: sp(16), fontWeight: 'bold', color: COLORS.ink },
  infoSection:   { paddingHorizontal: ms(20), paddingVertical: ms(10) },
  sectionTitle:  { fontSize: sp(14), fontWeight: 'bold', color: COLORS.ink },
  description:   { fontSize: sp(12), color: COLORS.ink, marginBottom: ms(10) },
  sectionValue:  { fontSize: sp(14), color: COLORS.ink, marginBottom: ms(8) },
  callBtn:       { alignSelf: 'flex-end', width: ms(40), height: ms(40), borderRadius: ms(8), backgroundColor: '#F3F4F6', alignItems: 'center', justifyContent: 'center', marginBottom: ms(10) },
  callIcon:      { width: ms(22), height: ms(22), tintColor: COLORS.primary },
  itemsCard:     { margin: ms(2), borderRadius: ms(10), backgroundColor: '#fff', elevation: 3, shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 4, shadowOffset: { width: 0, height: 1 } },
  itemRow:       { paddingHorizontal: ms(15), paddingVertical: ms(10) },
  itemText:      { fontSize: sp(14), color: COLORS.ink },
  audioCard:     { marginTop: ms(10), borderWidth: 1, borderColor: '#f4f4f4', borderRadius: ms(34), paddingHorizontal: ms(5), paddingTop: ms(10), paddingBottom: ms(15), alignItems: 'center' },
  audioText:     { fontSize: sp(12), color: COLORS.darkGray },
  playBtn:       { width: ms(52), height: ms(52), borderRadius: ms(26), margin: ms(8), backgroundColor: COLORS.ink, alignItems: 'center', justifyContent: 'center' },

  bottomPanel:   { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: '#fff', borderTopLeftRadius: ms(30), borderTopRightRadius: ms(30), paddingHorizontal: ms(20), paddingBottom: ms(5), elevation: 12, shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 8, shadowOffset: { width: 0, height: -2 } },
  timer:         { fontSize: sp(30), textAlign: 'center', color: COLORS.ink, marginVertical: ms(10) },
  btnRow:        { flexDirection: 'row' },
  btn:           { flex: 1, height: ms(48), margin: ms(5), borderRadius: ms(34), alignItems: 'center', justifyContent: 'center' },
  reject:        { backgroundColor: COLORS.primary },
  start:         { backgroundColor: '#4EB54E' },
  onhold:        { backgroundColor: COLORS.statusOnHold },
  endTask:       { backgroundColor: '#4EB54E' },
  btnText:       { color: '#fff', fontWeight: '500', fontSize: sp(16), textAlign: 'center' },



  modalBackdrop:         { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', alignItems: 'center', paddingHorizontal: scale(32) },
});