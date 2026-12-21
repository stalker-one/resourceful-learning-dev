import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { PrimaryButton } from './ui';
import { colors, font, space } from '../theme';

export const Loading = () => <View style={s.c}><ActivityIndicator color={colors.blue} /></View>;

export function ErrorState({ onRetry, text }: { onRetry: () => void; text?: string }) {
  return (
    <View style={s.c}>
      <Text style={s.t}>{text ?? 'We could not load this. Check your connection and try again.'}</Text>
      <PrimaryButton label="Try again" onPress={onRetry} style={{ marginTop: space.lg }} />
    </View>
  );
}
export const Empty = ({ text }: { text: string }) => <View style={s.c}><Text style={s.t}>{text}</Text></View>;

const s = StyleSheet.create({
  c: { padding: space.xl, alignItems: 'center', justifyContent: 'center' },
  t: { fontFamily: font.semibold, fontSize: 15, color: colors.muted, textAlign: 'center' },
});
