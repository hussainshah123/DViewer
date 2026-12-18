import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, {
  Circle,
  Defs,
  G,
  Line,
  Path,
  RadialGradient,
  Stop,
} from 'react-native-svg';
import { metrics, motion, palette } from '../theme/theme';
import { DrsIcon } from './DrsIcon';
import { useReducedMotion } from '../state/useReducedMotion';

// The discovery radar from RadarScene.qml: a disc drawn flat and squashed by the 0.56 tilt, a
// rotating sweep, two expanding pulse rings and six upright node pads. Cool (cyan) on the left,
// warm (accent) on the right. Lit (blue) only while the app is really listening — LAN discovery, or
// waiting for a computer to ask; otherwise it greys out and idles at half speed. On top of the
// desktop's sweep and pulses: the outer rings counter-rotate, each node pings as the sweep edge
// crosses it, and the core breathes. Loops run on the native driver, never per-frame JS, and all
// of it stops under the system's reduced-motion setting.

const TILT = metrics.radarTilt;
const NODE_DEG = [-148, -32, 180, 0, 148, 32];
const toRad = (d: number) => (d * Math.PI) / 180;

function arcPath(cx: number, cy: number, r: number, a0: number, a1: number) {
  const x0 = cx + r * Math.cos(a0);
  const y0 = cy + r * Math.sin(a0);
  const x1 = cx + r * Math.cos(a1);
  const y1 = cy + r * Math.sin(a1);
  const large = a1 - a0 > Math.PI ? 1 : 0;
  return `M${x0} ${y0} A${r} ${r} 0 ${large} 1 ${x1} ${y1}`;
}

function rgba(hex: string, a: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

export function RadarScene({
  width,
  height,
  active,
  backdrop = false,
}: {
  width: number;
  height: number;
  active: boolean;
  // Full-screen background: drawn face-on (no tilt) and sized to the screen, not a panel.
  backdrop?: boolean;
}) {
  const reduced = useReducedMotion();
  const animate = !reduced;
  // Idle (nothing listening) runs at half speed so the panel never looks busier than the app is.
  // The background radar always shows its lit colours; only the speed says whether it's listening.
  const lit = active || backdrop;
  const pace = active ? 1 : 2;

  // Same sizing rule as the desktop, with a wider share of the width on a narrow phone panel.
  const share = width < 520 ? 0.82 : 0.6;
  const tilt = backdrop ? 1 : TILT;
  const D = backdrop
    ? Math.min(0.78 * width, 0.8 * height)
    : Math.max(160, Math.min(share * width, (height - 32) / (TILT + 0.1), 640));
  const R = D / 2;
  const ring = lit ? palette.signal : palette.textMuted;
  const warm = lit ? palette.accent : palette.textDisabled;
  const glyph = lit ? palette.signalBright : palette.textMuted;

  const sweep = useRef(new Animated.Value(0)).current;
  const pulseA = useRef(new Animated.Value(0)).current;
  const pulseB = useRef(new Animated.Value(0)).current;
  const orbit = useRef(new Animated.Value(0)).current;
  const breathe = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const all = [sweep, pulseA, pulseB, orbit, breathe];
    if (!animate) {
      all.forEach(v => v.stopAnimation());
      return;
    }
    const linear = (v: Animated.Value, ms: number) =>
      Animated.loop(
        Animated.timing(v, {
          toValue: 1,
          duration: ms,
          easing: Easing.linear,
          useNativeDriver: true,
        }),
      );
    all.forEach(v => v.setValue(0));
    const loops = [
      linear(sweep, motion.sweepMs * pace),
      linear(pulseA, motion.pulseMs * pace),
      linear(orbit, motion.driftMs * 3 * pace),
      Animated.loop(
        Animated.sequence([
          Animated.timing(breathe, {
            toValue: 1,
            duration: motion.pulseMs / 2,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
          Animated.timing(breathe, {
            toValue: 0,
            duration: motion.pulseMs / 2,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
        ]),
      ),
    ];
    loops.forEach(l => l.start());
    const second = linear(pulseB, motion.pulseMs * pace);
    const t = setTimeout(() => second.start(), (motion.pulseMs * pace) / 2);
    return () => {
      clearTimeout(t);
      loops.forEach(l => l.stop());
      second.stop();
      all.forEach(v => v.stopAnimation());
    };
  }, [animate, pace, sweep, pulseA, pulseB, orbit, breathe]);

  const disc = useMemo(() => {
    const c = R; // disc-local centre
    const parts: React.ReactNode[] = [];
    // Crosshair
    parts.push(
      <Line
        key="h"
        x1={c - 1.08 * R}
        y1={c}
        x2={c + 1.08 * R}
        y2={c}
        stroke={rgba(ring, 0.18)}
        strokeWidth={1}
      />,
      <Line
        key="v"
        x1={c}
        y1={c - 1.08 * R}
        x2={c}
        y2={c + 1.08 * R}
        stroke={rgba(ring, 0.18)}
        strokeWidth={1}
      />,
    );
    // Solid rings
    (
      [
        [0.985, 2.5, 0.85],
        [0.06, 2.5, 0.95],
        [0.13, 2, 0.8],
        [0.24, 1.5, 0.55],
        [0.34, 1.5, 0.45],
        [0.56, 1.5, 0.5],
      ] as const
    ).forEach(([r, w, a], i) =>
      parts.push(
        <Circle
          key={`r${i}`}
          cx={c}
          cy={c}
          r={r * R}
          stroke={rgba(ring, a)}
          strokeWidth={w}
          fill="none"
        />,
      ),
    );
    // Tick band: 180 ticks, every fifth major; warm on the right half.
    let ticks = '';
    let ticksWarm = '';
    let majors = '';
    let majorsWarm = '';
    for (let i = 0; i < 180; i++) {
      const a = (i / 180) * 2 * Math.PI;
      const major = i % 5 === 0;
      const r0 = (major ? 0.6 : 0.62) * R;
      const r1 = 0.7 * R;
      const seg = `M${c + r0 * Math.cos(a)} ${c + r0 * Math.sin(a)}L${
        c + r1 * Math.cos(a)
      } ${c + r1 * Math.sin(a)}`;
      const isWarm = Math.cos(a) > 0.05;
      if (major) {
        isWarm ? (majorsWarm += seg) : (majors += seg);
      } else {
        isWarm ? (ticksWarm += seg) : (ticks += seg);
      }
    }
    parts.push(
      <Path key="t1" d={ticks} stroke={rgba(ring, 0.5)} strokeWidth={1} />,
      <Path key="t2" d={ticksWarm} stroke={rgba(warm, 0.5)} strokeWidth={1} />,
      <Path key="t3" d={majors} stroke={rgba(ring, 0.9)} strokeWidth={2} />,
      <Path key="t4" d={majorsWarm} stroke={rgba(warm, 0.9)} strokeWidth={2} />,
    );
    // Spokes with junction dots
    NODE_DEG.forEach((deg, i) => {
      const a = toRad(deg);
      const col = Math.cos(a) > 0.5 && Math.sin(a) > 0 ? warm : ring;
      const p = (k: number) => [
        c + k * R * Math.cos(a),
        c + k * R * Math.sin(a),
      ];
      const [x0, y0] = p(0.24);
      const [x1, y1] = p(0.92);
      const [xm, ym] = p(0.56);
      parts.push(
        <G key={`s${i}`}>
          <Line
            x1={x0}
            y1={y0}
            x2={x1}
            y2={y1}
            stroke={rgba(col, 0.6)}
            strokeWidth={1.5}
          />
          <Circle cx={x0} cy={y0} r={0.014 * R} fill={col} />
          <Circle cx={xm} cy={ym} r={0.014 * R} fill={col} />
        </G>,
      );
    });
    parts.push(<Circle key="core" cx={c} cy={c} r={0.022 * R} fill={ring} />);
    return parts;
  }, [R, ring, warm]);

  // The layers that turn slowly: the arcs one way, the dashed ring the other.
  const arcs = useMemo(() => {
    const c = R;
    const parts: React.ReactNode[] = [];
    const P = Math.PI;
    (
      [
        [0.74, -0.42, 0.42, 3, 0.9, warm],
        [0.9, -0.32, 0.2, 2, 0.75, warm],
        [0.9, -0.72, -0.58, 2, 0.6, warm],
        [0.46, -0.25, 0.3, 2, 0.55, warm],
        [0.74, 0.6, 1.4, 2, 0.75, ring],
        [0.46, 0.7, 1.3, 2, 0.5, ring],
      ] as const
    ).forEach(([r, a0, a1, w, a, col], i) =>
      parts.push(
        <Path
          key={`a${i}`}
          d={arcPath(c, c, r * R, a0 * P, a1 * P)}
          stroke={rgba(col, a)}
          strokeWidth={w}
          strokeLinecap="round"
          fill="none"
        />,
      ),
    );
    return parts;
  }, [R, ring, warm]);

  const dashed = useMemo(() => {
    const c = R;
    const parts: React.ReactNode[] = [];
    // Dashed ring at 0.8R: 120 dashes, each pi/240 long.
    const circ = 2 * Math.PI * 0.8 * R;
    parts.push(
      <Circle
        key="dash"
        cx={c}
        cy={c}
        r={0.8 * R}
        stroke={rgba(ring, 0.45)}
        strokeWidth={1.2}
        fill="none"
        strokeDasharray={[circ / 240, circ / 240]}
      />,
    );
    return parts;
  }, [R, ring]);

  // The sweep wedge: 36 slices fading behind a bright leading edge at angle 0.
  const wedge = useMemo(() => {
    const c = R;
    const r = 0.97 * R;
    const span = Math.PI / 4;
    const out: React.ReactNode[] = [];
    for (let i = 0; i < 36; i++) {
      const a1 = -(i / 36) * span;
      const a0 = -((i + 1) / 36) * span;
      out.push(
        <Path
          key={i}
          d={`M${c} ${c}L${c + r * Math.cos(a0)} ${
            c + r * Math.sin(a0)
          }A${r} ${r} 0 0 1 ${c + r * Math.cos(a1)} ${c + r * Math.sin(a1)}Z`}
          fill={rgba(palette.signalBright, 0.32 * (1 - i / 36) ** 2)}
        />,
      );
    }
    out.push(
      <Line
        key="edge"
        x1={c}
        y1={c}
        x2={c + r}
        y2={c}
        stroke={rgba(palette.signalBright, 0.95)}
        strokeWidth={2.5}
      />,
    );
    return out;
  }, [R]);

  const cx = width / 2;
  const cy = height / 2;
  const S = Math.max(36, 0.13 * D);
  const rotate = sweep.interpolate({
    inputRange: [0, 1],
    outputRange: ['-90deg', '270deg'],
  });
  const spin = orbit.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });
  const counterSpin = orbit.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '-360deg'],
  });
  // The sweep edge sits at -90deg + 360deg * t, so it crosses a node at `deg` when
  // t = (deg + 90) / 360 (mod 1). Each node flares there and fades over the next ~quarter turn.
  const ping = (deg: number) => {
    const at = ((((deg + 90) % 360) + 360) % 360) / 360;
    const rise = 0.01;
    const fade = 0.22;
    // Piecewise-linear in the distance travelled since the edge crossed the node.
    const level = (t: number) => {
      const x = (((t - at) % 1) + 1) % 1;
      return x < rise
        ? x / rise
        : x < fade
        ? 1 - (x - rise) / (fade - rise)
        : 0;
    };
    const stops = [0, 1, at, (at + rise) % 1, (at + fade) % 1]
      .filter((v, i, arr) => arr.indexOf(v) === i)
      .sort((x, y) => x - y);
    return sweep.interpolate({
      inputRange: stops,
      outputRange: stops.map(t => (t === 1 ? level(0) : level(t))),
      extrapolate: 'clamp',
    });
  };
  const pulseStyle = (v: Animated.Value) => ({
    opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.55, 0] }),
    transform: [
      { scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.1, 1] }) },
    ],
  });

  return (
    <View
      style={{ width, height }}
      accessible={!backdrop}
      accessibilityLabel={
        active
          ? 'Listening for other machines'
          : 'Not listening for other machines'
      }
    >
      {/* The tilted disc: everything inside is drawn flat and squashed vertically. */}
      <View
        style={[
          styles.disc,
          {
            width: D,
            height: D,
            left: cx - R,
            top: cy - R,
            transform: [{ scaleY: tilt }],
          },
        ]}
      >
        <Svg width={D} height={D}>
          <Defs>
            <RadialGradient id="floor" cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor={ring} stopOpacity={0.16} />
              <Stop offset="0.6" stopColor={ring} stopOpacity={0.05} />
              <Stop offset="1" stopColor={ring} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx={R} cy={R} r={R} fill="url(#floor)" />
          {disc}
        </Svg>
        <Animated.View
          style={[StyleSheet.absoluteFill, { transform: [{ rotate: spin }] }]}
        >
          <Svg width={D} height={D}>
            {arcs}
          </Svg>
        </Animated.View>
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            { transform: [{ rotate: counterSpin }] },
          ]}
        >
          <Svg width={D} height={D}>
            {dashed}
          </Svg>
        </Animated.View>
        {/* Breathing core glow. */}
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: R - 0.1 * R,
            top: R - 0.1 * R,
            width: 0.2 * R,
            height: 0.2 * R,
            borderRadius: 0.1 * R,
            backgroundColor: ring,
            opacity: breathe.interpolate({
              inputRange: [0, 1],
              outputRange: [0.12, 0.42],
            }),
            transform: [
              {
                scale: breathe.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.7, 1.25],
                }),
              },
            ],
          }}
        />
        {animate && (
          <>
            {[pulseA, pulseB].map((v, i) => (
              <Animated.View
                key={i}
                style={[
                  StyleSheet.absoluteFill,
                  {
                    borderRadius: D / 2,
                    borderWidth: 2,
                    borderColor: ring,
                    margin: 0.01 * D,
                  },
                  pulseStyle(v),
                ]}
              />
            ))}
            <Animated.View
              style={[
                StyleSheet.absoluteFill,
                { opacity: lit ? 1 : 0.5, transform: [{ rotate }] },
              ]}
            >
              <Svg width={D} height={D}>
                {wedge}
              </Svg>
            </Animated.View>
          </>
        )}
      </View>

      {/* Upright node pads, outside the tilt. */}
      {NODE_DEG.map(deg => {
        const a = toRad(deg);
        const x = cx + R * Math.cos(a);
        const y = cy + R * tilt * Math.sin(a);
        return (
          <View
            key={deg}
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: x - S / 2,
              top: y - 0.62 * S,
              width: S,
              height: S,
            }}
          >
            <View
              style={{
                position: 'absolute',
                left: S / 2 - 0.75 * S,
                top: 0.62 * S - 0.75 * S,
                width: 1.5 * S,
                height: 1.5 * S,
                borderRadius: 0.75 * S,
                backgroundColor: palette.signalFaint,
                borderWidth: 2,
                borderColor: ring,
                opacity: 0.85,
                transform: [{ scaleY: tilt }],
              }}
            />
            {/* The ping: a bright halo that flares as the sweep edge passes, then fades. */}
            {animate && (
              <Animated.View
                style={{
                  position: 'absolute',
                  left: S / 2 - 0.75 * S,
                  top: 0.62 * S - 0.75 * S,
                  width: 1.5 * S,
                  height: 1.5 * S,
                  borderRadius: 0.75 * S,
                  borderWidth: 3,
                  borderColor: lit ? palette.signalBright : palette.textMuted,
                  backgroundColor: rgba(
                    lit ? palette.signal : palette.textMuted,
                    0.25,
                  ),
                  opacity: ping(deg),
                  transform: [
                    { scaleY: tilt },
                    {
                      scale: ping(deg).interpolate({
                        inputRange: [0, 1],
                        outputRange: [1.35, 1],
                      }),
                    },
                  ],
                }}
              />
            )}
            <View style={{ alignItems: 'center', paddingTop: 0.05 * S }}>
              <DrsIcon
                name="monitor"
                size={0.72 * S}
                strokeWidth={1.4}
                color={glyph}
              />
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  disc: { position: 'absolute' },
});
