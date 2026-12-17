// The "how to" video button of Android's forms (FieldWeb/YouTube/*Activity).
import React from 'react';
import {Linking, Pressable, StyleProp, StyleSheet, ViewStyle} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {ms} from '../utils/responsive';

export const HELP_VIDEOS = {
  addTask: 'RxgfEcZznXQ',
  amc: 'B3QxcBMYIao',
  enquiry: 'zimnHmk5ua8',
  addItem: 'axtaNe4juCA',
  addTechnician: 'maDuSmRQXeU',
  balance: '80rYRL_syGk',
};

export const openHelpVideo = (videoId: string) => {
  Linking.openURL(`https://www.youtube.com/watch?v=${videoId}`).catch(() => {});
};

const HelpVideoButton = ({videoId, color = '#FFFFFF', style}: {
  videoId: string;
  color?: string;
  style?: StyleProp<ViewStyle>;
}) => (
  <Pressable style={[styles.button, style]} hitSlop={8} onPress={() => openHelpVideo(videoId)}>
    <Ionicons name="logo-youtube" size={ms(24)} color={color} />
  </Pressable>
);

export default HelpVideoButton;

const styles = StyleSheet.create({button: {marginLeft: 'auto', marginRight: ms(14)}});
