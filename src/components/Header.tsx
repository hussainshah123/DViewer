import React from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import type { SessionSnapshot } from '../core/types';
import { groupAddress, metrics, palette, radius, space } from '../theme/theme';
import { DrsIcon } from './DrsIcon';
import { DrsText } from './DrsText';
import { StatusDot } from './StatusDot';

export type Screen = { kind: 'launcher' } | { kind: 'settings' } | { kind: 'session'; id: string };

// Main.qml's window header, for a phone: the brand tab, one tab per open session (scrolls
// sideways), and a settings button. The network badge moves into the launcher, where there is room.
export function Header({
  screen,
  sessions,
  onSelect,
  onCloseSession,
}: {
  screen: Screen;
  sessions: SessionSnapshot[];
  onSelect: (s: Screen) => void;
  onCloseSession: (id: string) => void;
}) {
  const onLauncher = screen.kind === 'launcher';
  return (
    <View style={styles.header}>
      <Pressable
        accessibilityRole="tab"
        accessibilityState={{ selected: onLauncher }}
        accessibilityLabel="DViewer, home"
        onPress={() => onSelect({ kind: 'launcher' })}
        style={styles.brand}>
        {onLauncher && (
          <Svg style={StyleSheet.absoluteFill}>
            <Defs>
              <LinearGradient id="wash" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={palette.accent} stopOpacity={0} />
                <Stop offset="1" stopColor={palette.accent} stopOpacity={0.14} />
              </LinearGradient>
            </Defs>
            <Rect width="100%" height="100%" fill="url(#wash)" />
          </Svg>
        )}
        <DrsIcon name="logo" size={28} strokeWidth={1.3} color={palette.accent} />
        <DrsText role="title">DViewer</DrsText>
        {onLauncher && <View style={styles.brandLine} />}
      </Pressable>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs} style={{ flex: 1 }}>
        {sessions.map(s => {
          const cur = screen.kind === 'session' && screen.id === s.id;
          const state =
            s.phase === 'connected' ? 'online' : s.phase === 'failed' ? 'error' : s.phase === 'ended' ? 'offline' : 'away';
          return (
            <Pressable
              key={s.id}
              accessibilityRole="tab"
              accessibilityState={{ selected: cur }}
              onPress={() => onSelect({ kind: 'session', id: s.id })}
              style={styles.tab}>
              <StatusDot state={state} label={s.phase} showLabel={false} />
              <DrsText role="mono" color={cur ? palette.accent : palette.textSecondary}>
                {/^\d{10}$/.test(s.target) ? groupAddress(s.target) : 'Session'}
              </DrsText>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close session"
                hitSlop={10}
                onPress={() => onCloseSession(s.id)}
                style={({ pressed }) => [styles.close, pressed && { backgroundColor: palette.pressed }]}>
                <DrsIcon name="close" size={12} strokeWidth={2} color={cur ? palette.textSecondary : palette.textMuted} />
              </Pressable>
              {cur && <View style={styles.tabLine} />}
            </Pressable>
          );
        })}
      </ScrollView>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Settings"
        onPress={() => onSelect({ kind: 'settings' })}
        style={({ pressed }) => [
          styles.settings,
          screen.kind === 'settings' && { borderColor: palette.accentGlow, backgroundColor: palette.accentWash },
          pressed && { backgroundColor: palette.raised },
        ]}>
        <DrsIcon name="gear" size={20} color={screen.kind === 'settings' ? palette.accent : palette.textPrimary} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    height: metrics.headerHeight,
    backgroundColor: palette.chrome,
    borderBottomWidth: 1,
    borderBottomColor: palette.hairline,
    flexDirection: 'row',
    alignItems: 'stretch',
    paddingHorizontal: space.sm,
    gap: space.xs,
  },
  brand: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.md },
  brandLine: { position: 'absolute', left: 0, right: 0, bottom: -1, height: metrics.brandUnderline, backgroundColor: palette.accent },
  tabs: { alignItems: 'stretch', gap: space.xs },
  tab: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingLeft: space.md, paddingRight: space.xs },
  tabLine: { position: 'absolute', left: 0, right: 0, bottom: -1, height: 2, backgroundColor: palette.accent },
  close: { width: 28, height: 28, borderRadius: radius.button, alignItems: 'center', justifyContent: 'center' },
  settings: {
    alignSelf: 'center',
    width: 44,
    height: 44,
    borderRadius: radius.field,
    borderWidth: 1,
    borderColor: palette.panelBorder,
    backgroundColor: palette.field,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
