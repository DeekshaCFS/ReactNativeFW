// src/offline/networkQuality.ts
//
// Java: Network/HybridNetworkSpeedChecker. Accepting/finishing a task only posts straight to
// the server when the link is Excellent / Good / Fair; on a Poor link the work is stored on
// the device and synced later from the Sync screen.
//
// Java reads NetworkCapabilities.getLinkDownstreamBandwidthKbps() of the active network. The
// native module FWNetworkSpeed returns that same value and the same thresholds are applied here.
// If the module is missing (app not rebuilt yet) it falls back to what NetInfo gives: Wi-Fi link
// speed and the cellular generation. The result is cached for 60s, like Java.

import { NativeModules } from 'react-native';
import NetInfo, { type NetInfoState } from '@react-native-community/netinfo';

type NativeNetworkInfo = { connected: boolean; transport: 'wifi' | 'cellular' | 'other'; downKbps: number };
const { FWNetworkSpeed } = NativeModules as {
  FWNetworkSpeed?: { getNetworkInfo: () => Promise<NativeNetworkInfo> };
};

export type NetworkQuality = 'Excellent' | 'Good' | 'Fair' | 'Poor';

const CACHE_VALIDITY_MS = 60_000;
let cached: { quality: NetworkQuality; at: number } | null = null;

const cacheAndReturn = (quality: NetworkQuality): NetworkQuality => {
  cached = { quality, at: Date.now() };
  return quality;
};

export const isPostable = (quality: NetworkQuality) => quality !== 'Poor';

type Thresholds = readonly [excellent: number, good: number, fair: number];

// Highest band whose threshold the value reaches; anything below the last one is Poor.
const bandQuality = (value: number, [excellent, good, fair]: Thresholds): NetworkQuality => {
  if (value >= excellent) return 'Excellent';
  if (value >= good) return 'Good';
  if (value >= fair) return 'Fair';
  return 'Poor';
};

// Same bands as Java: Wi-Fi >= 15 / 5 / 2 Mbps; cellular >= 15 / 8 / 1 Mbps (Java runs a one-off
// speed test below 1 Mbps; treated as Poor here).
const WIFI_KBPS: Thresholds = [15_000, 5_000, 2_000];
const CELLULAR_KBPS: Thresholds = [15_000, 8_000, 1_000];
const WIFI_MBPS: Thresholds = [15, 5, 2];

const CELLULAR_GENERATION_QUALITY = new Map<unknown, NetworkQuality>([
  ['5g', 'Excellent'],
  ['4g', 'Good'],
  ['3g', 'Fair'],
  ['2g', 'Poor'],
]);

// Exact Java rules, from the value the native module reads off the active network.
const qualityFromNative = (info: NativeNetworkInfo): NetworkQuality => {
  if (!info.connected) return 'Poor';
  if (info.transport === 'wifi') return bandQuality(info.downKbps, WIFI_KBPS);
  if (info.transport === 'cellular') return bandQuality(info.downKbps, CELLULAR_KBPS);
  // Ethernet / VPN / other transports: Java falls through to its speed test; assume usable.
  return 'Good';
};

// Fallback when the native module is missing: what NetInfo gives.
const qualityFromNetInfo = (state: NetInfoState): NetworkQuality => {
  if (state.type === 'wifi') {
    // linkSpeed is unknown on some devices; a connected, reachable Wi-Fi network is then Good.
    const mbps = (state.details as any)?.linkSpeed;
    if (typeof mbps !== 'number' || mbps <= 0) return 'Good';
    return bandQuality(mbps, WIFI_MBPS);
  }
  if (state.type === 'cellular') {
    return CELLULAR_GENERATION_QUALITY.get((state.details as any)?.cellularGeneration) ?? 'Fair';
  }
  // Ethernet / VPN / other transports: assume usable.
  return 'Good';
};

// null when the module is missing or fails, so the caller falls back to the NetInfo estimate.
const readNativeQuality = async (): Promise<NetworkQuality | null> => {
  if (!FWNetworkSpeed) return null;
  try {
    return qualityFromNative(await FWNetworkSpeed.getNetworkInfo());
  } catch {
    return null;
  }
};

export const getNetworkQuality = async (): Promise<NetworkQuality> => {
  if (cached && Date.now() - cached.at < CACHE_VALIDITY_MS) return cached.quality;

  const state = await NetInfo.fetch();
  if (!state.isConnected || state.isInternetReachable === false) return cacheAndReturn('Poor');

  const nativeQuality = await readNativeQuality();
  return cacheAndReturn(nativeQuality ?? qualityFromNetInfo(state));
};

/** Drop the cached reading, e.g. right after the connection changed. */
export const resetNetworkQualityCache = () => { cached = null; };

/** Java: Connectivity.isNetworkAvailable -- any usable connection, no speed test. */
export const isNetworkAvailable = async (): Promise<boolean> => {
  const state = await NetInfo.fetch();
  return !!state.isConnected && state.isInternetReachable !== false;
};