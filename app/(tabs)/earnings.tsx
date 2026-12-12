import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { additionalMiles, energyCostPence, money } from '@/domain/calc';
import { repo } from '@/data/store';
import { Banner, Body, Figure, Heading, Panel, Row, Screen, Title } from '@/ui/components';

interface Totals {
  journeys: number;
  extraMiles: number;
  energyCost: number;
  costEstimated: boolean;
}

async function totals(): Promise<Totals> {
  const [journeys, vehicles] = await Promise.all([repo.listJourneys(), repo.listVehicles()]);
  const t: Totals = { journeys: 0, extraMiles: 0, energyCost: 0, costEstimated: false };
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

export default function Earnings() {
  const [t, setT] = useState<Totals | null>(null);
  useFocusEffect(useCallback(() => { totals().then(setT).catch(() => undefined); }, []));

  return (
    <Screen>
      <Title>Earnings</Title>
      <Banner>No PACKLESS payments yet. Collections and payments arrive once the pilot starts.</Banner>
      <Row>
        <Figure label="Confirmed payments" value={money(0)} />
        <Figure label="Pending payments" value={money(0)} />
      </Row>
      <Heading>Running costs so far</Heading>
      <Panel>
        <Row>
          <Figure label="Completed journeys" value={String(t?.journeys ?? 0)} />
          <Figure label="Extra miles" value={String(t?.extraMiles ?? 0)} estimated />
        </Row>
        <Row>
          <Figure label="Fuel and charging logged" value={money(t?.energyCost ?? 0)} estimated={t?.costEstimated ?? false} />
        </Row>
        <Body quiet>Earnings per extra mile and per extra hour appear here once there are paid collections to compare against.</Body>
      </Panel>
    </Screen>
  );
}
