// Log a collection in three taps: what, how much, reused or recycled. Then Save.
import { useEffect, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { AMOUNT_LABEL, MATERIAL_LABEL, type Amount, type Material, type Outcome } from '@/domain/collect';
import { logCollection } from '@/data/collect';
import { repo } from '@/data/store';
import { BigButton, Screen } from '@/ui/components';
import { fixed, space, useTheme } from '@/ui/theme';

type IconName = keyof typeof Ionicons.glyphMap;

const MATERIALS: { m: Material; icon: IconName }[] = [
  { m: 'cardboard', icon: 'cube' },
  { m: 'film', icon: 'layers' },
  { m: 'paper', icon: 'document' },
  { m: 'crates', icon: 'file-tray-stacked' },
];

function Tile({ on, icon, label, onPress }: { on: boolean; icon?: IconName; label: string; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      onPress={onPress}
      style={{ flexBasis: '47%', flexGrow: 1, minHeight: 76, borderRadius: 18, padding: space.s, alignItems: 'center', justifyContent: 'center', gap: 4, backgroundColor: on ? fixed.heroBg : t.surface, borderWidth: 2, borderColor: on ? fixed.drop : t.line }}
    >
      {icon ? <Ionicons name={icon} size={26} color={on ? fixed.drop : t.text} /> : null}
      <Text style={{ color: on ? fixed.heroText : t.text, fontSize: 16, fontWeight: '800', textAlign: 'center' }}>{label}</Text>
    </Pressable>
  );
}

function Label({ children }: { children: string }) {
  const t = useTheme();
  return <Text style={{ color: t.quiet, fontSize: 14, fontWeight: '800', letterSpacing: 0.5 }}>{children.toUpperCase()}</Text>;
}

export default function NewCollection() {
  const t = useTheme();
  const router = useRouter();
  const p = useLocalSearchParams<{ business?: string; address?: string }>();
  const [business, setBusiness] = useState(p.business ?? '');
  const [materials, setMaterials] = useState<Material[]>(['cardboard']);
  const [amount, setAmount] = useState<Amount>('small');
  const [outcome, setOutcome] = useState<Outcome>('recycled');
  const [wentTo, setWentTo] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void repo.getSetting(outcome === 'reused' ? 'collect.reusedTo' : 'collect.recycledTo').then(v => setWentTo(v ?? (outcome === 'reused' ? 'Pass-it-on' : '')));
  }, [outcome]);

  const toggle = (m: Material) => setMaterials(cur => (cur.includes(m) ? (cur.length > 1 ? cur.filter(x => x !== m) : cur) : [...cur, m]));
  const ready = business.trim().length > 0 && wentTo.trim().length > 0;

  async function save() {
    if (!ready || saving) return;
    setSaving(true);
    try {
      const saved = await logCollection({ business: business.trim(), address: p.address || undefined, materials, amount, outcome, wentTo: wentTo.trim() });
      await repo.setSetting(outcome === 'reused' ? 'collect.reusedTo' : 'collect.recycledTo', wentTo.trim());
      router.replace(`/collect/note?id=${saved.id}`);
    } finally {
      setSaving(false);
    }
  }

  const input = { minHeight: 56, borderRadius: 14, borderWidth: 2, borderColor: t.line, backgroundColor: t.surface, color: t.text, fontSize: 18, paddingHorizontal: space.m } as const;

  return (
    <Screen>
      <Label>From</Label>
      <TextInput value={business} onChangeText={setBusiness} placeholder="Business name" placeholderTextColor={t.quiet} style={input} accessibilityLabel="Business name" />

      <Label>What</Label>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
        {MATERIALS.map(x => <Tile key={x.m} on={materials.includes(x.m)} icon={x.icon} label={MATERIAL_LABEL[x.m]} onPress={() => toggle(x.m)} />)}
      </View>

      <Label>How much</Label>
      <View style={{ flexDirection: 'row', gap: space.s }}>
        {(Object.keys(AMOUNT_LABEL) as Amount[]).map(a => <Tile key={a} on={amount === a} label={AMOUNT_LABEL[a]} onPress={() => setAmount(a)} />)}
      </View>

      <Label>Then</Label>
      <View style={{ flexDirection: 'row', gap: space.s }}>
        <Tile on={outcome === 'reused'} icon="repeat" label="Reused" onPress={() => setOutcome('reused')} />
        <Tile on={outcome === 'recycled'} icon="leaf" label="Recycled" onPress={() => setOutcome('recycled')} />
      </View>

      <Label>Where it went</Label>
      <TextInput value={wentTo} onChangeText={setWentTo} placeholder={outcome === 'reused' ? 'e.g. Pass-it-on locker' : 'Recycling site name'} placeholderTextColor={t.quiet} style={input} accessibilityLabel="Where it went" />

      <BigButton label={saving ? 'Saving…' : 'Save'} disabled={!ready || saving} onPress={() => void save()} />
      <Text style={{ color: t.quiet, fontSize: 13 }}>Next: fill in and sign the transfer note. Everything is saved on this phone only.</Text>
    </Screen>
  );
}
