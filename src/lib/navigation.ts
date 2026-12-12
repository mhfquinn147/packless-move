// Hands the drive to the driver's own sat nav. PACKLESS Move never replaces it.
import * as Linking from 'expo-linking';

export async function openInGoogleMaps(destination: string): Promise<void> {
  const url = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}&travelmode=driving`;
  await Linking.openURL(url);
}

export async function openInWaze(destination: string): Promise<void> {
  const url = `https://waze.com/ul?q=${encodeURIComponent(destination)}&navigate=yes`;
  await Linking.openURL(url);
}
