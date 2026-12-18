// The session indicator for a shared phone: always on top, on every screen, for as long as a
// computer can see this phone — driven by the core's on_session_indicator, never inferred. It is
// not dismissible; the only way to make it go away is to stop sharing.

import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useApp } from '../state/AppState';
import { groupAddress, palette, radius, space } from '../theme/theme';
import { DrsIcon } from './DrsIcon';
import { DrsText } from './DrsText';

export function SharingBar() {
  const app = useApp();
  const h = app.hosting;
  if (!h.sharingWith) {
    return null;
  }
  const activity =
    h.pointerActive && h.keyboardActive
      ? ' · touching and typing'
      : h.pointerActive
      ? ' · touching'
      : h.keyboardActive
      ? ' · typing'
      : '';
  return (
    <View
      style={styles.bar}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
    >
      <View style={styles.dot} />
      <DrsText
        role="caption"
        color={palette.textOnAccent}
        style={{ flex: 1 }}
        numberOfLines={1}
      >
        {`${
          h.control ? 'Shared and controlled' : 'Screen shared'
        } with ${groupAddress(h.sharingWith)}${activity}`}
      </DrsText>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Stop sharing this phone"
        onPress={app.stopSharing}
        style={({ pressed }) => [styles.stop, pressed && { opacity: 0.7 }]}
      >
        <DrsIcon name="power" size={14} color={palette.statusError} />
        <DrsText role="label" color={palette.statusError}>
          STOP
        </DrsText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.gutter,
    paddingVertical: space.sm,
    backgroundColor: palette.statusError,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: palette.textOnAccent,
  },
  stop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderRadius: radius.button,
    backgroundColor: palette.textOnAccent,
  },
});
