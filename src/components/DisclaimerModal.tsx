// src/components/DisclaimerModal.tsx

import { useState } from 'react';
import { View, Text, ScrollView, Pressable, StyleSheet, ActivityIndicator } from 'react-native';
import Modal from './AppModal';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { COLORS } from '../theme/theme';
import { ms, sp, scale, SHEET_FIT } from '../utils/responsive';
import { htmlToSpans } from '../utils/htmlToSpans';
import { showFailureMsg } from '../utils/toast';

import {useTranslation} from 'react-i18next';
type Props = {
  visible: boolean;
  disclaimerHtml: string;
  loading?: boolean;
  onAccept: () => void | Promise<void>;
};

export default function DisclaimerModal({ visible, disclaimerHtml, loading, onAccept }: Props) {
  const {t} = useTranslation();
  const [agreed, setAgreed] = useState(false);

  const handleContinue = () => {
    if (!agreed) {
      showFailureMsg(t('click_on_agree'));
      return;
    }
    void onAccept();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={() => {}}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <Text style={styles.title}>{t('app_disclaimer')}</Text>

          <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent}>
            <Text style={styles.bodyText}>
              {htmlToSpans(disclaimerHtml).map((span, index) => (
                <Text
                  key={index}
                  style={[
                    span.bold && styles.bold,
                    span.italic && styles.italic,
                    span.underline && styles.underline,
                  ]}>
                  {span.text}
                </Text>
              ))}
            </Text>
          </ScrollView>

          <View style={styles.footerRow}>
            <Pressable
              style={styles.agreeRow}
              onPress={() => setAgreed(a => !a)}
              hitSlop={8}
            >
              <Ionicons
                name={agreed ? 'checkbox' : 'square-outline'}
                size={scale(22)}
                color={agreed ? COLORS.primary : COLORS.textTertiary}
              />
              <Text style={styles.agreeText}>{t('i_agree')}</Text>
            </Pressable>

            <Pressable
              style={({ pressed }) => [styles.continueButton, pressed && styles.continuePressed]}
              onPress={handleContinue}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator color={COLORS.textOnPrimary} size="small" />
              ) : (
                <Text style={styles.continueText}>{t('continue_title')}</Text>
              )}
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
    paddingHorizontal: ms(10),
  },
  card: {
    backgroundColor: COLORS.white,
    borderRadius: ms(30),
    marginTop: ms(10),
    marginBottom: ms(30),
    maxHeight: '95%',
    padding: ms(16),
    ...SHEET_FIT,
  },
  title: {
    fontSize: sp(18),
    fontWeight: '700',
    color: COLORS.primary,
    paddingBottom: ms(10),
  },
  body: {
    marginBottom: ms(12),
  },
  bodyContent: {
    paddingVertical: ms(4),
  },
  bold: {fontWeight: '700'},
  italic: {fontStyle: 'italic'},
  underline: {textDecorationLine: 'underline'},
  bodyText: {
    fontSize: sp(14),
    fontWeight: '400',
    color: '#332E2E',
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: ms(4),
  },
  agreeRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  agreeText: {
    marginLeft: ms(6),
    fontSize: sp(14),
    color: COLORS.black,
  },
  continueButton: {
    flex: 2,
    backgroundColor: COLORS.primary,
    borderRadius: ms(24),
    paddingVertical: ms(5),
    alignItems: 'center',
    justifyContent: 'center',
  },
  continuePressed: {
    backgroundColor: COLORS.primaryDark,
  },
  continueText: {
    color: COLORS.textOnPrimary,
    fontSize: sp(18),
    fontWeight: '500',
  },
});