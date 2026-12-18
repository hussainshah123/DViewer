import React, { useRef, useState } from 'react';
import { FadeIn } from '../components/FadeIn';
import { SharePanel } from '../components/SharePanel';
import {
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { AddressField } from '../components/AddressField';
import { DrsText } from '../components/DrsText';
import { GlowPanel } from '../components/GlowPanel';
import { HostCard } from '../components/HostCard';
import { PreviewBadge } from '../components/PreviewBadge';
import { RadarScene } from '../components/RadarScene';
import { SegmentedSwitch } from '../components/SegmentedSwitch';
import { StatusDot } from '../components/StatusDot';
import { TabStrip } from '../components/TabStrip';
import { useApp, type ViewMode } from '../state/AppState';
import { metrics, palette, radius, space } from '../theme/theme';

// LauncherScreen.qml for a phone. Same three bands — access card, tabs, content panel — with the
// card reordered: connecting to somebody is what a phone is for, so the connect bar leads, and the
// "this device" half below it says plainly that a phone views and controls but is never viewed.

const MODES: ViewMode[] = ['tiles', 'compact', 'list'];

export function LauncherScreen({
  onConnect,
}: {
  onConnect: (target: string) => void;
}) {
  const app = useApp();
  const { width } = useWindowDimensions();
  const [tab, setTab] = useState(0);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const list = tab === 0 ? app.discovery.peers : app.recent;
  const showRadar = tab === 0 && app.discovery.peers.length === 0;
  // The radar lights up for whatever the app is really listening for: LAN discovery, or (on the
  // phone) computers asking through the rendezvous server to connect to this phone.
  const scanning = app.discovery.listening;
  const waiting = !scanning && app.hosting.listening;
  const radarLit = scanning || waiting;
  const busy = app.sessions.some(
    s => !['connected', 'ended', 'failed'].includes(s.phase),
  );
  const panelW = width - 2 * space.gutter;

  return (
    <ScrollView
      ref={scroll}
      style={{ flex: 1 }}
      contentContainerStyle={styles.page}
      keyboardShouldPersistTaps="handled"
    >
      {app.isPreview && <PreviewBadge />}

      {/* ---- 1. The access card ---- */}
      <FadeIn index={1}>
        <GlowPanel lit style={styles.card}>
          <View style={{ gap: space.md }}>
            <DrsText role="eyebrow">Connect to remote client</DrsText>
            <AddressField
              busy={busy}
              onSubmit={onConnect}
              onHistory={() => {
                setTab(1);
                scroll.current?.scrollTo({ y: 360, animated: true });
              }}
            />
          </View>

          <View style={styles.hair} />

          <View style={{ gap: space.md }}>
            <View style={styles.eyebrowRow}>
              <DrsText role="eyebrow">This device</DrsText>
              <DrsText role="eyebrow" color={palette.textMuted}>
                ·
              </DrsText>
              <DrsText role="eyebrow" color={palette.textMuted}>
                {app.hosting.listening || app.hosting.sharingWith
                  ? 'Viewer · Shared'
                  : 'Viewer'}
              </DrsText>
            </View>
            <View style={styles.deviceRow}>
              <DrsText role="heading" style={{ flex: 1 }} numberOfLines={1}>
                {app.identity?.deviceName ?? '— — — —'}
              </DrsText>
              <NetworkBadge state={app.rendezvous} />
            </View>
            {app.hosting.available ? (
              <SharePanel />
            ) : (
              <DrsText role="caption" color={palette.textSecondary}>
                This phone sees and controls other machines • End-to-end
                encrypted
              </DrsText>
            )}
          </View>
        </GlowPanel>
      </FadeIn>

      {/* ---- 2. Tabs ---- */}
      <FadeIn index={2}>
        <View>
          <TabStrip
            titles={[
              `Discovered (${app.discovery.peers.length})`,
              `Recent (${app.recent.length})`,
            ]}
            icons={['beacon', 'clock']}
            index={tab}
            onSelect={setTab}
          />
        </View>
        <SegmentedSwitch
          titles={['Tiles', 'Compact', 'List']}
          icons={['tiles', 'compact', 'list']}
          compact
          index={MODES.indexOf(app.settings.viewMode)}
          onSelect={i => app.setSetting('viewMode', MODES[i])}
          style={{ alignSelf: 'flex-end', marginTop: -space.md }}
        />
      </FadeIn>

      {/* ---- 3. Content panel ---- */}
      <FadeIn index={3}>
        <GlowPanel grid={showRadar} style={styles.content}>
          {showRadar ? (
            <View style={{ alignItems: 'center', gap: space.sm }}>
              <RadarScene
                width={panelW - 2}
                height={Math.min(300, panelW * 0.8)}
                active={radarLit}
              />
              <DrsText role="hero" style={styles.center}>
                {scanning
                  ? 'No other machine on this network is announcing itself.'
                  : waiting
                  ? 'Waiting for a computer to connect.'
                  : "Network discovery isn't running."}
              </DrsText>
              <DrsText
                role="body"
                color={palette.textSecondary}
                style={styles.center}
              >
                {scanning
                  ? 'Start DViewer on the other machine, or type its address above to connect directly.'
                  : waiting
                  ? "Computers can connect with this phone's address above. Each request asks you first."
                  : app.discovery.unavailableReason}
              </DrsText>
              <View style={styles.strip}>
                <StatusDot
                  state={radarLit ? 'online' : 'offline'}
                  label={radarLit ? 'Listening' : 'Not listening'}
                  showLabel={false}
                />
                <DrsText
                  role="caption"
                  color={palette.textSecondary}
                  style={{ flexShrink: 1 }}
                >
                  {scanning
                    ? 'Listening on the local network  •  Waiting for peer announcements…'
                    : waiting
                    ? 'Online through the server  •  Auto-discovery off'
                    : 'Auto-discovery off  •  You can still connect by ID or address'}
                </DrsText>
              </View>
            </View>
          ) : list.length === 0 ? (
            <DrsText
              role="body"
              color={palette.textMuted}
              style={[styles.center, { paddingVertical: space.xxl }]}
            >
              Machines you connect to will be listed here.
            </DrsText>
          ) : (
            <View style={{ gap: space.tileGap }}>
              {list.map(p => (
                <FadeIn key={p.target} index={3 + list.indexOf(p)}>
                  <HostCard
                    key={p.target}
                    peer={p}
                    mode={app.settings.viewMode}
                    onPress={() => onConnect(p.target)}
                    onRemove={
                      tab === 1 ? () => app.forgetRecent(p.target) : undefined
                    }
                  />
                </FadeIn>
              ))}
            </View>
          )}
        </GlowPanel>
      </FadeIn>
    </ScrollView>
  );
}

function NetworkBadge({
  state,
}: {
  state: 'offline' | 'connecting' | 'online';
}) {
  const look = {
    online: {
      text: 'Network: online · secure',
      fill: palette.statusOnlineWash,
      border: palette.statusOnlineBorder,
      tint: palette.statusOnline,
      dot: 'online' as const,
    },
    connecting: {
      text: 'Network: connecting',
      fill: palette.field,
      border: palette.panelBorder,
      tint: palette.statusAway,
      dot: 'away' as const,
    },
    offline: {
      text: 'Network: offline',
      fill: palette.field,
      border: palette.panelBorder,
      tint: palette.textSecondary,
      dot: 'offline' as const,
    },
  }[state];
  return (
    <View
      style={[
        styles.badge,
        { backgroundColor: look.fill, borderColor: look.border },
      ]}
    >
      <StatusDot state={look.dot} label={look.text} showLabel={false} />
      <DrsText role="mono" color={look.tint} style={{ fontSize: 11 }}>
        {look.text.toUpperCase()}
      </DrsText>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { padding: space.gutter, gap: space.xl, paddingBottom: space.xxl * 2 },
  card: { padding: metrics.heroPadding, gap: metrics.heroPadding },
  hair: { height: 1, backgroundColor: palette.hairline },
  eyebrowRow: { flexDirection: 'row', gap: space.sm },
  deviceRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  content: { padding: space.lg, minHeight: 200 },
  center: { textAlign: 'center' },
  strip: {
    marginTop: space.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: metrics.pillHeight,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
    borderRadius: metrics.pillHeight / 2,
    backgroundColor: palette.field,
    borderWidth: 1,
    borderColor: palette.panelBorder,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    height: 30,
    paddingHorizontal: space.md,
    borderRadius: radius.button,
    borderWidth: 1,
  },
});
