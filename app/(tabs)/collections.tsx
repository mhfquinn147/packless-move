// Reuse Crew Collect: one big button to log a collection, this month at a glance, and the log to share.
import { useCallback, useState } from 'react';
import { Alert, Pressable, Share, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { MATERIAL_LABEL, AMOUNT_LABEL, monthKey, summarise, toCsv, type CollectEntry } from '@/domain/collect';
import { deleteCollection, listCollections } from '@/data/collect';
import { BigButton, Hero, HeroTitle, Screen, Stat } from '@/ui/components';
import { fixed, space, useTheme } from '@/ui/theme';

export default function Collect() {
  const t = useTheme();
  const router = useRouter();
  const [all, setAll] = useState<CollectEntry[]>([]);
  const load = useCallback(() => { listCollections().then(setAll).catch(() => undefined); }, []);
  useFocusEffect(load);

  const thisMonth = monthKey(new Date().toISOString());
  const month = all.filter(e => monthKey(e.at) === thisMonth);
  const s = summarise(month);
  const monthName = new Date().toLocaleDateString('en-GB', { month: 'long' });

  function share() {
    if (month.length === 0) return;
    void Share.share({ title: `Reuse Crew Collect log, ${monthName}`, message: toCsv(month) });
  }

  function remove(e: CollectEntry) {
    Alert.alert('Delete this entry?', `${e.note}, ${e.business}`, [
      { text: 'Keep', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => void deleteCollection(e.id).then(load) },
    ]);
  }

  return (
    <Screen>
      <Hero>
        <HeroTitle sub={`${monthName}: packaging collected from businesses`}>Collect</HeroTitle>
        <View style={{ flexDirection: 'row', gap: space.m }}>
          <Stat value={String(s.collections)} label="collections" />
          <Stat value={String(s.reusedBags)} label="bags reused" />
          <Stat value={String(s.recycledBags)} label="bags recycled" />
        </View>
      </Hero>

      <BigButton label="Log a collection" onPress={() => router.push('/collect/new')} />

      <Pressable
        accessibilityRole="button"
        disabled={month.length === 0}
        onPress={share}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.s, minHeight: 56, borderRadius: 16, borderWidth: 2, borderColor: t.line, opacity: month.length === 0 ? 0.5 : pressed ? 0.8 : 1 })}
      >
        <Ionicons name="share-outline" size={22} color={t.text} />
        <Text style={{ color: t.text, fontSize: 17, fontWeight: '800' }}>Share {monthName}'s log</Text>
      </Pressable>

      {all.length === 0 ? (
        <Text style={{ color: t.quiet, fontSize: 15 }}>Nothing logged yet. Tap "Log a collection" when you pick up packaging from a business.</Text>
      ) : (
        all.slice(0, 30).map(e => (
          <Pressable key={e.id} onPress={() => router.push(`/collect/note?id=${e.id}`)} onLongPress={() => remove(e)} accessibilityRole="button" accessibilityHint="Opens the transfer note. Long press to delete" style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, padding: space.m, borderRadius: 18, backgroundColor: t.surface, borderWidth: 1, borderColor: t.line }}>
            <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: fixed.heroBg, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name={e.outcome === 'reused' ? 'repeat' : 'leaf'} size={22} color={fixed.drop} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text numberOfLines={1} style={{ color: t.text, fontSize: 17, fontWeight: '800' }}>{e.business}</Text>
              <Text numberOfLines={1} style={{ color: t.quiet, fontSize: 14 }}>
                {e.materials.map(m => MATERIAL_LABEL[m]).join(', ')} · {e.bags ? `${e.bags} ${e.bags === 1 ? 'bag' : 'bags'}` : AMOUNT_LABEL[e.amount]} · {e.wentTo}
              </Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={{ color: t.text, fontSize: 13, fontWeight: '800' }}>{e.note}</Text>
              <Text style={{ color: e.transfer ? t.quiet : t.warn, fontSize: 13, fontWeight: '700' }}>{e.transfer ? 'Signed' : 'Not signed'}</Text>
              <Text style={{ color: t.quiet, fontSize: 13 }}>{new Date(e.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</Text>
            </View>
          </Pressable>
        ))
      )}
    </Screen>
  );
}
