import { useMemo, useState } from 'react';
import { Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Cell, CellFormat, cellIR, cellLoadLevel, CELLS, isNominalSize, SourceId, SOURCES } from '../calc/cells';
import { num } from '../calc/format';
import type { Dict } from '../i18n';
import { Chips, Section } from './controls';
import { C, MONO } from './theme';

type Filter = 'all' | CellFormat;
type Sort = 'I' | 'cap' | 'ir';

const desc = (a: number | null, b: number | null) => (b ?? -1) - (a ?? -1);

function sortCells(list: Cell[], by: Sort): Cell[] {
  const out = [...list];
  // La continua sin corte y la limitada por temperatura no se mezclan: primero las que publican la primera.
  if (by === 'I') out.sort((a, b) => desc(a.I, b.I) || desc(a.iHot, b.iHot));
  if (by === 'cap') out.sort((a, b) => b.cap_mAh - a.cap_mAh);
  if (by === 'ir') {
    const r = (c: Cell) => c.dcir ?? c.acir ?? Infinity;
    out.sort((a, b) => (r(a) === r(b) ? 0 : r(a) - r(b)));
  }
  return out;
}

/** Aviso si la corriente por celda pasa de lo que publica el fabricante. */
export function cellLoadWarning(c: Cell | null, Icell: number, d: Dict): string | null {
  if (!c || !(Icell > 0)) return null;
  const level = cellLoadLevel(c, Icell);
  if (level === 'ok') return null;
  const rating = num((c.iHot ?? c.I)!);
  return level === 'hot' ? d.cells.wHot(num(Icell), rating) : d.cells.wOver(num(Icell), rating);
}

export function CellsView({ selected, onUse, d }: { selected: string | null; onUse: (c: Cell) => void; d: Dict }) {
  const t = d.cells;
  const [filter, setFilter] = useState<Filter>('all');
  const [sort, setSort] = useState<Sort>('I');
  const [open, setOpen] = useState<string | null>(selected);
  const list = useMemo(() => sortCells(CELLS.filter((c) => filter === 'all' || c.fmt === filter), sort), [filter, sort]);

  return (
    <View style={{ gap: 12 }}>
      <Section title={t.title} hint={t.hint}>
        <Chips<Filter>
          options={[
            { id: 'all', label: `${t.all} · ${CELLS.length}` },
            { id: '18650', label: '18650' },
            { id: '21700', label: '21700' },
            { id: '46xx', label: '46xx' },
          ]}
          value={filter}
          onChange={setFilter}
        />
        <Chips<Sort>
          label={t.sortBy}
          options={(['I', 'cap', 'ir'] as Sort[]).map((id) => ({ id, label: t.sort[id] }))}
          value={sort}
          onChange={setSort}
        />
      </Section>

      {list.map((c) => (
        <CellCard
          key={c.id}
          c={c}
          d={d}
          open={open === c.id}
          selected={selected === c.id}
          onToggle={() => setOpen(open === c.id ? null : c.id)}
          onUse={() => onUse(c)}
        />
      ))}
      <Text style={st.note}>{t.excluded}</Text>
    </View>
  );
}

function CellCard({
  c,
  d,
  open,
  selected,
  onToggle,
  onUse,
}: {
  c: Cell;
  d: Dict;
  open: boolean;
  selected: boolean;
  onToggle: () => void;
  onUse: () => void;
}) {
  const t = d.cells;
  const ac = c.acir !== null ? `${c.acirTyp ? '' : '≤ '}${num(c.acir)} mΩ` : null;
  const dc = c.dcir !== null ? `${num(c.dcir)} mΩ` : null;
  const ir = cellIR(c);
  const hotCond = c.iHot === null ? undefined : c.tCut !== null ? t.until(num(c.tCut)) : t.condUnknown;
  return (
    <View style={[st.card, selected && { borderColor: C.copper, borderWidth: 1.5 }]}>
      <Pressable onPress={onToggle} accessibilityRole="button" aria-expanded={open}>
        <View style={st.head}>
          <Text style={st.name}>
            {c.brand} {c.model}
          </Text>
          {selected ? <Text style={st.badge}>{t.inUse}</Text> : null}
          <Text style={st.cap}>{num(c.cap_mAh / 1000, 3)} Ah</Text>
        </View>
        <Text style={st.sub}>
          {c.fmt} · {t.status[c.status]}
        </Text>
        <View style={st.cols}>
          <Mini label={t.cont} value={c.I !== null ? `${num(c.I)} A` : '—'} />
          <Mini
            label={c.iHot !== null && c.tCut !== null ? t.until(num(c.tCut)) : t.contMax}
            value={c.iHot !== null ? `${num(c.iHot)} A` : '—'}
          />
          <Mini label={dc ? t.dcir : t.acir} value={dc ?? ac ?? '—'} />
        </View>
      </Pressable>
      {open ? (
        <View style={st.detail}>
          <Line k={t.cont} v={c.I !== null ? `${num(c.I)} A${c.iBasis === 'test' ? ` (${t.tested})` : ''}` : t.noData} />
          <Line k={c.iHot !== null && c.tCut === null ? t.contMax : t.contHot} v={c.iHot !== null ? `${num(c.iHot)} A, ${hotCond}` : t.noData} />
          <Line k={t.pulse} v={c.pulse ? `${num(c.pulse.A)} A${c.pulse.s ? ` · ${num(c.pulse.s)} s` : ''}` : t.noData} />
          <Line k={t.charge} v={c.charge !== null ? `${num(c.charge)} A` : t.noData} />
          <Line k={t.acir} v={ac ?? t.noData} />
          <Line k={t.dcir} v={dc ?? t.noData} />
          <Line k={t.mass} v={c.mass !== null ? `${num(c.mass)} g` : t.noData} />
          <Line k={t.size} v={`${isNominalSize(c) ? '≈ ' : ''}Ø ${num(c.d, 4)} × ${num(c.h, 4)} mm`} />
          <Line k={t.mark} v={t.marks[c.mark]} />
          <Pressable
            onPress={onUse}
            disabled={selected}
            style={[st.btn, selected && { backgroundColor: C.okSoft }]}
            accessibilityRole="button"
          >
            <Text style={[st.btnText, selected && { color: C.ok }]}>{selected ? t.inUse : t.use}</Text>
          </Pressable>
          <Text style={st.note}>{t.irBasis[ir.basis](num(ir.value))}</Text>
          <Text style={st.srcTitle}>{t.sources}</Text>
          {c.src.map((id) => (
            <SourceLink key={id} id={id} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

// En web (navegador y Electron) react-native-web convierte `href` en un <a> de verdad; en móvil se abre con Linking.
const linkProps = (url: string): object =>
  Platform.OS === 'web'
    ? { href: url, hrefAttrs: { target: '_blank', rel: 'noopener noreferrer' } }
    : { onPress: () => Linking.openURL(url).catch(() => {}) };

export function SourceLink({ id }: { id: SourceId }) {
  const src = SOURCES[id];
  return (
    <Text style={st.link} accessibilityRole="link" {...linkProps(src.url)}>
      {src.label} ↗
    </Text>
  );
}

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text style={st.miniLabel} numberOfLines={1}>
        {label.charAt(0).toUpperCase() + label.slice(1)}
      </Text>
      <Text style={[st.miniVal, value === '—' && { color: C.faint }]}>{value}</Text>
    </View>
  );
}

function Line({ k, v }: { k: string; v: string }) {
  return (
    <View style={st.line}>
      <Text style={st.lineK}>{k}</Text>
      <Text style={st.lineV}>{v}</Text>
    </View>
  );
}

const st = StyleSheet.create({
  card: { backgroundColor: C.card, borderRadius: 14, padding: 14, borderWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  head: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  name: { fontSize: 16, fontWeight: '800', color: C.ink, flexShrink: 1, flexGrow: 1 },
  cap: { fontSize: 15, fontWeight: '800', color: C.ink, fontFamily: MONO },
  badge: { fontSize: 11, fontWeight: '800', color: C.copper },
  sub: { fontSize: 12, color: C.muted, marginTop: 1 },
  cols: { flexDirection: 'row', gap: 10, marginTop: 10, alignItems: 'flex-end' },
  miniLabel: { fontSize: 11, color: C.muted, fontWeight: '600', lineHeight: 14 },
  miniVal: { fontSize: 15, fontWeight: '800', color: C.ink, fontFamily: MONO, marginTop: 2 },
  detail: { marginTop: 12, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line, gap: 6 },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  lineK: { fontSize: 12.5, color: C.muted, flexShrink: 0, maxWidth: '50%' },
  lineV: { fontSize: 12.5, color: C.ink, fontWeight: '600', textAlign: 'right', flex: 1 },
  btn: { backgroundColor: C.copper, borderRadius: 10, paddingVertical: 11, alignItems: 'center', marginTop: 8 },
  btnText: { color: '#fff', fontWeight: '800', fontSize: 14 },
  note: { fontSize: 12.5, color: C.muted, lineHeight: 18 },
  srcTitle: { fontSize: 12, fontWeight: '700', color: C.ink, marginTop: 4 },
  link: { fontSize: 12.5, color: C.copper, lineHeight: 19, textDecorationLine: 'underline' },
});
