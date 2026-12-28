// src/screens/auth/WelcomeSliderScreen.tsx
//
// Java WelcomeSliderActivity (home_apptour_fragment.xml): four slides shown to an owner or
// sub-admin right after OTP login or signup, with a language button at the top right. The
// language list opens by itself until a language has been picked once.

import { useEffect, useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import LanguageIcon from '../../components/LanguageIcon';
import LanguagePickerModal from '../../components/LanguagePickerModal';
import { hasChosenLanguage, setAppLanguage, type LanguageCode } from '../../i18n';
import { COLORS } from '../../theme/theme';
import { ms, sp } from '../../utils/responsive';
import { dismissWelcome } from '../../utils/welcome';

const SLIDES = [
  { image: require('../../../assets/images/welcome_slide1.png'), title: 'task_management', text: 'task_desc' },
  { image: require('../../../assets/images/welcome_slide2.png'), title: 'inventory_management', text: 'inventory_desc' },
  { image: require('../../../assets/images/welcome_slide3.png'), title: 'customer_management', text: 'customer_desc' },
  { image: require('../../../assets/images/welcome_slide4.png'), title: 'money_management', text: 'money_desc' },
];

export default function WelcomeSliderScreen() {
  const { t, i18n } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [page, setPage] = useState(0);
  const [languageOpen, setLanguageOpen] = useState(false);

  useEffect(() => {
    void hasChosenLanguage().then(chosen => {
      if (!chosen) setLanguageOpen(true);
    });
  }, []);

  const onScrollEnd = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    setPage(Math.round(event.nativeEvent.contentOffset.x / width));
  };

  // Java: a 370dp image; kept smaller on short screens so the text stays above the dots.
  const imageHeight = Math.min(ms(370), height * 0.48);

  return (
    <View style={styles.root}>
      <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} onMomentumScrollEnd={onScrollEnd}>
        {SLIDES.map(slide => (
          <View key={slide.title} style={[styles.slide, { width }]}>
            <Image source={slide.image} style={{ width, height: imageHeight }} resizeMode="contain" />
            <Text style={styles.title}>{t(slide.title)}</Text>
            <Text style={styles.text}>{t(slide.text)}</Text>
          </View>
        ))}
      </ScrollView>

      <Pressable
        style={[styles.language, { top: insets.top + ms(20) }]}
        onPress={() => setLanguageOpen(true)}
        hitSlop={12}
        accessibilityRole="button"
        accessibilityLabel={t('changeLanguage')}
      >
        <LanguageIcon width={ms(30)} height={ms(30)} />
      </Pressable>

      <View style={[styles.dots, { bottom: insets.bottom + ms(80) }]}>
        {SLIDES.map((slide, index) => (
          <View key={slide.title} style={[styles.dot, index === page && styles.dotActive]} />
        ))}
      </View>

      <Pressable style={[styles.button, { bottom: insets.bottom + ms(15) }]} onPress={dismissWelcome}>
        <Text style={styles.buttonText}>Get Started For Free</Text>
      </Pressable>

      <LanguagePickerModal
        visible={languageOpen}
        selected={i18n.language as LanguageCode}
        onSelect={code => {
          void setAppLanguage(code);
          setLanguageOpen(false);
        }}
        onCancel={() => setLanguageOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.white },
  slide: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingBottom: ms(60) },
  title: { fontSize: sp(19), fontWeight: '700', color: COLORS.textBlack, textAlign: 'center', marginTop: ms(16) },
  text: { fontSize: sp(14), color: COLORS.darkGray, textAlign: 'center', marginTop: ms(16), paddingHorizontal: ms(20) },
  language: { position: 'absolute', right: ms(20) },
  dots: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', justifyContent: 'center' },
  dot: { width: ms(8), height: ms(8), borderRadius: ms(4), marginHorizontal: ms(3), backgroundColor: '#d1395c' },
  dotActive: { backgroundColor: '#f98da5' },
  button: {
    position: 'absolute',
    right: ms(100),
    left: ms(100),
    paddingVertical: ms(15),
    paddingHorizontal: ms(30),
    borderRadius: ms(34),
    backgroundColor: COLORS.primary,
    alignItems: 'center',
  },
  buttonText: { color: COLORS.white, fontSize: sp(12), fontWeight: '500' },
});
