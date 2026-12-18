import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Body, H1, PrimaryButton } from '../components/ui';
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
      <View style={s.top}>
        <Text style={s.brand}>Resourceful Learning</Text>
        <H1 style={{ marginTop: space.lg }}>School just got a little easier.</H1>
        <Body style={{ marginTop: space.sm }}>Learn, revise, play and get instant homework help, all in one place.</Body>
      </View>
      <View style={s.list}>
        {features.map((f) => (
          <View key={f.title} style={s.row}>
            <View style={[s.icon, { backgroundColor: f.color }]}>
              <Ionicons name={f.icon} size={22} color="#fff" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.rowTitle}>{f.title}</Text>
              <Text style={s.rowSub}>{f.sub}</Text>
            </View>
          </View>
        ))}
      </View>
      <View style={s.bottom}>
        <PrimaryButton label="Sign in" onPress={() => navigation.navigate('Login')} />
        <Body style={{ textAlign: 'center', marginTop: space.md, fontSize: 14 }}>
          New here? Create your account on resourcefullearning.co.uk, then sign in with the same details.
        </Body>
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: space.xl },
  top: { paddingTop: space.xl },
  brand: { fontFamily: font.bold, color: colors.blue, fontSize: 16 },
  list: { flex: 1, justifyContent: 'center', gap: space.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, backgroundColor: colors.card, borderRadius: radius.lg, padding: space.md },
  icon: { width: 46, height: 46, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { fontFamily: font.bold, fontSize: 18, color: colors.navy },
  rowSub: { fontFamily: font.regular, fontSize: 14, color: colors.muted },
  bottom: { paddingBottom: space.lg },
});
