import { useState } from 'react';
import { Alert } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import type { StopKind } from '@/domain/types';
import { addStop } from '@/data/run';
import { searchPlaces, type Place } from '@/lib/places';
import { BigButton, Body, Button, Choice, Field, Screen, Stepper } from '@/ui/components';

const KINDS: { value: StopKind; label: string }[] = [
  { value: 'drop', label: 'Drop' },
  { value: 'collection', label: 'Collection' },
];

export default function AddStop() {
  const router = useRouter();
  const params = useLocalSearchParams<{ kind?: string }>();
  const [kind, setKind] = useState<StopKind>(params.kind === 'collection' ? 'collection' : 'drop');
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<Place[]>([]);
  const [chosen, setChosen] = useState<Place | null>(null);
  const [searching, setSearching] = useState(false);
  const [parcels, setParcels] = useState(1);
  const [note, setNote] = useState('');

  async function find() {
    if (!query.trim()) return;
    setSearching(true);
    try {
      const r = await searchPlaces(query);
      setFound(r);
      if (r.length === 0) Alert.alert('Nothing found', 'Try the house number and postcode, like 12 WA6 6UN. You can still save it as typed.');
    } catch {
      Alert.alert('No signal for search', 'You can still save it as typed.');
    } finally {
      setSearching(false);
    }
  }

  async function save(addAnother: boolean) {
    const name = chosen?.name || query.trim();
    if (!name) return;
    await addStop({
      kind,
      name,
      address: chosen?.address ?? '',
      lat: chosen?.lat ?? null,
      lon: chosen?.lon ?? null,
      door: chosen?.door ?? null,
      parcels,
      note: note.trim(),
    });
    if (addAnother) {
      setQuery(''); setFound([]); setChosen(null); setParcels(1); setNote('');
    } else {
      router.back();
    }
  }

  return (
    <Screen>
      <Choice label="Type" options={KINDS} value={kind} onChange={setKind} />
      <Field label="Address or postcode" value={chosen ? chosen.name : query} onChangeText={v => { setQuery(v); setChosen(null); }} placeholder="e.g. 14 Elm Rise, WA6" />
      {!chosen && query.trim() !== '' && <Button label={searching ? 'Searching…' : 'Find it'} kind="secondary" disabled={searching} onPress={() => void find()} />}
      {!chosen && found.map(p => (
        <Button key={`${p.lat},${p.lon}`} kind="secondary" label={p.address ? `${p.name} · ${p.address}` : p.name} onPress={() => { setChosen(p); setFound([]); }} />
      ))}
      {chosen?.door ? <Body quiet>Door: {chosen.door}</Body> : null}
      <Stepper label="Parcels" value={parcels} onChange={setParcels} min={1} />
      <Field label="Note (optional)" value={note} onChangeText={setNote} placeholder="e.g. leave with neighbour at 16" />
      <BigButton label="Add to run" disabled={!query.trim() && !chosen} onPress={() => void save(false)} />
      <Button label="Add and add another" kind="secondary" disabled={!query.trim() && !chosen} onPress={() => void save(true)} />
    </Screen>
  );
}
