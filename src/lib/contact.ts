// How people reach The Reuse Crew. Email only (no phone numbers).
import { Linking } from 'react-native';

export const CONTACT_EMAIL = 'matt@onefleet.world';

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
