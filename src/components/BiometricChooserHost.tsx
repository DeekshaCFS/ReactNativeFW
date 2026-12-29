// src/components/BiometricChooserHost.tsx
// iPhone only: lets the user pick Face ID / Touch ID or the device passcode, instead of iOS
// always scanning first. Drawn as an overlay (not a Modal) so it can open while another
// dialog is still closing.
import React, { useEffect, useRef, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { useTranslation } from 'react-i18next';
import { COLORS } from '../theme/theme';
import { dp, sp, DIALOG_FIT } from '../utils/responsive';

export type Biometry = 'face' | 'touch';

type Request = {
  biometry: Biometry;
  /** Each resolves true only when the user authenticates. */
  onBiometric: () => Promise<boolean>;
  onPasscode: () => Promise<boolean>;
  done: (success: boolean) => void;
};

let open: ((request: Request) => void) | null = null;

export const showBiometricChooser = (request: Omit<Request, 'done'>) =>
  new Promise<boolean>(resolve => {
    if (!open) {
      resolve(false);
      return;
    }
    Keyboard.dismiss();
    open({ ...request, done: resolve });
  });

export default function BiometricChooserHost() {
  const { t } = useTranslation();
  const [request, setRequest] = useState<Request | null>(null);
  const current = useRef<Request | null>(null);
  const busy = useRef(false);

  useEffect(() => {
    open = next => {
      current.current?.done(false);
      current.current = next;
      busy.current = false;
      setRequest(next);
    };
    return () => {
      open = null;
    };
  }, []);

  if (!request) return null;

  const finish = (success: boolean) => {
    current.current = null;
    setRequest(null);
    request.done(success);
  };

  // A cancelled or failed attempt leaves the sheet open, so the other option can be tried.
  const attempt = async (authenticate: () => Promise<boolean>) => {
    if (busy.current) return;
    busy.current = true;
    const success = await authenticate();
    if (current.current !== request) return;
    busy.current = false;
    if (success) finish(true);
  };

  const isFace = request.biometry === 'face';

  return (
    <View style={styles.backdrop} accessibilityViewIsModal>
      <View style={styles.sheet}>
        <Text style={styles.title}>{t('rn_verify_your_identity')}</Text>

        <Pressable style={styles.primaryBtn} onPress={() => attempt(request.onBiometric)}>
          {isFace ? (
            <MaterialIcons name="face" size={dp(26)} color="#fff" />
          ) : (
            <Ionicons name="finger-print" size={dp(26)} color="#fff" />
          )}
          <Text style={styles.primaryText}>{t(isFace ? 'rn_use_face_id' : 'rn_use_touch_id')}</Text>
        </Pressable>

        <Pressable style={styles.secondaryBtn} onPress={() => attempt(request.onPasscode)}>
          <Ionicons name="keypad" size={dp(22)} color={COLORS.primary} />
          <Text style={styles.secondaryText}>{t('rn_enter_passcode')}</Text>
        </Pressable>

        <Pressable style={styles.cancelBtn} onPress={() => finish(false)} hitSlop={8}>
          <Text style={styles.cancelText}>{t('cancel')}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const button = {
  alignSelf: 'stretch',
  flexDirection: 'row',
  alignItems: 'center',
  justifyContent: 'center',
  gap: dp(12),
  borderRadius: dp(34),
  minHeight: dp(54),
} as const;

const styles = StyleSheet.create({
  backdrop:      { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', paddingHorizontal: dp(20) },
  sheet:         { backgroundColor: '#fff', borderRadius: dp(20), padding: dp(20), alignItems: 'center', ...DIALOG_FIT },
  title:         { fontSize: sp(20), fontWeight: '700', color: '#1B2340', textAlign: 'center', marginBottom: dp(20) },
  primaryBtn:    { ...button, backgroundColor: '#E4002B' },
  primaryText:   { color: '#fff', fontSize: sp(18), fontWeight: '700' },
  secondaryBtn:  { ...button, borderWidth: 1.5, borderColor: '#E4002B', marginTop: dp(14) },
  secondaryText: { color: '#1B2340', fontSize: sp(18), fontWeight: '700' },
  cancelBtn:     { marginTop: dp(18) },
  cancelText:    { color: '#6B7280', fontSize: sp(16), fontWeight: '600' },
});
