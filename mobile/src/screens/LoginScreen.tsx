import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Body, H1, PrimaryButton } from '../components/ui';
import { loginErrorMessage, useAuth } from '../auth/AuthContext';
import { colors, font, radius, space } from '../theme';

export default function LoginScreen({ route }: { route?: { params?: { mode?: 'new' | 'existing' } } }) {
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (!email.trim() || !password) {
      setError('Enter your email and password.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await signIn(email, password);
    } catch (e) {
      setError(loginErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={s.root}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, justifyContent: 'center' }}>
        <H1>{route?.params?.mode === 'new' ? 'Let’s get you started' : 'Welcome back'}</H1>
        <Body style={{ marginTop: space.sm, marginBottom: space.xl }}>
          {route?.params?.mode === 'new' ? 'Accounts are created on learning.resourcefullearning.co.uk. Once you have one, sign in here with the same details.' : 'Use the same email and password as on the website. Your progress comes with you.'}
        </Body>
        <TextInput
          style={s.input}
          placeholder="Email"
          placeholderTextColor={colors.muted}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          value={email}
          onChangeText={setEmail}
          accessibilityLabel="Email"
        />
        <TextInput
          style={s.input}
          placeholder="Password"
          placeholderTextColor={colors.muted}
          secureTextEntry
          autoComplete="password"
          value={password}
          onChangeText={setPassword}
          onSubmitEditing={submit}
          accessibilityLabel="Password"
        />
        {error ? <Text style={s.error} accessibilityLiveRegion="polite">{error}</Text> : <View style={{ height: space.lg }} />}
        <PrimaryButton label="Sign in" onPress={submit} loading={busy} />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: space.xl },
  input: {
    height: 54,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    paddingHorizontal: space.lg,
    marginBottom: space.md,
    fontFamily: font.semibold,
    fontSize: 16,
    color: colors.navy,
  },
  error: { color: colors.red, fontFamily: font.semibold, marginVertical: space.md },
});
