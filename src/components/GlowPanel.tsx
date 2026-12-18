import React from 'react';
import { StyleSheet, View, type ViewProps } from 'react-native';
import { metrics, palette, radius } from '../theme/theme';

// A panel: one flat surface, a 1px hairline frame, 14px corners. `lit` and `grid` are accepted for
// older call sites and ignored: the lean theme draws no accent lines or blueprint grid.
export function GlowPanel({
  lit: _lit,
  grid: _grid,
  style,
  children,
  ...rest
}: ViewProps & { lit?: boolean; grid?: boolean }) {
  return (
    <View {...rest} style={[styles.panel, style]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    backgroundColor: palette.surface,
    borderRadius: radius.panel,
    borderWidth: metrics.hairlineWidth,
    borderColor: palette.panelBorder,
    overflow: 'hidden',
  },
});
