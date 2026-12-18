// "Share this iPhone" — the iOS form of SharePanel.
//
// iOS lets no app capture the screen by itself: sharing is a ReplayKit broadcast the person starts
// from the system's own sheet (the button below opens it), with iOS's red indicator on for as long
// as it runs. It is view only — nothing on an iPhone can be controlled remotely — and every viewer
// still has to be allowed, from a notification.

import React from 'react';
import { requireNativeComponent, StyleSheet, View, type ViewProps } from 'react-native';
import { useApp } from '../state/AppState';
import { groupAddress, palette, space } from '../theme/theme';
import { DrsButton } from './DrsButton';
import { DrsText } from './DrsText';
import { AddressRow } from './SharePanel';
import { StatusDot } from './StatusDot';

const DrsBroadcastPicker = requireNativeComponent<ViewProps>('DrsBroadcastPicker');

export function BroadcastPanel() {
  const { hosting, identity } = useApp();
  const live = hosting.listening;

  const status: { state: 'online' | 'away' | 'offline' | 'error'; label: string } =
    hosting.sharingWith
      ? { state: 'error', label: `Watched by ${groupAddress(hosting.sharingWith)}` }
      : live
      ? { state: 'online', label: 'Broadcasting · Ready' }
      : { state: 'offline', label: 'Not shared' };

  return (
    <View style={styles.wrap}>
      <AddressRow address={identity?.addressId ?? ''} />

      {/* The system's broadcast button lies invisibly over ours: a tap opens iOS's sheet. */}
      <View style={styles.button}>
        <View pointerEvents="none">
          <DrsButton
            text={live ? 'Stop sharing screen' : 'Share screen'}
            variant={live ? 'outline' : 'cta'}
            onPress={() => {}}
          />
        </View>
        <DrsBroadcastPicker
          style={StyleSheet.absoluteFill}
          accessibilityLabel={live ? 'Stop sharing screen' : 'Share screen'}
        />
      </View>

      <View style={styles.statusRow}>
        <StatusDot state={status.state} label={status.label} />
      </View>
      {hosting.pendingRequest && (
        <DrsText role="caption" color={palette.signal}>
          Someone is asking to watch. Answer from the notification.
        </DrsText>
      )}
      {!!hosting.error && (
        <DrsText role="caption" color={palette.statusError}>
          {hosting.error}
        </DrsText>
      )}
      <DrsText role="caption" color={palette.textSecondary}>
        View only. Every viewer must be allowed from a notification.
      </DrsText>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.sm },
  button: { marginTop: space.xs },
  statusRow: { paddingVertical: space.xs },
});
