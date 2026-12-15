import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import type { StopKind, Vehicle } from '@/domain/types';
import { addStop, todaysStops } from '@/data/run';
import { repo } from '@/data/store';
import { here } from '@/lib/here';
import { searchPlaces, type Near, type Place } from '@/lib/places';
import { allowance, FREE_STOPS } from '@/domain/plan';
import { nearKindFromWords } from '@/lib/recycling';
import { navigateTo } from '@/lib/satnav';
import { addressFromLines } from '@/lib/scan';
import { readText } from '../../modules/packless-nav';
import { BigButton, Body, Button, Choice, Field, Screen, Stepper } from '@/ui/components';
import { fixed, space, useTheme } from '@/ui/theme';

const KINDS: { value: StopKind; label: string }[] = [
  { value: 'drop', label: 'Drop' },
  { value: 'collection', label: 'Collection' },
];

/**
 * One search for both jobs: "Where to?" (drive there now, like any sat nav) and "Add a stop"
 * (add it to today's run). Type, or scan a label, paperwork or road sign with the camera.
 */
export default function AddStop() {
  const t = useTheme();
  const router = useRouter();
  const navigation = useNavigation();
  const params = useLocalSearchParams<{ kind?: string; go?: string }>();
  const goMode = params.go === '1';
  const [kind, setKind] = useState<StopKind>(params.kind === 'collection' ? 'collection' : 'drop');
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<Place[]>([]);
  const [chosen, setChosen] = useState<Place | null>(null);
  const [searching, setSearching] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [lines, setLines] = useState<string[]>([]);
  const [parcels, setParcels] = useState(1);
  const [note, setNote] = useState('');
  const [locker, setLocker] = useState('');
  const [near, setNear] = useState<Near | null>(null);
  const [locOff, setLocOff] = useState(false);
  const [vehicle, setVehicle] = useState<Vehicle | null>(null);

  useEffect(() => {
    navigation.setOptions({ title: goMode ? 'Where to?' : 'Add a stop' });
    void here().then(setNear);
    (async () => {
      const [vs, id] = await Promise.all([repo.listVehicles(), repo.activeVehicleId()]);
      setVehicle(vs.find(v => v.id === id) ?? vs[0] ?? null);
    })().catch(() => undefined);
  }, [goMode, navigation]);

  async function find(text = query) {
    if (!text.trim()) return;
    const nearKind = goMode ? nearKindFromWords(text) : null;
    if (nearKind) { router.push(`/recycling?what=${nearKind}`); return; }
    setSearching(true);
    setChosen(null);
    try {
      const at = near ?? (await here());
      if (at && !near) setNear(at);
      setLocOff(!at);
      const r = await searchPlaces(text, at);
      setFound(r);
      if (r.length === 0) Alert.alert('Nothing found', 'Try the postcode, or the house number and postcode, like 12 WA6 6UN.' + (goMode ? '' : ' You can still save it as typed.'));
    } catch {
      Alert.alert('No signal for search', goMode ? 'Try again in a moment.' : 'You can still save it as typed.');
    } finally {
      setSearching(false);
    }
  }

  async function scan() {
    try {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) { Alert.alert('Camera needed', 'Allow the camera to scan a label, paperwork or sign.'); return; }
      const shot = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8, allowsEditing: false });
      const uri = shot.canceled ? null : shot.assets[0]?.uri;
      if (!uri) return;
      setScanning(true);
      const read = addressFromLines(await readText(uri));
      setLines(read.lines.slice(0, 12));
      if (!read.guess) { Alert.alert("Couldn't read an address", 'Try again closer, with the label flat and in good light.'); return; }
      setQuery(read.guess);
      await find(read.guess);
    } finally {
      setScanning(false);
    }
  }

  async function save(addAnother: boolean) {
    const name = chosen?.name || query.trim();
    if (!name) return;
    if (!allowance((await todaysStops()).length, 'free').canAdd) {
      Alert.alert(`That's your ${FREE_STOPS} free stops for today`, 'Go Pro for unlimited stops. Everything else stays free.');
      return;
    }
    await addStop({
      kind,
      name,
      address: chosen?.address ?? '',
      lat: chosen?.lat ?? null,
      lon: chosen?.lon ?? null,
      door: chosen?.door ?? null,
      doorLat: chosen?.doorLat ?? null,
      doorLon: chosen?.doorLon ?? null,
      locker: /^\d{1,3}$/.test(locker.trim()) ? Number(locker.trim()) : null,
      parcels,
      note: note.trim(),
    });
    if (addAnother) {
      setQuery(''); setFound([]); setChosen(null); setParcels(1); setNote(''); setLines([]); setLocker('');
    } else {
      router.back();
    }
  }

  function pick(p: Place) {
    if (goMode) {
      void navigateTo({ name: p.name, address: p.address, lat: p.lat, lon: p.lon, door: p.door, doorLat: p.doorLat, doorLon: p.doorLon }, vehicle);
      return;
    }
    setChosen(p);
    setFound([]);
    setQuery(p.name);
  }

  return (
    <Screen>
      {!goMode && <Choice label="Type" options={KINDS} value={kind} onChange={setKind} />}

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.s, minHeight: 60, paddingHorizontal: space.m, borderRadius: 18, borderWidth: 2, borderColor: t.line, backgroundColor: t.surface }}>
          <Ionicons name="search" size={22} color={t.quiet} />
          <TextInput
            value={query}
            onChangeText={v => { setQuery(v); setChosen(null); }}
            onSubmitEditing={() => void find()}
            returnKeyType="search"
            placeholder={goMode ? 'Place, address or postcode' : 'Address, postcode or place'}
            placeholderTextColor={t.quiet}
            accessibilityLabel="Search"
            autoFocus={goMode}
            style={{ flex: 1, color: t.text, fontSize: 18, paddingVertical: 12 }}
          />
          {query !== '' && (
            <Pressable accessibilityLabel="Clear" onPress={() => { setQuery(''); setFound([]); setChosen(null); }} hitSlop={12}>
              <Ionicons name="close-circle" size={22} color={t.quiet} />
            </Pressable>
          )}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Scan a label, paperwork or road sign"
          onPress={() => void scan()}
          style={({ pressed }) => ({ width: 60, height: 60, borderRadius: 18, backgroundColor: fixed.heroBg, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.85 : 1 })}
        >
          {scanning ? <ActivityIndicator color={fixed.heroAccent} /> : <Ionicons name="scan" size={28} color={fixed.heroAccent} />}
        </Pressable>
      </View>

      {!chosen && query.trim() !== '' && found.length === 0 && (
        <Button label={searching ? 'Searching…' : 'Find it'} kind="secondary" disabled={searching} onPress={() => void find()} />
      )}
      {searching && found.length === 0 && <ActivityIndicator color={t.text} />}

      {lines.length > 0 && !chosen && (
        <View style={{ gap: space.xs }}>
          <Text style={{ color: t.quiet, fontSize: 13, fontWeight: '700' }}>Read from the photo. Tap a line to search it instead</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {lines.map((l, i) => (
              <Pressable key={`${i}-${l}`} onPress={() => { setQuery(l); void find(l); }} style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10, backgroundColor: t.dark ? '#3A423F' : '#EEF0EA' }}>
                <Text style={{ color: t.text, fontSize: 14 }}>{l}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      )}

      {!chosen && found.map(p => (
        <Pressable
          key={`${p.lat},${p.lon},${p.name}`}
          accessibilityRole="button"
          accessibilityLabel={`${goMode ? 'Drive to' : 'Choose'} ${p.name}${p.address ? `, ${p.address}` : ''}`}
          onPress={() => pick(p)}
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.m, padding: space.m, borderRadius: 18, backgroundColor: t.surface, borderWidth: 1, borderColor: t.line, opacity: pressed ? 0.85 : 1 })}
        >
          <Ionicons name="location" size={24} color={t.quiet} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={{ color: t.text, fontSize: 17, fontWeight: '800' }}>{p.name}</Text>
            {p.address ? <Text numberOfLines={2} style={{ color: t.quiet, fontSize: 14 }}>{p.address}</Text> : null}
            {p.door ? <Text style={{ color: t.quiet, fontSize: 13 }}>Door: {p.door}</Text> : null}
          </View>
          {p.miles !== undefined && <Text style={{ color: t.text, fontSize: 15, fontWeight: '800' }}>{p.miles} mi</Text>}
          {goMode && (
            <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: fixed.heroBg, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="navigate" size={20} color={fixed.heroAccent} />
            </View>
          )}
        </Pressable>
      ))}

      {!chosen && found.length > 0 && locOff && (
        <Text style={{ color: t.warn, fontSize: 15, fontWeight: '600' }}>Location is off, so these could be anywhere in the UK. Turn location on, or add the town or postcode.</Text>
      )}

      {!chosen && !goMode && !searching && found.length > 0 && (
        <Pressable
          accessibilityRole="button"
          onPress={async () => {
            const at = await here();
            if (!at) { Alert.alert("Can't find where you are", 'Turn location on, or type the postcode.'); return; }
            pick({ name: query.trim() || 'Where I am now', address: 'Saved where you were standing', lat: at.lat, lon: at.lon, door: null });
          }}
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.m, padding: space.m, borderRadius: 18, borderWidth: 2, borderStyle: 'dashed', borderColor: t.line, opacity: pressed ? 0.8 : 1 })}
        >
          <Ionicons name="locate" size={24} color={t.text} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ color: t.text, fontSize: 17, fontWeight: '800' }}>Not in the list? Use where I am now</Text>
            <Text style={{ color: t.quiet, fontSize: 14 }}>Handy at retail parks and new shops</Text>
          </View>
        </Pressable>
      )}

      {!goMode && (
        <>
          {chosen && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
              <Ionicons name="checkmark-circle" size={22} color={fixed.drop} />
              <Body>{chosen.name}{chosen.address ? ` · ${chosen.address}` : ''}</Body>
            </View>
          )}
          {chosen?.door ? <Body quiet>Door: {chosen.door}</Body> : null}
          <Stepper label="Parcels" value={parcels} onChange={setParcels} min={1} />
          <Field label="Locker number (optional)" value={locker} onChangeText={v => setLocker(v.replace(/\D/g, '').slice(0, 3))} keyboardType="number-pad" placeholder="e.g. 7" />
          <Field label="Note (optional)" value={note} onChangeText={setNote} placeholder="e.g. leave with neighbour at 16" />
          <BigButton label="Add to run" disabled={!query.trim() && !chosen} onPress={() => void save(false)} />
          <Button label="Add and add another" kind="secondary" disabled={!query.trim() && !chosen} onPress={() => void save(true)} />
        </>
      )}
    </Screen>
  );
}
