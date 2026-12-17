// Stamps date, address and source on a photo, as the Java and Swift apps do. FWNative is the native
// module on both platforms (PhotoStampModule.kt, ios/FWNative).
import {NativeModules, Platform} from 'react-native';
import type {Asset} from 'react-native-image-picker';
import {getCurrentLocationAndAddress} from './locationPermision';

const ADDRESS_TIMEOUT_MS = 6000;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// dd-MMM-yyyy h:mm:ss a
const dateTime = (now: Date) => {
  const pad = (n: number) => String(n).padStart(2, '0');
  const hours = now.getHours();
  return (
    `${pad(now.getDate())}-${MONTHS[now.getMonth()]}-${now.getFullYear()} ` +
    `${hours % 12 || 12}:${pad(now.getMinutes())}:${pad(now.getSeconds())} ${hours < 12 ? 'AM' : 'PM'}`
  );
};

const currentAddress = () =>
  Promise.race([
    getCurrentLocationAndAddress().then(result => result.address),
    new Promise<null>(resolve => setTimeout(() => resolve(null), ADDRESS_TIMEOUT_MS)),
  ]).catch(() => null);

/** The stamped copy of a picked photo; the original when stamping is unavailable or fails. */
export const stampPhoto = async (asset: Asset, source: 'camera' | 'gallery'): Promise<Asset> => {
  const native = NativeModules.FWNative;
  if (!native || !asset.uri) return asset;
  try {
    const address = (await currentAddress()) || 'Locating...';
    const text = `${dateTime(new Date())}\n${address}\nSource : ${source === 'camera' ? 'Live' : 'Gallery'}`;
    return {...asset, ...(await native.stamp(asset.uri, text))};
  } catch (error) {
    console.log('[photoStamp] not stamped:', error);
    return asset;
  }
};

/** For enquiry and lead photos, which only the iOS app stamps. */
export const stampPhotoOnIos = async (asset: Asset, source: 'camera' | 'gallery'): Promise<Asset> =>
  Platform.OS === 'ios' ? stampPhoto(asset, source) : asset;
