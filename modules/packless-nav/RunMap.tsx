// Today's run as a map with numbered pins (native, same map style as our sat nav).
import { requireNativeView } from 'expo';
import type { ComponentType } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { navAvailable } from './index';

export interface RunMapPin {
  lat: number | null;
  lon: number | null;
  /** Number shown on the pin. */
  n: number;
  kind: 'drop' | 'collection' | 'packless';
  next: boolean;
  done: boolean;
}

interface NativeProps {
  stops: string;
  style?: StyleProp<ViewStyle>;
}

let Native: ComponentType<NativeProps> | null = null;
function native(): ComponentType<NativeProps> | null {
  if (Native || !navAvailable()) return Native;
  try {
    Native = requireNativeView<NativeProps>('PacklessNav');
  } catch {
    Native = null;
  }
  return Native;
}

/** True when this build can draw the run map. */
export function runMapAvailable(): boolean {
  return native() !== null;
}

export function RunMap({ pins, style }: { pins: RunMapPin[]; style?: StyleProp<ViewStyle> }) {
  const View = native();
  if (!View) return null;
  return <View stops={JSON.stringify(pins)} style={style} />;
}
