import { useCallback, useState } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import { additionalMiles, CAPACITY_LABEL, money } from '@/domain/calc';
import type { Journey } from '@/domain/types';
import { demoOpportunities } from '@/data/demoOpportunities';
import { loadOverview, repo, type Overview } from '@/data/store';
import { Banner, Body, Button, Figure, Heading, Panel, Row, Screen, Title } from '@/ui/components';

interface TodayData extends Overview {
  extraMiles: number;
  demoCount: number;
}

async function loadToday(): Promise<TodayData> {
  const o = await loadOverview();
  let extra = 0;
  for (const j of o.today) {
    const e = await repo.getEvidence(j.id);
    const x = e ? additionalMiles(e, j.plannedMiles).value : null;
    if (x !== null) extra += x;
  }
  const demo = await demoOpportunities.list();
  return { ...o, extraMiles: Math.round(extra * 10) / 10, demoCount: demo.length };
}

export default function Today() {
  const router = useRouter();
  const [d, setD] = useState<TodayData | null>(null);
  useFocusEffect(useCallback(() => { loadToday().then(setD).catch(() => undefined); }, []));

  const active: Journey | null = d?.active ?? null;
  return (
    <Screen>
      <Title>Today</Title>
      <Body quiet>{d?.vehicle ? `${d.vehicle.make} ${d.vehicle.model}` : 'No vehicle set up'}</Body>

      {active ? (
        <Panel>
          <Heading>Journey under way</Heading>
          <Body>{active.origin} → {active.destination}</Body>
          <Body quiet>Space: {CAPACITY_LABEL[active.capacity]}</Body>
          <Button label="Finish this journey" onPress={() => router.push(`/journey/${active.id}`)} />
        </Panel>
      ) : (
        <Panel>
          <Heading>No journey under way</Heading>
          <Body>Log the journey you're already making, with the space you have free.</Body>
          <Button label="Start a journey" onPress={() => router.push('/journey')} />
        </Panel>
      )}

      <Row>
        <Figure label="Journeys today" value={String(d?.today.length ?? 0)} />
        <Figure label="Extra miles today" value={d ? `${d.extraMiles}` : '–'} estimated />
      </Row>
      <Row>
        <Figure label="Earnings today" value={money(0)} />
        <Figure label="Handovers due" value="0" />
      </Row>

      <Heading>Collections on your way</Heading>
      <Banner>Demonstration only: there are no live PACKLESS collections yet.</Banner>
      <Button label={`See ${d?.demoCount ?? 0} example collections`} kind="secondary" onPress={() => router.push('/collections')} />
    </Screen>
  );
}
