import React from 'react';
import { Text, type TextProps } from 'react-native';
import { font, palette, typography, type TextRole } from '../theme/theme';

// The only text component. `role` picks the style from theme_guide.md's type table, so no call
// site types a pixel size.
export function DrsText({
  role = 'body',
  color,
  style,
  children,
  ...rest
}: Omit<TextProps, 'role'> & { role?: TextRole; color?: string }) {
  // `role` here is the type role from theme_guide.md, not React Native's accessibility role,
  // which this component never sets.
  const t = typography[role];
  const content =
    t.upper && typeof children === 'string' ? children.toUpperCase() : children;
  return (
    <Text
      {...rest}
      allowFontScaling={role !== 'display'}
      style={[
        {
          color: color ?? palette.textPrimary,
          fontSize: t.size,
          fontWeight: t.weight,
          fontFamily: t.mono ? font.mono : font.family,
          letterSpacing: t.tracking,
        },
        style,
      ]}>
      {content}
    </Text>
  );
}
