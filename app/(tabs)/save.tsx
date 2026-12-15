import { Linking, Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { BILL_LINKS, SAVE_TIPS } from '@/content/saveMoney';
import { Body, Heading, Screen, Title } from '@/ui/components';
import { fixed, space, useTheme } from '@/ui/theme';

/** Save money by reusing: the same tips as the website's /save-money page. */
export default function SaveMoney() {
  const t = useTheme();
  const router = useRouter();
  return (
    <Screen>
      <Title>Save money by reusing</Title>
      <Body quiet>Good for your pocket first. Good for the planet too.</Body>

      {SAVE_TIPS.map(tip => (
        <View key={tip.id} style={{ borderRadius: 20, borderWidth: 2, borderColor: t.line, backgroundColor: t.surface, padding: space.m, gap: space.s }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
            <Text style={{ fontSize: 32 }}>{tip.emoji}</Text>
            <Text style={{ flex: 1, minWidth: 0, color: t.text, fontSize: 19, fontWeight: '800' }}>{tip.title}</Text>
          </View>
          {tip.lines.map(l => <Text key={l} style={{ color: t.text, fontSize: 16 }}>{tip.lines.length > 2 ? `• ${l}` : l}</Text>)}
          {tip.near && (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
              <Chip label="Food banks" onPress={() => router.push('/recycling?what=foodbank')} />
              <Chip label="Warm spaces" onPress={() => router.push('/recycling?what=warm')} />
            </View>
          )}
        </View>
      ))}

      <Heading>Help with bills</Heading>
      {BILL_LINKS.map(l => (
        <Pressable key={l.href} accessibilityRole="link" onPress={() => { Linking.openURL(l.href).catch(() => undefined); }} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.s, minHeight: 48, opacity: pressed ? 0.7 : 1 })}>
          <Ionicons name="open-outline" size={20} color={t.text} />
          <Text style={{ flex: 1, minWidth: 0, color: t.text, fontSize: 16, fontWeight: '700', textDecorationLine: 'underline' }}>{l.label}</Text>
        </Pressable>
      ))}
    </Screen>
  );
}

function Chip({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ backgroundColor: fixed.heroBg, borderRadius: 999, paddingHorizontal: space.m, paddingVertical: 10, opacity: pressed ? 0.85 : 1 })}>
      <Text style={{ color: fixed.heroAccent, fontSize: 16, fontWeight: '800' }}>{label}</Text>
    </Pressable>
  );
}
