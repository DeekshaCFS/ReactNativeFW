// Checklist selection of the Add / Edit Task form. Android offers it to UK (country code 44) accounts.
import {useCallback, useEffect, useState} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  getAssignedChecklists, getChecklistTemplates, type ChecklistTemplate,
} from '../../api/checklist/checklistService';
import {getCurrentCountryCode, getCurrentUserId} from '../../state/session';
import {showFailureMsg} from '../../utils/toast';
import {toUserMessage} from '../../utils/userErrorMessage';
import {tr} from '../../i18n/tr';

const useTaskChecklists = (visible: boolean, sourceTaskId: number) => {
  const [enabled, setEnabled] = useState(false);
  const [templates, setTemplates] = useState<ChecklistTemplate[]>([]);
  const [selected, setSelected] = useState<number[]>([]);
  const [names, setNames] = useState<Record<number, string>>({});
  // False while an existing task's assignments are unknown, so saving cannot clear them.
  const [known, setKnown] = useState(false);
  const [loading, setLoading] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);

  useEffect(() => {
    if (!visible) return undefined;
    let active = true;
    setSelected([]);
    setNames({});
    setKnown(!sourceTaskId);
    const isUk = getCurrentCountryCode().replace(/\D/g, '') === '44';
    setEnabled(isUk);
    if (!isUk || !sourceTaskId) return undefined;
    getAssignedChecklists(sourceTaskId)
      .then(assigned => {
        if (!active) return;
        setSelected(assigned.map(a => a.TemplateID));
        setNames(Object.fromEntries(assigned.map(a => [a.TemplateID, a.TemplateName ?? ''])));
        setKnown(true);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [visible, sourceTaskId]);

  const openPicker = useCallback(async () => {
    setPickerOpen(true);
    setLoading(true);
    try {
      const userId = getCurrentUserId() || Number(await AsyncStorage.getItem('uid'));
      const list = await getChecklistTemplates(userId);
      setTemplates(list);
      setNames(current => ({...current, ...Object.fromEntries(list.map(t => [t.TemplateID, t.TemplateName]))}));
    } catch (error) {
      showFailureMsg(toUserMessage(error, tr('Could not load the checklist templates.')));
    } finally {
      setLoading(false);
    }
  }, []);

  return {
    enabled,
    templates,
    selected,
    loading,
    pickerOpen,
    openPicker,
    closePicker: () => setPickerOpen(false),
    choose: (ids: number[]) => {
      setSelected(ids);
      setKnown(true);
      setPickerOpen(false);
    },
    label: selected.map(id => names[id]).filter(Boolean).join(', '),
    /** null when nothing should be sent with the task. */
    idsToSend: enabled && known ? selected : null,
  };
};

export default useTaskChecklists;
