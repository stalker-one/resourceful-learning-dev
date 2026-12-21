import React from 'react';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { PrimaryButton } from '../components/ui';
import { colors, font, radius, space } from '../theme';
import type { AuthStackParams } from '../navigation/types';

const features = [
  { icon: 'book-outline', title: 'Learn', sub: 'Understand school topics', color: '#38B6FF' },
  { icon: 'flash-outline', title: 'Revise', sub: 'Remember more and feel prepared', color: colors.purple },
  { icon: 'game-controller-outline', title: 'Play', sub: 'Fun, educational games', color: colors.green },
  { icon: 'sparkles-outline', title: 'Ask', sub: 'Get instant homework help', color: '#FF8A1F' },
] as const;

export default function WelcomeScreen({ navigation }: NativeStackScreenProps<AuthStackParams, 'Welcome'>) {
  return (
    <SafeAreaView style={s.root}>
      <ScrollView contentContainerStyle={{ flexGrow: 1 }} showsVerticalScrollIndicator={false}>
        <View style={s.logoRow}>
          <Image source={require('../../assets/logo.png')} style={s.logo} resizeMode="contain" />
          <View style={s.sep} />
          <Text style={s.brand}>{'Resourceful\nLearning'}</Text>
        </View>
        <Text style={s.h1}>School just got a little <Text style={s.easier}>easier.</Text></Text>
        <Text style={s.sub}>Learn, revise, play and get instant homework help — all in one place.</Text>
        <View style={s.hero}>
          <Image source={require('../../assets/mascot.png')} style={s.mascot} resizeMode="contain" />
          <View style={s.list}>
            {features.map((f) => (
              <View key={f.title} style={s.row}>
                <View style={[s.icon, { backgroundColor: f.color }]}>
                  <Ionicons name={f.icon} size={20} color="#fff" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.rowTitle}>{f.title}</Text>
                  <Text style={s.rowSub}>{f.sub}</Text>
                </View>
              </View>
            ))}
          </View>
        </View>
      </ScrollView>
      <View style={s.bottom}>
        <PrimaryButton label="Get started  →" onPress={() => navigation.navigate('Login', { mode: 'new' })} />
        <PrimaryButton label="I already have an account" variant="soft" onPress={() => navigation.navigate('Login', { mode: 'existing' })} style={{ marginTop: space.sm }} />
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  logoRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, marginTop: space.lg },
  logo: { width: 44, height: 44 },
  sep: { width: 1, height: 34, backgroundColor: colors.border },
  brand: { fontFamily: font.black, fontSize: 17, lineHeight: 19, color: colors.navy },
  h1: { fontFamily: font.black, fontSize: 36, lineHeight: 40, color: colors.navy, textAlign: 'center', marginTop: space.xl, paddingHorizontal: space.xl },
  easier: { color: colors.blue, textDecorationLine: 'underline' },
  sub: { fontFamily: font.regular, fontSize: 16, lineHeight: 22, color: colors.muted, textAlign: 'center', marginTop: space.md, paddingHorizontal: space.xxl },
  hero: { flexDirection: 'row', alignItems: 'center', marginTop: space.lg, flex: 1 },
  mascot: { width: '46%', height: 330 },
  list: { flex: 1, gap: space.md, paddingRight: space.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  icon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { fontFamily: font.bold, fontSize: 17, color: colors.navy },
  rowSub: { fontFamily: font.regular, fontSize: 12, color: colors.muted },
  bottom: { padding: space.lg, paddingBottom: space.xl },
});
