// Sign-in state. Until the PACKLESS backend is connected, the only option is founder testing mode,
// where everything stays on this phone. Credentials, when they exist, go in the secure store only.
import * as SecureStore from 'expo-secure-store';

const MODE_KEY = 'packless.mode';

export type Mode = 'founder-local' | null;

export function backendConfigured(): boolean {
  return !!process.env.EXPO_PUBLIC_SUPABASE_URL && !!process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
}

export async function getMode(): Promise<Mode> {
  const v = await SecureStore.getItemAsync(MODE_KEY);
  return v === 'founder-local' ? v : null;
}

export async function startFounderMode(): Promise<void> {
  await SecureStore.setItemAsync(MODE_KEY, 'founder-local');
}

export async function signOut(): Promise<void> {
  await SecureStore.deleteItemAsync(MODE_KEY);
}
