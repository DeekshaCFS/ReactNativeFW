// An inline 16:9 YouTube player.
import React from 'react';
import {StyleProp, StyleSheet, View, ViewStyle} from 'react-native';
import {WebView} from 'react-native-webview';

// YouTube refuses to play (error 153) without a referrer that identifies the app.
const APP_ORIGIN = 'https://com.corefield.fieldweb';

const buildHtml = (videoId: string) => `<!DOCTYPE html>
<html>
<head><meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1"></head>
<body style="margin:0;background:#000">
<iframe style="position:absolute;width:100%;height:100%;border:0"
  src="https://www.youtube.com/embed/${videoId}?playsinline=1&rel=0"
  title="YouTube video player"
  allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
  referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>
</body>
</html>`;

const YouTubeEmbed = ({videoId, style}: {videoId: string; style?: StyleProp<ViewStyle>}) => (
  <View style={[styles.frame, style]}>
    <WebView
      style={styles.player}
      originWhitelist={['*']}
      source={{html: buildHtml(videoId), baseUrl: APP_ORIGIN}}
      allowsInlineMediaPlayback
      allowsFullscreenVideo
      scrollEnabled={false}
    />
  </View>
);

export default YouTubeEmbed;

const styles = StyleSheet.create({
  frame: {width: '100%', aspectRatio: 16 / 9, overflow: 'hidden', backgroundColor: '#000'},
  player: {flex: 1, backgroundColor: '#000'},
});
