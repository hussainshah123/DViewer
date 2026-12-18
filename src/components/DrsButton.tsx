import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  View,
  type ViewStyle,
} from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useReducedMotion } from '../state/useReducedMotion';
import { metrics, motion, palette, radius } from '../theme/theme';
import { DrsIcon, type IconName } from './DrsIcon';
import { DrsText } from './DrsText';

export type ButtonVariant =
  | 'cta'
  | 'primary'
  | 'secondary'
  | 'outline'
  | 'ghost'
  | 'danger';

// theme_guide.md "Buttons". One cta per screen: it keeps its accent at 45% when disabled rather
// than turning grey, so the screen keeps its focal point, and it carries the soft accent glow.
export function DrsButton({
  text,
  variant = 'secondary',
  icon,
  trailingIcon,
  disabled = false,
  busy = false,
  onPress,
  style,
  accessibilityHint,
}: {
  text: string;
  variant?: ButtonVariant;
  icon?: IconName;
  trailingIcon?: IconName;
  disabled?: boolean;
  busy?: boolean;
  onPress?: () => void;
  style?: ViewStyle;
  accessibilityHint?: string;
}) {
  const cta = variant === 'cta';
  const still = useReducedMotion();
  // Press: a quick squeeze and a springy release.
  const press = useRef(new Animated.Value(0)).current;
  const squeeze = (to: number) =>
    still
      ? press.setValue(0)
      : Animated.spring(press, {
          toValue: to,
          speed: 40,
          bounciness: to ? 0 : 8,
          useNativeDriver: true,
        }).start();

  return (
    <Animated.View
      style={[
        cta ? styles.ctaWrap : null,
        {
          transform: [
            {
              scale: press.interpolate({
                inputRange: [0, 1],
                outputRange: [1, cta ? 0.97 : 0.95],
              }),
            },
          ],
        },
        style?.flexGrow !== undefined || style?.flex !== undefined
          ? { flexGrow: style.flexGrow, flex: style.flex }
          : null,
      ]}
    >
      <Pressable
        onPressIn={() => squeeze(1)}
        onPressOut={() => squeeze(0)}
        accessibilityRole="button"
        accessibilityLabel={text}
        accessibilityHint={accessibilityHint}
        accessibilityState={{ disabled, busy }}
        disabled={disabled || busy}
        onPress={onPress}
        hitSlop={6}
        style={({ pressed }) => [
          styles.base,
          cta ? styles.cta : styles.regular,
          variantStyle(variant, pressed),
          cta && !disabled && styles.glow,
          disabled && (cta ? styles.ctaDisabled : styles.disabled),
          style,
        ]}
      >
        {cta && <CtaFill disabled={disabled} still={still} />}
        <View style={styles.row}>
          {icon && (
            <DrsIcon
              name={icon}
              size={cta ? 20 : 16}
              color={inkFor(variant, disabled)}
            />
          )}
          <DrsText
            role={cta ? 'title' : 'body'}
            color={inkFor(variant, disabled)}
            style={
              cta
                ? styles.ctaText
                : variant === 'primary'
                ? styles.semi
                : undefined
            }
          >
            {cta ? text.toUpperCase() : text}
          </DrsText>
          {(trailingIcon || (cta && !busy)) && (
            <DrsIcon
              name={trailingIcon ?? 'arrowRight'}
              size={cta ? 20 : 16}
              strokeWidth={cta ? 2 : 1.5}
              color={inkFor(variant, disabled)}
            />
          )}
        </View>
      </Pressable>
    </Animated.View>
  );
}

// The CTA's face: a blue gradient with a band of light that sweeps across every few seconds.
function CtaFill({ disabled, still }: { disabled: boolean; still: boolean }) {
  const [w, setW] = useState(0);
  const sweep = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (still || disabled || w === 0) {
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(sweep, {
          toValue: 1,
          duration: 1100,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.delay(motion.sheenMs - 1100),
        Animated.timing(sweep, {
          toValue: 0,
          duration: 0,
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [sweep, still, disabled, w]);
  return (
    <View
      pointerEvents="none"
      style={styles.fill}
      onLayout={e => setW(e.nativeEvent.layout.width)}
    >
      <Svg style={StyleSheet.absoluteFill} preserveAspectRatio="none">
        <Defs>
          <LinearGradient id="cta" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={palette.accentHover} />
            <Stop offset="0.55" stopColor={palette.accent} />
            <Stop offset="1" stopColor={palette.accentDeep} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#cta)" />
      </Svg>
      {w > 0 && !disabled && (
        <Animated.View
          style={[
            styles.sheen,
            {
              transform: [
                {
                  translateX: sweep.interpolate({
                    inputRange: [0, 1],
                    outputRange: [-120, w + 40],
                  }),
                },
                { skewX: '-20deg' },
              ],
            },
          ]}
        >
          <Svg width={80} height="100%" preserveAspectRatio="none">
            <Defs>
              <LinearGradient id="sheen" x1="0" y1="0" x2="1" y2="0">
                <Stop
                  offset="0"
                  stopColor={palette.textOnAccent}
                  stopOpacity="0"
                />
                <Stop
                  offset="0.5"
                  stopColor={palette.textOnAccent}
                  stopOpacity="0.35"
                />
                <Stop
                  offset="1"
                  stopColor={palette.textOnAccent}
                  stopOpacity="0"
                />
              </LinearGradient>
            </Defs>
            <Rect width="100%" height="100%" fill="url(#sheen)" />
          </Svg>
        </Animated.View>
      )}
    </View>
  );
}

function inkFor(v: ButtonVariant, disabled: boolean) {
  if (disabled && v !== 'cta') {
    return palette.textDisabled;
  }
  switch (v) {
    case 'cta':
    case 'primary':
      return palette.textOnAccent;
    case 'outline':
      return palette.accent;
    case 'danger':
      return palette.statusError;
    case 'ghost':
      return palette.textSecondary;
    default:
      return palette.textPrimary;
  }
}

function variantStyle(v: ButtonVariant, pressed: boolean): ViewStyle {
  switch (v) {
    case 'cta':
    case 'primary':
      return {
        backgroundColor: pressed ? palette.accentPressed : palette.accent,
      };
    case 'secondary':
      return {
        backgroundColor: pressed ? palette.pressed : palette.field,
        borderColor: pressed ? palette.signalDim : palette.panelBorder,
        borderWidth: 1,
      };
    case 'outline':
      return {
        backgroundColor: pressed ? palette.accentWash : palette.transparent,
        borderColor: palette.accent,
        borderWidth: 1,
      };
    case 'danger':
      return {
        backgroundColor: pressed
          ? palette.statusErrorWash
          : palette.transparent,
        borderColor: palette.statusError,
        borderWidth: 1,
      };
    default:
      return {
        backgroundColor: pressed ? palette.raised : palette.transparent,
      };
  }
}

const styles = StyleSheet.create({
  base: {
    borderRadius: radius.button,
    alignItems: 'center',
    justifyContent: 'center',
  },
  regular: { minHeight: metrics.buttonHeight + 8, paddingHorizontal: 14 },
  cta: {
    height: metrics.ctaHeight,
    paddingHorizontal: 22,
    borderRadius: radius.field,
    overflow: 'hidden',
  },
  ctaWrap: { borderRadius: radius.field },
  fill: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 },
  sheen: { position: 'absolute', top: 0, bottom: 0, width: 80 },
  glow: {
    shadowColor: palette.accent,
    shadowOpacity: 0.55,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 0 },
    elevation: 10,
  },
  ctaDisabled: { opacity: 0.45 },
  disabled: { opacity: 0.8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  ctaText: { fontWeight: '700', letterSpacing: 1 },
  semi: { fontWeight: '600' },
});
