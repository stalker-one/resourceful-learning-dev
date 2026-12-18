import React from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Body, H1 } from '../components/ui';
import { colors, space } from '../theme';

const make = (title: string, text: string) => () => (
  <SafeAreaView style={s.root}>
    <View style={s.inner}>
      <H1>{title}</H1>
      <Body style={{ marginTop: space.sm }}>{text}</Body>
    </View>
  </SafeAreaView>
);

export const LearnScreen = make('Learn', 'Subjects, units and Skills Quest are next to build.');
export const AskRileyScreen = make('Ask Riley', 'Chat and the homework scanner are next to build.');
export const ExploreScreen = make('Explore', 'Games and study tools are next to build.');

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  inner: { flex: 1, padding: space.xl, justifyContent: 'center' },
});
