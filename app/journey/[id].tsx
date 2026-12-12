import { useCallback, useState } from 'react';
import { Alert } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import {
  actualMiles, additionalMiles, CAPACITY_LABEL, costPerMilePence, efficiency, energyCostPence, energyUsed, money, parseNumber,
} from '@/domain/calc';
import type { EvidenceEdit, Journey, JourneyEvidence, Reading, Vehicle } from '@/domain/types';
import { repo } from '@/data/store';
import { openInGoogleMaps, openInWaze } from '@/lib/navigation';
import { navigate, ownSatNavReady } from '@/lib/satnav';
import { BigButton, Body, Button, Field, Figure, Half, Heading, MeasuredToggle, More, Pair, Panel, Row, Screen, Title } from '@/ui/components';

type ReadingKey = 'startOdometer' | 'endOdometer' | 'startEnergyPct' | 'endEnergyPct' | 'energyUsed' | 'energyCostPence';
const KEYS: ReadingKey[] = ['startOdometer', 'endOdometer', 'startEnergyPct', 'endEnergyPct', 'energyUsed', 'energyCostPence'];
const LABELS: Record<ReadingKey, string> = {
  startOdometer: 'Start odometer',
  endOdometer: 'End odometer',
  startEnergyPct: 'Start battery or fuel %',
  endEnergyPct: 'End battery or fuel %',
  energyUsed: 'Energy used (kWh or litres)',
  energyCostPence: 'Charging or fuel cost (£)',
};

const show = (r: Reading, key: ReadingKey) => (r.value === null ? '' : key === 'energyCostPence' ? (r.value / 100).toFixed(2) : String(r.value));
const read = (text: string, key: ReadingKey) => {
  const n = parseNumber(text);
  return n === null ? null : key === 'energyCostPence' ? Math.round(n * 100) : n;
};
const blankText = (): Record<ReadingKey, string> => ({ startOdometer: '', endOdometer: '', startEnergyPct: '', endEnergyPct: '', energyUsed: '', energyCostPence: '' });

export default function JourneyDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [journey, setJourney] = useState<Journey | null>(null);
  const [vehicle, setVehicle] = useState<Vehicle | null>(null);
  const [ev, setEv] = useState<JourneyEvidence | null>(null);
  const [edits, setEdits] = useState<EvidenceEdit[]>([]);
  const [text, setText] = useState<Record<ReadingKey, string>>(blankText());
  const [measured, setMeasured] = useState(true);
  const [counts, setCounts] = useState({ stops: '', collected: '', delivered: '', loading: '' });
  const [notes, setNotes] = useState('');
  const [reason, setReason] = useState('');
  const [correcting, setCorrecting] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    const j = await repo.getJourney(id);
    const e = await repo.getEvidence(id);
    setJourney(j);
    setEv(e);
    setEdits(await repo.listEdits(id));
    if (j) setVehicle((await repo.listVehicles()).find(v => v.id === j.vehicleId) ?? null);
    if (e) {
      setText(Object.fromEntries(KEYS.map(k => [k, show(e[k], k)])) as Record<ReadingKey, string>);
      setCounts({
        stops: e.collectionStops ? String(e.collectionStops) : '',
        collected: e.productsCollected ? String(e.productsCollected) : '',
        delivered: e.productsDelivered ? String(e.productsDelivered) : '',
        loading: e.loadingMinutes === null ? '' : String(e.loadingMinutes),
      });
      setNotes(e.notes);
    }
  }, [id]);
  useFocusEffect(useCallback(() => { load().catch(() => undefined); }, [load]));

  if (!journey || !ev) return <Screen><Body>Loading…</Body></Screen>;

  const field = (k: ReadingKey) => (
    <Field label={LABELS[k]} value={text[k]} onChangeText={v => setText({ ...text, [k]: v })} keyboardType="decimal-pad" />
  );

  function fromForm(base: JourneyEvidence): JourneyEvidence {
    const next: JourneyEvidence = { ...base };
    for (const k of KEYS) {
      const value = read(text[k], k);
      next[k] = { value, measured: value !== base[k].value ? measured : base[k].measured };
    }
    next.collectionStops = parseNumber(counts.stops) ?? 0;
    next.productsCollected = parseNumber(counts.collected) ?? 0;
    next.productsDelivered = parseNumber(counts.delivered) ?? 0;
    next.loadingMinutes = parseNumber(counts.loading);
    next.notes = notes.trim();
    return next;
  }

  async function finish() {
    if (!journey || !ev) return;
    const next = fromForm(ev);
    if (next.endOdometer.value === null) { Alert.alert('Add the end odometer', 'It is needed to work out the miles driven.'); return; }
    await repo.saveEvidence(next);
    await repo.saveJourney({ ...journey, status: 'completed', endedAt: new Date().toISOString() });
    await load();
  }

  async function start() {
    if (!journey) return;
    if ((await repo.listJourneys()).some(j => j.status === 'active')) { Alert.alert('A journey is already under way', 'Finish it first.'); return; }
    const j = { ...journey, status: 'active' as const, startedAt: new Date().toISOString() };
    await repo.saveJourney(j);
    await load();
    await navigate(j, vehicle);
  }

  async function saveCorrection() {
    if (!journey || !ev) return;
    if (!reason.trim()) { Alert.alert('Say why', 'A short reason keeps the record trustworthy.'); return; }
    const next = fromForm(ev);
    const changes: Omit<EvidenceEdit, 'id' | 'at'>[] = [];
    for (const k of KEYS) {
      if (next[k].value !== ev[k].value) changes.push({ journeyId: journey.id, field: LABELS[k], oldValue: show(ev[k], k) || 'blank', newValue: show(next[k], k) || 'blank', reason: reason.trim() });
    }
    const simple: [string, string, string][] = [
      ['Collection stops', String(ev.collectionStops), String(next.collectionStops)],
      ['Products collected', String(ev.productsCollected), String(next.productsCollected)],
      ['Products delivered', String(ev.productsDelivered), String(next.productsDelivered)],
      ['Loading minutes', String(ev.loadingMinutes ?? 'blank'), String(next.loadingMinutes ?? 'blank')],
      ['Notes', ev.notes || 'blank', next.notes || 'blank'],
    ];
    for (const [f, a, b] of simple) if (a !== b) changes.push({ journeyId: journey.id, field: f, oldValue: a, newValue: b, reason: reason.trim() });
    if (changes.length > 0) await repo.correctEvidence(next, changes);
    setReason('');
    setCorrecting(false);
    await load();
  }

  function remove() {
    Alert.alert('Delete this journey?', 'Its evidence and history are deleted from this phone.', [
      { text: 'Keep it', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => { await repo.deleteJourney(journey!.id); router.back(); } },
    ]);
  }

  const details = (
    <>
      {field('energyUsed')}
      {field('energyCostPence')}
      <MeasuredToggle measured={measured} onChange={setMeasured} />
      <Pair>
        <Half><Field label="Stops" value={counts.stops} onChangeText={v => setCounts({ ...counts, stops: v })} keyboardType="number-pad" /></Half>
        <Half><Field label="Loading (min)" value={counts.loading} onChangeText={v => setCounts({ ...counts, loading: v })} keyboardType="number-pad" /></Half>
      </Pair>
      <Pair>
        <Half><Field label="Collected" value={counts.collected} onChangeText={v => setCounts({ ...counts, collected: v })} keyboardType="number-pad" /></Half>
        <Half><Field label="Delivered" value={counts.delivered} onChangeText={v => setCounts({ ...counts, delivered: v })} keyboardType="number-pad" /></Half>
      </Pair>
      <Field label="Notes" value={notes} onChangeText={setNotes} />
    </>
  );

  const unit = vehicle?.powertrain === 'electric' ? 'kWh' : 'litres';
  const status = journey.status;

  // ---- Under way: navigate, or finish with two numbers ----
  if (status === 'active') {
    return (
      <Screen>
        <Title>{journey.destination}</Title>
        <Body quiet>Under way · {CAPACITY_LABEL[journey.capacity]}</Body>
        <Button label="Navigate" onPress={() => void navigate(journey, vehicle)} />
        {!ownSatNavReady() && <Button label="Open in Waze" kind="secondary" onPress={() => void openInWaze(journey.destination)} />}
        <Heading>{journey.destination === "Today's shift" ? 'End of shift readings' : 'Finish'}</Heading>
        <Pair>
          <Half>{field('endOdometer')}</Half>
          <Half>{field('endEnergyPct')}</Half>
        </Pair>
        <BigButton label={journey.destination === "Today's shift" ? 'End shift' : 'Finish journey'} onPress={() => void finish()} />
        <More label="More details">{details}</More>
        <Button label="Delete journey" kind="danger" onPress={remove} />
      </Screen>
    );
  }

  // ---- Planned for later ----
  if (status === 'planned') {
    return (
      <Screen>
        <Title>{journey.destination}</Title>
        <Body quiet>Planned · {CAPACITY_LABEL[journey.capacity]}</Body>
        <BigButton label="Start now" onPress={() => void start()} />
        <Button label="Open in Google Maps" kind="secondary" onPress={() => void openInGoogleMaps(journey.destination)} />
        <Button label="Delete journey" kind="danger" onPress={remove} />
      </Screen>
    );
  }

  // ---- Completed ----
  const miles = actualMiles(ev), extra = additionalMiles(ev, journey.plannedMiles), used = energyUsed(ev, vehicle);
  const cost = energyCostPence(ev, vehicle), eff = efficiency(ev, vehicle), perMile = costPerMilePence(ev, vehicle);
  return (
    <Screen>
      <Title>{journey.destination}</Title>
      <Body quiet>Completed {journey.endedAt ? new Date(journey.endedAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : ''}</Body>
      <Panel>
        <Row>
          <Figure label="Miles" value={miles.value === null ? '–' : String(miles.value)} estimated={miles.value !== null && !miles.measured} />
          <Figure label={`Energy (${unit})`} value={used.value === null ? '–' : String(used.value)} estimated={used.value !== null && !used.measured} />
        </Row>
        <Row>
          <Figure label="Cost" value={money(cost.value)} estimated={cost.value !== null && !cost.measured} />
          <Figure label="Cost per mile" value={perMile.value === null ? '–' : `${perMile.value}p`} estimated={perMile.value !== null && !perMile.measured} />
        </Row>
        <Row>
          <Figure label={`Miles per ${unit === 'kWh' ? 'kWh' : 'litre'}`} value={eff.value === null ? '–' : String(eff.value)} estimated={eff.value !== null && !eff.measured} />
          <Figure label="Extra miles" value={extra.value === null ? '–' : String(extra.value)} estimated={extra.value !== null} />
        </Row>
        <Body quiet>Stops {ev.collectionStops} · collected {ev.productsCollected} · delivered {ev.productsDelivered}</Body>
        {ev.notes ? <Body>{ev.notes}</Body> : null}
      </Panel>

      {correcting ? (
        <Panel>
          <Heading>Correct a figure</Heading>
          <Pair><Half>{field('startOdometer')}</Half><Half>{field('endOdometer')}</Half></Pair>
          <Pair><Half>{field('startEnergyPct')}</Half><Half>{field('endEnergyPct')}</Half></Pair>
          {details}
          <Field label="Reason for the correction" value={reason} onChangeText={setReason} placeholder="e.g. misread the odometer" />
          <Button label="Save correction" onPress={() => void saveCorrection()} />
          <Button label="Cancel" kind="secondary" onPress={() => { setCorrecting(false); void load(); }} />
        </Panel>
      ) : (
        <Button label="Correct a figure" kind="secondary" onPress={() => setCorrecting(true)} />
      )}

      {edits.length > 0 && (
        <More label="Correction history">
          {edits.map(e => (
            <Body key={e.id} quiet>{new Date(e.at).toLocaleString('en-GB')}: {e.field} {e.oldValue} → {e.newValue} ({e.reason})</Body>
          ))}
        </More>
      )}
      <Button label="Delete journey" kind="danger" onPress={remove} />
    </Screen>
  );
}
