import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View, type LayoutRectangle } from 'react-native';
import { metrics, motion, palette, space } from '../theme/theme';
import { DrsIcon, type IconName } from './DrsIcon';
import { DrsText } from './DrsText';
import { useReducedMotion } from '../state/useReducedMotion';

// TabStrip.qml: label + live count, one shared 3px accent underline that slides between tabs in
// 140ms, and a hairline under the whole strip. "beacon" is the strip's own ring-and-dot glyph.
export function TabStrip({
  titles,
  icons,
  index,
  onSelect,
}: {
  titles: string[];
  icons: (IconName | 'beacon')[];
  index: number;
  onSelect: (i: number) => void;
}) {
  const reduced = useReducedMotion();
  const [layouts, setLayouts] = useState<LayoutRectangle[]>([]);
  const x = useRef(new Animated.Value(0)).current;
  const w = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const l = layouts[index];
    if (!l) {
      return;
    }
    const d = reduced ? 0 : motion.medium;
    const ease = Easing.out(Easing.cubic);
    Animated.parallel([
      Animated.timing(x, { toValue: l.x, duration: d, easing: ease, useNativeDriver: false }),
      Animated.timing(w, { toValue: l.width, duration: d, easing: ease, useNativeDriver: false }),
    ]).start();
  }, [index, layouts, reduced, x, w]);

  return (
    <View style={styles.strip} accessibilityRole="tablist">
      {titles.map((t, i) => {
        const cur = i === index;
        const icon = icons[i];
        return (
          <Pressable
            key={i}
            accessibilityRole="tab"
            accessibilityState={{ selected: cur }}
            onPress={() => onSelect(i)}
            onLayout={e => {
              const l = e.nativeEvent.layout;
              setLayouts(prev => {
                const n = [...prev];
                n[i] = l;
                return n;
              });
            }}
            style={styles.tab}>
            {icon === 'beacon' ? (
              <View style={[styles.beacon, cur && styles.beaconCur]}>
                <View style={[styles.beaconDot, { backgroundColor: cur ? palette.accent : palette.textMuted }]} />
              </View>
            ) : (
              <DrsIcon name={icon} size={20} color={cur ? palette.accent : palette.textSecondary} />
            )}
            <DrsText
              role="tab"
              color={cur ? palette.textPrimary : palette.textSecondary}
              style={cur ? styles.curText : undefined}>
              {t}
            </DrsText>
          </Pressable>
        );
      })}
      <Animated.View style={[styles.underline, { left: x, width: w }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  strip: {
    height: metrics.tabBarHeight,
    flexDirection: 'row',
    gap: space.sm,
    borderBottomWidth: 1,
    borderBottomColor: palette.hairline,
  },
  tab: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.md },
  curText: { fontWeight: '600' },
  underline: {
    position: 'absolute',
    bottom: -1,
    height: 3,
    borderRadius: 1.5,
    backgroundColor: palette.accent,
  },
  beacon: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: palette.textMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  beaconCur: { backgroundColor: palette.accentWash, borderColor: palette.accentGlow },
  beaconDot: { width: 10, height: 10, borderRadius: 5 },
});
