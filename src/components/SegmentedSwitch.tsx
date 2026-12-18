import React from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import { palette, radius, space } from '../theme/theme';
import { DrsIcon, type IconName } from './DrsIcon';
import { DrsText } from './DrsText';

// SegmentedSwitch.qml: a recessed `field` well with one segment per option. Selected: accentWash
// fill, accentGlow frame, accent glyph. Controlled: it reports a choice and never changes itself.
export function SegmentedSwitch({
  titles,
  icons,
  index,
  onSelect,
  compact = false,
  style,
}: {
  titles: string[];
  icons?: IconName[];
  index: number;
  onSelect: (i: number) => void;
  compact?: boolean;
  style?: ViewStyle;
}) {
  return (
    <View style={[styles.well, style]} accessibilityRole="tablist">
      {titles.map((t, i) => {
        const sel = i === index;
        return (
          <Pressable
            key={t}
            accessibilityRole="tab"
            accessibilityState={{ selected: sel }}
            accessibilityLabel={t}
            onPress={() => onSelect(i)}
            style={({ pressed }) => [
              styles.seg,
              compact && styles.segCompact,
              sel ? styles.sel : pressed ? styles.press : null,
            ]}>
            {icons?.[i] && (
              <DrsIcon name={icons[i]} color={sel ? palette.accent : palette.textSecondary} />
            )}
            {!(compact && icons?.[i]) && (
              <DrsText role="body" color={sel ? palette.textPrimary : palette.textSecondary}>
                {t}
              </DrsText>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  well: {
    flexDirection: 'row',
    backgroundColor: palette.field,
    borderColor: palette.panelBorder,
    borderWidth: 1,
    borderRadius: radius.field,
    padding: space.xs,
    gap: space.xs,
    alignSelf: 'flex-start',
  },
  seg: {
    minHeight: 36,
    paddingHorizontal: space.md,
    borderRadius: radius.button,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    borderWidth: 1,
    borderColor: palette.transparent,
  },
  segCompact: { minWidth: 40, paddingHorizontal: space.sm },
  sel: { backgroundColor: palette.accentWash, borderColor: palette.accentGlow },
  press: { backgroundColor: palette.raised },
});
