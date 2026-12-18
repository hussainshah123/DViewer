import React from 'react';
import { View } from 'react-native';
import { palette } from '../theme/theme';
import { DrsText } from './DrsText';

export type DotState = 'online' | 'away' | 'offline' | 'error';

const COLOR: Record<DotState, string> = {
  online: palette.statusOnline,
  away: palette.statusAway,
  offline: palette.statusOffline,
  error: palette.statusError,
};

// Status colour is never the only signal: the dot is a ring when offline, and a label is either
// shown or read out by the screen reader.
export function StatusDot({
  state,
  label,
  showLabel = true,
  size = 8,
}: {
  state: DotState;
  label: string;
  showLabel?: boolean;
  size?: number;
}) {
  const c = COLOR[state];
  const hollow = state === 'offline';
  return (
    <View
      style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
      accessible
      accessibilityLabel={label}>
      <View
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: hollow ? palette.transparent : c,
          borderWidth: hollow ? 1 : 0,
          borderColor: c,
        }}
      />
      {showLabel && (
        <DrsText role="caption" color={palette.textSecondary}>
          {label}
        </DrsText>
      )}
    </View>
  );
}
