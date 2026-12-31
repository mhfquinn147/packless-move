// A box to sign in with a finger. Keeps the lines as fractions of the box, so they redraw at any size.
import { useRef, useState } from 'react';
import { PanResponder, Pressable, Text, View } from 'react-native';
import type { Signature } from '@/domain/collect';
import { space, useTheme } from '@/ui/theme';

const HEIGHT = 150;

/** The drawn lines, as short thin bars between neighbouring points. */
function Ink({ value, width, colour }: { value: Signature; width: number; colour: string }) {
  return (
    <>
      {value.flatMap((line, i) => line.slice(1).map((p, j) => {
        const [ax, ay] = [line[j]![0] * width, line[j]![1] * HEIGHT];
        const [bx, by] = [p[0] * width, p[1] * HEIGHT];
        const len = Math.hypot(bx - ax, by - ay) + 3;
        return <View key={`${i}-${j}`} style={{ position: 'absolute', left: (ax + bx) / 2 - len / 2, top: (ay + by) / 2 - 1.5, width: len, height: 3, borderRadius: 2, backgroundColor: colour, transform: [{ rotate: `${Math.atan2(by - ay, bx - ax)}rad` }] }} />;
      }))}
    </>
  );
}

export function SignaturePad({ label, value, onChange }: { label: string; value: Signature; onChange?: (s: Signature) => void }) {
  const t = useTheme();
  const [width, setWidth] = useState(0);
  // The pan handlers are made once, so they read the newest values from here.
  const live = useRef({ value, width, onChange });
  live.current = { value, width, onChange };

  const [pan] = useState(() => {
    const point = (x: number, y: number): [number, number] => {
      const w = live.current.width || 1;
      const r = (n: number) => Math.round(Math.min(1, Math.max(0, n)) * 1000) / 1000;
      return [r(x / w), r(y / HEIGHT)];
    };
    const push = (s: Signature) => { live.current.value = s; live.current.onChange?.(s); };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => !!live.current.onChange,
      onMoveShouldSetPanResponder: () => !!live.current.onChange,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: e => push([...live.current.value, [point(e.nativeEvent.locationX, e.nativeEvent.locationY)]]),
      onPanResponderMove: e => {
        const all = live.current.value;
        const last = all[all.length - 1] ?? [];
        const p = point(e.nativeEvent.locationX, e.nativeEvent.locationY);
        const q = last[last.length - 1];
        if (q && Math.hypot((p[0] - q[0]) * live.current.width, (p[1] - q[1]) * HEIGHT) < 3) return;
        push([...all.slice(0, -1), [...last, p]]);
      },
    });
  });

  return (
    <View style={{ gap: space.s }}>
      <View
        {...pan.panHandlers}
        accessible
        accessibilityLabel={`${label}. ${value.length > 0 ? 'Signed' : 'Empty'}`}
        onLayout={e => setWidth(e.nativeEvent.layout.width)}
        style={{ height: HEIGHT, borderRadius: 14, borderWidth: 2, borderColor: t.line, backgroundColor: t.surface, overflow: 'hidden' }}
      >
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }}>
          {value.length === 0 && <Text style={{ color: t.quiet, fontSize: 16, padding: space.m }}>{onChange ? 'Sign here with a finger' : 'No signature'}</Text>}
          <Ink value={value} width={width} colour={t.text} />
        </View>
      </View>
      {onChange && value.length > 0 && (
        <Pressable accessibilityRole="button" accessibilityLabel={`Clear ${label}`} onPress={() => onChange([])} style={{ alignSelf: 'flex-end', minHeight: 44, justifyContent: 'center', paddingHorizontal: space.m }}>
          <Text style={{ color: t.text, fontSize: 16, fontWeight: '800' }}>Clear</Text>
        </Pressable>
      )}
    </View>
  );
}
