// "Share this phone" — the host half of the launcher's This-device card.
//
// Off by default. When on, an Android service keeps the phone registered and waiting — in the
// background, after the app is swiped away, and after a reboot. Nothing is shared until a computer
// asks, the person accepts on the request screen, and Android's own dialog is accepted too.

import React, { useEffect, useState } from 'react';
import {
  AppState as RNAppState,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import Clipboard from '@react-native-clipboard/clipboard';
import { core } from '../core';
import type { BackgroundStatus } from '../core/types';
import { useApp } from '../state/AppState';
import { groupAddress, palette, radius, space } from '../theme/theme';
import { DrsButton } from './DrsButton';
import { DrsIcon, type IconName } from './DrsIcon';
import { DrsText } from './DrsText';
import { SettingSwitch } from './SettingRows';
import { StatusDot } from './StatusDot';

// Android permissions live in system Settings; re-read them whenever the app comes back to the
// front, which is exactly when somebody returns from granting one.
function useSystemGrants(): { a11y: boolean; bg: BackgroundStatus } {
  const read = () => ({
    a11y: core.accessibilityEnabled(),
    bg: core.backgroundStatus(),
  });
  const [v, setV] = useState(read);
  useEffect(() => {
    const sub = RNAppState.addEventListener('change', s => {
      if (s === 'active') {
        setV(read());
      }
    });
    return () => sub.remove();
  }, []);
  return v;
}

export function SharePanel() {
  const app = useApp();
  const { hosting, settings, setSetting, identity } = app;
  const { a11y, bg } = useSystemGrants();
  const [copied, setCopied] = useState(false);

  if (!hosting.available) {
    return null;
  }

  const address = identity?.addressId ?? '';
  const status: {
    state: 'online' | 'away' | 'offline' | 'error';
    label: string;
  } = hosting.sharingWith
    ? {
        state: 'error',
        label: `Shared with ${groupAddress(hosting.sharingWith)}`,
      }
    : hosting.listening
    ? {
        state: 'online',
        label: 'Waiting for a computer to ask — also in the background',
      }
    : hosting.enabled
    ? { state: 'away', label: 'Starting…' }
    : { state: 'offline', label: 'Not shared' };

  return (
    <View style={styles.wrap}>
      <View style={styles.addressRow}>
        <View style={{ flex: 1 }}>
          <DrsText role="label" color={palette.textMuted}>
            THIS PHONE'S ADDRESS
          </DrsText>
          <DrsText
            role="hero"
            color={palette.signal}
            style={styles.address}
            selectable
          >
            {address ? groupAddress(address) : '— — —'}
          </DrsText>
        </View>
        {!!address && (
          <Pressable
            accessibilityLabel="Copy this phone's address"
            hitSlop={8}
            style={styles.copy}
            onPress={() => {
              Clipboard.setString(address);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
          >
            <DrsIcon
              name={copied ? 'check' : 'copy'}
              size={18}
              color={copied ? palette.statusOnline : palette.textSecondary}
            />
          </Pressable>
        )}
      </View>

      <SettingSwitch
        title="Let computers connect to this phone"
        description="Keeps listening in the background. Each request asks you first, and Android asks again before your screen is shared."
        value={hosting.enabled}
        onChange={v => app.setSharing(v, settings.offerControl)}
      />

      {hosting.enabled && (
        <>
          <SettingSwitch
            title="Allow control"
            description="Tap, swipe and type from the computer. You still choose for each session."
            value={settings.offerControl}
            onChange={v => {
              setSetting('offerControl', v);
              app.setSharing(true, v);
            }}
          />

          {hosting.pendingRequest && (
            <Grant
              icon="monitor"
              tone={palette.signal}
              text="A computer is waiting for your answer."
              action="Answer"
              onPress={() => core.openConsent()}
            />
          )}

          <View style={styles.statusRow}>
            <StatusDot state={status.state} label={status.label} />
          </View>
          {!!hosting.error && (
            <DrsText role="caption" color={palette.statusError}>
              {hosting.error}
            </DrsText>
          )}

          {/* What Android needs granted for this to keep working when the app is closed. */}
          {(!bg.battery ||
            !bg.overlay ||
            !bg.notifications ||
            (settings.offerControl && !a11y)) && (
            <DrsText
              role="label"
              color={palette.textMuted}
              style={{ marginTop: space.xs }}
            >
              FOR THE BACKGROUND
            </DrsText>
          )}
          {!bg.battery && (
            <Grant
              icon="power"
              tone={palette.statusAway}
              text="Let DViewer run without battery limits, or Android may stop it while the screen is off."
              action="Allow"
              onPress={() => core.requestBatteryExemption()}
            />
          )}
          {!bg.overlay && (
            <Grant
              icon="tiles"
              tone={palette.statusAway}
              text="Allow “display over other apps”, so a request can open on screen when DViewer is closed."
              action="Allow"
              onPress={() => core.openOverlaySettings()}
            />
          )}
          {!bg.notifications && (
            <Grant
              icon="dot"
              tone={palette.statusAway}
              text="Allow notifications — requests and the sharing indicator arrive there."
              action="Allow"
              onPress={() => app.setSharing(true, settings.offerControl)}
            />
          )}
          {settings.offerControl && !a11y && (
            <Grant
              icon="shield"
              tone={palette.statusAway}
              text="Control needs DViewer switched on in Accessibility settings. Until then computers can only watch."
              action="Open"
              onPress={() => core.openAccessibilitySettings()}
            />
          )}
        </>
      )}
    </View>
  );
}

function Grant({
  icon,
  tone,
  text,
  action,
  onPress,
}: {
  icon: IconName;
  tone: string;
  text: string;
  action: string;
  onPress: () => void;
}) {
  return (
    <View style={styles.notice}>
      <DrsIcon name={icon} size={16} color={tone} />
      <DrsText role="caption" color={palette.textSecondary} style={{ flex: 1 }}>
        {text}
      </DrsText>
      <DrsButton text={action} variant="outline" onPress={onPress} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.sm },
  addressRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  address: { letterSpacing: 1, marginTop: space.xs },
  copy: {
    width: 40,
    height: 40,
    borderRadius: radius.button,
    borderWidth: 1,
    borderColor: palette.hairline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    padding: space.md,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: palette.hairline,
    backgroundColor: palette.field,
  },
  statusRow: { paddingVertical: space.xs },
});
