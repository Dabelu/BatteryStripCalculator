/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compute, DEFAULTS, Inputs } from '../src/calc/engine';
import { materialById, rhoAt } from '../src/calc/materials';
import { DICTS, LANGS } from '../src/i18n';
const D = DICTS.en;

const close = (a: number, b: number, rel = 1e-4) =>
  assert.ok(Math.abs(a - b) <= rel * Math.abs(b), `${a} vs ${b}`);

const base: Inputs = { ...DEFAULTS, thermalMode: 'free', auxOn: false, matId: 'ni', width_mm: 8, Ipeak: 0, tPeak: 0 };

test('tira de un material: bisección = forma cerrada (térmico continuo)', () => {
  const r = compute(base, D);
  const ni = materialById('ni');
  const rho = rhoAt(ni, base.TmaxCont);
  const w = 0.008, I = base.Icont, h = base.h, dT = base.TmaxCont - base.Ta;
  const K = (I * I * rho) / (2 * w * h * dT);
  const t = (-w + Math.sqrt(w * w + 4 * K)) / 2;
  close(r.criteria[0].xReq, t);
});

test('cable: bisección = forma cerrada d³', () => {
  const inp: Inputs = { ...base, kind: 'wire', matId: 'cu', nParallel: 2 };
  const r = compute(inp, D);
  const cu = materialById('cu');
  const rho = rhoAt(cu, inp.TmaxCont);
  const Ie = inp.Icont / 2;
  const d = Math.cbrt((4 * Ie * Ie * rho) / (Math.PI ** 2 * inp.h * (inp.TmaxCont - inp.Ta)));
  close(r.criteria[0].xReq, d);
});

test('cuello de botella: t = ρL/(k·Rpack·n·w)', () => {
  const r = compute(base, D);
  const ni = materialById('ni');
  const rho = rhoAt(ni, base.TmaxCont);
  const L = ((base.S - 1) * (base.cellDiam_mm + base.gap_mm)) / 1000;
  const Rpack = (base.S * base.cellIR_mOhm) / 1000 / base.P;
  const t = (rho * L) / (0.1 * Rpack * 1 * 0.008);
  close(r.criteria[2].xReq, t);
});

test('pico corto ≈ adiabático', () => {
  const inp: Inputs = { ...base, matId: 'cu', Icont: 1, Ipeak: 200, tPeak: 0.05, TmaxPeak: 70 };
  const r = compute(inp, D);
  const x = r.criteria[1].xReq;
  const cu = materialById('cu');
  const A = 0.008 * x;
  // calentamiento adiabático con R' a Tpk: ΔT = I²·ρ/A · t / (A·cv)
  const T0 = r.criteria[1].steps.find(s => s.label.startsWith('Starting temperature'));
  assert.ok(T0);
  const dT = (200 * 200 * rhoAt(cu, 70) / A) * 0.05 / (A * cu.cv);
  // T0 ≈ 25 (1 A); final = 70
  assert.ok(Math.abs(25 + dT - 70) < 1.0, `adiabático da ${25 + dT}`);
});

test('recomendación cumple todos los criterios', () => {
  const r = compute(DEFAULTS, D);
  assert.ok(r.ok && r.final);
  assert.ok(r.final!.Teq <= DEFAULTS.TmaxCont + 1e-6, `Teq ${r.final!.Teq}`);
  assert.ok(r.final!.TpeakEnd <= DEFAULTS.TmaxPeak + 1e-6, `Tpk ${r.final!.TpeakEnd}`);
  assert.ok(r.final!.ratioPct <= DEFAULTS.bottleneckPct + 1e-6, `ratio ${r.final!.ratioPct}`);
  console.log(r.final, 'layers', r.layers, 'limiting', r.limiting, r.criteria.map(c => c.xReq*1000));
});

test('resistencia de tira níquel 0,15×8 a 20 °C ≈ 71 mΩ/m', () => {
  const ni = materialById('ni');
  close(ni.rho20 / (0.15e-3 * 8e-3), 0.0708, 1e-2);
});

test('validación', () => {
  const r = compute({ ...DEFAULTS, S: 0 }, D);
  assert.equal(r.ok, false);
  assert.ok(r.errors.length > 0);
});

test('modo soldado sin convección = forma cerrada t = (I·l/w)·√(ρ/(8kΔTc))', () => {
  const inp: Inputs = { ...base, thermalMode: 'welded', h: 1e-12, Icont: 15 };
  const r = compute(inp, D);
  const ni = materialById('ni');
  const rho = rhoAt(ni, inp.TmaxCont);
  const l = (inp.cellDiam_mm + inp.gap_mm) / 1000;
  const t = ((15 * l) / 0.008) * Math.sqrt(rho / (8 * ni.k * (inp.TmaxCont - inp.Tcell)));
  close(r.criteria[0].xReq, t, 1e-3);
});

test('modo soldado: la recomendación por defecto respeta límites', () => {
  const r = compute(DEFAULTS, D);
  assert.ok(r.final!.Teq <= DEFAULTS.TmaxCont + 1e-6);
  assert.ok(r.final!.TpeakEnd <= DEFAULTS.TmaxPeak + 1e-6);
});

test('todos los idiomas: sin textos vacíos ni "undefined" en el desglose', () => {
  for (const l of LANGS) {
    for (const inp of [DEFAULTS, { ...DEFAULTS, kind: 'wire' as const, thermalMode: 'free' as const }, { ...DEFAULTS, auxOn: false, matId: 'ni' as const }]) {
      const r = compute(inp, DICTS[l]);
      assert.ok(r.ok, `${l}: ${r.errors}`);
      const all = [r.final!.description, ...r.warnings, ...r.Lsteps.flatMap(s => [s.label, s.expr]), ...r.criteria.flatMap(c => [c.title, ...c.steps.flatMap(s => [s.label, s.expr])])];
      for (const t of all) assert.ok(t && !t.includes('undefined') && !t.includes('NaN'), `${l}: ${t}`);
    }
  }
});

test('mismo resultado numérico en todos los idiomas', () => {
  const ref = compute(DEFAULTS, DICTS.en).xReq;
  for (const l of LANGS) assert.equal(compute(DEFAULTS, DICTS[l]).xReq, ref);
});
