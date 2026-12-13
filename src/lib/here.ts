// Where the phone is now, for ranking nearby places first. Asks for location once if needed;
// returns null rather than failing. Rounded before it's sent anywhere.
import * as Location from 'expo-location';
import type { Near } from './places';

export async function here(): Promise<Near | null> {
  try {
    const perm = await Location.getForegroundPermissionsAsync();
    if (perm.status !== 'granted') {
      if (!perm.canAskAgain) return null;
      if ((await Location.requestForegroundPermissionsAsync()).status !== 'granted') return null;
    }
    const pos = (await Location.getLastKnownPositionAsync({ maxAge: 10 * 60_000 }))
      ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
    return { lat: Math.round(pos.coords.latitude * 1000) / 1000, lon: Math.round(pos.coords.longitude * 1000) / 1000 };
  } catch {
    return null;
  }
}
