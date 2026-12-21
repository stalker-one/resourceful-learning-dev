import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { listSubjects } from '../../api/curriculum';
import { useLearnScope } from '../../api/useLearnScope';
import { yearLabel } from '../../profile/ProfileContext';
import { Empty, ErrorState, Loading } from '../../components/states';
import { colors, font, radius, space } from '../../theme';
import type { LearnStackParams } from '../../navigation/types';

const PALETTE = ['#E3F2FF', '#E6F7EA', '#EFE6FF', '#E2F1FF', '#FFF2DD', '#FFE6EC'];
const subjectIcon = (n: string): any => {
  const k = n.toLowerCase();
  return k.includes('math') ? 'calculator' : k.includes('bio') ? 'leaf' : k.includes('chem') ? 'flask' : k.includes('phys') ? 'nuclear'
    : k.includes('english') || k.includes('lit') ? 'book' : k.includes('hist') ? 'time' : k.includes('geo') ? 'earth' : 'school';
};

export default function LearnHome({ navigation }: NativeStackScreenProps<LearnStackParams, 'LearnHome'>) {
  const scope = useLearnScope();
  const subjects = useQuery({
    queryKey: ['subjects', scope.keyStage, scope.yearGroup],
    queryFn: () => listSubjects({ keyStage: scope.keyStage, yearGroup: scope.yearGroup }),
    enabled: scope.ready,
    staleTime: 5 * 60_000,
  });

  return (
    <SafeAreaView style={s.root} edges={['top']}>
      <ScrollView contentContainerStyle={s.scroll}>
        <View style={s.top}>
          <View><Text style={s.h1}>Learn</Text><Text style={s.sub}>Your subjects. Your pace. Your way.</Text></View>
          <View style={s.yearPill}><Ionicons name="school-outline" size={16} color={colors.blue} /><Text style={s.yearText}>{yearLabel(scope.year).split(' •')[0]}</Text></View>
        </View>
        <Text style={s.section}>My subjects</Text>
        {scope.loading || subjects.isLoading ? <Loading /> : subjects.isError ? <ErrorState onRetry={() => subjects.refetch()} /> :
          !subjects.data?.length ? <Empty text="No subjects are available for your year group yet." /> : (
          <View style={s.grid}>
            {subjects.data.map((x, i) => (
              <Pressable key={x.id} accessibilityRole="button" accessibilityLabel={x.name}
                onPress={() => navigation.navigate('Subject', { subjectId: x.id, name: x.name })}
                style={[s.card, { backgroundColor: PALETTE[i % PALETTE.length] }]}>
                <Text style={s.cardName}>{x.name}</Text>
                <Ionicons name={subjectIcon(x.name)} size={34} color={colors.blueDark} style={{ alignSelf: 'flex-end' }} />
              </Pressable>
            ))}
          </View>)}
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: space.lg, paddingBottom: space.xxl },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  h1: { fontFamily: font.black, fontSize: 32, color: colors.navy },
  sub: { fontFamily: font.regular, color: colors.muted, marginTop: 2 },
  yearPill: { flexDirection: 'row', gap: 6, alignItems: 'center', backgroundColor: colors.skyTint, borderRadius: radius.pill, paddingHorizontal: 12, height: 34 },
  yearText: { fontFamily: font.bold, color: colors.blue, fontSize: 13 },
  section: { fontFamily: font.black, fontSize: 20, color: colors.navy, marginTop: space.xl, marginBottom: space.md },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  card: { width: '47.5%', height: 92, borderRadius: radius.lg, padding: space.md, justifyContent: 'space-between' },
  cardName: { fontFamily: font.black, fontSize: 16, color: colors.navy },
});
