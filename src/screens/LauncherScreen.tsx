import React, { useRef, useState } from 'react';
import { FadeIn } from '../components/FadeIn';
import { SharePanel } from '../components/SharePanel';
import { BroadcastPanel } from '../components/BroadcastPanel';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import { AddressField } from '../components/AddressField';
import { DrsText } from '../components/DrsText';
import { GlowPanel } from '../components/GlowPanel';
import { HostCard } from '../components/HostCard';
import { PreviewBadge } from '../components/PreviewBadge';
import { SegmentedSwitch } from '../components/SegmentedSwitch';
import { StatusDot } from '../components/StatusDot';
import { TabStrip } from '../components/TabStrip';
import { useApp, type ViewMode } from '../state/AppState';
import { metrics, palette, space } from '../theme/theme';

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
  const [tab, setTab] = useState(0);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const list = tab === 0 ? app.discovery.peers : app.recent;
  const showRadar = tab === 0 && app.discovery.peers.length === 0;
  const scanning = app.discovery.listening;
  const waiting = !scanning && app.hosting.listening;
  const busy = app.sessions.some(
    s => !['connected', 'ended', 'failed'].includes(s.phase),
  );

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
        <GlowPanel style={styles.card}>
          <View style={{ gap: space.md }}>
            <DrsText role="caption" color={palette.textSecondary}>
              Connect to a device
            </DrsText>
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
            <View style={styles.deviceRow}>
              <DrsText role="heading" style={{ flex: 1 }} numberOfLines={1}>
                {app.identity?.deviceName ?? '— — — —'}
              </DrsText>
              <NetworkBadge state={app.rendezvous} />
            </View>
            {app.hosting.available ? (
              <SharePanel />
            ) : Platform.OS === 'ios' ? (
              <BroadcastPanel />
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
        <GlowPanel style={styles.content}>
          {showRadar ? (
            <View style={{ alignItems: 'center', gap: space.xs }}>
              <DrsText role="heading" style={styles.center}>
                {scanning
                  ? 'Looking for devices nearby'
                  : waiting
                  ? 'Ready for incoming connections'
                  : 'Discovery is off'}
              </DrsText>
              <DrsText
                role="caption"
                color={palette.textMuted}
                style={styles.center}
              >
                {scanning || waiting
                  ? 'Or enter an address above.'
                  : app.discovery.unavailableReason}
              </DrsText>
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
      text: 'Online',
      tint: palette.statusOnline,
      dot: 'online' as const,
    },
    connecting: {
      text: 'Connecting',
      tint: palette.statusAway,
      dot: 'away' as const,
    },
    offline: {
      text: 'Offline',
      tint: palette.textSecondary,
      dot: 'offline' as const,
    },
  }[state];
  return (
    <View style={styles.badge}>
      <StatusDot state={look.dot} label={look.text} showLabel={false} />
      <DrsText role="caption" color={look.tint}>
        {look.text}
      </DrsText>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { padding: space.gutter, gap: space.lg, paddingBottom: space.xxl * 2 },
  card: { padding: metrics.heroPadding, gap: metrics.heroPadding },
  hair: { height: 1, backgroundColor: palette.hairline },
  deviceRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  content: { padding: space.lg },
  center: { textAlign: 'center' },
  badge: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
});
