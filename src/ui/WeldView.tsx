import { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { WeldMark } from '../calc/cells';
import type { Result } from '../calc/engine';
import { num } from '../calc/format';
import type { MatId } from '../calc/materials';
import { markRadius, Placement, weldLayout, WeldResult } from '../calc/weld';
import type { Dict } from '../i18n';
import { SourceLink } from './CellsView';
import { Chips, Field, Row, Section } from './controls';
import { C, MONO } from './theme';

type Props = {
  weld: WeldResult;
  res: Result;
  S: number;
  P: number;
  D: number;
  width: number;
  matId: MatId;
  is46: boolean;
  mark: WeldMark;
  setMark: (m: WeldMark) => void;
  placement: Placement;
  setPlacement: (p: Placement) => void;
  limit: number; // % que se está aplicando (el del campo, o el valor por defecto si no es válido)
  pct: string;
  setPct: (v: string) => void;
  pctBad: boolean;
  R1: string;
  setR1: (v: string) => void;
  R1Bad: boolean;
  d: Dict;
};

export function WeldView(p: Props) {
  const { weld, res, d } = p;
  const t = d.weld;
  const { neg, pos } = weld;
  const Rcells = (p.S * weld.Rcell_mOhm) / p.P;
  const Rwelds = (p.S * weld.Rtot_mOhm) / p.P;
  const Rstrip = res.final?.Rpath_mOhm ?? 0;
  const total = Rcells + Rwelds + Rstrip;
  const lim = num(p.limit);
  const maxPct = Math.max(...weld.curve.map((c) => c.pct), p.limit);

  return (
    <View style={{ gap: 12 }}>
      <View style={st.hero}>
        <Text style={st.heroKicker}>{t.needTitle}</Text>
        <Text style={st.heroBig}>
          − {t.pairs(neg.pairs)}
          {'\n'}+ {t.pairs(pos.pairs)}
        </Text>
        <Text style={st.heroSub}>{t.spots(neg.pairs * 2, pos.pairs * 2)}</Text>
        <View style={st.heroLine} />
        <Text style={[st.heroMeta, !weld.ok && { color: '#F0A79C' }]}>
          {weld.ok ? t.share(num(weld.pct), lim) : `${t.share(num(weld.pct), lim)} ${t.notOk(lim)}`}
        </Text>
      </View>

      {weld.warnings.length || (res.layers ?? 0) > 1 ? (
        <View style={[st.box, { backgroundColor: C.warnSoft, borderColor: C.warn }]}>
          {(res.layers ?? 0) > 1 ? <Text style={st.warn}>• {t.layers(String(res.layers))}</Text> : null}
          {weld.warnings.map((w, i) => (
            <Text key={i} style={st.warn}>
              • {w}
            </Text>
          ))}
        </View>
      ) : null}

      {!p.is46 ? (
        <Section title={t.where} hint={t.whereHint}>
          <Chips<WeldMark>
            label={t.mark}
            options={(['spiral', 'arcs', 'circle', 'unknown'] as WeldMark[]).map((id) => ({ id, label: d.cells.marks[id] }))}
            value={p.mark}
            onChange={p.setMark}
          />
          <Chips<Placement>
            label={t.placement}
            options={[
              { id: 'spread', label: t.spread },
              { id: 'bunched', label: t.bunched },
            ]}
            value={p.placement}
            onChange={p.setPlacement}
          />
          <View style={{ flexDirection: 'row', gap: 10, justifyContent: 'space-between' }}>
            <WeldMap end="neg" title={t.neg} pairs={neg.pairs} {...p} />
            <WeldMap end="pos" title={t.pos} pairs={pos.pairs} {...p} />
          </View>
          <View style={st.legend}>
            <Legend swatch={<View style={[st.lgDot, { backgroundColor: C.ink }]} />} text={t.legendSpot} />
            {p.mark !== 'unknown' ? (
              <Legend swatch={<View style={[st.lgDot, { backgroundColor: C.bad }]} />} text={t.legendMark} />
            ) : null}
            <Legend swatch={<View style={[st.lgStrip, stripTint(p.matId)]} />} text={t.legendStrip} />
          </View>
        </Section>
      ) : null}

      <Section title={t.budget} hint={t.budgetHint}>
        <Bar label={t.bCells} value={`${num(Rcells)} mΩ · ${num((Rcells / total) * 100)} %`} frac={Rcells / total} color={C.faint} />
        <Bar label={t.bStrip} value={`${num(Rstrip)} mΩ · ${num((Rstrip / total) * 100)} %`} frac={Rstrip / total} color={C.copper} />
        <Bar label={t.bWelds} value={`${num(Rwelds)} mΩ · ${num((Rwelds / total) * 100)} %`} frac={Rwelds / total} color={C.ink} />
      </Section>

      <Section title={t.gain} hint={t.gainHint}>
        {weld.curve.map((c) => (
          <Bar
            key={c.pairs}
            label={t.pairs(c.pairs)}
            value={`${num(c.pct)} %`}
            frac={c.pct / maxPct}
            color={c.pct <= p.limit ? C.ok : C.bad}
            tick={p.limit / maxPct}
          />
        ))}
        <Text style={st.note}>
          ┆ {t.limit}: {lim} %
        </Text>
      </Section>

      <WeldSettings {...p} />

      <Section title={t.bWelds}>
        <View style={st.grid}>
          <Metric label={t.mDrop} value={`${num(neg.V_mV + pos.V_mV)} mV`} sub={t.mDropSub} />
          <Metric label={t.mHeat} value={`${num(weld.heatWelds_W)} W`} sub={t.mHeatSub(num(weld.heatCell_W))} />
          <Metric label={t.mR} value={`${num(Math.max(neg.R_mOhm, pos.R_mOhm))} mΩ`} />
          <Metric label={t.mHot} value={`+${num(Math.max(neg.dT_K, pos.dT_K), 2)} °C`} sub={t.mHotSub} />
        </View>
      </Section>

      <Section title={t.rulesTitle}>
        {t.rules.map((r, i) => (
          <View key={i} style={{ flexDirection: 'row', gap: 10 }}>
            <Text style={st.ruleN}>{i + 1}</Text>
            <View style={{ flex: 1 }}>
              <Text style={st.ruleT}>{r.t}</Text>
              <Text style={st.ruleD}>{r.d}</Text>
            </View>
          </View>
        ))}
      </Section>

      <Section title={t.basis}>
        <Text style={st.note}>{t.basisText}</Text>
        <View>
          <SourceLink id="spot" />
          <SourceLink id="eve30tear" />
          <SourceLink id="jp30mooch" />
          <SourceLink id="sandwich" />
          <SourceLink id="kweld" />
        </View>
      </Section>
    </View>
  );
}

function WeldSettings({
  pct,
  setPct,
  pctBad,
  R1,
  setR1,
  R1Bad,
  d,
}: Pick<Props, 'pct' | 'setPct' | 'pctBad' | 'R1' | 'setR1' | 'R1Bad' | 'd'>) {
  const t = d.weld;
  return (
    <Section title={t.settings} hint={t.settingsHint}>
      <Row>
        <Field label={t.pct} unit="%" value={pct} onChange={setPct} invalid={pctBad} />
        <Field label={t.R1} unit="mΩ" value={R1} onChange={setR1} placeholder={d.app.auto} invalid={R1Bad} />
      </Row>
    </Section>
  );
}

// ───────────── Dibujo del polo / terminal drawing ─────────────

const MAP = 142;

const stripTint = (m: MatId) =>
  m === 'cu' || m === 'brass'
    ? { backgroundColor: 'rgba(180,97,42,0.28)', borderColor: 'rgba(180,97,42,0.75)' }
    : { backgroundColor: 'rgba(120,125,130,0.25)', borderColor: 'rgba(90,95,100,0.7)' };

function WeldMap({
  end,
  title,
  pairs,
  mark,
  D,
  width,
  placement,
  matId,
}: { end: 'neg' | 'pos'; title: string; pairs: number } & Pick<Props, 'mark' | 'D' | 'width' | 'placement' | 'matId'>) {
  const k = MAP / (D * 1.12); // px por mm
  const c = MAP / 2;
  const disc = (diam: number, color: string, border: string) => (
    <View
      style={{
        position: 'absolute',
        left: c - (diam * k) / 2,
        top: c - (diam * k) / 2,
        width: diam * k,
        height: diam * k,
        borderRadius: (diam * k) / 2,
        backgroundColor: color,
        borderColor: border,
        borderWidth: 1.5,
      }}
    />
  );
  const dot = (x: number, y: number, size: number, color: string, key: string) => (
    <View
      key={key}
      style={{
        position: 'absolute',
        left: c + x * k - size / 2,
        top: c + y * k - size / 2,
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: color,
      }}
    />
  );
  const spots = weldLayout(pairs, end, mark, D, width, placement);
  return (
    <View style={{ alignItems: 'center', flex: 1 }} accessible accessibilityLabel={`${title}: ${pairs * 2}`}>
      <View style={{ width: MAP, height: MAP, overflow: 'hidden' }}>
        {disc(D, '#ECEAE6', '#B9B3A8')}
        {end === 'pos' ? disc(D * 0.62, '#DAD6CE', '#8F897E') : null}
        <View
          style={[
            { position: 'absolute', left: 0, width: MAP, height: width * k, top: c - (width * k) / 2, borderTopWidth: 1, borderBottomWidth: 1 },
            stripTint(matId),
          ]}
        />
        {end === 'neg' ? markDots(mark, D).map((q, i) => dot(q.x, q.y, 2.4, C.bad, `m${i}`)) : null}
        {spots.map((q, i) => dot(q.x, q.y, 1.15 * k, C.ink, `s${i}`))}
      </View>
      <Text style={st.mapTitle}>{title}</Text>
    </View>
  );
}

function markDots(mark: WeldMark, D: number): { x: number; y: number }[] {
  const r = markRadius(mark, D);
  const out: { x: number; y: number }[] = [];
  if (mark === 'circle') {
    for (let i = 0; i < 60; i++) out.push({ x: r * Math.cos((i * Math.PI) / 30), y: r * Math.sin((i * Math.PI) / 30) });
  } else if (mark === 'arcs') {
    for (const mid of [90, 210, 330])
      for (let a = -36; a <= 36; a += 5) {
        const q = ((mid + a) * Math.PI) / 180;
        out.push({ x: r * Math.cos(q), y: -r * Math.sin(q) });
      }
  } else if (mark === 'spiral') {
    for (let i = 0; i <= 70; i++) {
      const f = Math.sqrt(i / 70);
      out.push({ x: r * f * Math.cos(f * 5 * Math.PI), y: r * f * Math.sin(f * 5 * Math.PI) });
    }
  }
  return out;
}

function Legend({ swatch, text }: { swatch: ReactNode; text: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      {swatch}
      <Text style={st.note}>{text}</Text>
    </View>
  );
}

function Bar({ label, value, frac, color, tick }: { label: string; value: string; frac: number; color: string; tick?: number }) {
  const pc = Math.max(0.8, Math.min(100, frac * 100));
  return (
    <View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8, marginBottom: 4 }}>
        <Text style={st.barLabel}>{label}</Text>
        <Text style={st.barVal}>{value}</Text>
      </View>
      <View style={st.barBg}>
        <View style={{ height: 8, borderRadius: 4, width: `${pc}%`, backgroundColor: color }} />
        {tick !== undefined ? <View style={[st.tick, { left: `${Math.min(99.5, tick * 100)}%` }]} /> : null}
      </View>
    </View>
  );
}

function Metric({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <View style={st.metric}>
      <Text style={st.metricLabel}>{label}</Text>
      <Text style={st.metricVal}>{value}</Text>
      {sub ? <Text style={st.metricSub}>{sub}</Text> : null}
    </View>
  );
}

const st = StyleSheet.create({
  hero: { backgroundColor: C.ink, borderRadius: 16, padding: 18 },
  heroKicker: { color: '#D9A77F', fontSize: 11, letterSpacing: 1.6, fontWeight: '800' },
  heroBig: { color: '#fff', fontSize: 28, lineHeight: 36, fontWeight: '800', fontFamily: MONO, marginTop: 4 },
  heroSub: { color: '#E9E4DC', fontSize: 14, marginTop: 4 },
  heroLine: { height: StyleSheet.hairlineWidth, backgroundColor: '#4A4640', marginVertical: 12 },
  heroMeta: { color: '#BDB6AA', fontSize: 12.5, lineHeight: 19 },
  box: { borderWidth: 1, borderRadius: 12, padding: 12, gap: 4 },
  warn: { color: C.warn, lineHeight: 19 },
  note: { fontSize: 12.5, color: C.muted, lineHeight: 18 },
  mapTitle: { fontSize: 12.5, fontWeight: '700', color: C.ink, marginTop: 6 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 4 },
  lgDot: { width: 8, height: 8, borderRadius: 4 },
  lgStrip: { width: 18, height: 9, borderTopWidth: 1, borderBottomWidth: 1 },
  barLabel: { fontSize: 13, fontWeight: '700', color: C.ink, flexShrink: 1 },
  barVal: { fontSize: 13, fontFamily: MONO, color: C.ink },
  barBg: { height: 8, backgroundColor: C.mathBg, borderRadius: 4 },
  tick: { position: 'absolute', top: -3, bottom: -3, width: 2, backgroundColor: C.ink },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -5 },
  metric: { width: '50%', padding: 5 },
  metricLabel: { fontSize: 11.5, color: C.muted, fontWeight: '600' },
  metricVal: { fontSize: 17, fontWeight: '800', fontFamily: MONO, marginTop: 2, color: C.ink },
  metricSub: { fontSize: 11, color: C.muted, marginTop: 1 },
  ruleN: { width: 20, fontSize: 15, fontWeight: '800', color: C.copper, fontFamily: MONO },
  ruleT: { fontSize: 14, fontWeight: '700', color: C.ink },
  ruleD: { fontSize: 13, color: C.muted, lineHeight: 19, marginTop: 2 },
});
