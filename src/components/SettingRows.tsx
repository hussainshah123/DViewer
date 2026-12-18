import React, { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { motion, palette, radius, space, font } from '../theme/theme';
import { DrsIcon, type IconName } from './DrsIcon';
import { DrsText } from './DrsText';
import { GlowPanel } from './GlowPanel';

// SettingSwitch.qml, SettingField.qml, SectionHeader.qml and the settings card frame.

export function SettingSwitch({
  title,
  description,
  value,
  onChange,
  disabled = false,
}: {
  title: string;
  description?: string;
  value: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  const pos = useRef(new Animated.Value(value ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(pos, { toValue: value ? 1 : 0, duration: motion.fast, useNativeDriver: true }).start();
  }, [value, pos]);
  const TRACK_W = 51;
  const TRACK_H = 26;
  const KNOB = TRACK_H - 4;
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: value, disabled }}
      accessibilityLabel={title}
      accessibilityHint={description}
      disabled={disabled}
      onPress={() => onChange(!value)}
      style={[styles.switchRow, disabled && { opacity: 0.5 }]}>
      <View style={{ flex: 1, gap: 2 }}>
        <DrsText role="body" style={styles.semi}>
          {title}
        </DrsText>
        {!!description && (
          <DrsText role="caption" color={palette.textMuted}>
            {description}
          </DrsText>
        )}
      </View>
      <View
        style={[
          styles.track,
          { width: TRACK_W, height: TRACK_H },
          value
            ? { backgroundColor: palette.accent, borderColor: palette.accent }
            : { backgroundColor: palette.field, borderColor: palette.panelBorder },
        ]}>
        <Animated.View
          style={{
            width: KNOB,
            height: KNOB,
            borderRadius: KNOB / 2,
            backgroundColor: value ? palette.textOnAccent : palette.textSecondary,
            transform: [
              { translateX: pos.interpolate({ inputRange: [0, 1], outputRange: [1, TRACK_W - KNOB - 3] }) },
            ],
          }}
        />
      </View>
    </Pressable>
  );
}

export function SettingField({
  title,
  description,
  placeholder,
  value,
  onCommit,
  secret = false,
  keyboardType,
}: {
  title: string;
  description?: string;
  placeholder?: string;
  value: string;
  onCommit: (v: string) => void;
  secret?: boolean;
  keyboardType?: 'default' | 'url';
}) {
  const [text, setText] = useState(value);
  const [focus, setFocus] = useState(false);
  useEffect(() => setText(value), [value]);
  return (
    <View style={{ gap: space.xs }}>
      <DrsText role="body" style={styles.semi}>
        {title}
      </DrsText>
      <TextInput
        accessibilityLabel={title}
        value={text}
        onChangeText={setText}
        onFocus={() => setFocus(true)}
        onBlur={() => {
          setFocus(false);
          // Saved when editing finishes, not per keystroke, as on the desktop.
          if (text !== value) {
            onCommit(text.trim());
          }
        }}
        onSubmitEditing={() => onCommit(text.trim())}
        placeholder={focus ? undefined : placeholder}
        placeholderTextColor={palette.textMuted}
        secureTextEntry={secret}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType={keyboardType === 'url' ? 'url' : 'default'}
        selectionColor={palette.accent}
        style={[styles.input, { borderColor: focus ? palette.accent : palette.panelBorder }]}
      />
      {!!description && (
        <DrsText role="caption" color={palette.textMuted}>
          {description}
        </DrsText>
      )}
    </View>
  );
}

export function SectionHeader({ text }: { text: string }) {
  return (
    <View style={styles.section}>
      <DrsText role="eyebrow" color={palette.textMuted}>
        {text}
      </DrsText>
      <View style={styles.sectionLine} />
    </View>
  );
}

export function SettingsCard({
  title,
  subtitle,
  icon,
  children,
  onLayout,
}: {
  title: string;
  subtitle: string;
  icon: IconName;
  children: React.ReactNode;
  onLayout?: (y: number) => void;
}) {
  return (
    <GlowPanel style={styles.card} onLayout={e => onLayout?.(e.nativeEvent.layout.y)}>
      <View style={styles.cardHead}>
        <View style={styles.iconTile}>
          <DrsIcon name={icon} size={20} color={palette.signal} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <DrsText role="title">{title}</DrsText>
          <DrsText role="caption" color={palette.textMuted}>
            {subtitle}
          </DrsText>
        </View>
      </View>
      <View style={styles.hair} />
      <View style={{ gap: space.xl }}>{children}</View>
    </GlowPanel>
  );
}

const styles = StyleSheet.create({
  semi: { fontWeight: '600' },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: space.lg, minHeight: 48 },
  track: { borderRadius: 13, borderWidth: 1, justifyContent: 'center' },
  input: {
    height: 44,
    borderRadius: radius.field,
    backgroundColor: palette.field,
    borderWidth: 1,
    paddingHorizontal: space.md,
    color: palette.textPrimary,
    fontSize: 14,
    fontFamily: font.family,
  },
  section: { flexDirection: 'row', alignItems: 'center', gap: space.md, height: 28 },
  sectionLine: { flex: 1, height: 1, backgroundColor: palette.hairline },
  card: { padding: space.xl, gap: space.lg },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  iconTile: {
    width: 36,
    height: 36,
    borderRadius: radius.field,
    backgroundColor: palette.signalFaint,
    borderWidth: 1,
    borderColor: palette.signalDim,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hair: { height: 1, backgroundColor: palette.hairline },
});
