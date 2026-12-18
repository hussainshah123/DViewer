import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import type { Peer } from '../core/types';
import { groupAddress, palette, radius, space, tiles } from '../theme/theme';
import { DrsIcon } from './DrsIcon';
import { DrsText } from './DrsText';
import { StatusDot } from './StatusDot';
import type { ViewMode } from '../state/AppState';

// HostCard.qml, three densities. The tile density gets the machine's gradient tile (theme_guide.md
// "Tiles") as a small badge, so machines are recognisable at a glance without reading digits.
export function HostCard({
  peer,
  mode,
  onPress,
  onRemove,
}: {
  peer: Peer;
  mode: ViewMode;
  onPress: () => void;
  onRemove?: () => void;
}) {
  const t = tiles[peer.tile];
  const name = peer.hostName || 'Unnamed machine';
  const status = peer.online ? 'Online' : 'Offline';
  const label = `${name}, address ${groupAddress(peer.target)}`;

  const badge = (size: number) => (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id={`g${peer.target}`} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={t.from} />
            <Stop offset="1" stopColor={t.to} />
          </LinearGradient>
        </Defs>
        <Rect width={size} height={size} rx={radius.field} fill={`url(#g${peer.target})`} />
      </Svg>
      <View style={styles.badgeIcon}>
        <DrsIcon name={peer.os === 'mac' ? 'monitor' : 'monitor'} size={size * 0.55} color={t.ink} />
      </View>
    </View>
  );

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint="Connects to this machine"
      onPress={onPress}
      onLongPress={onRemove}
      style={({ pressed }) => [
        styles.card,
        mode === 'list' && styles.list,
        pressed && { backgroundColor: palette.pressed, borderColor: palette.signalDim },
      ]}>
      {mode === 'list' ? (
        <>
          <StatusDot state={peer.online ? 'online' : 'offline'} label={status} showLabel={false} />
          <DrsText role="body" numberOfLines={1} style={{ flex: 1 }}>
            {name}
          </DrsText>
          <DrsText role="mono" color={palette.textSecondary}>
            {groupAddress(peer.target)}
          </DrsText>
        </>
      ) : (
        <View style={styles.row}>
          {badge(mode === 'tiles' ? 48 : 36)}
          <View style={{ flex: 1, gap: mode === 'tiles' ? space.xs : 2 }}>
            <StatusDot state={peer.online ? 'online' : 'offline'} label={status} />
            <DrsText role="heading" numberOfLines={1}>
              {name}
            </DrsText>
            <DrsText role="mono" color={palette.textSecondary}>
              {groupAddress(peer.target)}
            </DrsText>
          </View>
          <DrsIcon name="chevronRight" color={palette.textMuted} />
        </View>
      )}
      {onRemove && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Forget this machine"
          hitSlop={10}
          onPress={onRemove}
          style={({ pressed }) => [styles.remove, pressed && { backgroundColor: palette.pressed }]}>
          <DrsIcon name="close" size={14} color={palette.textSecondary} />
        </Pressable>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: palette.raised,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: palette.panelBorder,
    padding: space.lg,
  },
  list: { flexDirection: 'row', alignItems: 'center', gap: space.lg, paddingVertical: space.md, minHeight: 52 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  badgeIcon: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  remove: {
    position: 'absolute',
    top: space.xs,
    right: space.xs,
    width: 28,
    height: 28,
    borderRadius: radius.button,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
