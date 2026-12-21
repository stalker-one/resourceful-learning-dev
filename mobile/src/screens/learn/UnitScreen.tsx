import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { listTopics } from '../../api/curriculum';
import { Empty, ErrorState, Loading } from '../../components/states';
import { colors, font, radius, space } from '../../theme';
import type { LearnStackParams } from '../../navigation/types';

export default function UnitScreen({ route, navigation }: NativeStackScreenProps<LearnStackParams, 'Unit'>) {
  const { unitId, name, subject } = route.params;
  const topics = useQuery({ queryKey: ['topics', unitId], queryFn: () => listTopics({ unitId }), staleTime: 5 * 60_000 });
  return (
    <SafeAreaView style={s.root} edges={['top']}>
      <View style={s.bar}><Pressable onPress={navigation.goBack} accessibilityLabel="Back" style={s.back}><Ionicons name="arrow-back" size={20} color={colors.navy} /></Pressable></View>
      <ScrollView contentContainerStyle={s.scroll}>
        <View style={s.badge}><Text style={s.badgeText}>{subject}</Text></View>
        <Text style={s.h1}>{name}</Text>
        <Text style={s.section}>Topics</Text>
        {topics.isLoading ? <Loading /> : topics.isError ? <ErrorState onRetry={() => topics.refetch()} /> :
          !topics.data?.length ? <Empty text="No topics yet for this unit." /> :
          topics.data.map((t) => (
            <Pressable key={t.id} accessibilityRole="button" onPress={() => navigation.navigate('Topic', { id: t.id, name: t.name, subject, unit: name })} style={s.row}>
              <View style={s.icon}><Ionicons name="play" size={16} color={colors.blue} /></View>
              <Text style={s.topic}>{t.name}</Text>
              <Ionicons name="chevron-forward" size={18} color={colors.muted} />
            </Pressable>))}
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  bar: { paddingHorizontal: space.lg, paddingTop: space.sm },
  back: { width: 38, height: 38, borderRadius: 12, backgroundColor: colors.skyTint, alignItems: 'center', justifyContent: 'center' },
  scroll: { padding: space.lg, paddingBottom: space.xxl },
  badge: { alignSelf: 'flex-start', backgroundColor: colors.skyTint, borderRadius: 12, paddingHorizontal: 10, height: 24, justifyContent: 'center' },
  badgeText: { fontFamily: font.bold, fontSize: 12, color: colors.blue },
  h1: { fontFamily: font.black, fontSize: 26, lineHeight: 30, color: colors.navy, marginTop: 6 },
  section: { fontFamily: font.black, fontSize: 20, color: colors.navy, marginTop: space.xl, marginBottom: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: '#fff', borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, padding: space.md, marginBottom: space.sm },
  icon: { width: 34, height: 34, borderRadius: 10, backgroundColor: colors.skyTint, alignItems: 'center', justifyContent: 'center' },
  topic: { flex: 1, fontFamily: font.bold, fontSize: 15, color: colors.navy },
});
