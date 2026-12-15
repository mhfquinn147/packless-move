// How people reach The Reuse Crew. Email only (no phone numbers).
import { Linking, Platform } from 'react-native';
import Constants from 'expo-constants';

export const CONTACT_EMAIL = 'matt@onefleet.world';

/** The online courses on the website (free with a code, or ask for free access). */
export const LEARN_URL = 'https://thereusecrew.com/learn';

/** Opens the online courses in the browser. Returns false if nothing opened. */
export async function openCourses(): Promise<boolean> {
  try {
    await Linking.openURL(LEARN_URL);
    return true;
  } catch {
    return false;
  }
}

/** Opens an email to The Reuse Crew asking for a pick-up. Returns false if no mail app opened. */
export async function askForPickUp(what: string[]): Promise<boolean> {
  const subject = 'Pick-up request';
  const body = `Hi, can The Reuse Crew collect from me?\n\nWhat I've got:\n${what.map(w => `- ${w}`).join('\n')}\n\nMy town or postcode:\nBest days and times:\n`;
  try {
    await Linking.openURL(`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`);
    return true;
  } catch {
    return false;
  }
}

/** Opens an email with feedback about the app, with the version filled in (no personal details). */
export async function sendFeedback(): Promise<boolean> {
  const version = Constants.expoConfig?.version ?? 'unknown';
  const body = `What happened, or what would make the app better?\n\n\n\nWhat you were doing (driving, adding stops, Near me…):\n\n---\nApp ${version} · ${Platform.OS} ${String(Platform.Version)}`;
  try {
    await Linking.openURL(`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(`Reuse Crew app feedback (${version})`)}&body=${encodeURIComponent(body)}`);
    return true;
  } catch {
    return false;
  }
}
