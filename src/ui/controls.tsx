import { ReactNode, useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { C, MONO } from './theme';
import { Step } from '../calc/engine';

export function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <View style={s.section}>
      <Text style={s.sectionTitle}>{title}</Text>
      {hint ? <Text style={s.hint}>{hint}</Text> : null}
      <View style={{ gap: 12, marginTop: 10 }}>{children}</View>
    </View>
  );
}

export function Row({ children }: { children: ReactNode }) {
  return <View style={s.row}>{children}</View>;
}

export function Field({
  label,
  unit,
  value,
  onChange,
  placeholder,
  invalid,
}: {
  label: string;
  unit?: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  invalid?: boolean;
}) {
  return (
    <View style={s.field}>
      <Text style={s.label} numberOfLines={1}>
        {label}
      </Text>
      <View style={[s.inputWrap, invalid && { borderColor: C.bad }]}>
        <TextInput
          style={s.input}
          value={value}
          onChangeText={onChange}
          keyboardType="decimal-pad"
          placeholder={placeholder}
          placeholderTextColor={C.faint}
          selectTextOnFocus
        />
        {unit ? <Text style={s.unit}>{unit}</Text> : null}
      </View>
    </View>
  );
}

export function Chips<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label?: string;
  options: { id: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <View>
      {label ? <Text style={s.label}>{label}</Text> : null}
      <View style={s.chips}>
        {options.map((o) => {
          const on = o.id === value;
          return (
            <Pressable
              key={o.id}
              onPress={() => onChange(o.id)}
              style={[s.chip, on && s.chipOn]}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
            >
              <Text style={[s.chipText, on && s.chipTextOn]}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <View style={s.toggle}>
      <Text style={[s.label, { marginBottom: 0, flex: 1 }]}>{label}</Text>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: C.copper, false: C.line }} thumbColor="#fff" />
    </View>
  );
}

export function MathBlock({ steps }: { steps: Step[] }) {
  return (
    <View style={{ gap: 10 }}>
      {steps.map((st, i) => (
        <View key={i}>
          <Text style={s.stepLabel}>
            {i + 1}. {st.label}
          </Text>
          <View style={s.math}>
            <Text style={s.mathText} selectable>
              {st.expr}
            </Text>
          </View>
        </View>
      ))}
    </View>
  );
}

export function Collapsible({
  title,
  badge,
  children,
  initiallyOpen = false,
}: {
  title: string;
  badge?: { text: string; tone: 'copper' | 'ok' | 'muted' };
  children: ReactNode;
  initiallyOpen?: boolean;
}) {
  const [open, setOpen] = useState(initiallyOpen);
  const tone =
    badge?.tone === 'copper'
      ? { bg: C.copperSoft, fg: C.copper }
      : badge?.tone === 'ok'
        ? { bg: C.okSoft, fg: C.ok }
        : { bg: C.mathBg, fg: C.muted };
  return (
    <View style={s.section}>
      <Pressable onPress={() => setOpen(!open)} style={s.collHead} accessibilityRole="button">
        <Text style={[s.sectionTitle, { flex: 1 }]}>{title}</Text>
        {badge ? (
          <View style={[s.badge, { backgroundColor: tone.bg }]}>
            <Text style={[s.badgeText, { color: tone.fg }]}>{badge.text}</Text>
          </View>
        ) : null}
        <Text style={s.chev}>{open ? '−' : '+'}</Text>
      </Pressable>
      {open ? <View style={{ marginTop: 12 }}>{children}</View> : null}
    </View>
  );
}

export const s = StyleSheet.create({
  section: {
    backgroundColor: C.card,
    borderRadius: 14,
    padding: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: C.line,
  },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: C.ink, letterSpacing: 0.2 },
  hint: { fontSize: 12.5, color: C.muted, marginTop: 4, lineHeight: 17 },
  row: { flexDirection: 'row', gap: 10 },
  field: { flex: 1, minWidth: 0 },
  label: { fontSize: 12, color: C.muted, marginBottom: 5, fontWeight: '600' },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: C.line,
    borderRadius: 9,
    backgroundColor: '#FCFBF9',
    paddingHorizontal: 10,
  },
  input: { flex: 1, fontSize: 16, color: C.ink, paddingVertical: 9, fontFamily: MONO, minWidth: 0 },
  unit: { fontSize: 12.5, color: C.faint, marginLeft: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: C.line,
    backgroundColor: '#FCFBF9',
  },
  chipOn: { backgroundColor: C.ink, borderColor: C.ink },
  chipText: { fontSize: 13, color: C.ink, fontWeight: '600' },
  chipTextOn: { color: '#fff' },
  toggle: { flexDirection: 'row', alignItems: 'center' },
  stepLabel: { fontSize: 12.5, fontWeight: '700', color: C.ink, marginBottom: 5 },
  math: {
    backgroundColor: C.mathBg,
    borderRadius: 8,
    padding: 10,
    borderLeftWidth: 3,
    borderLeftColor: C.copper,
  },
  mathText: { fontFamily: MONO, fontSize: 12, color: C.ink, lineHeight: 18 },
  collHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  badgeText: { fontSize: 11.5, fontWeight: '700', fontFamily: MONO },
  chev: { fontSize: 20, color: C.muted, width: 18, textAlign: 'center' },
});
