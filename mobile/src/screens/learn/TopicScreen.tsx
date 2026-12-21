import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { getTopic, objectiveText } from '../../api/curriculum';
import { ErrorState, Loading } from '../../components/states';
import { colors, font, radius, space } from '../../theme';
import type { LearnStackParams } from '../../navigation/types';

export default function TopicScreen({ route, navigation }: NativeStackScreenProps<LearnStackParams, 'Topic'>) {
  const { id, name, subject, unit } = route.params;
  const topic = useQuery({ queryKey: ['topic', id], queryFn: () => getTopic(id), staleTime: 5 * 60_000 });
  const objectives = (topic.data?.objectives ?? []).map(objectiveText).filter(Boolean);
  return (
    <SafeAreaView style={s.root} edges={['top']}>
      <View style={s.bar}><Pressable onPress={navigation.goBack} accessibilityLabel="Back" style={s.back}><Ionicons name="arrow-back" size={20} color={colors.navy} /></Pressable></View>
      <ScrollView contentContainerStyle={s.scroll}>
        <View style={s.crumbs}><View style={s.badge}><Text style={s.badgeText}>{subject}</Text></View><View style={s.badge}><Text style={s.badgeText} numberOfLines={1}>{unit}</Text></View></View>
        <Text style={s.h1}>{name}</Text>
        <Text style={s.section}>What you'll learn</Text>
        {topic.isLoading ? <Loading /> : topic.isError ? <ErrorState onRetry={() => topic.refetch()} /> :
          objectives.length ? objectives.map((o, i) => (
            <View key={i} style={s.obj}><Ionicons name="checkmark-circle" size={20} color={colors.green} /><Text style={s.objText}>{o}</Text></View>
          )) : <Text style={s.empty}>Learning objectives for this topic are not published yet.</Text>}
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  bar: { paddingHorizontal: space.lg, paddingTop: space.sm },
  back: { width: 38, height: 38, borderRadius: 12, backgroundColor: colors.skyTint, alignItems: 'center', justifyContent: 'center' },
  scroll: { padding: space.lg, paddingBottom: space.xxl },
  crumbs: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  badge: { backgroundColor: colors.skyTint, borderRadius: 12, paddingHorizontal: 10, height: 24, justifyContent: 'center', maxWidth: 220 },
  badgeText: { fontFamily: font.bold, fontSize: 12, color: colors.blue },
  h1: { fontFamily: font.black, fontSize: 26, lineHeight: 30, color: colors.navy, marginTop: 8 },
  section: { fontFamily: font.black, fontSize: 20, color: colors.navy, marginTop: space.xl, marginBottom: space.sm },
  obj: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', backgroundColor: colors.card, borderRadius: radius.md, padding: space.md, marginBottom: space.sm },
  objText: { flex: 1, fontFamily: font.semibold, fontSize: 15, lineHeight: 21, color: colors.navy },
  empty: { fontFamily: font.regular, color: colors.muted },
});
