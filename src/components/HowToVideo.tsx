// The red "How to ... ?" line under a form's header. Tapping it plays the video in place.
import React, {useState} from 'react';
import {Pressable, StyleProp, StyleSheet, Text, View, ViewStyle} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {COLORS} from '../theme/theme';
import {ms, sp} from '../utils/responsive';
import YouTubeEmbed from './YouTubeEmbed';

const HowToVideo = ({label, videoId, style, action}: {
  label: string;
  videoId: string;
  style?: StyleProp<ViewStyle>;
  /** Shown to the right of the label, above the player. */
  action?: React.ReactNode;
}) => {
  const [open, setOpen] = useState(false);
  return (
    <View style={[styles.container, style]}>
      <View style={styles.row}>
        <Pressable style={styles.toggle} hitSlop={8} onPress={() => setOpen(previous => !previous)}>
          <View style={styles.playIcon}>
            <Ionicons name={open ? 'close' : 'play'} size={ms(11)} color="#FFFFFF" />
          </View>
          <Text style={styles.label}>{label}</Text>
        </Pressable>
        {action}
      </View>
      {open ? <YouTubeEmbed videoId={videoId} style={styles.video} /> : null}
    </View>
  );
};

export default HowToVideo;

const styles = StyleSheet.create({
  container: {marginBottom: ms(20)},
  row: {flexDirection: 'row', alignItems: 'center'},
  toggle: {flex: 3, flexDirection: 'row', alignItems: 'center'},
  playIcon: {
    width: ms(20),
    height: ms(20),
    borderRadius: ms(10),
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: ms(10),
  },
  label: {color: COLORS.primary, fontSize: sp(14), flexShrink: 1},
  video: {marginTop: ms(20), borderRadius: ms(10)},
});
