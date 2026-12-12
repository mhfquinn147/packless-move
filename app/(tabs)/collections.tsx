import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import * as Speech from 'expo-speech';
import { money, spokenSummary } from '@/domain/calc';
import type { Opportunity } from '@/domain/types';
import { demoOpportunities } from '@/data/demoOpportunities';
import { Banner, Body, Button, Figure, Heading, Panel, Row, Screen, Title } from '@/ui/components';

export default function Collections() {
  const [list, setList] = useState<Opportunity[]>([]);
  useFocusEffect(useCallback(() => { demoOpportunities.list().then(setList).catch(() => undefined); }, []));

  return (
    <Screen>
      <Title>Collections</Title>
      <Banner>Demonstration only. These collections are made up to show how matching will work. There are no live PACKLESS collections yet, and nothing here can be accepted.</Banner>
      <Body quiet>When collections go live, they will be matched to the journey you're already making, and only shown when you're parked.</Body>
      {list.map(o => (
        <Panel key={o.id}>
          <Heading>Example: {o.summary}</Heading>
          <Body quiet>{o.pickups} pickup · {o.handovers} handover · {o.weightKg} kg · {o.handling}</Body>
          <Row>
            <Figure label="Extra distance" value={`${o.extraMiles} mi`} />
            <Figure label="Extra time" value={`${o.extraMinutes} min`} />
          </Row>
          <Row>
            <Figure label="Example payment" value={money(o.paymentPence)} />
            <Figure label="Collect by" value={o.collectBy} />
          </Row>
          <Button
            label="Hear the spoken alert"
            kind="secondary"
            onPress={() => Speech.speak(spokenSummary(o.products, 'example returns', o.extraMiles, o.paymentPence), { language: 'en-GB' })}
          />
        </Panel>
      ))}
    </Screen>
  );
}
