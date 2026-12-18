import React from 'react';
import { StyleSheet, View } from 'react-native';
import { palette, space } from '../theme/theme';
import { DrsText } from './DrsText';

// Shown on every screen while the UI runs on stand-in data instead of the native engine.
// theme_guide.md rule 6: every claim on screen is true, so made-up machines must say so.
export function PreviewBadge() {
  return (
    <View style={styles.badge} accessible accessibilityLabel="Preview. The machines and sessions shown are sample data.">
      <View style={styles.dot} />
      <DrsText role="eyebrow" color={palette.statusAway}>
        Preview · sample data
      </DrsText>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    alignSelf: 'flex-start',
    paddingHorizontal: space.md,
    height: 28,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: palette.statusAway,
    backgroundColor: palette.field,
  },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: palette.statusAway },
});
