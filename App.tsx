import { ComponentRef, useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { compute, ConductorKind, DEFAULTS, Inputs, Result } from './src/calc/engine';
import { CELL_FORMATS, COOLING_PRESETS, MATERIALS, MatId, materialById } from './src/calc/materials';
import { num, parseNum, setDecimal } from './src/calc/format';
import { Cell, cellById, CellFormat, cellIR, WeldMark } from './src/calc/cells';
import { computeWeld, Placement, WELD_DEFAULTS, WeldResult } from './src/calc/weld';
import { DICTS, Dict, Lang, LANGS, detectLang, saveLang } from './src/i18n';
import { C, MONO } from './src/ui/theme';
import { Chips, Collapsible, Field, MathBlock, Row, Section, Toggle } from './src/ui/controls';
import { cellLoadWarning, CellsView } from './src/ui/CellsView';
import { WeldView } from './src/ui/WeldView';

// ───────────── Estado del formulario (texto, para admitir “0,” mientras se escribe) ─────────────

type CellFmt = '18650' | '21700' | '26650' | '4680' | 'custom';
type Cooling = 'closed' | 'open' | 'flow' | 'custom';

type Form = {
  S: string;
  P: string;
  cellIR: string;
  cellV: string;
  cellFmt: CellFmt;
  cellDiam: string;
  gap: string;
  extraLen: string;
  pathOverride: string;
  Icont: string;
  Ipeak: string;
  tPeak: string;
  kind: ConductorKind;
  matId: MatId;
  width: string;
  nParallel: string;
  auxOn: boolean;
  auxMatId: MatId;
  auxT: string;
  stockT: string;
  thermalMode: 'welded' | 'free';
  cooling: Cooling;
  h: string;
  segLen: string;
  Tcell: string;
  Ta: string;
  TmaxCont: string;
  TmaxPeak: string;
  pct: string;
  // Celda elegida de la base de datos y soldaduras
  cellId: string | null;
  wMark: WeldMark;
  wPlace: Placement;
  wPct: string;
  wR1: string;
};

type NumKey = { [K in keyof Form]: Form[K] extends string ? (K extends 'cellFmt' | 'cooling' | 'kind' | 'matId' | 'auxMatId' | 'thermalMode' | 'wMark' | 'wPlace' ? never : K) : never }[keyof Form];

const NUM_KEYS: NumKey[] = [
  'S', 'P', 'cellIR', 'cellV', 'cellDiam', 'gap', 'extraLen', 'pathOverride', 'Icont', 'Ipeak', 'tPeak',
  'width', 'nParallel', 'auxT', 'stockT', 'h', 'segLen', 'Tcell', 'Ta', 'TmaxCont', 'TmaxPeak', 'pct',
  'wPct', 'wR1',
];

const s = (v: number) => String(v);

const INITIAL: Form = {
  S: s(DEFAULTS.S),
  P: s(DEFAULTS.P),
  cellIR: s(DEFAULTS.cellIR_mOhm),
  cellV: s(DEFAULTS.cellV),
  cellFmt: '21700',
  cellDiam: s(DEFAULTS.cellDiam_mm),
  gap: s(DEFAULTS.gap_mm),
  extraLen: s(DEFAULTS.extraLen_mm),
  pathOverride: '',
  Icont: s(DEFAULTS.Icont),
  Ipeak: s(DEFAULTS.Ipeak),
  tPeak: s(DEFAULTS.tPeak),
  kind: DEFAULTS.kind,
  matId: DEFAULTS.matId,
  width: s(DEFAULTS.width_mm),
  nParallel: s(DEFAULTS.nParallel),
  auxOn: DEFAULTS.auxOn,
  auxMatId: DEFAULTS.auxMatId,
  auxT: s(DEFAULTS.auxT_mm),
  stockT: s(DEFAULTS.stockT_mm),
  thermalMode: DEFAULTS.thermalMode,
  cooling: 'closed',
  h: s(DEFAULTS.h),
  segLen: '',
  Tcell: s(DEFAULTS.Tcell),
  Ta: s(DEFAULTS.Ta),
  TmaxCont: s(DEFAULTS.TmaxCont),
  TmaxPeak: s(DEFAULTS.TmaxPeak),
  pct: s(DEFAULTS.bottleneckPct),
  cellId: null,
  wMark: WELD_DEFAULTS.mark,
  wPlace: WELD_DEFAULTS.placement,
  wPct: s(WELD_DEFAULTS.pct),
  wR1: '',
};

const weldFormat = (fmt: CellFmt): CellFormat | null =>
  fmt === '18650' || fmt === '21700' ? fmt : fmt === '4680' ? '46xx' : null;

/** Cambia el separador decimal de todos los campos numéricos. */
function localizeForm(f: Form, sep: string): Form {
  const out = { ...f };
  for (const k of NUM_KEYS) out[k] = f[k].replace(/[.,]/g, sep);
  return out;
}

const optional = (str: string) => (str.trim() === '' ? null : parseNum(str));

function toInputs(f: Form): { inp: Inputs; bad: Set<NumKey> } {
  const bad = new Set<NumKey>();
  const n = (k: NumKey) => {
    const v = parseNum(f[k]);
    if (isNaN(v)) bad.add(k);
    return v;
  };
  const o = (k: NumKey) => {
    const v = optional(f[k]);
    if (v !== null && isNaN(v)) bad.add(k);
    return v;
  };
  const inp: Inputs = {
    S: Math.round(n('S')),
    P: Math.round(n('P')),
    cellIR_mOhm: n('cellIR'),
    cellV: n('cellV'),
    cellDiam_mm: n('cellDiam'),
    gap_mm: n('gap'),
    extraLen_mm: n('extraLen'),
    pathOverride_mm: o('pathOverride'),
    Icont: n('Icont'),
    Ipeak: n('Ipeak'),
    tPeak: n('tPeak'),
    kind: f.kind,
    matId: f.matId,
    width_mm: n('width'),
    nParallel: Math.max(1, Math.round(n('nParallel'))),
    auxOn: f.auxOn,
    auxMatId: f.auxMatId,
    auxT_mm: n('auxT'),
    stockT_mm: n('stockT'),
    thermalMode: f.thermalMode,
    segLen_mm: o('segLen'),
    Tcell: n('Tcell'),
    Ta: n('Ta'),
    TmaxCont: n('TmaxCont'),
    TmaxPeak: n('TmaxPeak'),
    h: n('h'),
    bottleneckPct: n('pct'),
  };
  return { inp, bad };
}

// ───────────── App ─────────────

type Tab = 'cells' | 'in' | 'res' | 'weld' | 'math';
const TABS: Tab[] = ['cells', 'in', 'res', 'weld', 'math'];
type SetF = <K extends keyof Form>(k: K) => (v: Form[K]) => void;

export default function App() {
  const [lang, setLangState] = useState<Lang>(detectLang);
  const d = DICTS[lang];
  setDecimal(d.decimal);

  const [f, setF] = useState<Form>(() => localizeForm(INITIAL, DICTS[lang].decimal));
  const [tab, setTab] = useState<Tab>('in');
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);

  const setLang = (l: Lang) => {
    setLangState(l);
    saveLang(l);
    setF((p) => localizeForm(p, DICTS[l].decimal));
  };

  const set: SetF = (k) => (v) => setF((p) => ({ ...p, [k]: v }));

  const { res, weld, weldLimit, bad } = useMemo(() => {
    setDecimal(d.decimal);
    const { inp, bad } = toInputs(f);
    const p = parseNum(f.wPct);
    const weldLimit = p > 0 ? p : WELD_DEFAULTS.pct;
    if (bad.size) return { res: null as Result | null, weld: null as WeldResult | null, weldLimit, bad };
    const R1 = optional(f.wR1);
    const weld = computeWeld(
      inp,
      { pct: weldLimit, placement: f.wPlace, mark: f.wMark, fmt: weldFormat(f.cellFmt), R1meas_mOhm: R1 !== null && R1 > 0 ? R1 : null },
      d,
    );
    return { res: compute(inp, d), weld, weldLimit, bad };
  }, [f, d]);

  const cell = cellById(f.cellId);
  const Icell = parseNum(f.Icont) / Math.round(parseNum(f.P));
  const loadWarning = cellLoadWarning(cell, Icell, d);

  const applyCell = (c: Cell) => {
    setF((p) => ({
      ...p,
      cellId: c.id,
      cellFmt: c.fmt === '46xx' ? '4680' : c.fmt,
      cellDiam: num(c.d, 6),
      cellIR: num(cellIR(c).value, 6),
      cellV: num(c.V, 6),
      wMark: c.mark,
    }));
    goto('in');
  };

  const badList = [...bad].map((k) => d.app.fields[k] ?? k);
  const errors = badList.length ? [d.app.check(badList.join(', '))] : (res?.errors ?? []);

  const goto = (t: Tab) => {
    setTab(t);
    scroll.current?.scrollTo({ y: 0, animated: false });
  };

  return (
    <SafeAreaProvider>
      <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top', 'left', 'right']}>
        <StatusBar style="dark" />
        <View style={st.header}>
          <View style={st.topRow}>
            <Text style={st.kicker}>{d.app.kicker}</Text>
            <View style={st.langs}>
              {LANGS.map((l) => (
                <Pressable
                  key={l}
                  onPress={() => setLang(l)}
                  style={[st.lang, l === lang && st.langOn]}
                  accessibilityRole="button"
                  accessibilityLabel={DICTS[l].langName}
                  accessibilityState={{ selected: l === lang }}
                  hitSlop={4}
                >
                  <Text style={[st.langText, l === lang && st.langTextOn]}>{l.toUpperCase()}</Text>
                </Pressable>
              ))}
            </View>
          </View>
          <Text style={st.title}>{d.app.title}</Text>
          <View style={st.tabs}>
            {TABS.map((id) => (
              <Pressable key={id} onPress={() => goto(id)} style={[st.tab, tab === id && st.tabOn]}>
                <Text style={[st.tabText, tab === id && st.tabTextOn]} numberOfLines={1} adjustsFontSizeToFit>
                  {d.app.tabs[id]}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>

        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView
            ref={scroll}
            contentContainerStyle={st.body}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
          >
            {tab === 'cells' && <CellsView selected={f.cellId} onUse={applyCell} d={d} />}
            {tab === 'in' && (
              <InputsView f={f} set={set} bad={bad} d={d} cell={cell} loadWarning={loadWarning} onPickCell={() => goto('cells')} />
            )}
            {tab === 'res' && <ResultView res={res} errors={errors} f={f} d={d} loadWarning={loadWarning} />}
            {tab === 'weld' &&
              (f.kind !== 'strip' ? (
                <Section title={d.app.tabs.weld}>
                  <Text style={st.note}>{d.weld.wireOnly}</Text>
                </Section>
              ) : errors.length || !res || !weld ? (
                <Errors errors={errors.length ? errors : [d.app.noResult]} />
              ) : (
                <WeldView
                  weld={weld}
                  res={res}
                  S={Math.round(parseNum(f.S))}
                  P={Math.round(parseNum(f.P))}
                  D={parseNum(f.cellDiam)}
                  width={parseNum(f.width)}
                  matId={f.matId}
                  is46={weldFormat(f.cellFmt) === '46xx'}
                  mark={f.wMark}
                  setMark={set('wMark')}
                  placement={f.wPlace}
                  setPlacement={set('wPlace')}
                  limit={weldLimit}
                  pct={f.wPct}
                  setPct={set('wPct')}
                  pctBad={!(parseNum(f.wPct) > 0)}
                  R1={f.wR1}
                  setR1={set('wR1')}
                  R1Bad={f.wR1.trim() !== '' && !(parseNum(f.wR1) > 0)}
                  d={d}
                />
              ))}
            {tab === 'math' && <MathView res={res} weld={weld} errors={errors} f={f} d={d} />}
          </ScrollView>
          <SummaryBar res={res} errors={errors} onPress={() => goto(tab === 'res' && f.kind === 'strip' ? 'weld' : tab === 'res' || tab === 'weld' ? 'math' : 'res')}
            weldNext={f.kind === 'strip'} tab={tab} d={d} />
        </KeyboardAvoidingView>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

// ───────────── Entradas ─────────────

function InputsView({
  f,
  set,
  bad,
  d,
  cell,
  loadWarning,
  onPickCell,
}: {
  f: Form;
  set: SetF;
  bad: Set<NumKey>;
  d: Dict;
  cell: Cell | null;
  loadWarning: string | null;
  onPickCell: () => void;
}) {
  const a = d.app;
  const strip = f.kind === 'strip';
  const welded = f.thermalMode === 'welded';
  const matOpts = MATERIALS.map((m) => ({ id: m.id, label: d.materials[m.id].chip }));
  const mat = materialById(f.matId);
  const matText = d.materials[f.matId];
  const autoPath = (parseNum(f.S) - 1) * (parseNum(f.cellDiam) + parseNum(f.gap)) + parseNum(f.extraLen);

  return (
    <View style={{ gap: 12 }}>
      <Section title={a.pack} hint={a.packHint}>
        <Pressable onPress={onPickCell} style={st.pick} accessibilityRole="button">
          <View style={{ flex: 1 }}>
            <Text style={st.pickLabel}>{d.cells.packCell}</Text>
            <Text style={st.pickVal}>{cell ? `${cell.brand} ${cell.model} · ${num(cell.cap_mAh / 1000)} Ah` : d.cells.choose}</Text>
          </View>
          <Text style={st.sumGo}>{cell ? d.cells.change : '→'}</Text>
        </Pressable>
        <Row>
          <Field label={a.series} value={f.S} onChange={set('S')} invalid={bad.has('S')} />
          <Field label={a.parallel} value={f.P} onChange={set('P')} invalid={bad.has('P')} />
        </Row>
        <Chips<CellFmt>
          label={a.cellFormat}
          options={[...CELL_FORMATS.map((c) => ({ id: c.id as CellFmt, label: c.id })), { id: 'custom', label: a.other }]}
          value={f.cellFmt}
          onChange={(v) => {
            set('cellFmt')(v);
            set('cellId')(null);
            set('wMark')('unknown');
            const cf = CELL_FORMATS.find((c) => c.id === v);
            if (cf) set('cellDiam')(num(cf.d, 6));
          }}
        />
        <Row>
          <Field
            label={a.cellDiam}
            unit="mm"
            value={f.cellDiam}
            onChange={(v) => {
              set('cellDiam')(v);
              set('cellFmt')('custom');
            }}
            invalid={bad.has('cellDiam')}
          />
          <Field label={a.gap} unit="mm" value={f.gap} onChange={set('gap')} invalid={bad.has('gap')} />
        </Row>
        <Row>
          <Field label={a.cellIR} unit="mΩ" value={f.cellIR} onChange={set('cellIR')} invalid={bad.has('cellIR')} />
          <Field label={a.cellV} unit="V" value={f.cellV} onChange={set('cellV')} invalid={bad.has('cellV')} />
        </Row>
      </Section>

      <Section title={a.current} hint={a.currentHint}>
        <Row>
          <Field label={a.cont} unit="A" value={f.Icont} onChange={set('Icont')} invalid={bad.has('Icont')} />
          <Field label={a.peak} unit="A" value={f.Ipeak} onChange={set('Ipeak')} invalid={bad.has('Ipeak')} />
          <Field label={a.peakDur} unit="s" value={f.tPeak} onChange={set('tPeak')} invalid={bad.has('tPeak')} />
        </Row>
        {loadWarning ? <Text style={[st.note, { color: C.warn }]}>{loadWarning}</Text> : null}
      </Section>

      <Section title={a.conductor}>
        <Chips<ConductorKind>
          label={a.type}
          options={[
            { id: 'strip', label: a.strip },
            { id: 'wire', label: a.wire },
          ]}
          value={f.kind}
          onChange={(v) => {
            set('kind')(v);
            set('thermalMode')(v === 'strip' ? 'welded' : 'free');
          }}
        />
        <Chips<MatId> label={a.material} options={matOpts} value={f.matId} onChange={set('matId')} />
        <Text style={st.note}>
          {matText.name} · ρ₂₀ = {num(mat.rho20 * 1e8, 4)}·10⁻⁸ Ω·m · α = {num(mat.alpha, 3)} /K · k = {mat.k} W/(m·K). {matText.note}
        </Text>
        {strip ? (
          <>
            <Row>
              <Field label={a.width} unit="mm" value={f.width} onChange={set('width')} invalid={bad.has('width')} />
              <Field label={a.stockT} unit="mm" value={f.stockT} onChange={set('stockT')} invalid={bad.has('stockT')} />
              <Field label={a.stripsPar} value={f.nParallel} onChange={set('nParallel')} invalid={bad.has('nParallel')} />
            </Row>
            <Toggle label={a.auxToggle} value={f.auxOn} onChange={set('auxOn')} />
            {f.auxOn ? (
              <>
                <Chips<MatId> label={a.auxMat} options={matOpts} value={f.auxMatId} onChange={set('auxMatId')} />
                <Row>
                  <Field label={a.auxT} unit="mm" value={f.auxT} onChange={set('auxT')} invalid={bad.has('auxT')} />
                  <View style={{ flex: 1 }} />
                </Row>
              </>
            ) : null}
          </>
        ) : (
          <Row>
            <Field label={a.wiresPar} value={f.nParallel} onChange={set('nParallel')} invalid={bad.has('nParallel')} />
            <View style={{ flex: 1 }} />
          </Row>
        )}
      </Section>

      <Section title={a.thermal} hint={welded ? a.thermalHintWelded : a.thermalHintFree}>
        <Chips<'welded' | 'free'>
          label={a.model}
          options={[
            { id: 'welded', label: a.welded },
            { id: 'free', label: a.free },
          ]}
          value={f.thermalMode}
          onChange={set('thermalMode')}
        />
        <Chips<Cooling>
          label={a.env}
          options={[
            ...COOLING_PRESETS.map((c) => ({ id: c.id as Cooling, label: `${a.cooling[c.id]} · ${c.h}` })),
            { id: 'custom', label: a.other },
          ]}
          value={f.cooling}
          onChange={(v) => {
            set('cooling')(v);
            const p = COOLING_PRESETS.find((c) => c.id === v);
            if (p) set('h')(num(p.h, 6));
          }}
        />
        <Row>
          <Field
            label="h"
            unit="W/m²K"
            value={f.h}
            onChange={(v) => {
              set('h')(v);
              set('cooling')('custom');
            }}
            invalid={bad.has('h')}
          />
          <Field label={a.Ta} unit="°C" value={f.Ta} onChange={set('Ta')} invalid={bad.has('Ta')} />
        </Row>
        <Row>
          <Field label={a.TmaxCont} unit="°C" value={f.TmaxCont} onChange={set('TmaxCont')} invalid={bad.has('TmaxCont')} />
          <Field label={a.TmaxPeak} unit="°C" value={f.TmaxPeak} onChange={set('TmaxPeak')} invalid={bad.has('TmaxPeak')} />
        </Row>
        {welded ? (
          <Row>
            <Field label={a.Tcell} unit="°C" value={f.Tcell} onChange={set('Tcell')} invalid={bad.has('Tcell')} />
            <Field
              label={a.segLen}
              unit="mm"
              value={f.segLen}
              onChange={set('segLen')}
              placeholder={num(parseNum(f.cellDiam) + parseNum(f.gap))}
              invalid={bad.has('segLen')}
            />
          </Row>
        ) : null}
      </Section>

      <Section title={a.bottleneck} hint={a.bottleneckHint}>
        <Row>
          <Field label={a.pct} unit="%" value={f.pct} onChange={set('pct')} invalid={bad.has('pct')} />
          <Field label={a.extraLen} unit="mm" value={f.extraLen} onChange={set('extraLen')} invalid={bad.has('extraLen')} />
        </Row>
        <Row>
          <Field
            label={a.pathManual}
            unit="mm"
            value={f.pathOverride}
            onChange={set('pathOverride')}
            placeholder={`${a.auto}: ${num(autoPath)}`}
            invalid={bad.has('pathOverride')}
          />
          <View style={{ flex: 1 }} />
        </Row>
      </Section>
      <Text style={[st.note, { textAlign: 'center', marginTop: 4 }]}>{a.recalcNote}</Text>
    </View>
  );
}

// ───────────── Resultado ─────────────

function Errors({ errors }: { errors: string[] }) {
  return (
    <View style={[st.box, { backgroundColor: C.badSoft, borderColor: C.bad }]}>
      {errors.map((e, i) => (
        <Text key={i} style={{ color: C.bad, fontWeight: '600' }}>
          {e}
        </Text>
      ))}
    </View>
  );
}

function ResultView({
  res,
  errors,
  f,
  d,
  loadWarning,
}: {
  res: Result | null;
  errors: string[];
  f: Form;
  d: Dict;
  loadWarning: string | null;
}) {
  const a = d.app;
  if (errors.length || !res || !res.final) return <Errors errors={errors.length ? errors : [a.noResult]} />;
  const fin = res.final;
  const strip = f.kind === 'strip';
  const matShort = d.materials[f.matId].short;
  const maxX = Math.max(...res.criteria.filter((c) => c.applies).map((c) => c.xReq), 1e-12);
  const pct = parseNum(f.pct);
  const unitX = strip ? 'mm' : 'mm Ø';
  const stock = num(parseNum(f.stockT));
  const areaReq = (Math.PI * res.xReq ** 2) / 4 * 1e6;
  const warnings = loadWarning ? [loadWarning, ...res.warnings] : res.warnings;

  return (
    <View style={{ gap: 12 }}>
      <View style={st.hero}>
        <Text style={st.heroKicker}>{a.youNeed}</Text>
        <Text style={st.heroBig}>
          {strip ? `${res.layers} × ${stock} mm` : res.awg ? `${res.awg} AWG` : `${num(areaReq)} mm²`}
        </Text>
        <Text style={st.heroSub}>{fin.description}</Text>
        <View style={st.heroLine} />
        <Text style={st.heroMeta}>
          {strip ? a.theoMinStrip(num(res.xReq * 1000, 3), matShort) : a.theoMinWire(num(areaReq, 3))}
          {!strip && res.metric_mm2 ? a.metric(num(res.metric_mm2)) : ''}
        </Text>
        <Text style={st.heroMeta}>{a.governs(res.limiting ? a.crit[res.limiting] : '—')}</Text>
      </View>

      <Section title={a.critTitle} hint={strip ? a.critHintStrip : a.critHintWire}>
        {res.criteria.map((c) => (
          <View key={c.id}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4, gap: 8 }}>
              <Text style={[st.critName, c.id === res.limiting && { color: C.copper }]}>{c.title}</Text>
              <Text style={st.critVal}>{c.applies ? `${num(c.xReq * 1000, 3)} ${unitX}` : a.notApplicable}</Text>
            </View>
            <View style={st.barBg}>
              <View
                style={[
                  st.bar,
                  { width: `${c.applies ? Math.max(2, (c.xReq / maxX) * 100) : 0}%` },
                  c.id === res.limiting && { backgroundColor: C.copper },
                ]}
              />
            </View>
          </View>
        ))}
      </Section>

      <Section title={a.withRec} hint={a.pathL(num(res.L_m * 1000))}>
        <View style={st.grid}>
          <Metric label={a.mRcond} value={`${num(fin.Rpath_mOhm, 3)} mΩ`} />
          <Metric
            label={a.mVsCells}
            value={`${num(fin.ratioPct, 3)} %`}
            tone={fin.ratioPct <= pct ? 'ok' : 'bad'}
            sub={a.mPack(num(fin.Rpack_mOhm, 3))}
          />
          <Metric label={a.mDrop} value={`${num(fin.dropCont_V * 1000, 3)} mV`} sub={a.mDropSub(num(fin.dropPeak_V * 1000, 3))} />
          <Metric label={a.mLoss} value={`${num(fin.lossCont_W, 3)} W`} sub={a.mLossSub(num(fin.lossPct, 2))} />
          <Metric
            label={a.mTeq}
            value={isFinite(fin.Teq) ? `${num(fin.Teq, 3)} °C` : a.mRunaway}
            tone={fin.Teq <= parseNum(f.TmaxCont) ? 'ok' : 'bad'}
          />
          <Metric
            label={a.mTpeak}
            value={isFinite(fin.TpeakEnd) ? `${num(fin.TpeakEnd, 3)} °C` : '—'}
            tone={fin.TpeakEnd <= Math.max(parseNum(f.TmaxPeak), parseNum(f.TmaxCont)) ? 'ok' : 'bad'}
          />
          <Metric label={a.mJ} value={`${num(fin.J_A_mm2, 3)} A/mm²`} sub={a.mArea(num(fin.areaTotal_mm2, 3))} />
          <Metric label={a.mRprime} value={`${num(fin.Rprime_mOhm_m, 3)} mΩ/m`} />
        </View>
      </Section>

      {res.perCell ? (
        <Section title={a.perCell} hint={a.perCellHint(num(res.perCell.I), num(res.perCell.Ipk))}>
          <Text style={st.big2}>
            {res.perCell.layers === null ? a.noSolution : `${res.perCell.layers} × ${stock} mm`}
            <Text style={st.note}>{'   '}{a.minThermal(num(res.perCell.xReq * 1000, 3))}</Text>
          </Text>
        </Section>
      ) : null}

      {res.stripBuy_m ? (
        <Section title={a.buy} hint={a.buyHint}>
          <Text style={st.big2}>
            {num(res.stripBuy_m.main, 3)} m <Text style={st.note}>{a.buyMain(matShort, stock, num(parseNum(f.width)))}</Text>
          </Text>
          {res.stripBuy_m.aux > 0 ? (
            <Text style={st.big2}>
              {num(res.stripBuy_m.aux, 3)} m <Text style={st.note}>{a.buyAux}</Text>
            </Text>
          ) : null}
        </Section>
      ) : null}

      {warnings.length ? (
        <View style={[st.box, { backgroundColor: C.warnSoft, borderColor: C.warn }]}>
          {warnings.map((w, i) => (
            <Text key={i} style={{ color: C.warn, lineHeight: 19 }}>
              • {w}
            </Text>
          ))}
        </View>
      ) : null}

      <Section title={a.assumptions}>
        <Text style={st.note}>{a.assumptionsText}</Text>
      </Section>
    </View>
  );
}

function Metric({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: 'ok' | 'bad' }) {
  const color = tone === 'ok' ? C.ok : tone === 'bad' ? C.bad : C.ink;
  return (
    <View style={st.metric}>
      <Text style={st.metricLabel}>{label}</Text>
      <Text style={[st.metricVal, { color }]}>{value}</Text>
      {sub ? <Text style={st.metricSub}>{sub}</Text> : null}
    </View>
  );
}

// ───────────── Matemática ─────────────

function MathView({
  res,
  weld,
  errors,
  f,
  d,
}: {
  res: Result | null;
  weld: WeldResult | null;
  errors: string[];
  f: Form;
  d: Dict;
}) {
  const a = d.app;
  if (errors.length || !res) return <Errors errors={errors.length ? errors : [a.noResult]} />;
  const unitX = f.kind === 'strip' ? 'mm' : 'mm Ø';
  return (
    <View style={{ gap: 12 }}>
      <Text style={st.note}>{a.mathIntro(f.kind)}</Text>
      <Collapsible title={a.pathTitle} badge={{ text: `${num(res.L_m * 1000)} mm`, tone: 'muted' }}>
        <MathBlock steps={res.Lsteps} />
      </Collapsible>
      {res.criteria.map((c) => (
        <Collapsible
          key={c.id}
          title={c.title}
          initiallyOpen={c.id === res.limiting}
          badge={{
            text: c.applies ? `${num(c.xReq * 1000, 3)} ${unitX}` : a.notApplicable,
            tone: c.id === res.limiting ? 'copper' : 'muted',
          }}
        >
          <MathBlock steps={c.steps} />
        </Collapsible>
      ))}
      {res.perCell ? (
        <Collapsible title={a.perCellMath} badge={{ text: `${num(res.perCell.xReq * 1000, 3)} mm`, tone: 'muted' }}>
          <MathBlock steps={res.perCell.steps} />
        </Collapsible>
      ) : null}
      {weld ? (
        <Collapsible title={d.weld.bWelds} badge={{ text: `${num(weld.pct)} %`, tone: weld.ok ? 'ok' : 'copper' }}>
          <MathBlock steps={weld.steps} />
        </Collapsible>
      ) : null}
      {res.final ? (
        <Collapsible title={a.recCheck} badge={{ text: 'OK', tone: 'ok' }}>
          <MathBlock
            steps={[
              { label: a.rcConfig, expr: res.final.description },
              {
                label: a.rcPath,
                expr: `R = R′·L = ${num(res.final.Rprime_mOhm_m, 4)} mΩ/m · ${num(res.L_m, 4)} m = ${num(res.final.Rpath_mOhm, 4)} mΩ\nR / R_pack = ${num(res.final.Rpath_mOhm, 4)} / ${num(res.final.Rpack_mOhm, 4)} = ${num(res.final.ratioPct, 3)} %`,
              },
              {
                label: a.rcDrop,
                expr: a.rcDropExpr(num(res.final.dropCont_V * 1000, 4), num(res.final.lossCont_W, 4), num(res.final.lossPct, 3)),
              },
              { label: a.rcTemps, expr: a.rcTempsExpr(num(res.final.Teq, 4), num(res.final.TpeakEnd, 4)) },
            ]}
          />
        </Collapsible>
      ) : null}
    </View>
  );
}

// ───────────── Barra inferior ─────────────

function SummaryBar({
  res,
  errors,
  onPress,
  weldNext,
  tab,
  d,
}: {
  res: Result | null;
  errors: string[];
  onPress: () => void;
  weldNext: boolean;
  tab: Tab;
  d: Dict;
}) {
  const a = d.app;
  const okRes = !errors.length && res && res.final && res.limiting;
  return (
    <SafeAreaView edges={['bottom']} style={st.barWrap}>
      <Pressable onPress={onPress} style={st.sumBar} accessibilityRole="button">
        <View style={{ flex: 1 }}>
          <Text style={st.sumKicker}>{okRes ? a.governs(a.crit[res!.limiting!]) : a.sumBad}</Text>
          <Text style={st.sumText} numberOfLines={2}>
            {okRes ? res!.final!.description : errors[0] ?? a.noResult}
          </Text>
        </View>
        <Text style={st.sumGo}>{tab === 'res' && weldNext ? a.goWeld : tab === 'res' || tab === 'weld' ? a.goMath : tab === 'math' ? a.goSummary : a.goView}</Text>
      </Pressable>
    </SafeAreaView>
  );
}

const st = StyleSheet.create({
  header: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 10, backgroundColor: C.bg },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  kicker: { fontSize: 11, letterSpacing: 1.6, color: C.copper, fontWeight: '800', flexShrink: 1 },
  langs: { flexDirection: 'row', gap: 2 },
  lang: { paddingHorizontal: 6, paddingVertical: 4, borderRadius: 6 },
  langOn: { backgroundColor: C.ink },
  langText: { fontSize: 11, fontWeight: '800', color: C.muted, fontFamily: MONO },
  langTextOn: { color: '#fff' },
  title: { fontSize: 21, fontWeight: '800', color: C.ink, marginTop: 4 },
  tabs: { flexDirection: 'row', backgroundColor: '#E8E2D8', borderRadius: 10, padding: 3, marginTop: 12 },
  tab: { flex: 1, paddingVertical: 8, borderRadius: 8, alignItems: 'center' },
  tabOn: { backgroundColor: C.card },
  pick: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: C.copper,
    borderRadius: 10,
    backgroundColor: C.copperSoft,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  pickLabel: { fontSize: 11.5, color: C.copper, fontWeight: '700' },
  pickVal: { fontSize: 15, color: C.ink, fontWeight: '800', marginTop: 1 },
  tabText: { fontSize: 12.5, fontWeight: '700', color: C.muted },
  tabTextOn: { color: C.ink },
  body: { padding: 16, paddingTop: 4, paddingBottom: 32 },
  note: { fontSize: 12.5, color: C.muted, lineHeight: 18, fontWeight: '400' },
  box: { borderWidth: 1, borderRadius: 12, padding: 12, gap: 4 },
  hero: { backgroundColor: C.ink, borderRadius: 16, padding: 18 },
  heroKicker: { color: '#D9A77F', fontSize: 11, letterSpacing: 1.6, fontWeight: '800' },
  heroBig: { color: '#fff', fontSize: 34, fontWeight: '800', fontFamily: MONO, marginTop: 4 },
  heroSub: { color: '#E9E4DC', fontSize: 14, marginTop: 4 },
  heroLine: { height: StyleSheet.hairlineWidth, backgroundColor: '#4A4640', marginVertical: 12 },
  heroMeta: { color: '#BDB6AA', fontSize: 12.5, lineHeight: 19 },
  critName: { fontSize: 13, fontWeight: '700', color: C.ink, flexShrink: 1 },
  critVal: { fontSize: 13, fontFamily: MONO, color: C.ink },
  barBg: { height: 8, backgroundColor: C.mathBg, borderRadius: 4, overflow: 'hidden' },
  bar: { height: 8, backgroundColor: C.faint, borderRadius: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -5 },
  metric: { width: '50%', padding: 5 },
  metricLabel: { fontSize: 11.5, color: C.muted, fontWeight: '600' },
  metricVal: { fontSize: 17, fontWeight: '800', fontFamily: MONO, marginTop: 2 },
  metricSub: { fontSize: 11, color: C.faint, marginTop: 1 },
  big2: { fontSize: 20, fontWeight: '800', color: C.ink, fontFamily: MONO },
  barWrap: { backgroundColor: C.card, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  sumBar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 10, gap: 10 },
  sumKicker: { fontSize: 11, color: C.copper, fontWeight: '800', letterSpacing: 0.5 },
  sumText: { fontSize: 14, color: C.ink, fontWeight: '700', marginTop: 1 },
  sumGo: { fontSize: 13, color: C.copper, fontWeight: '800' },
});
