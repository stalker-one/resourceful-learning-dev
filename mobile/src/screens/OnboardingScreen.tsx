import React, { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { PrimaryButton } from '../components/ui';
import { useAuth } from '../auth/AuthContext';
import { LocalProfile, useProfile, yearLabel } from '../profile/ProfileContext';
import { colors, font, radius, space } from '../theme';

const GOALS = [
  { id: 'grades', icon: 'trending-up', label: 'Improve my grades' },
  { id: 'exams', icon: 'calendar-outline', label: 'Revise for exams' },
  { id: 'homework', icon: 'create-outline', label: 'Get help with homework' },
  { id: 'confidence', icon: 'ribbon-outline', label: 'Feel more confident in lessons' },
  { id: 'new', icon: 'bulb-outline', label: 'Learn something new' },
  { id: 'play', icon: 'game-controller-outline', label: 'Play and challenge myself' },
] as const;
const MINUTES = [
  { v: 5, t: '5 minutes', d: 'A quick brain boost', icon: 'timer-outline' },
  { v: 10, t: '10 minutes', d: 'A little progress every day', icon: 'stopwatch-outline' },
  { v: 15, t: '15 minutes', d: 'Build a strong routine', icon: 'alarm-outline' },
  { v: 20, t: '20+ minutes', d: 'Make the most of my learning', icon: 'hourglass-outline' },
  { v: 0, t: 'No fixed goal', d: "I'll learn at my own pace", icon: 'calendar-number-outline' },
] as const;
const ALL_SUBJECTS = ['Maths', 'English', 'Science', 'Biology', 'Chemistry', 'Physics', 'History', 'Geography'];
const TOTAL = 6;

export default function OnboardingScreen() {
  const { user } = useAuth();
  const { profile, update } = useProfile();
  const [step, setStep] = useState(1);
  const [done, setDone] = useState(false);
  const [editYear, setEditYear] = useState(false);
  const [draft, setDraft] = useState<LocalProfile>(profile);
  const first = (user?.displayName ?? user?.name ?? 'there').split(' ')[0];
  const set = (p: Partial<LocalProfile>) => setDraft((d) => ({ ...d, ...p }));
  const finish = () => update({ ...draft, onboarded: true });
  const next = () => (step < TOTAL ? setStep(step + 1) : setDone(true));
  const back = () => (done ? setDone(false) : step > 1 && setStep(step - 1));

  const toggle = (arr: string[], id: string) => (arr.includes(id) ? arr.filter((x) => x !== id) : [...arr, id]);

  const heading: Record<number, React.ReactNode> = {
    1: <Title a="Welcome back," b={`${first}!`} sub="Your learning, now in your pocket." />,
    2: <Title a="What brings " b="you" c=" here?" sub="Choose what you want to get out of Resourceful Learning." />,
    3: <Title a="A little learning goes a " b="long" c=" way" sub="How much time would you like to spend learning each day?" />,
    4: <Title a="Stuck? Just " b="ask." sub="Meet your RL Learning Assistant. Get instant, easy-to-understand help with any topic, question or homework." />,
    5: <Title a="Learning doesn't have to be " b="boring!" sub="Take a break, play a game and keep building your skills." />,
    6: <Title a="Stay on track, " b="your way." sub="Choose what you'd like us to remind you about. You're always in control." />,
  };

  if (done) {
    return (
      <SafeAreaView style={s.root}>
        <Header step={TOTAL} onBack={back} onSkip={finish} hideProgress />
        <ScrollView contentContainerStyle={s.body}>
          <View style={s.tick}><Ionicons name="checkmark" size={22} color={colors.green} /></View>
          <Title a="Personalised " b="setup complete!" sub="Your learning space is ready." />
          <Summary icon="school" label="Your year group" value={yearLabel(draft.yearGroup)} />
          <Summary icon="library" label="Your subjects" value={draft.subjects.join(', ')} />
          <Summary icon="trophy" label="Your learning goals" value={draft.goals.length ? draft.goals.map((g) => GOALS.find((x) => x.id === g)?.label).join(' · ') : 'Set any time in Profile'} />
        </ScrollView>
        <View style={s.footer}><PrimaryButton label="Let's go  →" onPress={finish} /></View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={s.root}>
      <Header step={step} onBack={step > 1 ? back : undefined} onSkip={finish} />
      <ScrollView contentContainerStyle={s.body} showsVerticalScrollIndicator={false}>
        {heading[step]}

        {step === 1 && (
          <>
            <View style={s.card}>
              <Ionicons name="school" size={24} color={colors.blueDark} />
              <Text style={s.cardMain}>{yearLabel(draft.yearGroup)}</Text>
              <Pressable onPress={() => setEditYear(!editYear)} style={s.editBtn} accessibilityRole="button">
                <Ionicons name="pencil" size={13} color={colors.blue} /><Text style={s.editText}>Edit</Text>
              </Pressable>
            </View>
            {editYear && (
              <View style={s.chips}>
                {Array.from({ length: 13 }, (_, i) => i + 1).map((y) => (
                  <Chip key={y} label={`Year ${y}`} on={draft.yearGroup === y} onPress={() => { set({ yearGroup: y }); setEditYear(false); }} />
                ))}
              </View>
            )}
            <View style={[s.card, { alignItems: 'flex-start' }]}>
              <Ionicons name="library" size={24} color={colors.purple} />
              <View style={{ flex: 1 }}>
                <Text style={s.cardMain}>Your subjects</Text>
                <View style={s.chips}>
                  {ALL_SUBJECTS.map((x) => (
                    <Chip key={x} label={x} on={draft.subjects.includes(x)} onPress={() => set({ subjects: toggle(draft.subjects, x) })} />
                  ))}
                </View>
              </View>
            </View>
            <View style={s.note}><Ionicons name="checkmark-circle" size={22} color={colors.green} />
              <Text style={s.noteText}>Everything you've achieved on Resourceful Learning comes with you.</Text></View>
          </>
        )}

        {step === 2 && GOALS.map((g) => (
          <Option key={g.id} icon={g.icon} title={g.label} on={draft.goals.includes(g.id)} onPress={() => set({ goals: toggle(draft.goals, g.id) })} check />
        ))}

        {step === 3 && MINUTES.map((m) => (
          <Option key={m.v} icon={m.icon} title={m.t} sub={m.d} on={draft.dailyMinutes === m.v} onPress={() => set({ dailyMinutes: m.v })} />
        ))}

        {step === 4 && (
          <View style={s.chat}>
            <View style={s.chatHead}><Image source={require('../../assets/avatar.png')} style={s.avatarSm} /><Text style={s.cardMain}>RL Learning Assistant</Text></View>
            <View style={[s.bubble, { alignSelf: 'flex-end', backgroundColor: '#DCEBFF' }]}><Text style={s.bubbleText}>I don't understand simultaneous equations.</Text></View>
            <View style={[s.bubble, { backgroundColor: colors.card }]}><Text style={s.bubbleText}>No worries! Let's break it down together, one step at a time. 👇</Text></View>
            <View style={s.tiles}>{[['camera-outline', 'Snap a question'], ['chatbubble-outline', 'Ask anything'], ['bulb-outline', 'Understand tricky topics']].map(([i, t]) => (
              <View key={t} style={s.tile}><Ionicons name={i as any} size={24} color={colors.purple} /><Text style={s.tileText}>{t}</Text></View>))}</View>
          </View>
        )}

        {step === 5 && (
          <>
            <View style={[s.game, { backgroundColor: '#F7B500' }]}><Text style={[s.gameName, { color: '#2B1A00' }]}>Buzz Off</Text><Text style={s.gameSub}>Put your spelling skills to the test.</Text></View>
            <View style={[s.game, { backgroundColor: '#5B3DF0' }]}><Text style={[s.gameName, { color: '#fff' }]}>RL MegaMind</Text><Text style={[s.gameSub, { color: '#E5DEFF' }]}>Test your maths skills, beat the clock and score high!</Text></View>
            <View style={s.tiles}>{[['trophy', 'Earn XP'], ['stats-chart', 'Beat your best score'], ['people', 'Challenge your friends']].map(([i, t]) => (
              <View key={t} style={s.tile}><Ionicons name={i as any} size={24} color={colors.blue} /><Text style={s.tileText}>{t}</Text></View>))}</View>
          </>
        )}

        {step === 6 && (
          <>
            {([['homework', 'Homework deadlines', 'Stay ahead of your deadlines.'], ['daily', 'Daily learning goals', 'A little progress every day.'],
              ['exams', 'Upcoming exams', "Know what's coming up."], ['revision', 'Revision reminders', 'Keep your revision on track.']] as const).map(([k, t, d]) => (
              <View key={k} style={s.switchRow}>
                <View style={{ flex: 1 }}><Text style={s.cardMain}>{t}</Text><Text style={s.rowSub}>{d}</Text></View>
                <Switch value={draft.reminders[k]} onValueChange={(v) => set({ reminders: { ...draft.reminders, [k]: v } })} trackColor={{ true: colors.blue }} />
              </View>))}
            <Text style={s.fine}>You can change these any time in Settings.</Text>
          </>
        )}
      </ScrollView>
      <View style={s.footer}>
        <PrimaryButton label={step === 3 ? 'Set my goal  →' : step === 4 ? 'Sounds helpful!  →' : step === 6 ? 'Enable my reminders' : 'Continue  →'} onPress={next} />
        {step === 6 && <PrimaryButton label="Maybe later" variant="soft" onPress={() => { set({ reminders: { homework: false, daily: false, exams: false, revision: false } }); setDone(true); }} style={{ marginTop: space.sm }} />}
      </View>
    </SafeAreaView>
  );
}

function Header({ step, onBack, onSkip, hideProgress }: { step: number; onBack?: () => void; onSkip: () => void; hideProgress?: boolean }) {
  return (
    <View style={{ paddingHorizontal: space.lg }}>
      <View style={s.head}>
        <Pressable onPress={onBack} disabled={!onBack} style={[s.back, !onBack && { opacity: 0 }]} accessibilityLabel="Back"><Ionicons name="arrow-back" size={20} color={colors.navy} /></Pressable>
        <View style={s.logoRow}><Image source={require('../../assets/logo.png')} style={{ width: 30, height: 30 }} resizeMode="contain" /><Text style={s.brand}>{'Resourceful\nLearning'}</Text></View>
        <Pressable onPress={onSkip} accessibilityRole="button"><Text style={s.skip}>Skip</Text></Pressable>
      </View>
      {!hideProgress && (
        <View style={s.progressRow}>
          {Array.from({ length: TOTAL }, (_, i) => <View key={i} style={[s.seg, i < step && { backgroundColor: colors.blue }]} />)}
          <Text style={s.stepTxt}>Step {step} of {TOTAL}</Text>
        </View>
      )}
    </View>
  );
}

function Title({ a, b, c, sub }: { a: string; b: string; c?: string; sub: string }) {
  return (
    <View style={{ marginTop: space.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
        <Text style={[s.h1, { flex: 1 }]}>{a}<Text style={{ color: colors.blue }}>{b}</Text>{c}</Text>
        <Image source={require('../../assets/avatar.png')} style={s.avatar} />
      </View>
      <Text style={s.sub}>{sub}</Text>
    </View>
  );
}
function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return <Pressable onPress={onPress} accessibilityRole="button" style={[s.chip, on && { backgroundColor: colors.blue }]}><Text style={[s.chipText, on && { color: '#fff' }]}>{label}</Text></Pressable>;
}
function Option({ icon, title, sub, on, onPress, check }: { icon: any; title: string; sub?: string; on: boolean; onPress: () => void; check?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={[s.opt, on && { backgroundColor: colors.skyTint, borderColor: colors.blue }]}>
      <Ionicons name={icon} size={26} color={colors.blueDark} />
      <View style={{ flex: 1 }}><Text style={s.cardMain}>{title}</Text>{sub ? <Text style={s.rowSub}>{sub}</Text> : null}</View>
      <View style={[s.radio, on && { backgroundColor: colors.blue, borderColor: colors.blue }]}>{on && <Ionicons name="checkmark" size={14} color="#fff" />}</View>
    </Pressable>
  );
}
function Summary({ icon, label, value }: { icon: any; label: string; value: string }) {
  return <View style={s.card}><Ionicons name={icon} size={24} color={colors.blueDark} /><View style={{ flex: 1 }}><Text style={s.rowSub}>{label}</Text><Text style={s.cardMain}>{value}</Text></View></View>;
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  body: { paddingHorizontal: space.lg, paddingBottom: space.xl, gap: space.sm },
  footer: { padding: space.lg, paddingBottom: space.xl },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: space.sm },
  back: { width: 38, height: 38, borderRadius: 12, backgroundColor: colors.skyTint, alignItems: 'center', justifyContent: 'center' },
  logoRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  brand: { fontFamily: font.black, fontSize: 13, lineHeight: 14, color: colors.navy },
  skip: { fontFamily: font.bold, color: colors.blue, fontSize: 15 },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: space.md },
  seg: { flex: 1, height: 6, borderRadius: 3, backgroundColor: '#E3EAF6' },
  stepTxt: { fontFamily: font.semibold, fontSize: 11, color: colors.muted, marginLeft: 6 },
  h1: { fontFamily: font.black, fontSize: 30, lineHeight: 34, color: colors.navy },
  sub: { fontFamily: font.regular, fontSize: 15, lineHeight: 20, color: colors.muted, marginTop: 6, marginBottom: space.md },
  avatar: { width: 92, height: 92, borderRadius: 46, marginLeft: 8 },
  avatarSm: { width: 32, height: 32, borderRadius: 16 },
  card: { flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: '#fff', borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: space.md },
  cardMain: { fontFamily: font.bold, fontSize: 16, color: colors.navy },
  rowSub: { fontFamily: font.regular, fontSize: 13, color: colors.muted },
  editBtn: { marginLeft: 'auto', flexDirection: 'row', gap: 4, alignItems: 'center', backgroundColor: colors.skyTint, paddingHorizontal: 12, height: 30, borderRadius: 15 },
  editText: { fontFamily: font.bold, color: colors.blue, fontSize: 13 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  chip: { paddingHorizontal: 14, height: 34, borderRadius: 17, backgroundColor: colors.skyTint, alignItems: 'center', justifyContent: 'center' },
  chipText: { fontFamily: font.bold, fontSize: 13, color: colors.navy },
  note: { flexDirection: 'row', gap: 10, alignItems: 'center', backgroundColor: colors.skyTint, borderRadius: radius.md, padding: space.md },
  noteText: { flex: 1, fontFamily: font.bold, fontSize: 14, color: colors.navy },
  opt: { flexDirection: 'row', alignItems: 'center', gap: space.md, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: space.md, backgroundColor: '#fff' },
  radio: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: '#C9D5EC', alignItems: 'center', justifyContent: 'center' },
  chat: { backgroundColor: '#fff', borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: space.md, gap: space.sm },
  chatHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  bubble: { maxWidth: '85%', borderRadius: radius.md, padding: space.md },
  bubbleText: { fontFamily: font.regular, fontSize: 14, color: colors.navy },
  tiles: { flexDirection: 'row', gap: space.sm, marginTop: space.sm },
  tile: { flex: 1, backgroundColor: colors.card, borderRadius: radius.md, padding: space.md, alignItems: 'center', gap: 6 },
  tileText: { fontFamily: font.bold, fontSize: 12, textAlign: 'center', color: colors.navy },
  game: { borderRadius: radius.lg, padding: space.lg, minHeight: 130, justifyContent: 'flex-end' },
  gameName: { fontFamily: font.black, fontSize: 30 },
  gameSub: { fontFamily: font.semibold, fontSize: 14, color: '#4A3500', marginTop: 2 },
  switchRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, padding: space.md },
  fine: { textAlign: 'center', fontFamily: font.regular, color: colors.muted, fontSize: 13, marginTop: space.sm },
  tick: { width: 36, height: 36, borderRadius: 10, backgroundColor: '#DDF5E5', alignItems: 'center', justifyContent: 'center', marginTop: space.md },
});
