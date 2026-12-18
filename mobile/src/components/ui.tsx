import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextStyle, View, ViewStyle } from 'react-native';
import { colors, font, radius, space } from '../theme';

export function PrimaryButton(props: {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  variant?: 'primary' | 'soft';
  style?: ViewStyle;
}) {
  const soft = props.variant === 'soft';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={props.label}
      onPress={props.onPress}
      disabled={props.disabled || props.loading}
      style={({ pressed }) => [
        s.btn,
        soft ? s.btnSoft : s.btnPrimary,
        (props.disabled || props.loading) && { opacity: 0.6 },
        pressed && { transform: [{ scale: 0.98 }] },
        props.style,
      ]}
    >
      {props.loading ? (
        <ActivityIndicator color={soft ? colors.navy : '#fff'} />
      ) : (
        <Text style={[s.btnText, soft && { color: colors.navy }]}>{props.label}</Text>
      )}
    </Pressable>
  );
}

export function Card({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  return <View style={[s.card, style]}>{children}</View>;
}

export function H1({ children, style }: { children: React.ReactNode; style?: TextStyle }) {
  return <Text style={[s.h1, style]}>{children}</Text>;
}

export function Body({ children, style }: { children: React.ReactNode; style?: TextStyle }) {
  return <Text style={[s.body, style]}>{children}</Text>;
}

const s = StyleSheet.create({
  btn: { height: 54, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.xl },
  btnPrimary: { backgroundColor: colors.blue },
  btnSoft: { backgroundColor: colors.skyTint },
  btnText: { color: '#fff', fontFamily: font.bold, fontSize: 17 },
  card: { backgroundColor: colors.bg, borderRadius: radius.lg, padding: space.lg, borderWidth: 1, borderColor: colors.border },
  h1: { fontFamily: font.black, fontSize: 30, lineHeight: 36, color: colors.navy },
  body: { fontFamily: font.regular, fontSize: 16, lineHeight: 22, color: colors.muted },
});
