import React from 'react';
import { StyleSheet, View, type ViewProps } from 'react-native';
import Svg, { Defs, LinearGradient, Line, Rect, Stop, Pattern } from 'react-native-svg';
import { metrics, palette, radius } from '../theme/theme';

// A panel: the panelTop -> panelBottom gradient, a 1px panelBorder frame, 14px corners. `lit` adds
// the faint accent line along the top edge (the access card); `grid` draws the blueprint grid used
// only behind the radar.
export function GlowPanel({
  lit = false,
  grid = false,
  style,
  children,
  ...rest
}: ViewProps & { lit?: boolean; grid?: boolean }) {
  return (
    <View {...rest} style={[styles.panel, style]}>
      <Svg style={StyleSheet.absoluteFill} preserveAspectRatio="none">
        <Defs>
          <LinearGradient id="panel" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={palette.panelTop} />
            <Stop offset="1" stopColor={palette.panelBottom} />
          </LinearGradient>
          <LinearGradient id="lit" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor={palette.accent} stopOpacity="0" />
            <Stop offset="0.5" stopColor={palette.accent} stopOpacity="0.6" />
            <Stop offset="1" stopColor={palette.accent} stopOpacity="0" />
          </LinearGradient>
          <Pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
            <Line x1="0" y1="0" x2="40" y2="0" stroke={palette.gridLine} strokeWidth="1" />
            <Line x1="0" y1="0" x2="0" y2="40" stroke={palette.gridLine} strokeWidth="1" />
          </Pattern>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#panel)" />
        {grid && <Rect x="7" y="7" width="100%" height="100%" fill="url(#grid)" opacity={0.9} />}
        {lit && <Rect x="20%" y="1" width="60%" height="1.2" fill="url(#lit)" />}
      </Svg>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    borderRadius: radius.panel,
    borderWidth: metrics.hairlineWidth,
    borderColor: palette.panelBorder,
    overflow: 'hidden',
  },
});
