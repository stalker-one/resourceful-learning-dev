import React, { useEffect, useState } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../auth/AuthContext';
import { colors, font } from '../theme';
import type { AuthStackParams, LearnStackParams, TabParams } from './types';
import WelcomeScreen from '../screens/WelcomeScreen';
import LoginScreen from '../screens/LoginScreen';
import HomeScreen from '../screens/HomeScreen';
import { AskRileyScreen, ExploreScreen } from '../screens/ComingSoonScreens';
import LearnHome from '../screens/learn/LearnHome';
import SubjectScreen from '../screens/learn/SubjectScreen';
import UnitScreen from '../screens/learn/UnitScreen';
import TopicScreen from '../screens/learn/TopicScreen';
import ProfileScreen from '../screens/ProfileScreen';
import SplashScreen from '../screens/SplashScreen';
import OnboardingScreen from '../screens/OnboardingScreen';
import { useProfile } from '../profile/ProfileContext';

const Auth = createNativeStackNavigator<AuthStackParams>();
const Tabs = createBottomTabNavigator<TabParams>();
const LearnStack = createNativeStackNavigator<LearnStackParams>();

function LearnNavigator() {
  return (
    <LearnStack.Navigator screenOptions={{ headerShown: false }}>
      <LearnStack.Screen name="LearnHome" component={LearnHome} />
      <LearnStack.Screen name="Subject" component={SubjectScreen} />
      <LearnStack.Screen name="Unit" component={UnitScreen} />
      <LearnStack.Screen name="Topic" component={TopicScreen} />
    </LearnStack.Navigator>
  );
}

const icons: Record<keyof TabParams, [string, string]> = {
  Home: ['home', 'home-outline'],
  Learn: ['book', 'book-outline'],
  AskRiley: ['chatbubble-ellipses', 'chatbubble-ellipses-outline'],
  Explore: ['compass', 'compass-outline'],
  Profile: ['person', 'person-outline'],
};

function MainTabs() {
  return (
    <Tabs.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: colors.blue,
        tabBarInactiveTintColor: colors.muted,
        tabBarLabelStyle: { fontFamily: font.semibold, fontSize: 12 },
        tabBarStyle: { borderTopColor: colors.border, height: 64, paddingBottom: 8, paddingTop: 6 },
        tabBarIcon: ({ focused, color, size }) => (
          <Ionicons name={icons[route.name][focused ? 0 : 1] as any} size={size} color={color} />
        ),
      })}
    >
      <Tabs.Screen name="Home" component={HomeScreen} />
      <Tabs.Screen name="Learn" component={LearnNavigator} />
      <Tabs.Screen name="AskRiley" component={AskRileyScreen} options={{ title: 'Ask Riley' }} />
      <Tabs.Screen name="Explore" component={ExploreScreen} />
      <Tabs.Screen name="Profile" component={ProfileScreen} />
    </Tabs.Navigator>
  );
}

export default function RootNavigator() {
  const { user, loading } = useAuth();
  const { profile, ready } = useProfile();
  const [minSplash, setMinSplash] = useState(true);
  useEffect(() => { const t = setTimeout(() => setMinSplash(false), 1400); return () => clearTimeout(t); }, []);
  if (loading || minSplash || (user && !ready)) return <SplashScreen />;
  if (user && !profile.onboarded) return <OnboardingScreen />;
  return (
    <NavigationContainer>
      {user ? (
        <MainTabs />
      ) : (
        <Auth.Navigator screenOptions={{ headerShown: false }}>
          <Auth.Screen name="Welcome" component={WelcomeScreen} />
          <Auth.Screen name="Login" component={LoginScreen} />
        </Auth.Navigator>
      )}
    </NavigationContainer>
  );
}
