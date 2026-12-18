import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../auth/AuthContext';
import { Card } from '../components/ui';
import { colors, font, radius, space } from '../theme';

// Year group, key stage and subjects are not served to the app yet (see docs/mobile/AUTH_CONTRACT.md,
// "Where subscription status, year group and key stage come from"). Until that endpoint exists this
// screen shows the GCSE layout from the design with placeholder data, marked TODO(api).
const subjects = [
  { name: 'Maths', icon: 'calculator-outline', color: '#38B6FF' },
  { name: 'Chemistry', icon: 'flask-outline', color: colors.purple },
  { name: 'Biology', icon: 'leaf-outline', color: colors.green },
  { name: 'Physics', icon: 'nuclear-outline', color: '#6D4AFF' },
  { name: 'English', icon: 'book-outline', color: '#E9446A' },
] as const;

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

export default function HomeScreen() {
  const { user } = useAuth();
  const first = (user?.displayName ?? user?.name ?? 'there').split(' ')[0];
  const done = 3; // TODO(api): Daily 5 progress

  return (
    <SafeAreaView style={s.root} edges={['top']}>
      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
        <View style={s.header}>
          <Text style={s.brand}>Resourceful Learning</Text>
          <Ionicons name="notifications-outline" size={24} color={colors.navy} />
        </View>
        <Text style={s.hello}>
          {greeting()}, <Text style={{ color: colors.blue }}>{first}</Text>
        </Text>
        <Text style={s.sub}>Let's make progress today.</Text>

        <View style={s.search}>
          <Ionicons name="search" size={20} color={colors.muted} />
          <TextInput style={s.searchInput} placeholder="Search any topic, subject or tool" placeholderTextColor={colors.muted} />
        </View>

        <Card style={s.help}>
          <Text style={s.cardTitle}>Stuck on something?</Text>
          <Text style={s.cardSub}>Get help understanding any question.</Text>
          <View style={s.row}>
            <Pressable style={[s.pill, { backgroundColor: colors.blue }]} accessibilityRole="button">
              <Ionicons name="chatbubble-outline" size={16} color="#fff" />
              <Text style={[s.pillText, { color: '#fff' }]}>Ask a question</Text>
            </Pressable>
            <Pressable style={[s.pill, { backgroundColor: '#fff', borderWidth: 1, borderColor: colors.border }]} accessibilityRole="button">
              <Ionicons name="camera-outline" size={16} color={colors.navy} />
              <Text style={s.pillText}>Scan homework</Text>
            </Pressable>
          </View>
        </Card>

        <View style={s.daily}>
          <Text style={s.dailyTitle}>
            Your <Text style={{ color: colors.yellow }}>Daily 5</Text>
          </Text>
          <Text style={s.dailySub}>5 personalised questions for you today.</Text>
          <View style={s.dots}>
            {[0, 1, 2, 3, 4].map((i) => (
              <View key={i} style={[s.dot, i < done && { backgroundColor: colors.green }]} />
            ))}
            <Text style={s.dailyCount}>{done} of 5 complete</Text>
          </View>
        </View>

        <Text style={s.section}>My Subjects</Text>
        <View style={s.grid}>
          {subjects.map((sub) => (
            <Pressable key={sub.name} style={s.subject} accessibilityRole="button" accessibilityLabel={sub.name}>
              <Ionicons name={sub.icon as any} size={26} color={sub.color} />
              <Text style={s.subjectText}>{sub.name}</Text>
            </Pressable>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: space.lg, paddingBottom: space.xxl },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  brand: { fontFamily: font.black, color: colors.navy, fontSize: 16 },
  hello: { fontFamily: font.black, fontSize: 26, color: colors.navy, marginTop: space.lg },
  sub: { fontFamily: font.regular, color: colors.muted, marginBottom: space.md },
  search: { flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: colors.card, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, paddingHorizontal: space.lg, height: 50 },
  searchInput: { flex: 1, fontFamily: font.regular, fontSize: 15, color: colors.navy },
  help: { marginTop: space.lg, backgroundColor: colors.skyTint, borderColor: colors.skyTint },
  cardTitle: { fontFamily: font.black, fontSize: 20, color: colors.navy },
  cardSub: { fontFamily: font.regular, color: colors.muted, marginTop: 2, marginBottom: space.md },
  row: { flexDirection: 'row', gap: space.sm },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: space.md, height: 40, borderRadius: radius.pill },
  pillText: { fontFamily: font.bold, fontSize: 14, color: colors.navy },
  daily: { marginTop: space.lg, backgroundColor: colors.blueDark, borderRadius: radius.lg, padding: space.lg },
  dailyTitle: { fontFamily: font.black, fontSize: 22, color: '#fff' },
  dailySub: { fontFamily: font.regular, color: '#CFE0FF', marginTop: 2 },
  dots: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: space.md },
  dot: { width: 18, height: 18, borderRadius: 9, backgroundColor: '#5E86D6' },
  dailyCount: { marginLeft: 'auto', color: '#fff', fontFamily: font.semibold, fontSize: 13 },
  section: { fontFamily: font.black, fontSize: 20, color: colors.navy, marginTop: space.xl, marginBottom: space.md },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  subject: { width: '30%', aspectRatio: 1.1, backgroundColor: colors.card, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center', gap: 6, borderWidth: 1, borderColor: colors.border },
  subjectText: { fontFamily: font.bold, fontSize: 13, color: colors.navy },
});
