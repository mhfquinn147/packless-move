import { useCallback, useState } from 'react';
import { Alert, Pressable, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useFocusEffect, useRouter } from 'expo-router';
import { indexSeries, reuseTotals, type ReuseEntry } from '@/domain/reuse';
import { listReuse } from '@/data/reuse';
import { IndexChart } from '@/ui/IndexChart';
import { findThing, THINGS, type Thing } from '@/content/what';
import { LABEL_ANSWER, readLabel, type LabelVerdict } from '@/lib/label';
import { nearKindFromWords } from '@/lib/recycling';
import { readText } from '../../modules/packless-nav';
import { useDriverMode } from '@/lib/session';
import { CONTACT_EMAIL, LEARN_URL, openCourses } from '@/lib/contact';
import { Hero, HeroTitle, Screen } from '@/ui/components';
import { fixed, space, useTheme } from '@/ui/theme';

type IconName = keyof typeof Ionicons.glyphMap;

/** Home for everyone: what to do with a thing, places near you, and ways to save money. */
export default function Home() {
  const t = useTheme();
  const router = useRouter();
  const driver = useDriverMode() === true;
  const [text, setText] = useState('');
  const [open, setOpen] = useState<Thing | null>(null);
  const [unknown, setUnknown] = useState(false);
  const [label, setLabel] = useState<LabelVerdict | null>(null);
  const [reading, setReading] = useState(false);
  const [reused, setReused] = useState<ReuseEntry[]>([]);
  useFocusEffect(useCallback(() => { listReuse().then(setReused).catch(() => undefined); }, []));
  const tot = reuseTotals(reused, new Date());

  /** Takes a photo of the pack and repeats what its recycling label says. The photo stays on the phone. */
  async function photo() {
    if (reading) return;
    try {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) { Alert.alert('Camera needed', 'Allow the camera to read a recycling label.'); return; }
      const shot = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.9, allowsEditing: false });
      const uri = shot.canceled ? null : shot.assets[0]?.uri;
      if (!uri) return;
      setReading(true);
      setOpen(null);
      setUnknown(false);
      setLabel(readLabel(await readText(uri)));
    } catch {
      Alert.alert("Camera didn't open", 'Try again, or type what it is.');
    } finally {
      setReading(false);
    }
  }

  function ask() {
    const words = text.trim();
    if (!words) return;
    setLabel(null);
    const near = nearKindFromWords(words);
    if (near) { router.push(`/recycling?what=${near}`); return; }
    const thing = findThing(words);
    setOpen(thing);
    setUnknown(!thing);
  }

  return (
    <Screen>
      <Hero>
        <HeroTitle sub="Use it again. Then recycle the rest.">The Reuse Crew</HeroTitle>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s, backgroundColor: fixed.heroText, borderRadius: 18, paddingHorizontal: space.m, minHeight: 56 }}>
          <Ionicons name="search" size={22} color={fixed.heroBg} />
          <TextInput
            value={text}
            onChangeText={v => { setText(v); setUnknown(false); }}
            onSubmitEditing={ask}
            returnKeyType="search"
            placeholder="What do I do with this?"
            placeholderTextColor="#5C655F"
            accessibilityLabel="What do I do with this? Type a thing, like pizza box"
            style={{ flex: 1, minWidth: 0, color: fixed.heroBg, fontSize: 18, fontWeight: '600', paddingVertical: space.s }}
          />
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Take a photo of the recycling label"
          disabled={reading}
          onPress={() => void photo()}
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.s, minHeight: 52, borderRadius: 18, backgroundColor: fixed.heroAccent, opacity: pressed || reading ? 0.8 : 1 })}
        >
          <Ionicons name="camera" size={22} color={fixed.heroBg} />
          <Text style={{ color: fixed.heroBg, fontSize: 17, fontWeight: '800' }}>{reading ? 'Reading the label…' : 'Read the label for me'}</Text>
        </Pressable>
      </Hero>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Reuse Index ${tot.all}, up ${tot.week} this week`}
        onPress={() => router.push('/reuse')}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.m, padding: space.m, borderRadius: 20, backgroundColor: fixed.heroBg, opacity: pressed ? 0.85 : 1 })}
      >
        <View style={{ minWidth: 0 }}>
          <Text style={{ color: fixed.heroQuiet, fontSize: 13, fontWeight: '800', letterSpacing: 1 }}>REUSE INDEX</Text>
          <Text style={{ color: fixed.heroText, fontSize: 30, fontWeight: '900' }}>{tot.all}</Text>
          <Text style={{ color: fixed.heroAccent, fontSize: 14, fontWeight: '800' }}>{tot.all === 0 ? 'Tap to start' : `▲ ${tot.week} this week`}</Text>
        </View>
        <View style={{ flex: 1 }}><IndexChart values={indexSeries(reused, 30, new Date())} height={70} line={3} /></View>
      </Pressable>

      {label && <LabelCard verdict={label} onShops={() => router.push('/recycling?what=recycling&take=bags')} />}
      {unknown && (
        <Text style={{ color: t.text, fontSize: 16 }}>Not sure about that one yet. Tap a picture below, or check your council's website.</Text>
      )}
      {open && <Answer thing={open} onNear={k => router.push(`/recycling?what=${k}${open.take ? `&take=${open.take}` : ''}`)} />}

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
        {THINGS.map(th => {
          const on = open?.id === th.id;
          return (
            <Pressable
              key={th.id}
              accessibilityRole="button"
              accessibilityState={{ expanded: on }}
              onPress={() => { setOpen(on ? null : th); setUnknown(false); setLabel(null); }}
              style={({ pressed }) => ({ flexGrow: 1, flexBasis: '30%', minHeight: 96, alignItems: 'center', justifyContent: 'center', gap: 4, padding: space.s, borderRadius: 18, borderWidth: 2, borderColor: on ? t.text : t.line, backgroundColor: t.surface, opacity: pressed ? 0.8 : 1 })}
            >
              <Text style={{ fontSize: 34 }}>{th.emoji}</Text>
              <Text numberOfLines={2} style={{ color: t.text, fontSize: 14, fontWeight: '700', textAlign: 'center' }}>{th.label}</Text>
            </Pressable>
          );
        })}
      </View>

      {driver && <Card icon="today" title="Today's run" sub="Stops, shifts and the car screen" onPress={() => router.push('/today')} />}
      <Card icon="list" title="Errand run" sub="Any stops, best order: the shop, the tip, the chemist" onPress={() => router.push('/errands')} />
      <Card icon="car" title="Drop-off run" sub="Soft plastics, glass, garden waste, the tip: all in one trip" onPress={() => router.push('/dropoff')} />
      <Card icon="location" title="Near me" sub="Recycling, food banks, warm spaces and Reuse Crew Points" onPress={() => router.push('/recycling')} />
      <Card icon="wallet" title="Save money by reusing" sub="Free boxes, posting tips, keeping warm" onPress={() => router.push('/save')} />
      <Card icon="school" title="Free courses" sub="Waste less, spend less, and get into kitchen or waste work" onPress={async () => { if (!(await openCourses())) Alert.alert('Courses', `Open ${LEARN_URL} in your browser, or email ${CONTACT_EMAIL}`); }} />
      <Card icon="repeat" title="Collect" sub="For businesses: log packaging we take away" onPress={() => router.push('/collections')} />
    </Screen>
  );
}

function LabelCard({ verdict, onShops }: { verdict: LabelVerdict; onShops: () => void }) {
  const t = useTheme();
  const a = LABEL_ANSWER[verdict];
  return (
    <View accessibilityLiveRegion="polite" style={{ borderRadius: 22, borderWidth: 3, borderColor: verdict === 'no' ? t.warn : t.text, backgroundColor: t.surface, padding: space.l, gap: space.s }}>
      <Text style={{ color: t.text, fontSize: 22, fontWeight: '800' }}>{a.title}</Text>
      {a.steps.map(s => <Text key={s} style={{ color: t.text, fontSize: 17, fontWeight: '500' }}>• {s}</Text>)}
      {verdict === 'bags' && (
        <Pressable accessibilityRole="button" onPress={onShops} style={{ alignSelf: 'flex-start', marginTop: space.s, backgroundColor: fixed.heroBg, borderRadius: 999, paddingHorizontal: space.l, minHeight: 48, justifyContent: 'center' }}>
          <Text style={{ color: fixed.heroAccent, fontSize: 17, fontWeight: '800' }}>Where's the nearest?</Text>
        </Pressable>
      )}
      {verdict !== 'none' && <Text style={{ color: t.quiet, fontSize: 14 }}>Read from the pack by your phone, so give it a quick look yourself.</Text>}
    </View>
  );
}

function Answer({ thing, onNear }: { thing: Thing; onNear: (k: NonNullable<Thing['nearest']>) => void }) {
  const t = useTheme();
  return (
    <View accessibilityLiveRegion="polite" style={{ borderRadius: 22, borderWidth: 3, borderColor: thing.warn ? t.warn : t.text, backgroundColor: t.surface, padding: space.l, gap: space.s }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
        <Text style={{ fontSize: 44 }}>{thing.emoji}</Text>
        <Text style={{ flex: 1, minWidth: 0, color: thing.warn ? t.warn : t.text, fontSize: 22, fontWeight: '800' }}>{thing.answer}</Text>
      </View>
      {thing.steps.map(s => <Text key={s} style={{ color: t.text, fontSize: 17, fontWeight: '500' }}>• {s}</Text>)}
      {thing.why && (
        <View style={{ backgroundColor: fixed.heroBg, borderRadius: 16, padding: space.m, gap: 2 }}>
          <Text style={{ color: fixed.heroAccent, fontSize: 14, fontWeight: '800' }}>Why it matters</Text>
          <Text style={{ color: fixed.heroText, fontSize: 16, fontWeight: '600' }}>{thing.why}</Text>
        </View>
      )}
      {thing.nearest && (
        <Pressable accessibilityRole="button" onPress={() => onNear(thing.nearest!)} style={({ pressed }) => ({ alignSelf: 'flex-start', marginTop: space.s, backgroundColor: fixed.heroBg, borderRadius: 999, paddingHorizontal: space.l, paddingVertical: space.m, opacity: pressed ? 0.85 : 1 })}>
          <Text style={{ color: fixed.heroAccent, fontSize: 17, fontWeight: '800' }}>Where's the nearest?</Text>
        </Pressable>
      )}
      <Text style={{ color: t.quiet, fontSize: 14 }}>Rules vary a bit by council, so check yours.</Text>
    </View>
  );
}

function Card({ icon, title, sub, onPress }: { icon: IconName; title: string; sub: string; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.m, padding: space.m, borderRadius: 18, borderWidth: 2, borderColor: t.line, opacity: pressed ? 0.8 : 1 })}
    >
      <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: fixed.packless, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={icon} size={22} color={fixed.heroBg} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ color: t.text, fontSize: 18, fontWeight: '800' }}>{title}</Text>
        <Text style={{ color: t.quiet, fontSize: 14 }}>{sub}</Text>
      </View>
      <Ionicons name="chevron-forward" size={22} color={t.quiet} />
    </Pressable>
  );
}
