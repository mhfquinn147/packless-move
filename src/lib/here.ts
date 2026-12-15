// Where the phone is now, for ranking nearby places first. Asks for location once if needed;
// returns null rather than failing. Rounded before it's sent anywhere.
import * as Location from 'expo-location';
import type { Near } from './places';

let last: Near | null = null;

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T | null> {
  return Promise.race([p, new Promise<null>(r => setTimeout(() => r(null), ms))]);
}

export async function here(): Promise<Near | null> {
  try {
    const perm = await Location.getForegroundPermissionsAsync();
    if (perm.status !== 'granted') {
      if (!perm.canAskAgain) return last;
      if ((await Location.requestForegroundPermissionsAsync()).status !== 'granted') return last;
    }
    // A fresh fix can take a while indoors, so don't wait forever: a rough one is fine for ranking.
    const pos = (await Location.getLastKnownPositionAsync({ maxAge: 30 * 60_000 }))
      ?? (await withTimeout(Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }), 8000))
      ?? (await withTimeout(Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Lowest }), 6000));
    if (pos) last = { lat: Math.round(pos.coords.latitude * 1000) / 1000, lon: Math.round(pos.coords.longitude * 1000) / 1000 };
    return last;
  } catch {
    return last;
  }
}
