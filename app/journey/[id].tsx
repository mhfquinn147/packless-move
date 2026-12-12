import { useCallback, useState } from 'react';
import { Alert } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import {
  actualMiles, additionalMiles, CAPACITY_LABEL, costPerMilePence, efficiency, energyCostPence, energyUsed, money, parseNumber,
} from '@/domain/calc';
import type { EvidenceEdit, Journey, JourneyEvidence, Reading, Vehicle } from '@/domain/types';
import { repo } from '@/data/store';
import { openInGoogleMaps, openInWaze } from '@/lib/navigation';
import { Body, Button, Field, Figure, Heading, MeasuredToggle, Panel, Row, Screen, Title } from '@/ui/components';

type ReadingKey = 'startOdometer' | 'endOdometer' | 'startEnergyPct' | 'endEnergyPct' | 'energyUsed' | 'energyCostPence';

const LABELS: Record<ReadingKey, string> = {
  startOdometer: 'Start odometer (miles)',
  endOdometer: 'End odometer (miles)',
  startEnergyPct: 'Start battery or fuel %',
  endEnergyPct: 'End battery or fuel %',
  energyUsed: 'Energy used (kWh or litres, optional)',
  energyCostPence: 'Charging or fuel cost (£, optional)',
};

const show = (r: Reading, key: ReadingKey) => (r.value === null ? '' : key === 'energyCostPence' ? (r.value / 100).toFixed(2) : String(r.value));
const read = (text: string, key: ReadingKey) => {
  const n = parseNumber(text);
  return n === null ? null : key === 'energyCostPence' ? Math.round(n * 100) : n;
};

export default function JourneyDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [journey, setJourney] = useState<Journey | null>(null);
  const [vehicle, setVehicle] = useState<Vehicle | null>(null);
  const [ev, setEv] = useState<JourneyEvidence | null>(null);
  const [edits, setEdits] = useState<EvidenceEdit[]>([]);
  const [text, setText] = useState<Record<ReadingKey, string>>({ startOdometer: '', endOdometer: '', startEnergyPct: '', endEnergyPct: '', energyUsed: '', energyCostPence: '' });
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
      const keys = Object.keys(LABELS) as ReadingKey[];
      setText(Object.fromEntries(keys.map(k => [k, show(e[k], k)])) as Record<ReadingKey, string>);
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

  function fromForm(base: JourneyEvidence): JourneyEvidence {
    const next: JourneyEvidence = { ...base };
    for (const k of Object.keys(LABELS) as ReadingKey[]) {
      const value = read(text[k], k);
      const changed = value !== base[k].value;
      next[k] = { value, measured: changed ? measured : base[k].measured };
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
    if (next.endOdometer.value === null) {
      Alert.alert('Add the end odometer', 'It is needed to work out the miles driven.');
      return;
    }
    await repo.saveEvidence(next);
    await repo.saveJourney({ ...journey, status: 'completed', endedAt: new Date().toISOString() });
    await load();
  }

  async function start() {
    if (!journey) return;
    const active = (await repo.listJourneys()).find(j => j.status === 'active');
    if (active) { Alert.alert('A journey is already under way', 'Finish it first.'); return; }
    await repo.saveJourney({ ...journey, status: 'active', startedAt: new Date().toISOString() });
    await load();
  }

  async function saveCorrection() {
    if (!journey || !ev) return;
    if (!reason.trim()) { Alert.alert('Say why', 'A short reason keeps the record trustworthy.'); return; }
    const next = fromForm(ev);
    const changes: Omit<EvidenceEdit, 'id' | 'at'>[] = [];
    for (const k of Object.keys(LABELS) as ReadingKey[]) {
      if (next[k].value !== ev[k].value) changes.push({ journeyId: journey.id, field: LABELS[k], oldValue: show(ev[k], k) || 'blank', newValue: show(next[k], k) || 'blank', reason: reason.trim() });
    }
    const simple: [string, string, string][] = [
      ['Collection stops', String(ev.collectionStops), String(next.collectionStops)],
      ['Products collected', String(ev.productsCollected), String(next.productsCollected)],
      ['Products delivered', String(ev.productsDelivered), String(next.productsDelivered)],
      ['Loading minutes', String(ev.loadingMinutes ?? 'blank'), String(next.loadingMinutes ?? 'blank')],
      ['Notes', ev.notes || 'blank', next.notes || 'blank'],
    ];
    for (const [field, a, b] of simple) if (a !== b) changes.push({ journeyId: journey.id, field, oldValue: a, newValue: b, reason: reason.trim() });
    if (changes.length === 0) { setCorrecting(false); return; }
    await repo.correctEvidence(next, changes);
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

  const miles = actualMiles(ev), extra = additionalMiles(ev, journey.plannedMiles), used = energyUsed(ev, vehicle);
  const cost = energyCostPence(ev, vehicle), eff = efficiency(ev, vehicle), perMile = costPerMilePence(ev, vehicle);
  const unit = vehicle?.powertrain === 'electric' ? 'kWh' : 'litres';
  const done = journey.status === 'completed';
  const editing = !done || correcting;

  const form = (
    <>
      {(['startOdometer', 'endOdometer', 'startEnergyPct', 'endEnergyPct', 'energyUsed', 'energyCostPence'] as ReadingKey[]).map(k => (
        <Field key={k} label={LABELS[k]} value={text[k]} onChangeText={v => setText({ ...text, [k]: v })} keyboardType="decimal-pad" />
      ))}
      <MeasuredToggle measured={measured} onChange={setMeasured} />
      <Field label="Collection stops" value={counts.stops} onChangeText={v => setCounts({ ...counts, stops: v })} keyboardType="number-pad" />
      <Field label="Products collected" value={counts.collected} onChangeText={v => setCounts({ ...counts, collected: v })} keyboardType="number-pad" />
      <Field label="Products delivered" value={counts.delivered} onChangeText={v => setCounts({ ...counts, delivered: v })} keyboardType="number-pad" />
      <Field label="Loading and unloading (minutes)" value={counts.loading} onChangeText={v => setCounts({ ...counts, loading: v })} keyboardType="number-pad" />
      <Field label="Notes" value={notes} onChangeText={setNotes} />
    </>
  );

  return (
    <Screen>
      <Title>{journey.origin} → {journey.destination}</Title>
      <Body quiet>{done ? 'Completed' : journey.status === 'active' ? 'Under way' : 'Planned'} · Space: {CAPACITY_LABEL[journey.capacity]}</Body>

      {!done && (
        <Panel>
          <Heading>Drive with your own sat nav</Heading>
          <Button label="Open in Google Maps" kind="secondary" onPress={() => void openInGoogleMaps(journey.destination)} />
          <Button label="Open in Waze" kind="secondary" onPress={() => void openInWaze(journey.destination)} />
        </Panel>
      )}
      {journey.status === 'planned' && <Button label="Start this journey now" onPress={() => void start()} />}

      {done && (
        <Panel>
          <Heading>Journey evidence</Heading>
          <Row>
            <Figure label="Miles driven" value={miles.value === null ? '–' : String(miles.value)} estimated={miles.value !== null && !miles.measured} />
            <Figure label="Extra miles" value={extra.value === null ? '–' : String(extra.value)} estimated={extra.value !== null} />
          </Row>
          <Row>
            <Figure label={`Energy used (${unit})`} value={used.value === null ? '–' : String(used.value)} estimated={used.value !== null && !used.measured} />
            <Figure label="Energy cost" value={money(cost.value)} estimated={cost.value !== null && !cost.measured} />
          </Row>
          <Row>
            <Figure label={`Miles per ${unit === 'kWh' ? 'kWh' : 'litre'}`} value={eff.value === null ? '–' : String(eff.value)} estimated={eff.value !== null && !eff.measured} />
            <Figure label="Cost per mile" value={perMile.value === null ? '–' : `${perMile.value}p`} estimated={perMile.value !== null && !perMile.measured} />
          </Row>
          <Row>
            <Figure label="Stops" value={String(ev.collectionStops)} />
            <Figure label="Collected / delivered" value={`${ev.productsCollected} / ${ev.productsDelivered}`} />
          </Row>
          {ev.notes ? <Body>{ev.notes}</Body> : null}
          {extra.value === null && <Body quiet>Add planned miles to the journey to see extra miles.</Body>}
        </Panel>
      )}

      {editing && (
        <Panel>
          <Heading>{done ? 'Correct a figure' : 'Readings'}</Heading>
          {form}
          {done ? (
            <>
              <Field label="Reason for the correction" value={reason} onChangeText={setReason} placeholder="e.g. misread the odometer" />
              <Button label="Save correction" onPress={() => void saveCorrection()} />
              <Button label="Cancel" kind="secondary" onPress={() => { setCorrecting(false); void load(); }} />
            </>
          ) : (
            journey.status === 'active' && <Button label="Finish journey" onPress={() => void finish()} />
          )}
        </Panel>
      )}
      {done && !correcting && <Button label="Correct a figure" kind="secondary" onPress={() => setCorrecting(true)} />}

      {edits.length > 0 && (
        <Panel>
          <Heading>Correction history</Heading>
          {edits.map(e => (
            <Body key={e.id} quiet>{new Date(e.at).toLocaleString('en-GB')}: {e.field} {e.oldValue} → {e.newValue} ({e.reason})</Body>
          ))}
        </Panel>
      )}

      <Button label="Delete journey" kind="danger" onPress={remove} />
    </Screen>
  );
}
