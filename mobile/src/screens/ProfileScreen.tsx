import React from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Body, Card, H1, PrimaryButton } from '../components/ui';
import { useAuth } from '../auth/AuthContext';
import { colors, space } from '../theme';

export default function ProfileScreen() {
  const { user, signOut } = useAuth();
  return (
    <SafeAreaView style={s.root}>
      <View style={s.inner}>
        <H1>Profile</H1>
        <Card style={{ marginTop: space.lg }}>
          <H1 style={{ fontSize: 22, lineHeight: 28 }}>{user?.displayName ?? user?.name}</H1>
          <Body>{user?.email}</Body>
          {user?.friendCode ? <Body>Friend code: {user.friendCode}</Body> : null}
        </Card>
        <PrimaryButton label="Sign out" variant="soft" onPress={signOut} style={{ marginTop: space.xl }} />
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  inner: { flex: 1, padding: space.xl },
});
