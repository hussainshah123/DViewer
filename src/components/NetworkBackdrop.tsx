import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, {
  Circle,
  Defs,
  Line,
  LinearGradient,
  Path,
  Rect,
  Stop,
} from 'react-native-svg';
import { useReducedMotion } from '../state/useReducedMotion';
import { palette } from '../theme/theme';
import { DrsIcon } from './DrsIcon';
import { RadarScene } from './RadarScene';

// The launcher's full-screen background. The round radar sits in the middle; above and below it,
// a mesh of Android phones, iPhones and computers is wired together and into the radar, with
// packets travelling the wires, devices pinging, and a scan line sweeping down the screen.
// Decoration only: no touches, hidden from screen readers, and still under reduced motion.

type Kind = 'android' | 'ios' | 'monitor' | 'relay';
type Node = { x: number; y: number; kind: Kind };
type Edge = { a: number; b: number; link?: boolean };

const PACKET = 6;
const DEVICE = 34;
// Each row walks Android -> iPhone -> computer, shifted a step per row so columns mix.
const KINDS: Kind[] = ['android', 'ios', 'monitor'];

// Deterministic so the layout never jumps between renders.
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
}

// Same disc size RadarScene uses in backdrop mode, plus the node pads around its rim.
function radarBounds(width: number, height: number) {
  const D = Math.min(0.78 * width, 0.8 * height);
  const R = D / 2;
  const S = Math.max(36, 0.13 * D);
  return { cx: width / 2, cy: height / 2, R, reach: R + 0.75 * S + 14 };
}

function buildMesh(width: number, height: number) {
  const rnd = seeded(11);
  const { cx, cy, R, reach } = radarBounds(width, height);
  const nodes: Node[] = [];
  const edges: Edge[] = [];
  const cols = 3;
  const cell = width / cols;

  const band = (top: number, bottom: number, towardRadar: 'down' | 'up') => {
    const h = bottom - top;
    if (h < 60) {
      return;
    }
    const rows = Math.max(1, Math.round(h / 120));
    const rowH = h / rows;
    const first = nodes.length;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        nodes.push({
          x: cell * (c + 0.5) + (rnd() - 0.5) * cell * 0.5,
          y: top + rowH * (r + 0.5) + (rnd() - 0.5) * rowH * 0.4,
          kind: KINDS[(r + c) % 3] ?? 'relay',
        });
      }
    }
    const at = (r: number, c: number) => first + r * cols + c;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (c + 1 < cols) {
          edges.push({ a: at(r, c), b: at(r, c + 1) });
        }
        if (r + 1 < rows) {
          edges.push({ a: at(r, c), b: at(r + 1, c) });
          if (c + 1 < cols && rnd() > 0.5) {
            edges.push({ a: at(r, c), b: at(r + 1, c + 1) });
          }
        }
      }
    }
    // Wire the row nearest the radar into the radar's rim.
    const near = towardRadar === 'down' ? rows - 1 : 0;
    for (let c = 0; c < cols; c++) {
      const n = nodes[at(near, c)];
      const dx = n.x - cx;
      const dy = n.y - cy;
      const len = Math.hypot(dx, dy) || 1;
      nodes.push({
        x: cx + (dx / len) * R,
        y: cy + (dy / len) * R,
        kind: 'relay',
      });
      edges.push({ a: at(near, c), b: nodes.length - 1, link: true });
    }
  };

  band(8, cy - reach, 'down');
  band(cy + reach, height - 8, 'up');
  return { nodes, edges };
}

function Packet({
  from,
  to,
  delay,
  duration,
  color,
}: {
  from: Node;
  to: Node;
  delay: number;
  duration: number;
  color: string;
}) {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(t, {
          toValue: 1,
          duration,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(t, { toValue: 0, duration: 0, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [t, delay, duration]);
  return (
    <Animated.View
      style={[
        styles.packet,
        {
          backgroundColor: color,
          shadowColor: color,
          opacity: t.interpolate({
            inputRange: [0, 0.1, 0.9, 1],
            outputRange: [0, 1, 1, 0],
          }),
          transform: [
            {
              translateX: t.interpolate({
                inputRange: [0, 1],
                outputRange: [from.x - PACKET / 2, to.x - PACKET / 2],
              }),
            },
            {
              translateY: t.interpolate({
                inputRange: [0, 1],
                outputRange: [from.y - PACKET / 2, to.y - PACKET / 2],
              }),
            },
          ],
        },
      ]}
    />
  );
}

// Generic platform glyphs drawn on a 16-unit grid: the Android robot head, and an iPhone
// silhouette (handset with the island). No vendor logos.
function Glyph({ kind }: { kind: Kind }) {
  if (kind === 'monitor') {
    return <DrsIcon name="monitor" size={16} color={palette.signalBright} />;
  }
  return (
    <Svg width={18} height={18} viewBox="0 0 16 16">
      {kind === 'android' ? (
        <>
          <Path
            d="M2.8 11.5a5.2 5.2 0 0 1 10.4 0z"
            fill={palette.statusOnline}
          />
          <Line
            x1="5.2"
            y1="6.9"
            x2="4"
            y2="4.6"
            stroke={palette.statusOnline}
            strokeWidth="0.9"
            strokeLinecap="round"
          />
          <Line
            x1="10.8"
            y1="6.9"
            x2="12"
            y2="4.6"
            stroke={palette.statusOnline}
            strokeWidth="0.9"
            strokeLinecap="round"
          />
          <Circle cx="6.1" cy="9.2" r="0.75" fill={palette.canvas} />
          <Circle cx="9.9" cy="9.2" r="0.75" fill={palette.canvas} />
        </>
      ) : (
        <>
          <Rect
            x="4.3"
            y="1.3"
            width="7.4"
            height="13.4"
            rx="2"
            fill="none"
            stroke={palette.textPrimary}
            strokeWidth="1.1"
          />
          <Rect
            x="6.6"
            y="2.8"
            width="2.8"
            height="1.1"
            rx="0.55"
            fill={palette.textPrimary}
          />
        </>
      )}
    </Svg>
  );
}

function Device({
  node,
  delay,
  animate,
}: {
  node: Node;
  delay: number;
  animate: boolean;
}) {
  const ping = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!animate) {
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(ping, {
          toValue: 1,
          duration: 2200,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(ping, {
          toValue: 0,
          duration: 0,
          useNativeDriver: true,
        }),
        Animated.delay(2600),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [ping, delay, animate]);
  const tone =
    node.kind === 'android'
      ? palette.statusOnline
      : node.kind === 'ios'
      ? palette.textSecondary
      : palette.signal;
  return (
    <View
      style={[
        styles.device,
        { left: node.x - DEVICE / 2, top: node.y - DEVICE / 2 },
      ]}
    >
      {animate && (
        <Animated.View
          style={[
            styles.ring,
            {
              borderColor: tone,
              opacity: ping.interpolate({
                inputRange: [0, 1],
                outputRange: [0.8, 0],
              }),
              transform: [
                {
                  scale: ping.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.6, 2.4],
                  }),
                },
              ],
            },
          ]}
        />
      )}
      <View style={[styles.deviceFace, { borderColor: tone }]}>
        <Glyph kind={node.kind} />
      </View>
    </View>
  );
}

export function NetworkBackdrop({
  width,
  height,
  active,
}: {
  width: number;
  height: number;
  active: boolean;
}) {
  const animate = !useReducedMotion();
  const { nodes, edges } = useMemo(
    () => buildMesh(width, height),
    [width, height],
  );

  // Every wire into the radar carries traffic (inbound, toward the centre); the mesh carries a
  // staggered share, busier while the app is listening.
  const packets = useMemo(() => {
    const step = active ? 2 : 3;
    return edges
      .filter((e, i) => e.link || i % step === 0)
      .map((e, i) => {
        const inward = e.link || i % 2 === 0;
        return {
          key: `${e.a}-${e.b}`,
          from: nodes[inward ? e.a : e.b],
          to: nodes[inward ? e.b : e.a],
          delay: (i * 530) % 4000,
          duration: 1600 + ((i * 377) % 1400),
          color: e.link
            ? palette.signalBright
            : i % 3 === 0
            ? palette.accent
            : palette.signal,
        };
      });
  }, [edges, nodes, active]);

  const scan = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!animate) {
      return;
    }
    const loop = Animated.loop(
      Animated.timing(scan, {
        toValue: 1,
        duration: 7000,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [scan, animate]);

  const SCAN = 160;
  return (
    <View
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={StyleSheet.absoluteFill}
    >
      <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
        {edges.map(e => (
          <Line
            key={`${e.a}-${e.b}`}
            x1={nodes[e.a].x}
            y1={nodes[e.a].y}
            x2={nodes[e.b].x}
            y2={nodes[e.b].y}
            stroke={palette.signal}
            strokeOpacity={e.link ? 0.35 : 0.22}
            strokeDasharray={e.link ? '4 5' : undefined}
            strokeWidth={1}
          />
        ))}
        {nodes
          .filter(n => n.kind === 'relay')
          .map((n, i) => (
            <Circle
              key={i}
              cx={n.x}
              cy={n.y}
              r={3}
              fill={palette.signal}
              fillOpacity={0.6}
            />
          ))}
      </Svg>

      <RadarScene backdrop width={width} height={height} active={active} />

      {animate &&
        packets.map(p => (
          <Packet
            key={p.key}
            from={p.from}
            to={p.to}
            delay={p.delay}
            duration={p.duration}
            color={p.color}
          />
        ))}

      {nodes
        .filter(n => n.kind !== 'relay')
        .map((n, i) => (
          <Device key={i} node={n} delay={(i * 900) % 4800} animate={animate} />
        ))}

      {animate && (
        <Animated.View
          style={[
            styles.scan,
            {
              height: SCAN,
              transform: [
                {
                  translateY: scan.interpolate({
                    inputRange: [0, 1],
                    outputRange: [-SCAN, height],
                  }),
                },
              ],
            },
          ]}
        >
          <Svg width={width} height={SCAN}>
            <Defs>
              <LinearGradient id="scan" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={palette.signal} stopOpacity="0" />
                <Stop
                  offset="0.85"
                  stopColor={palette.signal}
                  stopOpacity="0.1"
                />
                <Stop
                  offset="1"
                  stopColor={palette.signalBright}
                  stopOpacity="0.35"
                />
              </LinearGradient>
            </Defs>
            <Rect width={width} height={SCAN} fill="url(#scan)" />
          </Svg>
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  packet: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: PACKET,
    height: PACKET,
    borderRadius: PACKET / 2,
    shadowOpacity: 0.9,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 0 },
    elevation: 2,
  },
  device: {
    position: 'absolute',
    width: DEVICE,
    height: DEVICE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: {
    position: 'absolute',
    width: DEVICE,
    height: DEVICE,
    borderRadius: DEVICE / 2,
    borderWidth: 1.5,
  },
  deviceFace: {
    width: DEVICE,
    height: DEVICE,
    borderRadius: DEVICE / 2,
    borderWidth: 1,
    backgroundColor: palette.canvas,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scan: { position: 'absolute', left: 0, right: 0, top: 0 },
});
