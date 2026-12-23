import { useEffect, useState } from 'react';
import { AppState, Keyboard, TextInput, View, type GestureResponderEvent } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import RootNavigator from './src/navigation/RootNavigator';
import AppContainer from './src/components/AppContainer';
import ToastHost from './src/components/ToastHost';
import { HOST_PRIORITY } from './src/utils/toast';
import NumpadDoneBar from './src/components/NumpadDoneBar';
import ImageSourceHost from './src/components/ImageSourceHost';
import LocationDisclosureHost from './src/components/LocationDisclosureHost';
import { loadStoredLanguage } from './src/i18n';
import { TourProvider } from './src/tour/TourContext';
import SpotlightOverlay from './src/tour/SpotlightOverlay';
import SplashScreen from './src/screens/SplashScreen';
import { runLocationOnboarding } from './src/utils/launchPermissions';
import 'react-native-gesture-handler';

// A tap outside a text field dismisses the keyboard, including on iPhone where
// number keypads have no Done key. Taps on a text field are left alone, so the
// keyboard stays up while moving the cursor or switching fields. Returning false
// lets the tap still reach whatever is underneath.
const dismissKeyboardOnTap = (event: GestureResponderEvent) => {
  const target = event.target as unknown as {nodeName?: string} | null;
  const onTextInput =
    target === (TextInput.State.currentlyFocusedInput() as unknown) ||
    !!target?.nodeName?.includes('TextInput');
  if (!onTextInput) Keyboard.dismiss();
  return false;
};

export default function App() {
  const [languageReady, setLanguageReady] = useState(false);
  const [splashDone, setSplashDone] = useState(false);
  // Set once the first-launch location step has finished; the app is shown after it.
  const [locationStepDone, setLocationStepDone] = useState(false);

  useEffect(() => {
    const handler = (error: any) => {
      console.log('UNHANDLED REJECTION:', error?.reason?.message, error?.reason?.stack);
    };
    // @ts-ignore
    global.onunhandledrejection = handler;
  }, []);

  // Camera, gallery and file pickers move the app out of the foreground; drop the
  // keyboard then so it doesn't come back (or stay open) when the user returns.
  useEffect(() => {
    const sub = AppState.addEventListener('change', state => {
      if (state !== 'active') Keyboard.dismiss();
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    loadStoredLanguage().finally(() => setLanguageReady(true));
  }, []);

  // Java RuntimePermissionActivity: after the splash, a fresh install shows the "Use Your Location"
  // disclosure and the system prompt before login. Runs once (flag in AsyncStorage).
  useEffect(() => {
    if (!splashDone) return;
    runLocationOnboarding().finally(() => setLocationStepDone(true));
  }, [splashDone]);

  // Keep the launch-screen colour while the stored language loads (a bare null shows the
  // window background, which read as a black screen on iOS before the splash).
  if (!languageReady) {
    return <View style={styles.boot} />;
  }

  // Java SplashActivity runs first, then routes; RootNavigator does the routing here.
  if (!splashDone) {
    return <SplashScreen onFinish={() => setSplashDone(true)} />;
  }

  return (
    // SpotlightOverlay is a sibling of AppContainer, not nested inside it,
    // so its absolute positioning lines up with the window coordinates
    // TourTarget's measureInWindow reports (AppContainer's tablet column is
    // narrower than the window and would otherwise offset the math).
    <TourProvider>
      <View style={styles.root} onStartShouldSetResponderCapture={dismissKeyboardOnTap}>
        {locationStepDone ? (
          <AppContainer>
            <NavigationContainer>
              <RootNavigator />
            </NavigationContainer>
          </AppContainer>
        ) : (
          <View style={styles.boot} />
        )}
        <SpotlightOverlay />
        {/* Java-style success / failure banner (CommonFunction.showSuccessMsg / showFailureMsg). */}
        <ImageSourceHost />
        <LocationDisclosureHost />
        <NumpadDoneBar />
        <ToastHost priority={HOST_PRIORITY.root} />
      </View>
    </TourProvider>
  );
}

const styles = {
  root: {flex: 1} as const,
  boot: {flex: 1, backgroundColor: '#FDFDFD'} as const,
};