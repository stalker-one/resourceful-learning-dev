import React from 'react';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Nunito_400Regular, Nunito_600SemiBold, Nunito_700Bold, Nunito_900Black, useFonts } from '@expo-google-fonts/nunito';
import { AuthProvider } from './src/auth/AuthContext';
import { ProfileProvider } from './src/profile/ProfileContext';
import RootNavigator from './src/navigation';

const queryClient = new QueryClient();

export default function App() {
  const [fontsLoaded] = useFonts({ Nunito_400Regular, Nunito_600SemiBold, Nunito_700Bold, Nunito_900Black });
  if (!fontsLoaded) return null;
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <ProfileProvider>
            <StatusBar style="dark" />
            <RootNavigator />
          </ProfileProvider>
        </AuthProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
