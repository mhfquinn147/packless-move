import { useCallback, useState } from 'react';
import { Pressable, Share, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { indexSeries, pounds, REUSE_ITEMS, reuseTotals, type ReuseEntry, type ReuseItem } from '@/domain/reuse';
import { deleteReuse, listReuse, logReuse, prices as loadPrices, setPrice } from '@/data/reuse';
import { crewIndexArea, districtOf, setCrewIndexArea, shareReuse } from '@/lib/crewIndex';
import { Body, Heading, More, Screen } from '@/ui/components';
import { IndexChart } from '@/ui/IndexChart';
import { fixed, space, useTheme } from '@/ui/theme';

const RANGES = [{ days: 7, label: '7D' }, { days: 30, label: '1M' }, { days: 365, label: '1Y' }];

/** The Reuse Index: tap what you reused and watch your line climb. */
export default function ReuseIndex() {
  const t = useTheme();
  const [entries, setEntries] = useState<ReuseEntry[]>([]);
  const [price, setPrices] = useState<Partial<Record<ReuseItem, number>>>({});
  const [range, setRange] = useState(30);
  const [last, setLast] = useState<ReuseEntry | null>(null);
  const [area, setArea] = useState<string | null>(null);
  const [areaText, setAreaText] = useState('');

  const load = useCallback(() => {
    void Promise.all([listReuse(), loadPrices(), crewIndexArea()]).then(([e, p, a]) => { setEntries(e); setPrices(p); setArea(a || null); }).catch(() => undefined);
  }, []);
  useFocusEffect(load);

  const now = new Date();
  const tot = reuseTotals(entries, now);
  const series = indexSeries(entries, range, now);
  const change = (series[series.length - 1] ?? 0) - (series[0] ?? 0);

  async function tap(item: ReuseItem) {
    setLast(await logReuse(item));
    void shareReuse(item);
    load();
  }

  return (
    <Screen>
      <View style={{ backgroundColor: fixed.heroBg, borderRadius: 24, padding: space.l, gap: space.s }}>
        <Text style={{ color: fixed.heroQuiet, fontSize: 15, fontWeight: '700', letterSpacing: 1 }}>REUSE INDEX</Text>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: space.m }}>
          <Text style={{ color: fixed.heroText, fontSize: 56, fontWeight: '900', lineHeight: 60 }}>{tot.all}</Text>
          <Text style={{ color: fixed.heroAccent, fontSize: 22, fontWeight: '900', marginBottom: 8 }}>{`▲ ${change} ${RANGES.find(r => r.days === range)?.label}`}</Text>
        </View>
        <IndexChart values={series} />
        <View style={{ flexDirection: 'row', gap: space.s }}>
          {RANGES.map(r => (
            <Pressable key={r.days} accessibilityRole="button" accessibilityState={{ selected: r.days === range }} onPress={() => setRange(r.days)} style={{ paddingHorizontal: 14, paddingVertical: 6, borderRadius: 12, backgroundColor: r.days === range ? fixed.heroAccent : 'transparent' }}>
              <Text style={{ color: r.days === range ? fixed.heroBg : fixed.heroQuiet, fontWeight: '800' }}>{r.label}</Text>
            </Pressable>
          ))}
        </View>
        <Text style={{ color: fixed.heroQuiet, fontSize: 14 }}>
          {`${tot.week} this week · ${tot.streak} ${tot.streak === 1 ? 'day' : 'days'} in a row${tot.penceKept > 0 ? ` · ${pounds(tot.penceKept)} kept` : ''}`}
        </Text>
      </View>

      <Heading>What did you use again?</Heading>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
        {REUSE_ITEMS.map(r => (
          <Pressable key={r.item} accessibilityRole="button" accessibilityLabel={`Add one ${r.label}`} onPress={() => void tap(r.item)} style={({ pressed }) => ({ flexGrow: 1, flexBasis: '22%', minHeight: 88, alignItems: 'center', justifyContent: 'center', borderRadius: 18, borderWidth: 2, borderColor: t.line, backgroundColor: pressed ? fixed.heroAccent : t.surface })}>
            <Text style={{ fontSize: 30 }}>{r.emoji}</Text>
            <Text numberOfLines={1} style={{ color: t.text, fontSize: 13, fontWeight: '800' }}>{`+1 ${r.label}`}</Text>
          </Pressable>
        ))}
      </View>
      {last && (
        <Pressable accessibilityRole="button" onPress={async () => { await deleteReuse(last.id); setLast(null); load(); }}>
          <Text style={{ color: t.text, fontSize: 16, textDecorationLine: 'underline' }}>{`Added ${REUSE_ITEMS.find(r => r.item === last.item)?.label}. Undo`}</Text>
        </Pressable>
      )}

      <Pressable accessibilityRole="button" onPress={() => { void Share.share({ message: `My Reuse Index is up ${tot.month} this month. Use it again, then recycle the rest. thereusecrew.com` }); }} style={({ pressed }) => ({ minHeight: 56, borderRadius: 18, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: t.text, opacity: pressed ? 0.8 : 1 })}>
        <Text style={{ color: t.text, fontSize: 17, fontWeight: '800' }}>Share my Reuse Index</Text>
      </Pressable>

      <View style={{ gap: space.s, padding: space.m, borderRadius: 18, borderWidth: 1, borderColor: t.line, backgroundColor: t.surface }}>
        <Text style={{ color: t.text, fontSize: 17, fontWeight: '800' }}>Add my taps to the Crew Index</Text>
        <Body quiet>Everyone's reuse, added up on thereusecrew.com. Only your postcode district (like WA7), the item and the day are sent. Nothing about you.</Body>
        {area ? (
          <Pressable accessibilityRole="button" onPress={async () => { await setCrewIndexArea(null); setArea(null); }}>
            <Text style={{ color: t.text, fontSize: 16 }}>{`On, as ${area}. `}<Text style={{ textDecorationLine: 'underline' }}>Turn off</Text></Text>
          </Pressable>
        ) : (
          <View style={{ flexDirection: 'row', gap: space.s, alignItems: 'center' }}>
            <TextInput value={areaText} onChangeText={setAreaText} autoCapitalize="characters" placeholder="Your postcode or district" placeholderTextColor={t.quiet} style={{ flex: 1, minHeight: 48, borderWidth: 2, borderColor: t.line, borderRadius: 12, paddingHorizontal: 12, color: t.text, fontSize: 16 }} />
            <Pressable accessibilityRole="button" onPress={async () => { const d = districtOf(areaText); if (!d) return; await setCrewIndexArea(d); setArea(d); setAreaText(''); }} style={{ minHeight: 48, paddingHorizontal: space.m, borderRadius: 12, backgroundColor: fixed.heroBg, justifyContent: 'center' }}>
              <Text style={{ color: fixed.heroAccent, fontWeight: '800', fontSize: 16 }}>Turn on</Text>
            </Pressable>
          </View>
        )}
        {areaText !== '' && !districtOf(areaText) && <Text style={{ color: t.warn, fontSize: 14 }}>Type a UK postcode, like WA7 1LR. Only the WA7 part is kept.</Text>}
      </View>

      <More label="Count money kept">
        <Body quiet>What would each cost you new? Only items you give a price to count towards money kept. Leave blank to skip.</Body>
        {REUSE_ITEMS.map(r => (
          <View key={r.item} style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
            <Text style={{ flex: 1, color: t.text, fontSize: 16 }}>{`${r.emoji} ${r.label}`}</Text>
            <Text style={{ color: t.text, fontSize: 16 }}>£</Text>
            <TextInput
              defaultValue={price[r.item] !== undefined ? (price[r.item]! / 100).toFixed(2) : ''}
              keyboardType="decimal-pad"
              placeholder="0.00"
              placeholderTextColor={t.quiet}
              accessibilityLabel={`Price of a new ${r.label}`}
              onEndEditing={e => {
                const v = parseFloat(e.nativeEvent.text.replace(',', '.'));
                void setPrice(r.item, Number.isFinite(v) && v > 0 ? Math.round(v * 100) : null).then(load);
              }}
              style={{ width: 90, minHeight: 44, borderWidth: 2, borderColor: t.line, borderRadius: 12, paddingHorizontal: 10, color: t.text, fontSize: 16, backgroundColor: t.surface }}
            />
          </View>
        ))}
        <Body quiet>Prices only count for things you log after setting them.</Body>
      </More>
    </Screen>
  );
}
