// Google Maps on both platforms. On iPhone it needs the SDK key set before the first map is shown;
// without a key the maps stay on Apple's.
import {NativeModules, Platform} from 'react-native';
import {PROVIDER_GOOGLE} from 'react-native-maps';
import {GOOGLE_MAPS_IOS_KEY} from './env';

const iosReady = Platform.OS === 'ios' && !!NativeModules.FWNative && !!GOOGLE_MAPS_IOS_KEY;
if (iosReady) NativeModules.FWNative.provideMapsKey(GOOGLE_MAPS_IOS_KEY);

export const MAP_PROVIDER = Platform.OS === 'android' || iosReady ? PROVIDER_GOOGLE : undefined;
