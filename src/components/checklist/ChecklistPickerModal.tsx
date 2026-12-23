// "Select Checklist Templates" multi-choice dialog of Add Task (Android: showTemplateSelectionDialog).
import React, {useEffect, useState} from 'react';
import {ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import Modal from '../AppModal';
import type {ChecklistTemplate} from '../../api/checklist/checklistService';
import {COLORS} from '../../theme/theme';
import {ms, sp, DIALOG_FIT } from '../../utils/responsive';
import {tr} from '../../i18n/tr';

type Props = {
  visible: boolean;
  templates: ChecklistTemplate[];
  selected: number[]; // TemplateID
  loading: boolean;
  onDone: (ids: number[]) => void;
  onCancel: () => void;
};

const ChecklistPickerModal = ({visible, templates, selected, loading, onDone, onCancel}: Props) => {
  const [chosen, setChosen] = useState<number[]>(selected);

  useEffect(() => {
    if (visible) setChosen(selected);
  }, [visible, selected]);

  const toggle = (id: number) =>
    setChosen(current => (current.includes(id) ? current.filter(c => c !== id) : [...current, id]));

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.overlay}>
        <View style={styles.box}>
          <Text style={styles.title}>{tr('Select Checklist Templates')}</Text>
          {loading ? <ActivityIndicator color={COLORS.primary} /> : null}
          {!loading && templates.length === 0 ? <Text style={styles.item}>{tr('No templates available')}</Text> : null}
          <ScrollView style={styles.list}>
            {templates.map(template => {
              const on = chosen.includes(template.TemplateID);
              return (
                <Pressable key={template.TemplateID} style={styles.row} onPress={() => toggle(template.TemplateID)}>
                  <Ionicons name={on ? 'checkbox' : 'square-outline'} size={ms(22)} color={on ? COLORS.primary : '#9CA3AF'} />
                  <Text style={styles.item}>{template.TemplateName}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
          <View style={styles.actions}>
            <Pressable onPress={() => setChosen([])}>
              <Text style={styles.action}>{tr('Clear All')}</Text>
            </Pressable>
            <View style={styles.spacer} />
            <Pressable onPress={onCancel}>
              <Text style={styles.action}>{tr('Cancel')}</Text>
            </Pressable>
            <Pressable onPress={() => onDone(chosen)}>
              <Text style={styles.action}>{tr('Done')}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
};

export default ChecklistPickerModal;

const styles = StyleSheet.create({
  overlay: {flex: 1, justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.5)', padding: ms(24)},
  box: {backgroundColor: COLORS.white, borderRadius: ms(14), padding: ms(18), maxHeight: '80%', ...DIALOG_FIT },
  title: {fontSize: sp(17), fontWeight: '600', color: '#111827', marginBottom: ms(10)},
  list: {flexGrow: 0},
  row: {flexDirection: 'row', alignItems: 'center', gap: ms(10), paddingVertical: ms(10)},
  item: {flex: 1, fontSize: sp(14), color: '#1F2937'},
  actions: {flexDirection: 'row', gap: ms(20), marginTop: ms(14)},
  spacer: {flex: 1},
  action: {fontSize: sp(14), fontWeight: '600', color: COLORS.primary},
});
