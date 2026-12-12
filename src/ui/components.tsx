import { type ReactNode, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View, type KeyboardTypeOptions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { fixed, font, space, useTheme } from './theme';

export function Screen({ children, scroll = true }: { children: ReactNode; scroll?: boolean }) {
  const t = useTheme();
  const body = <View style={{ padding: space.m, gap: space.m }}>{children}</View>;
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: t.bg }}>
      {scroll ? <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: space.xl }}>{body}</ScrollView> : body}
    </SafeAreaView>
  );
}

export function Title({ children }: { children: ReactNode }) {
  const t = useTheme();
  return <Text accessibilityRole="header" style={{ color: t.text, fontSize: font.title, fontWeight: '800' }}>{children}</Text>;
}

export function Heading({ children }: { children: ReactNode }) {
  const t = useTheme();
  return <Text accessibilityRole="header" style={{ color: t.text, fontSize: font.heading, fontWeight: '700', marginTop: space.s }}>{children}</Text>;
}

export function Body({ children, quiet = false }: { children: ReactNode; quiet?: boolean }) {
  const t = useTheme();
  return <Text style={{ color: quiet ? t.quiet : t.text, fontSize: quiet ? font.small : font.body, lineHeight: quiet ? 21 : 24 }}>{children}</Text>;
}

/** A labelled figure, with a small "estimated" mark when the value isn't measured. */
export function Figure({ label, value, estimated = false }: { label: string; value: string; estimated?: boolean }) {
  const t = useTheme();
  return (
    <View style={{ flex: 1, minWidth: 140 }}>
      <Text style={{ color: t.quiet, fontSize: font.small }}>{label}</Text>
      <Text style={{ color: t.text, fontSize: 24, fontWeight: '800' }}>{value}</Text>
      {estimated && <Text style={{ color: t.quiet, fontSize: 13 }}>Estimated</Text>}
    </View>
  );
}

export function Row({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.m }}>{children}</View>;
}

export function Panel({ children }: { children: ReactNode }) {
  const t = useTheme();
  return <View style={{ backgroundColor: t.surface, borderRadius: 16, padding: space.m, gap: space.s, borderWidth: StyleSheet.hairlineWidth, borderColor: t.line }}>{children}</View>;
}

export function Button({ label, onPress, kind = 'primary', disabled = false }: { label: string; onPress: () => void; kind?: 'primary' | 'secondary' | 'danger'; disabled?: boolean }) {
  const t = useTheme();
  const bg = kind === 'primary' ? t.accent : 'transparent';
  const fg = kind === 'primary' ? t.onAccent : kind === 'danger' ? t.warn : t.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 56,
        borderRadius: 14,
        paddingHorizontal: space.m,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: bg,
        borderWidth: kind === 'primary' ? 0 : 2,
        borderColor: kind === 'danger' ? t.warn : t.line,
        opacity: disabled ? 0.45 : pressed ? 0.8 : 1,
      })}
    >
      <Text style={{ color: fg, fontSize: font.body, fontWeight: '700' }}>{label}</Text>
    </Pressable>
  );
}

export function Field({ label, value, onChangeText, keyboardType, placeholder, hint }: {
  label: string; value: string; onChangeText: (v: string) => void; keyboardType?: KeyboardTypeOptions; placeholder?: string; hint?: string;
}) {
  const t = useTheme();
  return (
    <View style={{ gap: space.xs }}>
      <Text style={{ color: t.text, fontSize: font.small, fontWeight: '600' }}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChangeText}
        keyboardType={keyboardType}
        placeholder={placeholder}
        placeholderTextColor={t.quiet}
        style={{ minHeight: 52, borderRadius: 12, borderWidth: 2, borderColor: t.line, paddingHorizontal: space.m, color: t.text, fontSize: font.body, backgroundColor: t.surface }}
      />
      {hint ? <Text style={{ color: t.quiet, fontSize: 13 }}>{hint}</Text> : null}
    </View>
  );
}

/** Large tappable choices; one can be picked. */
export function Choice<T extends string>({ label, options, value, onChange }: {
  label: string; options: { value: T; label: string }[]; value: T; onChange: (v: T) => void;
}) {
  const t = useTheme();
  return (
    <View style={{ gap: space.xs }}>
      <Text style={{ color: t.text, fontSize: font.small, fontWeight: '600' }}>{label}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
        {options.map(o => {
          const on = o.value === value;
          return (
            <Pressable
              key={o.value}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              onPress={() => onChange(o.value)}
              style={{ minHeight: 48, paddingHorizontal: space.m, borderRadius: 24, justifyContent: 'center', borderWidth: 2, borderColor: on ? t.accent : t.line, backgroundColor: on ? t.accent : 'transparent' }}
            >
              <Text style={{ color: on ? t.onAccent : t.text, fontSize: font.small, fontWeight: '700' }}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** A switch between "read off the vehicle" and "my estimate". */
export function MeasuredToggle({ measured, onChange }: { measured: boolean; onChange: (m: boolean) => void }) {
  return (
    <Choice
      label="This figure is"
      value={measured ? 'm' : 'e'}
      onChange={v => onChange(v === 'm')}
      options={[{ value: 'm', label: 'Read off the vehicle' }, { value: 'e', label: 'My estimate' }]}
    />
  );
}

export function Banner({ children }: { children: ReactNode }) {
  const t = useTheme();
  return (
    <View style={{ borderLeftWidth: 4, borderLeftColor: t.warn, paddingLeft: space.m, paddingVertical: space.s }}>
      <Text style={{ color: t.text, fontSize: font.small, fontWeight: '600' }}>{children}</Text>
    </View>
  );
}

/** Two fields side by side, for quick readings. */
export function Pair({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: 'row', gap: space.m }}>{children}</View>;
}

export function Half({ children }: { children: ReactNode }) {
  return <View style={{ flex: 1, minWidth: 0 }}>{children}</View>;
}

/** A section that stays folded until tapped. */
export function More({ label, children }: { label: string; children: ReactNode }) {
  const t = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <View style={{ gap: space.m }}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} style={{ minHeight: 48, justifyContent: 'center' }}>
        <Text style={{ color: t.text, fontSize: font.body, fontWeight: '700', textDecorationLine: 'underline' }}>{open ? `Hide ${label.toLowerCase()}` : label}</Text>
      </Pressable>
      {open ? children : null}
    </View>
  );
}

/** The one big action on a screen. */
export function BigButton({ label, onPress, disabled = false }: { label: string; onPress: () => void; disabled?: boolean }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({ minHeight: 72, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: t.accent, opacity: disabled ? 0.45 : pressed ? 0.85 : 1 })}
    >
      <Text style={{ color: t.onAccent, fontSize: 22, fontWeight: '800' }}>{label}</Text>
    </Pressable>
  );
}

/** The bold graphite band at the top of a screen, the same in light and dark mode. */
export function Hero({ children }: { children: ReactNode }) {
  return <View style={{ backgroundColor: fixed.heroBg, borderRadius: 24, padding: space.l, gap: space.m }}>{children}</View>;
}

export function HeroTitle({ children, sub }: { children: ReactNode; sub?: string }) {
  return (
    <View style={{ gap: 2 }}>
      <Text accessibilityRole="header" style={{ color: fixed.heroText, fontSize: 30, fontWeight: '800' }}>{children}</Text>
      {sub ? <Text style={{ color: fixed.heroQuiet, fontSize: font.small }}>{sub}</Text> : null}
    </View>
  );
}

/** A big number in the hero band. */
export function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text style={{ color: fixed.heroAccent, fontSize: 40, fontWeight: '900', lineHeight: 44 }}>{value}</Text>
      <Text style={{ color: fixed.heroQuiet, fontSize: 14, fontWeight: '600' }}>{label}</Text>
    </View>
  );
}

/** A small coloured label on a graphite chip, e.g. DROP / COLLECTION. */
export function Tag({ label, color }: { label: string; color: string }) {
  return (
    <View style={{ alignSelf: 'flex-start', backgroundColor: fixed.heroBg, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 }}>
      <Text style={{ color, fontSize: 12, fontWeight: '800', letterSpacing: 0.6 }}>{label.toUpperCase()}</Text>
    </View>
  );
}

/** - 3 + for a count, with big targets. */
export function Stepper({ label, value, onChange, min = 0 }: { label: string; value: number; onChange: (n: number) => void; min?: number }) {
  const t = useTheme();
  const btn = (txt: string, next: number, name: string) => (
    <Pressable accessibilityRole="button" accessibilityLabel={name} onPress={() => onChange(Math.max(min, next))}
      style={{ width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: t.line, backgroundColor: t.surface }}>
      <Text style={{ color: t.text, fontSize: 30, fontWeight: '800' }}>{txt}</Text>
    </Pressable>
  );
  return (
    <View style={{ gap: space.xs }}>
      <Text style={{ color: t.text, fontSize: font.small, fontWeight: '600' }}>{label}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.l }}>
        {btn('−', value - 1, `Fewer ${label.toLowerCase()}`)}
        <Text style={{ color: t.text, fontSize: 40, fontWeight: '900', minWidth: 56, textAlign: 'center' }}>{value}</Text>
        {btn('+', value + 1, `More ${label.toLowerCase()}`)}
      </View>
    </View>
  );
}
