// The waste transfer note for one collection: fill in, both sign, then share it with the shop.
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Share, Text, TextInput, View, type TextInputProps } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { CONTAINER_LABEL, HIERARCHY_LINE, missingFromNote, noteText, type Carrier, type CollectEntry, type Container, type Signature } from '@/domain/collect';
import { finishNote, getCollection } from '@/data/collect';
import { repo } from '@/data/store';
import { BigButton, Body, Screen, Title } from '@/ui/components';
import { SignaturePad } from '@/ui/SignaturePad';
import { fixed, space, useTheme } from '@/ui/theme';

const CARRIER_KEY = 'collect.carrier';
/** What we remember about a shop, so the next note is quicker. */
interface Shop { address: string; sic: string; signer: string }
const shopKey = (business: string) => `collect.shop.${business.trim().toLowerCase()}`;

function parse<T>(s: string | null): Partial<T> {
  try { return s ? (JSON.parse(s) as Partial<T>) : {}; } catch { return {}; }
}

function Field({ label, ...p }: { label: string } & TextInputProps) {
  const t = useTheme();
  return (
    <View style={{ gap: 4 }}>
      <Text style={{ color: t.text, fontSize: 16, fontWeight: '700' }}>{label}</Text>
      <TextInput accessibilityLabel={label} placeholderTextColor={t.quiet} {...p} style={{ minHeight: 56, borderRadius: 14, borderWidth: 2, borderColor: t.line, backgroundColor: t.surface, color: t.text, fontSize: 18, paddingHorizontal: space.m, paddingVertical: space.s }} />
    </View>
  );
}

export default function Note() {
  const t = useTheme();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [entry, setEntry] = useState<CollectEntry | null | undefined>(undefined);
  const [carrier, setCarrier] = useState<Carrier>({ name: '', address: '', registration: '' });
  const [shopAddress, setShopAddress] = useState('');
  const [sic, setSic] = useState('');
  const [bags, setBags] = useState('');
  const [container, setContainer] = useState<Container>('bags');
  const [shopSigner, setShopSigner] = useState('');
  const [shopSignature, setShopSignature] = useState<Signature>([]);
  const [carrierSigner, setCarrierSigner] = useState('');
  const [carrierSignature, setCarrierSignature] = useState<Signature>([]);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    (async () => {
      const e = await getCollection(id);
      if (e) {
        const c = parse<Carrier & { signer: string }>(await repo.getSetting(CARRIER_KEY));
        const s = parse<Shop>(await repo.getSetting(shopKey(e.business)));
        setCarrier({ name: c.name ?? '', address: c.address ?? '', registration: c.registration ?? '' });
        setCarrierSigner(c.signer ?? '');
        setShopAddress(s.address ?? e.address ?? '');
        setSic(s.sic ?? '');
        setShopSigner(s.signer ?? '');
        if (e.amount === 'small') setBags('1');
      }
      setEntry(e);
    })().catch(() => setEntry(null));
  }, [id]);

  if (entry === undefined) return <Screen><ActivityIndicator color={t.text} /></Screen>;
  if (entry === null) return <Screen><Body>That collection isn't on this phone any more.</Body></Screen>;

  if (entry.transfer) {
    const text = noteText(entry);
    return (
      <Screen>
        <Title>Signed</Title>
        <Text selectable style={{ color: t.text, fontSize: 16, lineHeight: 24 }}>{text}</Text>
        <Body quiet>{entry.transfer.shopSigner}, for {entry.business}</Body>
        <SignaturePad label="Shop's signature" value={entry.transfer.shopSignature} />
        <Body quiet>{entry.transfer.carrierSigner}, for {entry.transfer.carrier.name}</Body>
        <SignaturePad label="Carrier's signature" value={entry.transfer.carrierSignature} />
        <BigButton label="Send the note to the shop" onPress={() => void Share.share({ title: `Waste transfer note ${entry.note}`, message: text })} />
        <Body quiet>The drawn signatures stay on this phone. Take a screenshot of this page too, as a backup.</Body>
      </Screen>
    );
  }

  const count = Number.parseInt(bags, 10);
  const transfer = { carrier, shopAddress: shopAddress.trim(), sic: sic.trim(), container, shopSigner: shopSigner.trim(), shopSignature, carrierSigner: carrierSigner.trim(), carrierSignature };
  const missing = missingFromNote({ bags: count, transfer });

  async function finish() {
    if (missing.length > 0 || !entry) return;
    setFailed(false);
    try {
      const done = await finishNote(entry.id, count, { ...transfer, signedAt: new Date().toISOString() });
      await repo.setSetting(CARRIER_KEY, JSON.stringify({ ...carrier, signer: transfer.carrierSigner }));
      await repo.setSetting(shopKey(entry.business), JSON.stringify({ address: transfer.shopAddress, sic: transfer.sic, signer: transfer.shopSigner } satisfies Shop));
      setEntry(done);
    } catch {
      setFailed(true);
    }
  }

  return (
    <Screen>
      <Title>{entry.business}</Title>
      <Body quiet>Transfer note {entry.note}. Fill this in with the shop, then you both sign.</Body>

      <Field label="Shop's address" value={shopAddress} onChangeText={setShopAddress} multiline />
      <Field label="Shop's SIC code (5 digits)" value={sic} onChangeText={setSic} keyboardType="number-pad" maxLength={5} placeholder="On their Companies House page" />
      <Field label="How many bags or bundles?" value={bags} onChangeText={setBags} keyboardType="number-pad" maxLength={3} />

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
        {(Object.keys(CONTAINER_LABEL) as Container[]).map(c => {
          const on = c === container;
          return (
            <Pressable key={c} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => setContainer(c)} style={{ flexGrow: 1, minHeight: 52, paddingHorizontal: space.m, borderRadius: 16, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: on ? fixed.drop : t.line, backgroundColor: on ? fixed.heroBg : t.surface }}>
              <Text style={{ color: on ? fixed.heroText : t.text, fontSize: 16, fontWeight: '800' }}>{CONTAINER_LABEL[c]}</Text>
            </Pressable>
          );
        })}
      </View>

      <Title>The shop signs</Title>
      <Body>{HIERARCHY_LINE}</Body>
      <Body quiet>In plain words: they've tried to use less, reuse and recycle before throwing away.</Body>
      <Field label="Their name" value={shopSigner} onChangeText={setShopSigner} autoCapitalize="words" />
      <SignaturePad label="Shop's signature" value={shopSignature} onChange={setShopSignature} />

      <Title>You sign</Title>
      <Field label="Your name" value={carrierSigner} onChangeText={setCarrierSigner} autoCapitalize="words" />
      <Field label="Your company" value={carrier.name} onChangeText={v => setCarrier(c => ({ ...c, name: v }))} />
      <Field label="Your address" value={carrier.address} onChangeText={v => setCarrier(c => ({ ...c, address: v }))} multiline />
      <Field label="Your carrier number" value={carrier.registration} onChangeText={v => setCarrier(c => ({ ...c, registration: v }))} autoCapitalize="characters" placeholder="CBDU…" />
      <SignaturePad label="Your signature" value={carrierSignature} onChange={setCarrierSignature} />

      {missing.length > 0 && <Body>{`Still needed: ${missing.join(', ')}.`}</Body>}
      {failed && <Body>That didn't save. Try again.</Body>}
      <BigButton label="Finish the note" disabled={missing.length > 0} onPress={() => void finish()} />
      <Pressable accessibilityRole="button" onPress={() => router.back()} style={{ minHeight: 48, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: t.text, fontSize: 17, fontWeight: '800' }}>Finish later</Text>
      </Pressable>
    </Screen>
  );
}
