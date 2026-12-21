import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { listUnits } from '../../api/curriculum';
import { useLearnScope } from '../../api/useLearnScope';
import { Empty, ErrorState, Loading } from '../../components/states';
import { colors, font, radius, space } from '../../theme';
import type { LearnStackParams } from '../../navigation/types';

export default function SubjectScreen({ route, navigation }: NativeStackScreenProps<LearnStackParams, 'Subject'>) {
  const { subjectId, name } = route.params;
  const scope = useLearnScope();
  const units = useQuery({
    queryKey: ['units', subjectId, scope.keyStage, scope.yearGroup],
    queryFn: () => listUnits({ subjectId, keyStage: scope.keyStage, yearGroup: scope.yearGroup }),
    enabled: scope.ready, staleTime: 5 * 60_000,
  });
  return (
    <SafeAreaView style={s.root} edges={['top']}>
      <View style={s.bar}>
        <Pressable onPress={navigation.goBack} accessibilityLabel="Back" style={s.back}><Ionicons name="arrow-back" size={20} color={colors.navy} /></Pressable>
      </View>
      <ScrollView contentContainerStyle={s.scroll}>
        <View style={s.badge}><Text style={s.badgeText}>{scope.keyStage === 'KS4' ? 'GCSE' : scope.keyStage}</Text></View>
        <Text style={s.h1}>{name}</Text>
        <Text style={s.sub}>Build confidence, skills and exam success in {name}.</Text>
        <Text style={s.section}>Units</Text>
        {units.isLoading ? <Loading /> : units.isError ? <ErrorState onRetry={() => units.refetch()} /> :
          !units.data?.length ? <Empty text="No units yet for this subject." /> :
          units.data.map((u, i) => (
            <Pressable key={u.id} accessibilityRole="button" onPress={() => navigation.navigate('Unit', { unitId: u.id, name: u.name, subject: name, index: i + 1 })} style={s.row}>
              <View style={s.num}><Text style={s.numText}>{i + 1}</Text></View>
              <View style={{ flex: 1 }}>
                <Text style={s.unit}>{u.name}</Text>
                <Text style={s.topics}>{u.topicCount} {u.topicCount === 1 ? 'topic' : 'topics'}</Text>
              </View>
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
  h1: { fontFamily: font.black, fontSize: 32, color: colors.navy, marginTop: 6 },
  sub: { fontFamily: font.regular, color: colors.muted, marginTop: 2 },
  section: { fontFamily: font.black, fontSize: 20, color: colors.navy, marginTop: space.xl, marginBottom: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: '#fff', borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, padding: space.md, marginBottom: space.sm },
  num: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.skyTint, alignItems: 'center', justifyContent: 'center' },
  numText: { fontFamily: font.black, color: colors.blue, fontSize: 16 },
  unit: { fontFamily: font.bold, fontSize: 15, color: colors.navy },
  topics: { fontFamily: font.regular, fontSize: 12, color: colors.muted },
});
