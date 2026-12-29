// src/navigation/RootNavigator.tsx

import { useEffect, useState, useCallback } from 'react';
import { ActivityIndicator, View, AppState } from 'react-native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import AsyncStorage from '@react-native-async-storage/async-storage';
import AuthStack from './AuthStack';
import DrawerNavigator from './DrawerNavigator';
import { authEvents, AUTH_CHANGED } from '../utils/authEvents';
import { restoreSavedSession } from '../state/session';
import { setCurrentRole } from '../utils/userRole';
import { resumeTracking } from '../tracking/trackingSession';
import WelcomeSliderScreen from '../screens/auth/WelcomeSliderScreen';
import { isWelcomePending } from '../utils/welcome';

const Stack = createNativeStackNavigator();

export default function RootNavigator() {
  const [token, setToken] = useState<string | null>(null);
  const [role, setRole] = useState<string | null>(null);
  const [groupId, setGroupId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [welcome, setWelcome] = useState(false);

  const loadToken = async () => {
    // Read together instead of a separate round-trip here plus another one
    // in DrawerNavigator — halves the AsyncStorage/spinner chain gating
    // first paint after login.
    const [[, storedToken], [, storedRole], [, storedGroupId]] = await AsyncStorage.multiGet([
      'token',
      'role',
      'group_id',
    ]);

    if (storedToken) {
      await restoreSavedSession();
    }

    setCurrentRole(storedRole, storedGroupId);
    setToken(storedToken);
    setRole(storedRole);
    setGroupId(storedGroupId);
    setWelcome(isWelcomePending());
    setLoading(false);

    // Signed in: pick up tracking that a logout paused.
    if (storedToken) void resumeTracking();
  };

  useEffect(() => {
    void loadToken();
  }, []);

  useEffect(() => {
    const handler = () => loadToken();
    authEvents.on(AUTH_CHANGED, handler);
    return () => {
      authEvents.off(AUTH_CHANGED, handler);
    };
  }, []);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void loadToken();
    });
    return () => subscription.remove();
  }, []);

  // Stable identity so the AppState 'active' re-check above (which re-runs
  // loadToken and re-renders RootNavigator on every foreground) doesn't
  // remount the whole drawer/tabs tree underneath — only an actual role
  // change should do that.
  const renderDrawer = useCallback(
    () => <DrawerNavigator role={role} groupId={groupId} />,
    [role, groupId]
  );

  // ── Wait for token check before rendering ──
  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  return (
    <Stack.Navigator
      screenOptions={{ headerShown: false }}
      key={token ? 'app' : 'auth'}
    >
      {token && welcome ? (
        <Stack.Screen name="Welcome" component={WelcomeSliderScreen} />
      ) : token ? (
        <Stack.Screen name="MainApp">{renderDrawer}</Stack.Screen>
      ) : (
        <Stack.Screen name="Auth" component={AuthStack} />
      )}
    </Stack.Navigator>
  );
}