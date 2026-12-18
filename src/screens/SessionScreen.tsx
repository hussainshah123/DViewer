import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Animated,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  Vibration,
  View,
  type LayoutRectangle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, {
  Circle,
  Defs,
  LinearGradient,
  Path,
  Rect,
  Stop,
} from 'react-native-svg';
import { core } from '../core';
import type { SessionSnapshot } from '../core/types';
import { ConnectLink } from '../components/ConnectLink';
import { DrsButton } from '../components/DrsButton';
import { DrsVideoView } from '../components/DrsVideoView';
import { DrsIcon, type IconName } from '../components/DrsIcon';
import { DrsText } from '../components/DrsText';
import { GlowPanel } from '../components/GlowPanel';
import { SegmentedSwitch } from '../components/SegmentedSwitch';
import { StatusDot } from '../components/StatusDot';
import { useApp, type Scaling } from '../state/AppState';
import {
  groupAddress,
  metrics,
  motion,
  palette,
  radius,
  space,
  tiles,
} from '../theme/theme';

// SessionScreen.qml for a phone. Before the session is live: the connecting card (ConnectLink, the
// Find / Connect / Secure / Approval tracker, the desktop's exact state texts). Once live: the
// remote screen full-bleed, with the phone-only parts plan.md 10c asks for — two input modes,
// pinch-zoom with a mini-map, two-finger scroll, and a keyboard drawer with sticky modifiers and
// Ctrl+Alt+Del — under the desktop's floating, auto-hiding toolbar.

const STATE_TEXT: Record<SessionSnapshot['phase'], string> = {
  resolving: 'Looking for that address',
  connecting: 'Connecting',
  securing: 'Agreeing on a protocol',
  awaitingConsent: 'Waiting for the other machine to accept',
  connected: 'Connected',
  ended: 'Disconnected',
  failed: 'Could not connect',
};
const STEP: Partial<Record<SessionSnapshot['phase'], number>> = {
  resolving: 0,
  connecting: 1,
  securing: 2,
  awaitingConsent: 3,
  connected: 4,
};
const STEPS = ['Find', 'Connect', 'Secure', 'Approval'];

export function SessionScreen({
  session,
  onClose,
  onHome,
}: {
  session: SessionSnapshot;
  onClose: () => void;
  onHome: () => void;
}) {
  if (session.phase === 'connected') {
    return <LiveSession session={session} onClose={onClose} onHome={onHome} />;
  }
  return <ConnectingCard session={session} onClose={onClose} />;
}

// ------------------------------------------------------------------------------------------------
// Before live
// ------------------------------------------------------------------------------------------------

function ConnectingCard({
  session,
  onClose,
}: {
  session: SessionSnapshot;
  onClose: () => void;
}) {
  const ended = session.phase === 'ended' || session.phase === 'failed';
  const step = STEP[session.phase] ?? -1;
  const body =
    session.phase === 'awaitingConsent'
      ? 'The person at the other computer has to accept before the session starts.'
      : ended
      ? session.reason ??
        'You can close this tab, or connect again from the home screen.'
      : '';
  return (
    <View style={styles.connectWrap}>
      <GlowPanel grid style={StyleSheet.absoluteFill} />
      <GlowPanel lit style={styles.connectCard}>
        <DrsText role="eyebrow" color={palette.textMuted}>
          {ended ? 'Session ended' : 'Remote session'}
        </DrsText>
        <ConnectLink phase={ended ? 'failed' : 'working'} />
        <DrsText
          role="hero"
          style={styles.center}
          color={
            session.phase === 'failed'
              ? palette.statusError
              : palette.textPrimary
          }
        >
          {STATE_TEXT[session.phase] + (ended ? '' : '…')}
        </DrsText>
        <View style={styles.who}>
          <DrsText role="eyebrow" color={palette.textMuted}>
            Partner
          </DrsText>
          <DrsText role="mono" color={palette.signal} style={{ fontSize: 16 }}>
            {/^\d{10}$/.test(session.target)
              ? groupAddress(session.target)
              : session.target}
          </DrsText>
        </View>
        {!!body && (
          <DrsText
            role="body"
            color={palette.textSecondary}
            style={styles.center}
          >
            {body}
          </DrsText>
        )}
        {session.phase === 'awaitingConsent' && session.fingerprint && (
          <View style={styles.fingerprint}>
            <DrsIcon name="shield" size={18} color={palette.signal} />
            <View style={{ flex: 1 }}>
              <DrsText role="eyebrow" color={palette.textSecondary}>
                Their fingerprint
              </DrsText>
              <DrsText
                role="mono"
                color={palette.signal}
                style={{ fontSize: 16 }}
              >
                {session.fingerprint}
              </DrsText>
            </View>
          </View>
        )}
        {!ended && (
          <View
            style={styles.tracker}
            accessibilityLabel={`Step ${step + 1} of 4: ${STEPS[step] ?? ''}`}
          >
            {STEPS.map((label, i) => {
              const done = i < step;
              const cur = i === step;
              return (
                <React.Fragment key={label}>
                  <View style={{ alignItems: 'center', gap: space.xs }}>
                    <View
                      style={[
                        styles.stepDot,
                        done && {
                          backgroundColor: palette.signalFaint,
                          borderColor: palette.signal,
                        },
                        cur && {
                          backgroundColor: palette.accentWash,
                          borderColor: palette.accent,
                        },
                      ]}
                    >
                      {done && (
                        <DrsIcon
                          name="check"
                          size={12}
                          strokeWidth={2}
                          color={palette.signal}
                        />
                      )}
                      {cur && <View style={styles.stepCur} />}
                    </View>
                    <DrsText
                      role="caption"
                      color={
                        cur
                          ? palette.textPrimary
                          : done
                          ? palette.textSecondary
                          : palette.textMuted
                      }
                    >
                      {label}
                    </DrsText>
                  </View>
                  {i < STEPS.length - 1 && (
                    <View
                      style={[
                        styles.stepLine,
                        {
                          backgroundColor: done
                            ? palette.signalDim
                            : palette.panelBorder,
                        },
                      ]}
                    />
                  )}
                </React.Fragment>
              );
            })}
          </View>
        )}
        <DrsButton
          text={ended ? 'Close session' : 'Cancel'}
          variant={ended ? 'primary' : 'secondary'}
          onPress={onClose}
        />
      </GlowPanel>
    </View>
  );
}

// ------------------------------------------------------------------------------------------------
// Live
// ------------------------------------------------------------------------------------------------

type Rect4 = { x: number; y: number; w: number; h: number };

// HID usages the Android host turns into navigation (platform/android/android_input_injector.cpp):
// Escape -> Back, Home -> Home, Application (Menu) -> Recents.
const NAV = { back: 0x29, home: 0x4a, recents: 0x65 } as const;

const HID = {
  esc: 0x29,
  tab: 0x2b,
  enter: 0x28,
  backspace: 0x2a,
  del: 0x4c,
  right: 0x4f,
  left: 0x50,
  down: 0x51,
  up: 0x52,
  ctrl: 0xe0,
  shift: 0xe1,
  alt: 0xe2,
  meta: 0xe3,
  f1: 0x3a,
} as const;
type Mod = 'ctrl' | 'alt' | 'shift' | 'meta';

function LiveSession({
  session,
  onClose,
  onHome,
}: {
  session: SessionSnapshot;
  onClose: () => void;
  onHome: () => void;
}) {
  const app = useApp();
  const insets = useSafeAreaInsets();
  const id = session.id;
  const remoteW = session.stats?.width ?? 1920;
  const remoteH = session.stats?.height ?? 1080;
  const control = !session.viewOnly;
  // A portrait remote screen is a phone: it is drawn inside a phone frame with its navigation
  // keys below, so it is clear where the other phone's edges and system bar are.
  const phone = remoteH > remoteW;

  const [box, setBox] = useState<LayoutRectangle>({
    x: 0,
    y: 0,
    width: 1,
    height: 1,
  });
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [cursor, setCursor] = useState({ x: 0.5, y: 0.5 });
  const [toolbar, setToolbar] = useState(true);
  const [keyboard, setKeyboard] = useState(false);
  const [mods, setMods] = useState<Set<Mod>>(new Set());
  const [dragging, setDragging] = useState(false);
  const fade = useRef(new Animated.Value(1)).current;
  const hideTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const textInput = useRef<React.ComponentRef<typeof TextInput>>(null);

  const mode = app.settings.inputMode;
  const scaling = app.settings.scaling;
  const buzz = useCallback(
    () => app.settings.haptics && Vibration.vibrate(8),
    [app.settings.haptics],
  );

  // ---- toolbar auto-hide (3 s), always shown when the session first goes live ----
  const showToolbar = useCallback(() => {
    setToolbar(true);
    Animated.timing(fade, {
      toValue: 1,
      duration: motion.slow,
      useNativeDriver: true,
    }).start();
    clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => {
      Animated.timing(fade, {
        toValue: 0,
        duration: motion.slow,
        useNativeDriver: true,
      }).start(() => setToolbar(false));
    }, metrics.toolbarHideDelayMs);
  }, [fade]);
  useEffect(() => {
    showToolbar();
    return () => clearTimeout(hideTimer.current);
  }, [showToolbar]);

  // ---- where the remote screen sits on the phone ----
  // A phone leaves room for its frame, and below it for the navigation keys.
  const chrome = phone
    ? {
        side: metrics.deviceBezel + space.lg,
        top: insets.top + metrics.deviceBezel + space.lg,
        bottom:
          insets.bottom +
          metrics.deviceBezel +
          metrics.deviceNavHeight +
          space.md,
      }
    : { side: 0, top: 0, bottom: 0 };
  const base = useMemo<Rect4>(() => {
    const W = box.width - 2 * chrome.side;
    const H = box.height - chrome.top - chrome.bottom;
    if (scaling === 'stretch') {
      return { x: chrome.side, y: chrome.top, w: W, h: H };
    }
    const s = scaling === 'actual' ? 1 : Math.min(W / remoteW, H / remoteH);
    const w = remoteW * s;
    const h = remoteH * s;
    return { x: chrome.side + (W - w) / 2, y: chrome.top + (H - h) / 2, w, h };
  }, [box, scaling, remoteW, remoteH, chrome.side, chrome.top, chrome.bottom]);

  const clampPan = useCallback(
    (p: { x: number; y: number }, z: number) => {
      const w = base.w * z;
      const h = base.h * z;
      const maxX = Math.max(0, (w - box.width) / 2);
      const maxY = Math.max(0, (h - box.height) / 2);
      return {
        x: Math.max(-maxX, Math.min(maxX, p.x)),
        y: Math.max(-maxY, Math.min(maxY, p.y)),
      };
    },
    [base, box],
  );

  const view: Rect4 = useMemo(() => {
    const w = base.w * zoom;
    const h = base.h * zoom;
    // Zoom about the centre of the fitted screen, which for a phone is not the window's centre.
    const cx = base.x + base.w / 2;
    const cy = base.y + base.h / 2;
    return { x: cx - w / 2 + pan.x, y: cy - h / 2 + pan.y, w, h };
  }, [base, zoom, pan]);

  const toRemote = useCallback(
    (px: number, py: number) => ({
      x: Math.max(0, Math.min(1, (px - view.x) / view.w)),
      y: Math.max(0, Math.min(1, (py - view.y) / view.h)),
    }),
    [view],
  );

  // ---- keys ----
  const pressKey = useCallback(
    (usage: number) => {
      if (!control) {
        return;
      }
      const held = [...mods];
      held.forEach(m => core.key(id, HID[m], true));
      core.key(id, usage, true);
      core.key(id, usage, false);
      held.reverse().forEach(m => core.key(id, HID[m], false));
      if (held.length) {
        setMods(new Set());
      }
      buzz();
    },
    [control, mods, id, buzz],
  );

  // ---- gestures ----
  const g = useRef({
    start: 0,
    moved: 0,
    fingers: 1,
    lastX: 0,
    lastY: 0,
    pinchDist: 0,
    pinchZoom: 1,
    mid: { x: 0, y: 0 },
    panStart: { x: 0, y: 0 },
    longPress: undefined as ReturnType<typeof setTimeout> | undefined,
    drag: false,
    maxFingers: 1,
  }).current;

  // Latest values for the responder, which is created once.
  const live = useRef({
    mode,
    cursor,
    view,
    zoom,
    pan,
    toRemote,
    clampPan,
    control,
    buzz,
  });
  live.current = {
    mode,
    cursor,
    view,
    zoom,
    pan,
    toRemote,
    clampPan,
    control,
    buzz,
  };

  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: e => {
          const t = e.nativeEvent.touches;
          g.start = Date.now();
          g.moved = 0;
          g.fingers = t.length;
          g.maxFingers = t.length;
          g.lastX = e.nativeEvent.locationX;
          g.lastY = e.nativeEvent.locationY;
          g.drag = false;
          const L = live.current;
          if (L.mode === 'touch' && L.control) {
            const p = L.toRemote(g.lastX, g.lastY);
            core.pointerMove(id, p.x, p.y);
            setCursor(p);
          }
          clearTimeout(g.longPress);
          // Long-press then move: a drag with the left button held, for selecting and moving.
          g.longPress = setTimeout(() => {
            if (g.moved < 8 && g.fingers === 1 && live.current.control) {
              g.drag = true;
              setDragging(true);
              core.pointerButton(id, 'left', true);
              live.current.buzz();
            }
          }, 380);
        },
        onPanResponderMove: e => {
          const t = e.nativeEvent.touches;
          const L = live.current;
          if (t.length >= 2) {
            clearTimeout(g.longPress);
            g.maxFingers = Math.max(g.maxFingers, t.length);
            const [a, b] = t;
            const dist = Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY);
            const mid = {
              x: (a.pageX + b.pageX) / 2,
              y: (a.pageY + b.pageY) / 2,
            };
            if (g.fingers < 2) {
              g.fingers = 2;
              g.pinchDist = dist;
              g.pinchZoom = L.zoom;
              g.mid = mid;
              g.panStart = L.pan;
              return;
            }
            const z = Math.max(
              1,
              Math.min(5, (g.pinchZoom * dist) / g.pinchDist),
            );
            const dz = Math.abs(dist - g.pinchDist);
            g.moved += 1;
            if (dz > 12 || L.zoom > 1) {
              setZoom(z);
              setPan(
                L.clampPan(
                  {
                    x: g.panStart.x + (mid.x - g.mid.x),
                    y: g.panStart.y + (mid.y - g.mid.y),
                  },
                  z,
                ),
              );
            } else if (L.control) {
              // Two fingers together, not pinching, at 1x: scroll the remote machine.
              const dy = mid.y - g.mid.y;
              if (Math.abs(dy) > 6) {
                core.scroll(id, 0, -Math.sign(dy));
                g.mid = mid;
              }
            }
            return;
          }
          const x = e.nativeEvent.locationX;
          const y = e.nativeEvent.locationY;
          const dx = x - g.lastX;
          const dy = y - g.lastY;
          g.lastX = x;
          g.lastY = y;
          g.moved += Math.hypot(dx, dy);
          if (g.moved > 8 && !g.drag) {
            clearTimeout(g.longPress);
          }
          if (!L.control) {
            return;
          }
          if (L.mode === 'trackpad') {
            // Relative movement, a little accelerated, scaled to the visible part of the screen.
            const speed = 1 + Math.min(1.5, Math.hypot(dx, dy) / 25);
            setCursor(prev => {
              const nx = Math.max(
                0,
                Math.min(1, prev.x + (dx * speed) / L.view.w),
              );
              const ny = Math.max(
                0,
                Math.min(1, prev.y + (dy * speed) / L.view.h),
              );
              core.pointerMove(id, nx, ny);
              return { x: nx, y: ny };
            });
          } else {
            const p = L.toRemote(x, y);
            core.pointerMove(id, p.x, p.y);
            setCursor(p);
          }
        },
        onPanResponderRelease: () => {
          clearTimeout(g.longPress);
          const L = live.current;
          const quick = Date.now() - g.start < 250 && g.moved < 10;
          if (g.drag) {
            core.pointerButton(id, 'left', false);
            setDragging(false);
          } else if (quick && L.control) {
            const button = g.maxFingers >= 2 ? 'right' : 'left';
            core.pointerButton(id, button, true);
            core.pointerButton(id, button, false);
            L.buzz();
          }
          if (quick) {
            showToolbar();
          }
          g.fingers = 1;
        },
        onPanResponderTerminate: () => {
          clearTimeout(g.longPress);
          if (g.drag) {
            core.pointerButton(id, 'left', false);
            setDragging(false);
          }
        },
      }),
    [g, id, showToolbar],
  );

  const stats = session.stats;
  // Rounded corners of a modern phone screen, in proportion to its drawn width.
  const screenRadius = phone ? Math.min(28, view.w * 0.08) : 0;
  const cursorPx = {
    x: view.x + cursor.x * view.w,
    y: view.y + cursor.y * view.h,
  };

  return (
    <View style={styles.live}>
      <View
        style={StyleSheet.absoluteFill}
        onLayout={e => setBox(e.nativeEvent.layout)}
        {...responder.panHandlers}
      >
        {phone && (
          <View
            pointerEvents="none"
            style={[
              styles.bezel,
              {
                left: view.x - metrics.deviceBezel,
                top: view.y - metrics.deviceBezel,
                width: view.w + 2 * metrics.deviceBezel,
                height: view.h + 2 * metrics.deviceBezel,
                borderRadius: screenRadius + metrics.deviceBezel,
              },
            ]}
          >
            <View style={styles.camera} />
          </View>
        )}
        <View
          style={[
            {
              position: 'absolute',
              left: view.x,
              top: view.y,
              width: view.w,
              height: view.h,
            },
            phone && { borderRadius: screenRadius, overflow: 'hidden' },
          ]}
        >
          {app.isPreview ? (
            <PreviewDesktop />
          ) : (
            <DrsVideoView session={id} style={StyleSheet.absoluteFill} />
          )}
        </View>
        {control && mode === 'trackpad' && (
          <View
            pointerEvents="none"
            style={[
              styles.cursor,
              { left: cursorPx.x - 2, top: cursorPx.y - 2 },
            ]}
          >
            <Svg width={22} height={26} viewBox="0 0 22 26">
              <CursorGlyph dragging={dragging} />
            </Svg>
          </View>
        )}
      </View>

      {/* The remote phone's navigation keys, under its frame. Outside the gesture surface so a
          press here is a key, never a tap on the remote screen. */}
      {phone && control && (
        <View style={[styles.navBar, { bottom: insets.bottom + space.sm }]}>
          <NavKey label="Back" onPress={() => pressKey(NAV.back)}>
            <Path
              d="M15 5 L7 12 L15 19 Z"
              fill="none"
              stroke={palette.textPrimary}
              strokeWidth={1.8}
              strokeLinejoin="round"
            />
          </NavKey>
          <NavKey label="Home" onPress={() => pressKey(NAV.home)}>
            <Circle
              cx={12}
              cy={12}
              r={6.5}
              fill="none"
              stroke={palette.textPrimary}
              strokeWidth={1.8}
            />
          </NavKey>
          <NavKey label="Recent apps" onPress={() => pressKey(NAV.recents)}>
            <Rect
              x={6}
              y={6}
              width={12}
              height={12}
              rx={2}
              fill="none"
              stroke={palette.textPrimary}
              strokeWidth={1.8}
            />
          </NavKey>
        </View>
      )}

      {/* Mini-map while zoomed: where the phone's window sits on the remote screen. */}
      {zoom > 1.05 && (
        <View
          pointerEvents="none"
          style={[styles.minimap, { top: insets.top + 76 }]}
        >
          <View
            style={[
              styles.minimapView,
              {
                left: `${Math.max(0, (-view.x / view.w) * 100)}%`,
                top: `${Math.max(0, (-view.y / view.h) * 100)}%`,
                width: `${Math.min(100, (box.width / view.w) * 100)}%`,
                height: `${Math.min(100, (box.height / view.h) * 100)}%`,
              },
            ]}
          />
          <View
            style={[
              styles.minimapCursor,
              { left: `${cursor.x * 100}%`, top: `${cursor.y * 100}%` },
            ]}
          />
        </View>
      )}

      {/* The floating toolbar. */}
      {toolbar && (
        <Animated.View
          style={[
            styles.toolbar,
            { top: insets.top + space.md, opacity: fade },
          ]}
        >
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.toolbarRow}
          >
            <ToolButton icon="back" label="Home" onPress={onHome} />
            <View style={styles.vhair} />
            <StatusDot
              state="online"
              label={STATE_TEXT.connected}
              showLabel={false}
            />
            <DrsText role="mono" color={palette.signal}>
              {/^\d{10}$/.test(session.target)
                ? groupAddress(session.target)
                : session.target}
            </DrsText>
            {app.settings.showStatistics && stats && (
              <DrsText role="mono" color={palette.textSecondary}>
                {`${stats.roundTripMs} ms · ${stats.fps} fps · ${(
                  stats.bitrateKbps / 1000
                ).toFixed(1)} Mbps`}
              </DrsText>
            )}
            <View style={styles.vhair} />
            {control && (
              <SegmentedSwitch
                compact
                titles={['Trackpad', 'Touch']}
                icons={['trackpad', 'touch']}
                index={mode === 'trackpad' ? 0 : 1}
                onSelect={i => {
                  app.setSetting('inputMode', i === 0 ? 'trackpad' : 'touch');
                  showToolbar();
                }}
              />
            )}
            <SegmentedSwitch
              compact
              titles={['Fit', '1:1', 'Stretch']}
              index={(['fit', 'actual', 'stretch'] as Scaling[]).indexOf(
                scaling,
              )}
              onSelect={i => {
                app.setSetting(
                  'scaling',
                  (['fit', 'actual', 'stretch'] as Scaling[])[i],
                );
                setZoom(1);
                setPan({ x: 0, y: 0 });
                showToolbar();
              }}
            />
            {control && (
              <ToolButton
                icon="keyboard"
                label="Keyboard"
                active={keyboard}
                onPress={() => {
                  setKeyboard(k => !k);
                  setTimeout(() => textInput.current?.focus(), 50);
                  showToolbar();
                }}
              />
            )}
            {zoom > 1 && (
              <ToolButton
                icon="zoom"
                label="Reset zoom"
                onPress={() => {
                  setZoom(1);
                  setPan({ x: 0, y: 0 });
                }}
              />
            )}
            <DrsButton text="Disconnect" variant="primary" onPress={onClose} />
          </ScrollView>
        </Animated.View>
      )}

      {!control && (
        <View style={[styles.viewOnly, { bottom: insets.bottom + space.lg }]}>
          <DrsIcon name="eye" color={palette.textSecondary} />
          <DrsText role="caption" color={palette.textSecondary}>
            View only — the other machine did not grant control
          </DrsText>
        </View>
      )}

      {/* The keyboard drawer: sticky modifiers, the keys a phone keyboard lacks, and a hidden
          input that carries ordinary typing to the remote machine. */}
      {keyboard && control && (
        <View
          style={[styles.keys, { paddingBottom: insets.bottom + space.sm }]}
        >
          <TextInput
            ref={textInput}
            style={styles.hiddenInput}
            value=""
            autoCorrect={false}
            autoCapitalize="none"
            submitBehavior="submit"
            onChangeText={t => t && core.typeText(id, t)}
            onKeyPress={e =>
              e.nativeEvent.key === 'Backspace' && pressKey(HID.backspace)
            }
            onSubmitEditing={() => pressKey(HID.enter)}
          />
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.keyRow}
          >
            {(['ctrl', 'alt', 'shift', 'meta'] as Mod[]).map(m => (
              <Key
                key={m}
                label={
                  { ctrl: 'Ctrl', alt: 'Alt', shift: 'Shift', meta: 'Win / ⌘' }[
                    m
                  ]
                }
                active={mods.has(m)}
                onPress={() =>
                  setMods(prev => {
                    const n = new Set(prev);
                    n.has(m) ? n.delete(m) : n.add(m);
                    return n;
                  })
                }
              />
            ))}
            <Key label="Esc" onPress={() => pressKey(HID.esc)} />
            <Key label="Tab" onPress={() => pressKey(HID.tab)} />
            <Key label="←" onPress={() => pressKey(HID.left)} />
            <Key label="↑" onPress={() => pressKey(HID.up)} />
            <Key label="↓" onPress={() => pressKey(HID.down)} />
            <Key label="→" onPress={() => pressKey(HID.right)} />
            <Key label="Del" onPress={() => pressKey(HID.del)} />
            <Key
              label="Ctrl+Alt+Del"
              accent
              onPress={() => {
                core.sendCtrlAltDel(id);
                buzz();
              }}
            />
          </ScrollView>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.keyRow}
          >
            {Array.from({ length: 12 }, (_, i) => (
              <Key
                key={i}
                label={`F${i + 1}`}
                onPress={() => pressKey(HID.f1 + i)}
              />
            ))}
          </ScrollView>
        </View>
      )}
    </View>
  );
}

// One of the remote phone's navigation keys: Android's triangle, circle and square.
function NavKey({
  label,
  onPress,
  children,
}: {
  label: string;
  onPress: () => void;
  children: React.ReactNode;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      onPress={onPress}
      style={({ pressed }) => [
        styles.navKey,
        pressed && { backgroundColor: palette.deviceNavKey },
      ]}
    >
      <Svg width={24} height={24} viewBox="0 0 24 24">
        {children}
      </Svg>
    </Pressable>
  );
}

// An arrow pointer with a dark outline, readable on any wallpaper; an accent dot while dragging.
function CursorGlyph({ dragging }: { dragging: boolean }) {
  return (
    <>
      <Path
        d="M2 2 L2 20 L7 15.5 L10.5 23 L13.5 21.6 L10 14.3 L16.5 14.3 Z"
        fill={palette.textOnAccent}
        stroke={palette.chrome}
        strokeWidth={1.6}
        strokeLinejoin="round"
      />
      {dragging && <Circle cx="4" cy="4" r="4" fill={palette.accent} />}
    </>
  );
}

function ToolButton({
  icon,
  label,
  onPress,
  active = false,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  active?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [
        styles.toolBtn,
        active && {
          backgroundColor: palette.accentWash,
          borderColor: palette.accentGlow,
        },
        pressed && { backgroundColor: palette.raised },
      ]}
    >
      <DrsIcon
        name={icon}
        size={20}
        color={active ? palette.accent : palette.textPrimary}
      />
    </Pressable>
  );
}

function Key({
  label,
  onPress,
  active = false,
  accent = false,
}: {
  label: string;
  onPress: () => void;
  active?: boolean;
  accent?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.key,
        active && {
          backgroundColor: palette.accentWash,
          borderColor: palette.accentGlow,
        },
        accent && { borderColor: palette.accent },
        pressed && { backgroundColor: palette.pressed },
      ]}
    >
      <DrsText
        role="mono"
        color={active || accent ? palette.accent : palette.textPrimary}
      >
        {label}
      </DrsText>
    </Pressable>
  );
}

// Stand-in for the remote screen while the native video surface is not linked. Labelled, so
// nobody mistakes it for a real machine.
function PreviewDesktop() {
  return (
    <View style={StyleSheet.absoluteFill}>
      <Svg
        width="100%"
        height="100%"
        viewBox="0 0 160 90"
        preserveAspectRatio="none"
      >
        <Defs>
          <LinearGradient id="wall" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={tiles.navy.from} />
            <Stop offset="1" stopColor={tiles.steel.to} />
          </LinearGradient>
        </Defs>
        <Rect width="160" height="90" fill="url(#wall)" />
        <Rect
          x="24"
          y="14"
          width="80"
          height="50"
          rx="2"
          fill={palette.canvas}
          stroke={palette.panelBorder}
          strokeWidth="0.4"
        />
        <Rect
          x="24"
          y="14"
          width="80"
          height="6"
          rx="2"
          fill={palette.chrome}
        />
        <Circle cx="28" cy="17" r="1" fill={palette.statusError} />
        <Circle cx="31.5" cy="17" r="1" fill={palette.statusAway} />
        <Circle cx="35" cy="17" r="1" fill={palette.statusOnline} />
        <Rect
          x="30"
          y="26"
          width="40"
          height="3"
          rx="1"
          fill={palette.hairline}
        />
        <Rect
          x="30"
          y="32"
          width="64"
          height="2"
          rx="1"
          fill={palette.hairline}
        />
        <Rect
          x="30"
          y="36"
          width="56"
          height="2"
          rx="1"
          fill={palette.hairline}
        />
        <Rect
          x="30"
          y="44"
          width="22"
          height="6"
          rx="1"
          fill={palette.accent}
        />
        <Rect
          x="0"
          y="84"
          width="160"
          height="6"
          fill={palette.chrome}
          opacity="0.92"
        />
        <Rect
          x="72"
          y="85.5"
          width="16"
          height="3"
          rx="1"
          fill={palette.raised}
        />
      </Svg>
      <View style={styles.previewTag}>
        <DrsText role="eyebrow" color={palette.statusAway}>
          Preview — not a real screen
        </DrsText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bezel: {
    position: 'absolute',
    backgroundColor: palette.deviceBezel,
    borderWidth: 1,
    borderColor: palette.deviceEdge,
  },
  // The front camera, centred in the top bezel.
  camera: {
    position: 'absolute',
    top: metrics.deviceBezel / 2 - 3,
    alignSelf: 'center',
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: palette.deviceEdge,
  },
  navBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: metrics.deviceNavHeight,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-evenly',
  },
  navKey: {
    width: metrics.minHitTarget,
    height: metrics.minHitTarget,
    borderRadius: metrics.minHitTarget / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  connectWrap: { flex: 1, padding: space.gutter, justifyContent: 'center' },
  connectCard: {
    padding: metrics.heroPadding,
    gap: space.lg,
    alignItems: 'center',
  },
  center: { textAlign: 'center' },
  who: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  fingerprint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    alignSelf: 'stretch',
    padding: space.md,
    borderRadius: radius.field,
    backgroundColor: palette.signalFaint,
    borderWidth: 1,
    borderColor: palette.signalDim,
  },
  tracker: { flexDirection: 'row', alignItems: 'flex-start' },
  stepDot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: palette.panelBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepCur: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: palette.accent,
  },
  stepLine: { width: 16, height: 1, marginTop: 10, marginHorizontal: space.xs },

  live: { flex: 1, backgroundColor: palette.chrome },
  cursor: { position: 'absolute' },
  toolbar: {
    position: 'absolute',
    left: space.md,
    right: space.md,
    backgroundColor: palette.chrome,
    opacity: metrics.toolbarOpacity,
    borderRadius: radius.panel,
    borderWidth: 1,
    borderColor: palette.panelBorder,
  },
  toolbarRow: {
    alignItems: 'center',
    gap: space.md,
    padding: space.sm,
    paddingHorizontal: space.md,
  },
  vhair: { width: 1, height: 32, backgroundColor: palette.hairline },
  toolBtn: {
    width: 44,
    height: 44,
    borderRadius: radius.field,
    borderWidth: 1,
    borderColor: palette.panelBorder,
    backgroundColor: palette.field,
    alignItems: 'center',
    justifyContent: 'center',
  },
  minimap: {
    position: 'absolute',
    right: space.md,
    width: 112,
    height: 63,
    borderRadius: radius.button,
    borderWidth: 1,
    borderColor: palette.panelBorder,
    backgroundColor: palette.scrim,
    overflow: 'hidden',
  },
  minimapView: {
    position: 'absolute',
    borderWidth: 1.5,
    borderColor: palette.signal,
    backgroundColor: palette.signalFaint,
  },
  minimapCursor: {
    position: 'absolute',
    width: 5,
    height: 5,
    marginLeft: -2.5,
    marginTop: -2.5,
    borderRadius: 2.5,
    backgroundColor: palette.accent,
  },
  viewOnly: {
    position: 'absolute',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.lg,
    height: metrics.pillHeight,
    borderRadius: metrics.pillHeight / 2,
    backgroundColor: palette.chrome,
    borderWidth: 1,
    borderColor: palette.panelBorder,
  },
  keys: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: palette.chrome,
    borderTopWidth: 1,
    borderTopColor: palette.hairline,
    paddingTop: space.sm,
    gap: space.sm,
  },
  keyRow: { gap: space.sm, paddingHorizontal: space.md },
  key: {
    minWidth: 48,
    height: 44,
    paddingHorizontal: space.md,
    borderRadius: radius.button,
    borderWidth: 1,
    borderColor: palette.panelBorder,
    backgroundColor: palette.field,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hiddenInput: { position: 'absolute', width: 1, height: 1, opacity: 0 },
  previewTag: {
    position: 'absolute',
    left: space.sm,
    bottom: space.lg,
    paddingHorizontal: space.sm,
    paddingVertical: 2,
    borderRadius: radius.button,
    backgroundColor: palette.scrim,
  },
});
