// Who is using the app. Anyone can use the public side with no sign-in. Driver mode (stops, shifts,
// journeys, earnings and the car's run screen) is switched on in Profile. Until driver accounts exist,
// driver mode keeps everything on this phone. Credentials, when they exist, go in the secure store only.
import { useEffect, useState } from 'react';
import * as SecureStore from 'expo-secure-store';
import { setCarDriverMode } from '../../modules/packless-nav';

const MODE_KEY = 'packless.mode';

export type Mode = 'founder-local' | null;

export function backendConfigured(): boolean {
  return !!process.env.EXPO_PUBLIC_SUPABASE_URL && !!process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
}

export async function getMode(): Promise<Mode> {
  const v = await SecureStore.getItemAsync(MODE_KEY);
  return v === 'founder-local' ? v : null;
}

const listeners = new Set<(on: boolean) => void>();

/** Turns driver mode on or off. Nothing saved on the phone is deleted. */
export async function setDriverMode(on: boolean): Promise<void> {
  if (on) await SecureStore.setItemAsync(MODE_KEY, 'founder-local');
  else await SecureStore.deleteItemAsync(MODE_KEY);
  setCarDriverMode(on);
  listeners.forEach(l => l(on));
}

/** Whether driver mode is on: undefined while it's being read. */
export function useDriverMode(): boolean | undefined {
  const [on, setOn] = useState<boolean | undefined>(undefined);
  useEffect(() => {
    let live = true;
    getMode().then(m => { if (live) { setOn(m !== null); setCarDriverMode(m !== null); } }).catch(() => { if (live) setOn(false); });
    const l = (v: boolean) => setOn(v);
    listeners.add(l);
    return () => { live = false; listeners.delete(l); };
  }, []);
  return on;
}
