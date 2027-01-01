// src/components/PhonePrefix.tsx
//
// The "+91 |" that sits in front of the number inside a phone field (Java: the TextInputLayout
// prefix). Put it before the TextInput in a row.
import React from 'react';
import {StyleSheet, Text, View, type StyleProp, type TextStyle} from 'react-native';
import {COLORS} from '../theme/theme';
import {ms, sp} from '../utils/responsive';
import {getCountryCodeDigits} from '../utils/phone';

type Props = {countryCode?: string | null; style?: StyleProp<TextStyle>};

const PhonePrefix = ({countryCode, style}: Props) => (
  <Text style={[styles.prefix, style]}>{`+${getCountryCodeDigits(countryCode)} |`}</Text>
);

const styles = StyleSheet.create({
  prefix: {fontSize: sp(16), color: COLORS.lightGray, marginRight: ms(8)},
});

export default PhonePrefix;

// For fields whose border is drawn by the TextInput itself (OutlinedInput etc.): the prefix
// floats over the field's left edge and the field gets `phonePrefixPadding` of left padding.
export const phonePrefixPadding = (left: number, countryCode?: string | null): number =>
  left + `+${getCountryCodeDigits(countryCode)} |`.length * sp(16) * 0.5 + ms(8);

// `bottom`: space under the input inside the same wrapper (e.g. the field's marginBottom), so the
// prefix stays centred on the input itself and not on the input plus that space.
export const PhonePrefixOverlay = ({left, countryCode, bottom = 0}: {left: number; countryCode?: string | null; bottom?: number}) => (
  <View pointerEvents="none" style={[overlayStyles.overlay, {left, bottom}]}>
    <PhonePrefix countryCode={countryCode} style={overlayStyles.noMargin} />
  </View>
);

const overlayStyles = StyleSheet.create({
  overlay: {position: 'absolute', top: 0, bottom: 0, justifyContent: 'center'},
  noMargin: {marginRight: 0},
});
