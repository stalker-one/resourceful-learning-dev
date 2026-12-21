import React from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../auth/AuthContext';
import { keyStageOf, useProfile, yearLabel } from '../profile/ProfileContext';
import { colors, font, radius, space } from '../theme';

// TODO(api): Daily 5 progress, Continue Learning and Coming Up come from the server once the
// student dashboard endpoint exists (see "Where subscription status, year group and key stage come from" in docs/mobile/AUTH_CONTRACT.md). Layout follows slides 10-13.
const SUBJECT_META: Record<string, { icon: string; color: string }> = {
  Maths: { icon: 'calculator-outline', color: '#38B6FF' }, English: { icon: 'book-outline', color: '#E9446A' },
  Science: { icon: 'flask-outline', color: colors.purple }, Chemistry: { icon: 'flask-outline', color: colors.purple },
  Biology: { icon: 'leaf-outline', color: colors.green }, Physics: { icon: 'nuclear-outline', color: '#6D4AFF' },
  History: { icon: 'time-outline', color: '#C77A1E' }, Geography: { icon: 'earth-outline', color: '#0E9F8E' },
};
const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; };

export default function HomeScreen() {
  const { user } = useAuth();
  const { profile } = useProfile();
  const ks = keyStageOf(profile.yearGroup);
  const first = (user?.displayName ?? user?.name ?? 'there').split(' ')[0];
  const done = 3;
  const subjects = ks === 'gcse'
    ? ['Maths', 'Chemistry', 'Biology', 'Physics', 'English'].filter((x) => profile.subjects.includes(x) || profile.subjects.includes('Science') || x === 'Maths' || x === 'English')
    : profile.subjects.filter((x) => SUBJECT_META[x]).slice(0, 3);
  const primary = ks === 'ks1-2';

  return (
    <SafeAreaView style={s.root} edges={['top']}>
      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
        <View style={s.header}>
          <View style={s.logoRow}><Image source={require('../../assets/logo.png')} style={{ width: 34, height: 34 }} resizeMode="contain" />
            <Text style={s.brand}>{'Resourceful\nLearning'}</Text></View>
          <Ionicons name="notifications-outline" size={24} color={colors.navy} />
        </View>

        {ks === 'gcse' && <><Text style={s.hello}>{greeting()}, <Text style={s.blue}>{first}</Text> 👋</Text><Text style={s.sub}>{yearLabel(profile.yearGroup).replace(' •', ' (GCSE) •').replace('GCSE (GCSE)', 'GCSE')} Let's make progress today.</Text></>}
        {ks === 'ks3' && <><Text style={s.hello}>Hey, <Text style={s.blue}>{first}!</Text> 👋</Text><Text style={s.sub}>{`Year ${profile.yearGroup} • Key Stage 3`}</Text></>}
        {primary && <><Text style={s.hello}>Hi, <Text style={s.blue}>{first}!</Text> 👋</Text><View style={s.yearPill}><Text style={s.yearPillText}>🏆 Year {profile.yearGroup}</Text></View></>}

        <View style={s.search}>
          <Ionicons name="search" size={20} color={colors.muted} />
          <TextInput style={s.searchInput} placeholder={primary ? 'What do you want to learn?' : 'Search any topic, subject or tool'} placeholderTextColor={colors.muted} />
          {primary && <Ionicons name="sparkles" size={20} color={colors.purple} />}
        </View>

        {!primary && (
          <View style={s.help}>
            <View style={{ flex: 1 }}>
              <Text style={s.cardTitle}>{ks === 'ks3' ? 'Need a little help?' : 'Stuck on something?'}</Text>
              <Text style={s.cardSub}>{ks === 'ks3' ? 'From tricky homework to curious questions.' : 'Get help understanding any question.'}</Text>
              <View style={s.row}>
                <Pill icon="chatbubble-outline" label="Ask a question" solid />
                <Pill icon="camera-outline" label="Scan homework" />
              </View>
            </View>
            <Image source={require('../../assets/avatar.png')} style={s.avatar} />
          </View>
        )}

        <View style={s.daily}>
          <View style={{ flex: 1 }}>
            <Text style={s.dailyTitle}>Your <Text style={{ color: colors.yellow }}>Daily 5</Text></Text>
            <Text style={s.dailySub}>{primary ? 'Five quick questions to keep you learning!' : ks === 'ks3' ? '5 questions picked just for you.' : '5 personalised questions for you today.'}</Text>
            <View style={s.dots}>{[0, 1, 2, 3, 4].map((i) => <View key={i} style={[s.dot, i < done && { backgroundColor: colors.green }]} />)}
              <Text style={s.dailyCount}>{done} of 5 complete</Text></View>
          </View>
          <View style={s.go}><Text style={s.goText}>{primary ? "Let's go!" : 'Continue'}</Text></View>
        </View>

        <Head title="Continue Learning" />
        <View style={s.cont}>
          <View style={[s.contIcon, { backgroundColor: primary ? '#DFF1FF' : ks === 'ks3' ? '#EADCFF' : '#E9DDFF' }]}>
            <Ionicons name={primary ? 'calculator' : ks === 'ks3' ? 'calculator' : 'nuclear'} size={24} color={colors.purple} /></View>
          <View style={{ flex: 1 }}>
            <Text style={s.cardMain}>{primary ? 'Adding Fractions' : ks === 'ks3' ? 'Algebraic Expressions' : 'Physics: Energy Transfers'}</Text>
            <Text style={s.rowSub}>{primary ? 'Maths • Year 5' : ks === 'ks3' ? 'Year 8 • Maths' : 'GCSE • Unit 1: Energy'}</Text>
            <View style={s.bar}><View style={[s.barFill, { width: '60%' }]} /></View>
          </View>
          <View style={s.play}><Ionicons name="play" size={18} color="#fff" /></View>
        </View>

        <Head title="My Subjects" />
        <View style={s.grid}>
          {subjects.map((x) => (
            <Pressable key={x} accessibilityRole="button" accessibilityLabel={x} style={[s.subject, primary && s.subjectBig]}>
              <Ionicons name={(SUBJECT_META[x]?.icon ?? 'book-outline') as any} size={primary ? 34 : 26} color={SUBJECT_META[x]?.color ?? colors.blue} />
              <Text style={s.subjectText}>{x}</Text>
            </Pressable>
          ))}
        </View>

        {ks === 'ks3' && (<><Head title="Quick Revision" /><View style={s.grid}>
          {[['flash-outline', 'Test Me in 5', colors.purple], ['albums-outline', 'Flashcards', '#2E8BFF'], ['disc-outline', 'Revision Roulette', '#E9446A']].map(([i, t, c]) => (
            <View key={t} style={s.subject}><Ionicons name={i as any} size={26} color={c as string} /><Text style={s.subjectText}>{t}</Text></View>))}</View></>)}

        <Head title={primary ? "Let's Play!" : 'Learning Games'} />
        <View style={s.games}>
          <View style={[s.game, { backgroundColor: '#F7B500' }]}><Text style={[s.gameName, { color: '#2B1A00' }]}>Buzz Off</Text></View>
          <View style={[s.game, { backgroundColor: '#5B3DF0' }]}><Text style={[s.gameName, { color: '#fff' }]}>MegaMind</Text></View>
        </View>

        {primary && (<View style={s.try}><Text style={s.tryTitle}>Try Something <Text style={{ color: colors.yellow }}>New!</Text></Text>
          <Text style={s.cardSub}>A quick challenge picked for you!</Text>
          <Text style={s.cardMain}>Master your 7 Times Table · About 5 minutes</Text></View>)}

        {!primary && (<><Head title="Coming Up" /><View style={s.coming}>
          <Text style={s.cardMain}>Maths Homework</Text><Text style={s.rowSub}>Due tomorrow</Text>
          <View style={s.hr} />
          <Text style={s.cardMain}>{ks === 'ks3' ? 'Science Test' : 'Chemistry Mock'}</Text><Text style={s.rowSub}>This Friday</Text></View></>)}
      </ScrollView>
    </SafeAreaView>
  );
}

const Head = ({ title }: { title: string }) => <Text style={s.section}>{title}</Text>;
const Pill = ({ icon, label, solid }: { icon: any; label: string; solid?: boolean }) => (
  <Pressable accessibilityRole="button" style={[s.pill, solid ? { backgroundColor: colors.blue } : { backgroundColor: '#fff', borderWidth: 1, borderColor: colors.border }]}>
    <Ionicons name={icon} size={15} color={solid ? '#fff' : colors.navy} /><Text style={[s.pillText, solid && { color: '#fff' }]}>{label}</Text></Pressable>
);

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: space.lg, paddingBottom: space.xxl },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  logoRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  brand: { fontFamily: font.black, color: colors.navy, fontSize: 13, lineHeight: 14 },
  hello: { fontFamily: font.black, fontSize: 26, color: colors.navy, marginTop: space.lg },
  blue: { color: colors.blue },
  sub: { fontFamily: font.regular, color: colors.muted, marginBottom: space.md },
  yearPill: { alignSelf: 'flex-start', backgroundColor: colors.skyTint, borderRadius: 14, paddingHorizontal: 12, height: 28, justifyContent: 'center', marginBottom: space.md },
  yearPillText: { fontFamily: font.bold, color: colors.navy, fontSize: 13 },
  search: { flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: colors.card, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, paddingHorizontal: space.lg, height: 50 },
  searchInput: { flex: 1, fontFamily: font.regular, fontSize: 15, color: colors.navy },
  help: { flexDirection: 'row', alignItems: 'center', marginTop: space.lg, backgroundColor: colors.skyTint, borderRadius: radius.lg, padding: space.lg },
  avatar: { width: 84, height: 84, borderRadius: 42 },
  cardTitle: { fontFamily: font.black, fontSize: 19, color: colors.navy },
  cardSub: { fontFamily: font.regular, color: colors.muted, marginTop: 2, marginBottom: space.sm, fontSize: 14 },
  cardMain: { fontFamily: font.bold, fontSize: 15, color: colors.navy },
  rowSub: { fontFamily: font.regular, fontSize: 12, color: colors.muted },
  row: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 11, height: 36, borderRadius: radius.pill },
  pillText: { fontFamily: font.bold, fontSize: 12, color: colors.navy },
  daily: { flexDirection: 'row', alignItems: 'center', marginTop: space.lg, backgroundColor: colors.blueDark, borderRadius: radius.lg, padding: space.lg },
  dailyTitle: { fontFamily: font.black, fontSize: 22, color: '#fff' },
  dailySub: { fontFamily: font.regular, color: '#CFE0FF', marginTop: 2, fontSize: 13 },
  dots: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: space.md },
  dot: { width: 17, height: 17, borderRadius: 9, backgroundColor: '#5E86D6' },
  dailyCount: { marginLeft: 'auto', color: '#fff', fontFamily: font.semibold, fontSize: 11 },
  go: { backgroundColor: '#fff', borderRadius: radius.pill, paddingHorizontal: 14, height: 36, justifyContent: 'center', marginLeft: 8 },
  goText: { fontFamily: font.bold, color: colors.navy, fontSize: 13 },
  section: { fontFamily: font.black, fontSize: 19, color: colors.navy, marginTop: space.xl, marginBottom: space.sm },
  cont: { flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: '#fff', borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: space.md },
  contIcon: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  bar: { height: 6, borderRadius: 3, backgroundColor: '#E3EAF6', marginTop: 8 },
  barFill: { height: 6, borderRadius: 3, backgroundColor: colors.blue },
  play: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.blue, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  subject: { width: '31%', aspectRatio: 1.15, backgroundColor: colors.card, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center', gap: 6, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 4 },
  subjectBig: { aspectRatio: 0.95, borderRadius: 24 },
  subjectText: { fontFamily: font.bold, fontSize: 12, color: colors.navy, textAlign: 'center' },
  games: { flexDirection: 'row', gap: space.sm },
  game: { flex: 1, height: 96, borderRadius: radius.lg, padding: space.md, justifyContent: 'flex-end' },
  gameName: { fontFamily: font.black, fontSize: 22 },
  try: { marginTop: space.lg, backgroundColor: '#EAF6E8', borderRadius: radius.lg, padding: space.lg },
  tryTitle: { fontFamily: font.black, fontSize: 22, color: colors.navy },
  coming: { backgroundColor: '#fff', borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: space.md },
  hr: { height: 1, backgroundColor: colors.border, marginVertical: space.sm },
});
