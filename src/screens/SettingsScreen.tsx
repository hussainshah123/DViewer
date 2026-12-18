import React, { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { DrsButton } from '../components/DrsButton';
import { DrsIcon, type IconName } from '../components/DrsIcon';
import { DrsText } from '../components/DrsText';
import { PreviewBadge } from '../components/PreviewBadge';
import { SegmentedSwitch } from '../components/SegmentedSwitch';
import { SectionHeader, SettingField, SettingSwitch, SettingsCard } from '../components/SettingRows';
import { StatusDot } from '../components/StatusDot';
import { useApp, type Scaling } from '../state/AppState';
import { metrics, palette, radius, space } from '../theme/theme';

// SettingsScreen.qml for a phone. The desktop's section menu becomes a row of chips that scrolls to
// each card; the cards and their wording are the desktop's. What a phone does not have is left out
// rather than shown disabled: it never accepts incoming connections, has no tray and no
// run-at-login, and it has a "Touch and input" card the desktop does not need.

const SECTIONS: { key: string; title: string; icon: IconName }[] = [
  { key: 'display', title: 'Display', icon: 'monitor' },
  { key: 'input', title: 'Touch and input', icon: 'touch' },
  { key: 'connection', title: 'Connection', icon: 'share' },
  { key: 'network', title: 'Beyond this network', icon: 'globe' },
  { key: 'about', title: 'About', icon: 'logo' },
];
const SCALES: Scaling[] = ['fit', 'actual', 'stretch'];

export function SettingsScreen({ onDone }: { onDone: () => void }) {
  const app = useApp();
  const s = app.settings;
  const set = app.setSetting;
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const offsets = useRef<Record<string, number>>({});
  const [current, setCurrent] = useState('display');
  const configured = s.rendezvousServer.length > 0;

  const jump = (key: string) => {
    setCurrent(key);
    scroll.current?.scrollTo({ y: (offsets.current[key] ?? 0) - space.lg, animated: true });
  };

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.titleRow}>
        <View style={{ flex: 1, gap: space.xs }}>
          <DrsText role="eyebrow" color={palette.textMuted}>
            Preferences
          </DrsText>
          <DrsText role="hero">Settings</DrsText>
        </View>
        <DrsButton text="Done" icon="check" variant="primary" onPress={onDone} />
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.menu} style={{ flexGrow: 0 }}>
        {SECTIONS.map(sec => {
          const cur = sec.key === current;
          return (
            <Pressable
              key={sec.key}
              accessibilityRole="button"
              accessibilityState={{ selected: cur }}
              onPress={() => jump(sec.key)}
              style={[styles.chip, cur && styles.chipCur]}>
              <DrsIcon name={sec.icon} color={cur ? palette.accent : palette.textSecondary} />
              <DrsText role="body" color={cur ? palette.textPrimary : palette.textSecondary} style={cur ? styles.semi : undefined}>
                {sec.title}
              </DrsText>
            </Pressable>
          );
        })}
      </ScrollView>

      <ScrollView
        ref={scroll}
        contentContainerStyle={styles.cards}
        keyboardShouldPersistTaps="handled"
        scrollEventThrottle={64}
        onScroll={e => {
          const y = e.nativeEvent.contentOffset.y + 48;
          let cur = SECTIONS[0].key;
          for (const sec of SECTIONS) {
            if ((offsets.current[sec.key] ?? Infinity) <= y) {
              cur = sec.key;
            }
          }
          setCurrent(cur);
        }}>
        {app.isPreview && <PreviewBadge />}

        <SettingsCard
          title="Display"
          subtitle="How the remote screen is shown"
          icon="monitor"
          onLayout={y => (offsets.current.display = y)}>
          <View style={{ gap: space.md }}>
            <View style={{ gap: 2 }}>
              <DrsText role="body" style={styles.semi}>
                Fit the remote screen
              </DrsText>
              <DrsText role="caption" color={palette.textMuted}>
                Also on the session toolbar, for the session in front.
              </DrsText>
            </View>
            <SegmentedSwitch
              titles={['Fit', 'Actual size', 'Stretch']}
              index={SCALES.indexOf(s.scaling)}
              onSelect={i => set('scaling', SCALES[i])}
            />
          </View>
          <SettingSwitch
            title="Show connection statistics"
            description="Round-trip time, frame rate and bandwidth, in the session toolbar."
            value={s.showStatistics}
            onChange={v => set('showStatistics', v)}
          />
        </SettingsCard>

        <SettingsCard
          title="Touch and input"
          subtitle="How your fingers become a mouse and keyboard"
          icon="touch"
          onLayout={y => (offsets.current.input = y)}>
          <View style={{ gap: space.md }}>
            <SegmentedSwitch
              titles={['Trackpad', 'Touch']}
              icons={['trackpad', 'touch']}
              index={s.inputMode === 'trackpad' ? 0 : 1}
              onSelect={i => set('inputMode', i === 0 ? 'trackpad' : 'touch')}
            />
            <DrsText role="caption" color={palette.textMuted}>
              {s.inputMode === 'trackpad'
                ? 'The screen is a trackpad: slide to move the pointer, tap to click, tap with two fingers to right-click, press and hold then slide to drag. Best for precise work on small text.'
                : 'Tap exactly where you want to click; press and hold then slide to drag. Best for big buttons and quick taps.'}
            </DrsText>
          </View>
          <View style={styles.gestures}>
            {(
              [
                ['Pinch', 'Zoom into small text — a map in the corner shows where you are'],
                ['Two fingers, slide', 'Scroll the remote window'],
                ['Two-finger tap', 'Right-click'],
                ['Keyboard button', 'Typing, Ctrl / Alt / Shift / Win, arrows, F-keys, Ctrl+Alt+Del'],
              ] as const
            ).map(([g, what]) => (
              <View key={g} style={styles.gestureRow}>
                <DrsText role="mono" color={palette.signal} style={{ width: 128 }}>
                  {g}
                </DrsText>
                <DrsText role="caption" color={palette.textSecondary} style={{ flex: 1 }}>
                  {what}
                </DrsText>
              </View>
            ))}
          </View>
          <SettingSwitch
            title="Vibrate on click"
            description="A short tap you can feel each time a click or key is sent."
            value={s.haptics}
            onChange={v => set('haptics', v)}
          />
        </SettingsCard>

        <SettingsCard
          title="Connection"
          subtitle="What you ask for when you connect"
          icon="share"
          onLayout={y => (offsets.current.connection = y)}>
          <SettingSwitch
            title="Ask for control when I connect"
            description="Only ever a request. What you are granted is decided by the person at the other machine."
            value={s.requestControl}
            onChange={v => set('requestControl', v)}
          />
          <View style={styles.info}>
            <DrsIcon name="shield" size={20} color={palette.statusOnline} />
            <View style={{ flex: 1, gap: space.xs }}>
              <DrsText role="eyebrow" color={palette.textSecondary}>
                Never listening
              </DrsText>
              <DrsText role="caption" color={palette.textMuted}>
                This phone only makes connections; it holds no port open and nobody can connect to it.
                Sessions are end-to-end encrypted and the other machine's key is verified.
              </DrsText>
            </View>
          </View>
        </SettingsCard>

        <SettingsCard
          title="Beyond this network"
          subtitle={configured ? 'Rendezvous server configured' : 'This network only'}
          icon="globe"
          onLayout={y => (offsets.current.network = y)}>
          <DrsText role="caption" color={palette.textSecondary}>
            {configured
              ? 'A typed address is looked for on this network first, and only then asked of the server below. Clearing the server puts this phone back to this network only.'
              : 'Leave these blank to stay on this network. With a rendezvous server filled in, an address that is not found here is asked of that server, and the connection is made directly between the two machines wherever it can be.'}
          </DrsText>
          <SectionHeader text="Rendezvous" />
          <SettingField
            title="Rendezvous server"
            placeholder="host:port"
            keyboardType="url"
            value={s.rendezvousServer}
            onCommit={v => set('rendezvousServer', v)}
            description="Where to ask when an address is not on this network. It never sees your screen or your keystrokes — it answers “where is this machine” and passes the two ends' connection details to each other."
          />
          <SettingField
            title="Certificate name"
            placeholder="optional — defaults to the host above"
            value={s.rendezvousServerName}
            onCommit={v => set('rendezvousServerName', v)}
            description="The name the certificate is checked against, when it differs from the address you dial the server on. The certificate itself is always verified; there is no option to skip the check."
          />
          <SectionHeader text="NAT traversal" />
          <SettingField
            title="STUN server"
            placeholder="stun:host:port"
            keyboardType="url"
            value={s.stunUrl}
            onCommit={v => set('stunUrl', v)}
            description="How this phone discovers what its address looks like from outside. Needed for a connection between two networks, such as mobile data to a home network."
          />
          <SettingField
            title="TURN server"
            placeholder="turn:host:port"
            keyboardType="url"
            value={s.turnUrl}
            onCommit={v => set('turnUrl', v)}
            description="The fallback for the connections that cannot be made directly — roughly one in ten. All of the video goes through it, so it is slower and somebody is paying for the traffic. Leave these blank if your rendezvous server provides one."
          />
          <SettingField title="TURN username" value={s.turnUsername} onCommit={v => set('turnUsername', v)} />
          <SettingField
            title="TURN password"
            secret
            value={s.turnCredential}
            onCommit={v => set('turnCredential', v)}
            description="Use a credential issued to you, not one shared with anybody else — or leave it blank and let the rendezvous server issue one."
          />
          <SettingSwitch
            title="Use the TURN server when a direct connection fails"
            description="On, a connection that cannot be made directly is relayed rather than refused. Off, it fails — which is what somebody paying for the relay's traffic may want."
            value={s.allowRelay}
            onChange={v => set('allowRelay', v)}
          />
        </SettingsCard>

        <SettingsCard
          title="About"
          subtitle="This build and this phone"
          icon="logo"
          onLayout={y => (offsets.current.about = y)}>
          <DrsText role="mono" color={palette.textSecondary}>
            DViewer for Android 0.1.0 · {app.isPreview ? 'preview engine' : 'drs core'}
          </DrsText>
          <View style={styles.pills}>
            {(
              [
                ['Connection engine', !app.isPreview],
                ['Hardware decoding', !app.isPreview],
                ['Input control', !app.isPreview],
              ] as const
            ).map(([label, ok]) => (
              <View
                key={label}
                style={[
                  styles.pill,
                  ok
                    ? { backgroundColor: palette.statusOnlineWash, borderColor: palette.statusOnlineBorder }
                    : { backgroundColor: palette.field, borderColor: palette.panelBorder },
                ]}>
                <StatusDot state={ok ? 'online' : 'offline'} label={`${label}: ${ok ? 'yes' : 'no'}`} showLabel={false} />
                <DrsText role="caption" color={ok ? palette.textPrimary : palette.textSecondary}>
                  {`${label}: ${ok ? 'yes' : 'no'}`}
                </DrsText>
              </View>
            ))}
          </View>
          {app.isPreview && (
            <DrsText role="caption" color={palette.textMuted}>
              · This build runs the interface on sample data. The connection engine — the same C++ core
              the Windows and Mac apps use — is the next step.
            </DrsText>
          )}
          <DrsButton text="Reset everything to defaults" variant="secondary" onPress={app.resetSettings} />
        </SettingsCard>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  semi: { fontWeight: '600' },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: space.gutter,
    paddingTop: space.xl,
    paddingBottom: space.lg,
  },
  menu: { gap: space.xs, paddingHorizontal: space.gutter, paddingBottom: space.md },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    height: 40,
    paddingHorizontal: space.md,
    borderRadius: radius.field,
    borderWidth: 1,
    borderColor: palette.transparent,
  },
  chipCur: { backgroundColor: palette.accentWash, borderColor: palette.accentGlow },
  cards: { padding: space.gutter, paddingTop: space.sm, gap: space.xl, paddingBottom: space.xxl * 2 },
  info: {
    flexDirection: 'row',
    gap: space.md,
    padding: space.md,
    borderRadius: radius.field,
    backgroundColor: palette.field,
    borderWidth: 1,
    borderColor: palette.panelBorder,
  },
  gestures: {
    gap: space.sm,
    padding: space.md,
    borderRadius: radius.field,
    backgroundColor: palette.field,
    borderWidth: 1,
    borderColor: palette.panelBorder,
  },
  gestureRow: { flexDirection: 'row', gap: space.md, alignItems: 'flex-start' },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    height: metrics.pillHeight,
    paddingHorizontal: space.md,
    borderRadius: metrics.pillHeight / 2,
    borderWidth: 1,
  },
});
