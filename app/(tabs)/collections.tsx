import { useCallback, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import * as Speech from 'expo-speech';
import { money, spokenSummary } from '@/domain/calc';
import type { Opportunity } from '@/domain/types';
import { demoOpportunities } from '@/data/demoOpportunities';
import { Screen, Title } from '@/ui/components';
import { fixed, space, useTheme } from '@/ui/theme';

type IconName = keyof typeof Ionicons.glyphMap;

function Chip({ icon, text }: { icon: IconName; text: string }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 14, backgroundColor: t.dark ? '#3A423F' : '#EEF0EA' }}>
      <Ionicons name={icon} size={16} color={t.text} />
      <Text style={{ color: t.text, fontSize: 15, fontWeight: '800' }}>{text}</Text>
    </View>
  );
}

export default function Collections() {
  const t = useTheme();
  const [list, setList] = useState<Opportunity[]>([]);
  useFocusEffect(useCallback(() => { demoOpportunities.list().then(setList).catch(() => undefined); }, []));

  return (
    <Screen>
      <Title>Collections</Title>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s, padding: space.m, borderRadius: 18, backgroundColor: fixed.heroBg }}>
        <Ionicons name="leaf" size={22} color={fixed.packless} />
        <Text style={{ flex: 1, color: fixed.heroText, fontSize: 15, fontWeight: '700' }}>
          Examples only. Real PACKLESS collections will fit the route you're already driving, shown when you're parked.
        </Text>
      </View>
      {list.map(o => (
        <View key={o.id} style={{ borderRadius: 22, overflow: 'hidden', backgroundColor: t.surface, borderWidth: 1, borderColor: t.line }}>
          <View style={{ backgroundColor: fixed.heroBg, padding: space.m, flexDirection: 'row', alignItems: 'center', gap: space.m }}>
            <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: fixed.collection, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="return-down-back" size={28} color={fixed.heroBg} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ color: fixed.heroQuiet, fontSize: 13, fontWeight: '800', letterSpacing: 0.5 }}>EXAMPLE</Text>
              <Text numberOfLines={2} style={{ color: fixed.heroText, fontSize: 19, fontWeight: '900' }}>{o.summary}</Text>
            </View>
            <Text style={{ color: fixed.heroAccent, fontSize: 30, fontWeight: '900' }}>{money(o.paymentPence)}</Text>
          </View>
          <View style={{ padding: space.m, gap: space.m }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
              <Chip icon="git-branch-outline" text={`+${o.extraMiles} mi`} />
              <Chip icon="time-outline" text={`+${o.extraMinutes} min`} />
              <Chip icon="alarm-outline" text={o.collectBy} />
              <Chip icon="barbell-outline" text={`${o.weightKg} kg`} />
            </View>
            <Text style={{ color: t.quiet, fontSize: 14 }}>{o.handling}</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => Speech.speak(spokenSummary(o.products, 'example returns', o.extraMiles, o.paymentPence), { language: 'en-GB' })}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.s, minHeight: 52, borderRadius: 14, borderWidth: 2, borderColor: t.line, opacity: pressed ? 0.8 : 1 })}
            >
              <Ionicons name="volume-high" size={20} color={t.text} />
              <Text style={{ color: t.text, fontSize: 16, fontWeight: '800' }}>Hear how it sounds in the van</Text>
            </Pressable>
          </View>
        </View>
      ))}
    </Screen>
  );
}
