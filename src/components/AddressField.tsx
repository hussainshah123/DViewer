import React, { useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import Clipboard from '@react-native-clipboard/clipboard';
import { extractDigits, isInviteLink } from '../core/address';
import { font, groupPartial, metrics, palette, radius, space } from '../theme/theme';
import { DrsButton } from './DrsButton';
import { DrsIcon } from './DrsIcon';
import { DrsText } from './DrsText';

// AddressField.qml, reshaped for a phone: the well is full width and the Connect cta sits under
// it, because there is no room beside it. Digits are grouped 1-3-3-3 as they are typed, in the
// display monospace, so what the person types already looks like what the other screen shows.
//
// Hints are verbatim from app/bridge/address_check.cpp and sit under the well, never inside it.

type Check = { ok: boolean; hint: string; normalised: string };

function check(text: string): Check {
  const t = text.trim();
  if (t.length === 0) {
    return { ok: false, hint: '', normalised: '' };
  }
  if (/^(drs:\/\/|https:\/\/)/i.test(t)) {
    return isInviteLink(t)
      ? { ok: true, hint: '', normalised: t }
      : {
          ok: false,
          hint: 'That invite link is incomplete — copy the whole link and paste it again.',
          normalised: '',
        };
  }
  const { syntax, digits } = extractDigits(t);
  switch (syntax) {
    case 'ok':
      return { ok: true, hint: '', normalised: digits };
    case 'checkDigit':
      return { ok: false, hint: 'That is not a valid address — check the digits.', normalised: '' };
    case 'tooLong':
      return { ok: false, hint: 'An address is ten digits.', normalised: '' };
    case 'tooShort':
      return { ok: false, hint: '', normalised: '' };
  }
  // host:port, for a machine on the same network that is not announcing itself.
  if (/^[A-Za-z0-9.-]+:\d{1,5}$/.test(t) || /^\[[0-9a-fA-F:]+\]:\d{1,5}$/.test(t)) {
    return { ok: true, hint: '', normalised: t };
  }
  return { ok: false, hint: 'Type a ten-digit address, or an IP address and port.', normalised: '' };
}

export function AddressField({
  busy,
  onSubmit,
  onHistory,
}: {
  busy: boolean;
  onSubmit: (target: string) => void;
  onHistory: () => void;
}) {
  const [raw, setRaw] = useState('');
  const [focus, setFocus] = useState(false);
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);
  const result = useMemo(() => check(raw), [raw]);

  // Pure digits are shown grouped; anything else (an IP, an invite) is shown as typed.
  const onlyDigits = /^[\d ]*$/.test(raw);
  const shown = onlyDigits ? groupPartial(raw.replace(/\D/g, '').slice(0, 10)) : raw;

  const border = result.hint
    ? palette.statusError
    : focus
    ? palette.accent
    : palette.panelBorder;

  const submit = () => {
    if (result.ok && !busy) {
      onSubmit(result.normalised);
    }
  };

  return (
    <View style={{ gap: space.md }}>
      <View style={[styles.well, { borderColor: border }]}>
        <DrsIcon name="scan" size={20} strokeWidth={1.8} color={palette.signal} />
        <TextInput
          ref={input}
          accessibilityLabel="Partner ID or remote address"
          value={shown}
          onChangeText={t => setRaw(/^[\d ]*$/.test(t) ? t.replace(/\D/g, '').slice(0, 10) : t)}
          onFocus={() => setFocus(true)}
          onBlur={() => setFocus(false)}
          onSubmitEditing={submit}
          placeholder="Enter partner ID or remote address…"
          placeholderTextColor={palette.textMuted}
          keyboardType="default"
          inputMode="text"
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="go"
          selectionColor={palette.accent}
          style={[styles.input, onlyDigits && raw.length > 0 ? styles.mono : null]}
        />
        {raw.length === 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Paste"
            hitSlop={8}
            onPress={async () => setRaw((await Clipboard.getString()).trim())}
            style={({ pressed }) => [styles.histBtn, pressed && { backgroundColor: palette.raised }]}>
            <DrsIcon name="copy" color={palette.textSecondary} />
          </Pressable>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear"
            hitSlop={8}
            onPress={() => setRaw('')}
            style={({ pressed }) => [styles.histBtn, pressed && { backgroundColor: palette.raised }]}>
            <DrsIcon name="close" color={palette.textSecondary} />
          </Pressable>
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Recent machines"
          hitSlop={8}
          onPress={onHistory}
          style={({ pressed }) => [styles.histBtn, pressed && { backgroundColor: palette.raised }]}>
          <DrsIcon name="history" size={20} color={palette.textSecondary} />
          <DrsIcon name="chevronDown" color={palette.textSecondary} />
        </Pressable>
      </View>
      {!!result.hint && (
        <DrsText role="caption" color={palette.statusError} style={{ marginTop: -space.sm }}>
          {result.hint}
        </DrsText>
      )}
      <DrsButton
        variant="cta"
        text={busy ? 'Connecting…' : 'Connect'}
        busy={busy}
        disabled={!result.ok}
        onPress={submit}
        accessibilityHint="Connects to the machine with this address"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  well: {
    height: metrics.connectFieldHeight,
    borderRadius: radius.field,
    backgroundColor: palette.field,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: space.lg,
    paddingRight: space.xs,
    gap: space.md,
  },
  input: {
    flex: 1,
    color: palette.textPrimary,
    fontSize: 16,
    fontFamily: font.family,
    paddingVertical: 0,
  },
  mono: { fontFamily: font.mono, fontSize: 20, letterSpacing: 1, fontWeight: '700' },
  histBtn: {
    height: 40,
    minWidth: 40,
    borderRadius: radius.button,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.sm,
    gap: 2,
  },
});
