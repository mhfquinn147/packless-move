import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { additionalMiles, energyCostPence, money } from '@/domain/calc';
import { runStats } from '@/domain/run';
import { todaysStops } from '@/data/run';
import { repo } from '@/data/store';
import { Screen, Title } from '@/ui/components';
import { fixed, space, useTheme } from '@/ui/theme';

type IconName = keyof typeof Ionicons.glyphMap;

interface Totals {
  journeys: number;
  extraMiles: number;
  energyCost: number;
  costEstimated: boolean;
  stopsDone: number;
  parcelsDone: number;
}

async function totals(): Promise<Totals> {
  const [journeys, vehicles, stops] = await Promise.all([repo.listJourneys(), repo.listVehicles(), todaysStops()]);
  const today = runStats(stops);
  const t: Totals = { journeys: 0, extraMiles: 0, energyCost: 0, costEstimated: false, stopsDone: today.done, parcelsDone: today.parcelsDone };
  for (const j of journeys.filter(x => x.status === 'completed')) {
    const e = await repo.getEvidence(j.id);
    if (!e) continue;
    const v = vehicles.find(x => x.id === j.vehicleId) ?? null;
    t.journeys++;
    t.extraMiles += additionalMiles(e, j.plannedMiles).value ?? 0;
    const c = energyCostPence(e, v);
    if (c.value !== null) { t.energyCost += c.value; if (!c.measured) t.costEstimated = true; }
  }
  t.extraMiles = Math.round(t.extraMiles * 10) / 10;
  return t;
}

function Line({ icon, label, value, note }: { icon: IconName; label: string; value: string; note?: string }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, paddingVertical: space.s }}>
      <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: fixed.heroBg, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={icon} size={22} color={fixed.heroAccent} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: t.quiet, fontSize: 14, fontWeight: '700' }}>{label}</Text>
        {note ? <Text style={{ color: t.quiet, fontSize: 12 }}>{note}</Text> : null}
      </View>
      <Text style={{ color: t.text, fontSize: 24, fontWeight: '900' }}>{value}</Text>
    </View>
  );
}

export default function Earnings() {
  const t = useTheme();
  const [x, setX] = useState<Totals | null>(null);
  useFocusEffect(useCallback(() => { totals().then(setX).catch(() => undefined); }, []));

  return (
    <Screen>
      <Title>Earnings</Title>
      <View style={{ backgroundColor: fixed.heroBg, borderRadius: 24, padding: space.l, gap: space.xs }}>
        <Text style={{ color: fixed.heroQuiet, fontSize: 15, fontWeight: '700' }}>Reuse Crew earnings</Text>
        <Text style={{ color: fixed.heroAccent, fontSize: 56, fontWeight: '900' }}>{money(0)}</Text>
        <Text style={{ color: fixed.heroText, fontSize: 15 }}>Paid collections start with the pilot.</Text>
      </View>

      <View style={{ backgroundColor: t.surface, borderRadius: 20, padding: space.m, borderWidth: 1, borderColor: t.line }}>
        <Text style={{ color: t.text, fontSize: 18, fontWeight: '900', marginBottom: space.xs }}>Today</Text>
        <Line icon="checkmark-done" label="Stops done" value={String(x?.stopsDone ?? 0)} />
        <Line icon="cube" label="Parcels delivered or collected" value={String(x?.parcelsDone ?? 0)} />
      </View>

      <View style={{ backgroundColor: t.surface, borderRadius: 20, padding: space.m, borderWidth: 1, borderColor: t.line }}>
        <Text style={{ color: t.text, fontSize: 18, fontWeight: '900', marginBottom: space.xs }}>Running costs</Text>
        <Line icon="speedometer" label="Shifts logged" value={String(x?.journeys ?? 0)} />
        <Line icon="git-branch" label="Extra miles" note="Estimated" value={String(x?.extraMiles ?? 0)} />
        <Line icon="flash" label="Fuel and charging" note={x?.costEstimated ? 'Estimated' : undefined} value={money(x?.energyCost ?? 0)} />
      </View>
    </Screen>
  );
}
