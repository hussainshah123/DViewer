import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { palette, radius, space } from '../theme/theme';
import { DrsIcon } from './DrsIcon';
import { DrsText } from './DrsText';
import { useReducedMotion } from '../state/useReducedMotion';

// ConnectLink.qml: "This phone" and "Partner" as two machine tiles, a dashed track between them
// with a packet travelling across while working, a solid line once linked, and a broken track with
// an x when it failed.
export function ConnectLink({ phase }: { phase: 'working' | 'linked' | 'failed' }) {
  const reduced = useReducedMotion();
  const [trackW, setTrackW] = useState(0);
  const t = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (phase !== 'working' || reduced || trackW === 0) {
      t.stopAnimation();
      return;
    }
    t.setValue(0);
    const loop = Animated.loop(
      Animated.timing(t, { toValue: 1, duration: 1600, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
    );
    loop.start();
    return () => loop.stop();
  }, [phase, reduced, trackW, t]);

  const tint = phase === 'failed' ? palette.statusError : palette.signal;
  const dashes = Math.max(0, Math.floor(trackW / 14));

  const tile = (lit: boolean, label: string) => (
    <View style={{ alignItems: 'center', gap: space.xs }}>
      <View style={[styles.tile, lit ? styles.lit : styles.unlit]}>
        <DrsIcon name="monitor" size={34} strokeWidth={1.3} color={lit ? palette.signalBright : palette.textMuted} />
      </View>
      <DrsText role="label" color={palette.textMuted}>
        {label}
      </DrsText>
    </View>
  );

  return (
    <View style={styles.wrap}>
      {tile(true, 'This phone')}
      <View style={styles.track} onLayout={e => setTrackW(e.nativeEvent.layout.width)}>
        {phase === 'linked' ? (
          <View style={[styles.solid, { backgroundColor: tint }]} />
        ) : (
          <View style={styles.dashRow}>
            {Array.from({ length: dashes }, (_, i) => {
              const centre = (i * 14 + 4) / trackW;
              const hidden = phase === 'failed' && centre > 0.42 && centre < 0.58;
              return <View key={i} style={[styles.dash, { backgroundColor: tint, opacity: hidden ? 0 : 0.6 }]} />;
            })}
          </View>
        )}
        {phase === 'working' && trackW > 0 && (
          <Animated.View
            style={[
              styles.packet,
              { transform: [{ translateX: t.interpolate({ inputRange: [0, 1], outputRange: [0, trackW - 22] }) }] },
            ]}>
            <View style={styles.packetDot} />
          </Animated.View>
        )}
        {phase === 'failed' && (
          <View style={styles.cross}>
            <DrsText role="heading" color={palette.statusError}>
              ×
            </DrsText>
          </View>
        )}
      </View>
      {tile(phase === 'linked', 'Partner')}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', alignItems: 'flex-start', alignSelf: 'stretch', maxWidth: 360 },
  tile: { width: 64, height: 64, borderRadius: radius.panel, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  lit: { backgroundColor: palette.signalFaint, borderColor: palette.signalDim },
  unlit: { backgroundColor: palette.field, borderColor: palette.panelBorder },
  track: { flex: 1, height: 64, marginHorizontal: space.md, justifyContent: 'center' },
  solid: { height: 2, borderRadius: 1 },
  dashRow: { flexDirection: 'row', gap: 6, overflow: 'hidden' },
  dash: { width: 8, height: 2, borderRadius: 1 },
  packet: {
    position: 'absolute',
    left: 0,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: palette.signalDim,
    opacity: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  packetDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: palette.signalBright },
  cross: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
});
