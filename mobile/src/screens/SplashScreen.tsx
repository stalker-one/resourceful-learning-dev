import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { colors, font } from '../theme';

export default function SplashScreen() {
  return (
    <View style={s.root}>
      <Image source={require('../../assets/logo.png')} style={s.logo} resizeMode="contain" />
      <Text style={s.name}>Resourceful Learning</Text>
      <Text style={s.tag}>Learning, made simpler.</Text>
      <View style={s.dots}>
        <View style={[s.dot, { backgroundColor: colors.blue }]} />
        <View style={[s.dot, { backgroundColor: '#BBD3F8' }]} />
        <View style={[s.dot, { backgroundColor: '#D9E6FA' }]} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  logo: { width: 190, height: 190 },
  name: { fontFamily: font.black, fontSize: 30, color: colors.navy, marginTop: 10 },
  tag: { fontFamily: font.regular, fontSize: 18, color: colors.muted, marginTop: 6 },
  dots: { flexDirection: 'row', gap: 8, marginTop: 52 },
  dot: { width: 9, height: 9, borderRadius: 5 },
});
