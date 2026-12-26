/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULTS, Inputs } from '../src/calc/engine';
import { computeWeld, markRadius, pairCaps, WELD_DEFAULTS, WeldInputs, weldLayout } from '../src/calc/weld';
import { cellIR, cellLoadLevel, CELLS, SOURCES, WeldMark } from '../src/calc/cells';
import { DICTS, LANGS } from '../src/i18n';
const D = DICTS.en;

const tabless: Inputs = { ...DEFAULTS, cellIR_mOhm: 5, S: 6, P: 1, Icont: 40, Ipeak: 60 };
const W = (o: Partial<WeldInputs> = {}): WeldInputs => ({ ...WELD_DEFAULTS, ...o });
const R1 = (inp: Inputs) => computeWeld(inp, W(), D)!;

// Resistencia añadida por celda (los dos polos) medida con 1–4 pares, en mΩ (SternWake, JP40).
const MEASURED: [string, Partial<Inputs>, number[], number][] = [
  ['Cu 0,2 + inox', { matId: 'cu', stockT_mm: 0.2, auxOn: true }, [0.385, 0.275, 0.15, 0.12], 0.25],
  ['Cu 0,15', { matId: 'cu', stockT_mm: 0.15, auxOn: false, width_mm: 8 }, [0.75, 0.6, 0.43, 0.36], 0.15],
  ['Ni 0,15', { matId: 'ni', stockT_mm: 0.15, auxOn: false, width_mm: 8 }, [2.83, 2.33, 1.98, 1.65], 0.15],
];
for (const [name, over, meas, tol] of MEASURED) {
  test(`el modelo reproduce las medidas: ${name}`, () => {
    const r = R1({ ...tabless, ...over });
    meas.forEach((m, i) => {
      const model = (r.curve[i].pct / 100) * tabless.cellIR_mOhm;
      assert.ok(Math.abs(model - m) <= tol * m, `${i + 1} pares: modelo ${model.toFixed(3)} vs medido ${m}`);
    });
  });
}

test('sándwich de cobre 0,2 en celda de 5 mΩ: 3 pares bastan para el 5 %', () => {
  const r = R1(tabless);
  assert.equal(r.neg.pairs, 3);
  assert.equal(r.pos.pairs, 3);
  assert.ok(r.ok && r.pct < 5, `${r.pct}`);
});

test('níquel 0,15 es cuello de botella en una tabless y lo dice', () => {
  const r = R1({ ...tabless, matId: 'ni', stockT_mm: 0.15, auxOn: false });
  assert.equal(r.ok, false);
  assert.ok(r.warnings.includes(D.weldEngine.wNickel));
  assert.deepEqual([r.neg.pairs, r.pos.pairs], [r.caps.neg, r.caps.pos]);
});

test('usa los pares mínimos que cumplen, sin pasar de los que caben', () => {
  for (const pct of [2, 2.5, 3, 4, 5, 8]) {
    const r = computeWeld(tabless, W({ pct }), D)!;
    assert.ok(r.neg.pairs <= r.caps.neg && r.pos.pairs <= r.caps.pos);
    if (!r.ok) assert.deepEqual([r.neg.pairs, r.pos.pairs], [r.caps.neg, r.caps.pos]);
    else assert.ok(r.pct <= pct + 1e-9);
  }
});

test('la medida propia sustituye a la referencia', () => {
  const r = computeWeld(tabless, W({ R1meas_mOhm: 0.1 }), D)!;
  assert.equal(r.R1_mOhm, 0.1);
});

test('juntar los puntos penaliza salvo en espiral central (y ahí avisa)', () => {
  const s = computeWeld(tabless, W({ mark: 'arcs' }), D)!;
  const b = computeWeld(tabless, W({ mark: 'arcs', placement: 'bunched', pct: 50 }), D)!;
  assert.ok(b.Rtot_mOhm > s.Rtot_mOhm);
  const sp = computeWeld(tabless, W({ mark: 'spiral', placement: 'bunched' }), D)!;
  assert.ok(sp.warnings.includes(D.weldEngine.wOnMark));
});

test('balance: P = I²R y ΔT = V²/(8LT)', () => {
  const r = R1(tabless);
  assert.ok(Math.abs(r.heatWelds_W - (40 * 40 * r.Rtot_mOhm) / 1000) < 1e-9);
  const V = (60 * r.neg.R_mOhm) / 1000;
  assert.ok(Math.abs(r.neg.dT_K - V ** 2 / (8 * 2.44e-8 * 333.15)) < 1e-9);
});

test('cable: no hay cálculo de soldaduras', () => assert.equal(computeWeld({ ...tabless, kind: 'wire' }, W(), D), null));

test('dibujo: puntos dentro de la tira y de la celda, separados y lejos de la marca de fábrica', () => {
  for (const [fmt, dia] of [['18650', 18.4], ['21700', 21.2]] as const)
    for (const width of [6, 8, 10, 12, 20])
      for (const end of ['neg', 'pos'] as const)
        for (const mark of ['spiral', 'arcs', 'circle', 'unknown'] as WeldMark[])
          for (let n = 1; n <= pairCaps(fmt, width)[end]; n++) {
            const s = weldLayout(n, end, mark, dia, width, 'spread');
            const id = `${fmt} ${width} ${end} ${mark} ${n}`;
            assert.equal(s.length, 2 * n, id);
            for (const p of s) {
              assert.ok(Math.abs(p.y) <= width / 2 - 0.3, `${id}: fuera de la tira`);
              const r = Math.hypot(p.x, p.y);
              assert.ok(r < dia * (end === 'pos' ? 0.31 : 0.45), `${id}: fuera del polo`);
              const m = markRadius(mark, dia);
              if (end === 'neg' && mark === 'spiral') assert.ok(r > m + 1.2, `${id}: sobre la espiral`);
              if (end === 'neg' && (mark === 'arcs' || mark === 'circle')) assert.ok(r < m - 1.2, `${id}: sobre la marca`);
            }
            for (let i = 0; i < s.length; i++)
              for (let j = i + 1; j < s.length; j++)
                assert.ok(Math.hypot(s[i].x - s[j].x, s[i].y - s[j].y) > 1.3, `${id}: puntos pisados`);
          }
});

test('base de datos: ids únicos, fuentes que existen y valores plausibles', () => {
  assert.equal(new Set(CELLS.map((c) => c.id)).size, CELLS.length);
  for (const c of CELLS) {
    assert.ok(c.src.length > 0 && c.src.every((x) => SOURCES[x].url.startsWith('https://')), c.id);
    if (c.I !== null) assert.ok(c.iBasis, `${c.id}: falta de dónde sale la continua`);
    if (c.I !== null && c.iHot !== null) assert.ok(c.iHot >= c.I, c.id);
    assert.ok(cellIR(c).value > 0 && cellIR(c).value < 10, c.id);
    if (c.mass !== null) {
      const whkg = (c.cap_mAh * c.V) / c.mass;
      assert.ok(whkg > 195 && whkg < 300, `${c.id}: ${whkg.toFixed(0)} Wh/kg`);
    }
  }
});

test('carga por celda: ok, limitada por temperatura o excesiva', () => {
  const jp40 = CELLS.find((c) => c.id === 'jp40')!; // 45 A / 60 A con corte
  assert.deepEqual([30, 45, 50, 60, 61].map((i) => cellLoadLevel(jp40, i)), ['ok', 'ok', 'hot', 'hot', 'over']);
  const rs50 = CELLS.find((c) => c.id === 'rs50')!; // solo 70 A con corte
  assert.deepEqual([30, 40, 71].map((i) => cellLoadLevel(rs50, i)), ['ok', 'hot', 'over']);
});

test('todos los idiomas: mismas reglas y sin textos rotos', () => {
  for (const l of LANGS) {
    const d = DICTS[l];
    assert.equal(d.weld.rules.length, D.weld.rules.length, l);
    for (const inp of [tabless, { ...tabless, matId: 'ni' as const, auxOn: false }, { ...tabless, matId: 'al' as const }, { ...tabless, stockT_mm: 0.3 }])
      for (const w of [W(), W({ placement: 'bunched', mark: 'arcs' }), W({ R1meas_mOhm: 0.2, fmt: '46xx' })]) {
        const r = computeWeld(inp, w, d)!;
        const ref = computeWeld(inp, w, D)!;
        assert.equal(r.pct, ref.pct);
        for (const x of [...r.warnings, ...r.steps.flatMap((s) => [s.label, s.expr])])
          assert.ok(x && !/undefined|NaN/.test(x), `${l}: ${x}`);
      }
  }
});
