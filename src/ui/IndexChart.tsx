// A share-price style line, drawn with plain views (no chart library needed).
import { useState } from 'react';
import { View } from 'react-native';
import { fixed } from './theme';

export function IndexChart({ values, height = 160, color = fixed.heroAccent, line = 4 }: { values: number[]; height?: number; color?: string; line?: number }) {
  const [w, setW] = useState(0);
  const lo = Math.min(...values, 0), hi = Math.max(...values, lo + 1);
  const pts = values.map((v, i) => ({
    x: values.length > 1 ? (i / (values.length - 1)) * w : w / 2,
    y: height - 8 - ((v - lo) / (hi - lo)) * (height - 16),
  }));
  return (
    <View onLayout={e => setW(e.nativeEvent.layout.width)} style={{ height, width: '100%' }} accessible accessibilityLabel={`Reuse Index chart, from ${values[0] ?? 0} to ${values[values.length - 1] ?? 0}`}>
      {w > 0 && pts.slice(1).map((p, i) => {
        const a = pts[i]!;
        const dx = p.x - a.x, dy = p.y - a.y, len = Math.hypot(dx, dy), ang = Math.atan2(dy, dx);
        return (
          <View key={i} style={{ position: 'absolute', left: (a.x + p.x) / 2 - len / 2, top: (a.y + p.y) / 2 - line / 2, width: len + 1, height: line, borderRadius: line / 2, backgroundColor: color, transform: [{ rotate: `${ang}rad` }] }} />
        );
      })}
      {w > 0 && pts.length > 0 && (
        <View style={{ position: 'absolute', left: pts[pts.length - 1]!.x - 7, top: pts[pts.length - 1]!.y - 7, width: 14, height: 14, borderRadius: 7, backgroundColor: color, borderWidth: 3, borderColor: fixed.heroBg }} />
      )}
    </View>
  );
}
