// src/hooks/useLiveLocationSharing.ts
//
// Writes the signed-in user's position to the Firebase node the live map reads, while the
// app is in the foreground (Java: LocationUpdatesService). Background updates come from
// the native tracking service (tracking/trackingController.ts).

import { useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Geolocation from 'react-native-geolocation-service';
import { requestLocationPermission } from '../utils/locationPermision';
import { putLiveLocation } from '../utils/firebaseLiveLocation';
import { acceptFix } from '../tracking/locationFilter';

export function useLiveLocationSharing(enabled: boolean = true) {
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    let watchId: number | null = null;

    void (async () => {
      const uid = await AsyncStorage.getItem('uid');
      if (cancelled || !uid) return;

      const granted = await requestLocationPermission();
      if (cancelled || !granted) return;

      const userId = Number(uid);
      watchId = Geolocation.watchPosition(
        position => {
          if (!acceptFix(position)) return;
          void putLiveLocation(userId, position.coords.latitude, position.coords.longitude);
        },
        () => {},
        { enableHighAccuracy: true, distanceFilter: 20, interval: 5000 },
      );
    })();

    return () => {
      cancelled = true;
      if (watchId !== null) Geolocation.clearWatch(watchId);
    };
  }, [enabled]);
}
