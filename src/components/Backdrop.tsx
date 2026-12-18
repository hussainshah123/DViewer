// The app's backdrop: black at the top falling into electric blue, with soft pools of light that
// drift slowly behind the translucent panels. Native-driver transforms only, so it costs the JS
// thread nothing; under the system's reduced-motion setting it holds still.

import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Easing,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import Svg, {
  Defs,
  LinearGradient,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';
import { useReducedMotion } from '../state/useReducedMotion';
import { motion, palette } from '../theme/theme';

function Pool({
  color,
  size,
  opacity,
}: {
  color: string;
  size: number;
  opacity: number;
}) {
  const id = `pool${color.replace('#', '')}`;
  return (
    <Svg width={size} height={size}>
      <Defs>
        <RadialGradient id={id} cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor={color} stopOpacity={opacity} />
          <Stop offset="0.55" stopColor={color} stopOpacity={opacity * 0.35} />
          <Stop offset="1" stopColor={color} stopOpacity="0" />
        </RadialGradient>
      </Defs>
      <Rect width={size} height={size} fill={`url(#${id})`} />
    </Svg>
  );
}

function useLoop(duration: number, still: boolean, delay = 0) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (still) {
      v.setValue(0.5);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(v, {
          toValue: 1,
          duration,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(v, {
          toValue: 0,
          duration,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [v, duration, still, delay]);
  return v;
}

export function Backdrop() {
  const { width, height } = useWindowDimensions();
  const still = useReducedMotion();
  const a = useLoop(motion.driftMs, still);
  const b = useLoop(motion.driftMs * 1.3, still, 1200);
  const c = useLoop(motion.driftMs * 0.8, still, 600);
  const big = Math.max(width, height) * 0.9;

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg style={StyleSheet.absoluteFill} preserveAspectRatio="none">
        <Defs>
          <LinearGradient id="bg" x1="0" y1="0" x2="0.35" y2="1">
            <Stop offset="0" stopColor={palette.backdropTop} />
            <Stop offset="0.45" stopColor={palette.backdropMid} />
            <Stop offset="1" stopColor={palette.backdropBottom} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#bg)" />
      </Svg>

      {/* A wide blue pool low on the screen, breathing in and out. */}
      <Animated.View
        style={[
          styles.pool,
          {
            left: -big * 0.3,
            top: height * 0.55,
            opacity: a.interpolate({
              inputRange: [0, 1],
              outputRange: [0.55, 1],
            }),
            transform: [
              {
                translateX: a.interpolate({
                  inputRange: [0, 1],
                  outputRange: [-width * 0.08, width * 0.12],
                }),
              },
              {
                scale: a.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.9, 1.08],
                }),
              },
            ],
          },
        ]}
      >
        <Pool color={palette.glowBlue} size={big} opacity={0.55} />
      </Animated.View>

      {/* Cyan pool drifting across the middle. */}
      <Animated.View
        style={[
          styles.pool,
          {
            left: width * 0.35,
            top: height * 0.18,
            opacity: b.interpolate({
              inputRange: [0, 1],
              outputRange: [0.35, 0.75],
            }),
            transform: [
              {
                translateX: b.interpolate({
                  inputRange: [0, 1],
                  outputRange: [width * 0.15, -width * 0.2],
                }),
              },
              {
                translateY: b.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0, height * 0.12],
                }),
              },
            ],
          },
        ]}
      >
        <Pool color={palette.glowCyan} size={big * 0.7} opacity={0.32} />
      </Animated.View>

      {/* Violet hint near the top so the black is not flat. */}
      <Animated.View
        style={[
          styles.pool,
          {
            left: -big * 0.25,
            top: -big * 0.35,
            opacity: c.interpolate({
              inputRange: [0, 1],
              outputRange: [0.25, 0.55],
            }),
            transform: [
              {
                translateX: c.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0, width * 0.25],
                }),
              },
            ],
          },
        ]}
      >
        <Pool color={palette.glowViolet} size={big * 0.8} opacity={0.3} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  pool: { position: 'absolute' },
});
