// Finger-drawn signature pad (used by task closure and task checklists).
import React, {useEffect, useRef, useState} from 'react';
import {GestureResponderEvent, PanResponder, StyleSheet, View} from 'react-native';
import Svg, {Path} from 'react-native-svg';
import {COLORS} from '../theme/theme';
import {vs, ms} from '../utils/responsive';
import {withKeys} from '../utils/listKeys';

export interface SignaturePath {
  points: { x: number; y: number }[];
}

export const buildPathD = (points: { x: number; y: number }[]) => {
  if (points.length < 2) return '';
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length; i++) {
    d += ` L ${points[i].x} ${points[i].y}`;
  }
  return d;
};

// ─── Signature Pad ────────────────────────────────────────────────────────────

interface SignaturePadProps {
  paths: SignaturePath[];
  onPathsChange: (paths: SignaturePath[]) => void;
  height?: number;
  onSizeChange?: (size: { width: number; height: number }) => void;
  /** True while a finger is down on the pad, so the parent can lock its scrolling. */
  onDrawingChange?: (drawing: boolean) => void;
}

export function SignaturePad({ paths, onPathsChange, height = 160, onSizeChange, onDrawingChange }: SignaturePadProps) {
  const currentPathRef = useRef<{ x: number; y: number }[]>([]);
  const pathsRef = useRef(paths);
  const [, forceUpdate] = useState(0);

  // Always the latest props, so the PanResponder (created once) never calls a stale callback.
  const onPathsChangeRef = useRef(onPathsChange);
  const onDrawingChangeRef = useRef(onDrawingChange);
  onPathsChangeRef.current = onPathsChange;
  onDrawingChangeRef.current = onDrawingChange;
  pathsRef.current = paths;

  const finishStroke = () => {
    const points = currentPathRef.current;
    currentPathRef.current = [];
    if (points.length > 0) {
      // A single tap becomes a dot (round line cap on a zero-length segment).
      const stroke = points.length === 1 ? [points[0], points[0]] : points;
      const next = [...pathsRef.current, { points: stroke }];
      pathsRef.current = next;
      onPathsChangeRef.current(next);
    }
    onDrawingChangeRef.current?.(false);
    forceUpdate(n => n + 1);
  };

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      // On iOS the enclosing ScrollView / sheet gesture would otherwise take the touch over
      // mid-stroke and cut the signature short.
      onPanResponderTerminationRequest: () => false,
      onShouldBlockNativeResponder: () => true,
      onPanResponderGrant: (evt: GestureResponderEvent) => {
        onDrawingChangeRef.current?.(true);
        const { locationX, locationY } = evt.nativeEvent;
        currentPathRef.current = [{ x: locationX, y: locationY }];
        forceUpdate(n => n + 1);
      },
      onPanResponderMove: (evt: GestureResponderEvent) => {
        const { locationX, locationY } = evt.nativeEvent;
        currentPathRef.current = [...currentPathRef.current, { x: locationX, y: locationY }];
        forceUpdate(n => n + 1);
      },
      onPanResponderRelease: finishStroke,
      onPanResponderTerminate: finishStroke,
    })
  ).current;

  // The parent cleared the signature: drop any half-drawn stroke too.
  useEffect(() => {
    if (paths.length === 0 && currentPathRef.current.length > 0) {
      currentPathRef.current = [];
      onDrawingChangeRef.current?.(false);
      forceUpdate(n => n + 1);
    }
  }, [paths]);

  return (
    <View
      style={[sigStyles.padContainer, { height }]}
      onLayout={e => onSizeChange?.(e.nativeEvent.layout)}
      {...panResponder.panHandlers}
    >
      {/* pointerEvents none: touches must land on the container View, otherwise iOS reports
          locationX/Y relative to the Svg's child nodes and the stroke jumps around. */}
      <Svg width="100%" height="100%" style={StyleSheet.absoluteFill} pointerEvents="none">
        {withKeys(paths).map(({ item: path, key: idxKey }) => (
          <Path
            key={idxKey}
            d={buildPathD(path.points)}
            stroke="#1C1C1E"
            strokeWidth={2.2}
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}
        {currentPathRef.current.length > 1 && (
          <Path
            d={buildPathD(currentPathRef.current)}
            stroke="#1C1C1E"
            strokeWidth={2.2}
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
      </Svg>
    </View>
  );
}

const sigStyles = StyleSheet.create({
  padContainer: {
    backgroundColor: COLORS.white,
    overflow: 'hidden',
    marginTop: vs(6),
    position: 'relative',
    borderWidth: 1,
    borderColor: '#D0D5DD',
    borderRadius: ms(4),
  },
});
