// Soldaduras celda–tira: cuántos pares por polo hacen falta para que no sean el cuello de botella.
// Cell-to-strip welds: how many pairs per terminal are needed so they are not the bottleneck.
//
// 1) Resistencia de un polo soldado con n pares de puntos:  R(n) = R₁ · n^(−b)
//    R₁ y b están ajustados a medidas a 4 hilos en celdas Ampace JP40 (SternWake, esk8.news, ago. 2026),
//    repartiendo a partes iguales entre los dos polos la resistencia añadida que midió:
//        cobre 0,20 + inox 0,10    : 0,19 · 0,14 · 0,075 · 0,06 mΩ   (1–4 pares)
//        cobre 0,15 sin capa       : 0,375 · 0,30 · 0,215 · 0,18 mΩ
//        níquel 0,15               : 1,415 · 1,165 · 0,99 · 0,825 mΩ
//    Son medidas de un aficionado con un medidor de 1 kHz: sirven para dimensionar, no para certificar.
// 2) Otros grosores/materiales: R₁ ∝ (ρ/t)^0,75. El exponente sale de comparar cobre y níquel de 0,15 mm en
//    esas medidas (0,83) y en un modelo de dos láminas (fondo + tira) por diferencias finitas (0,69).
// 3) Posición: ese mismo modelo da lo que se pierde si los puntos se amontonan en el centro.
// 4) Punto caliente: relación tensión–temperatura de un contacto (Kohlrausch/Wiedemann–Franz):
//        ΔT ≈ V² / (8·L·T),  L = 2,44·10⁻⁸ V²/K²

import { MatId, materialById } from './materials';
import { num, sci } from './format';
import type { Inputs, Step } from './engine';
import type { CellFormat, WeldMark } from './cells';
import type { Dict } from '../i18n/en';

export type Placement = 'spread' | 'bunched';
export type WeldFamily = 'sandwich' | 'bare' | 'nickel';

export type WeldInputs = {
  pct: number; // máx. R de soldaduras (los dos polos) como % de la R de la celda
  placement: Placement;
  mark: WeldMark;
  fmt: CellFormat | null; // null = otro formato
  R1meas_mOhm: number | null; // R de un par medida por el usuario (por polo)
};

export const WELD_DEFAULTS: WeldInputs = { pct: 5, placement: 'spread', mark: 'unknown', fmt: '21700', R1meas_mOhm: null };

const REF: Record<WeldFamily, { mat: MatId; t_mm: number; R1: number; b: number }> = {
  sandwich: { mat: 'cu', t_mm: 0.2, R1: 0.19, b: 0.84 },
  bare: { mat: 'cu', t_mm: 0.15, R1: 0.375, b: 0.52 },
  nickel: { mat: 'ni', t_mm: 0.15, R1: 1.42, b: 0.39 },
};
const RS_EXP = 0.75;
const LORENZ = 2.44e-8;

/** Mínimo de pares por polo por resistencia al arranque; pasado ese punto la ganancia eléctrica es pequeña. */
export const MIN_PAIRS = 3;

/** mΩ extra por polo si los puntos se amontonan en el centro (modelo de dos láminas). */
const BUNCH_NEG: Record<WeldMark, number> = { spiral: 0, arcs: 0.07, circle: 0.07, unknown: 0.07 };
const BUNCH_POS = 0.04;

export type Spot = { x: number; y: number };
export type WeldEnd = { pairs: number; R_mOhm: number; V_mV: number; heat_W: number; dT_K: number };

export type WeldResult = {
  family: WeldFamily;
  Icell: number;
  IcellPk: number;
  Rcell_mOhm: number;
  R1_mOhm: number;
  b: number;
  neg: WeldEnd;
  pos: WeldEnd;
  Rtot_mOhm: number;
  pct: number; // logrado
  ok: boolean;
  caps: { neg: number; pos: number };
  curve: { pairs: number; pct: number }[]; // n pares en cada polo
  heatWelds_W: number;
  heatCell_W: number;
  warnings: string[];
  steps: Step[];
};

export function weldFamily(inp: Inputs): WeldFamily {
  if (inp.matId === 'ni' || inp.matId === 'nps' || inp.matId === 'ss304') return 'nickel';
  return inp.auxOn ? 'sandwich' : 'bare';
}

/** Resistencia de lámina ρ/t en mΩ por cuadrado, a 20 °C. */
const sheet = (mat: MatId, t_mm: number) => (materialById(mat).rho20 / (t_mm / 1000)) * 1000;

/** Pares que caben por polo sin pisarse. */
export function pairCaps(fmt: CellFormat | null, width_mm: number): { neg: number; pos: number } {
  const c = fmt === '18650' ? { neg: 5, pos: 3 } : { neg: 6, pos: 4 };
  if (width_mm < 7) return { neg: Math.min(c.neg, 4), pos: Math.min(c.pos, 3) };
  return c;
}

export function computeWeld(inp: Inputs, w: WeldInputs, dict: Dict): WeldResult | null {
  if (inp.kind !== 'strip') return null;
  if (!(inp.P > 0 && inp.Icont > 0 && inp.cellIR_mOhm > 0 && inp.stockT_mm > 0 && inp.width_mm > 0 && w.pct > 0)) return null;
  const t = dict.weldEngine;
  const family = weldFamily(inp);
  const ref = REF[family];
  const Rs = sheet(inp.matId, inp.stockT_mm);
  const RsRef = sheet(ref.mat, ref.t_mm);
  const measured = w.R1meas_mOhm !== null && w.R1meas_mOhm > 0;
  const R1 = measured ? w.R1meas_mOhm! : ref.R1 * Math.pow(Rs / RsRef, RS_EXP);
  const bunched = w.placement === 'bunched';
  const addNeg = bunched ? BUNCH_NEG[w.mark] : 0;
  const addPos = bunched ? BUNCH_POS : 0;
  const base = (n: number) => R1 * Math.pow(n, -ref.b);
  const Rneg = (n: number) => base(n) + addNeg;
  const Rpos = (n: number) => base(n) + addPos;

  const caps = pairCaps(w.fmt, inp.width_mm);
  const Rcell = inp.cellIR_mOhm;
  const Rmax = (w.pct / 100) * Rcell;
  let nNeg = Math.min(MIN_PAIRS, caps.neg);
  let nPos = Math.min(MIN_PAIRS, caps.pos);
  while (Rneg(nNeg) + Rpos(nPos) > Rmax + 1e-12 && (nNeg < caps.neg || nPos < caps.pos)) {
    const gNeg = nNeg < caps.neg ? Rneg(nNeg) - Rneg(nNeg + 1) : -1;
    const gPos = nPos < caps.pos ? Rpos(nPos) - Rpos(nPos + 1) : -1;
    if (gPos >= gNeg) nPos++;
    else nNeg++;
  }

  const Icell = inp.Icont / inp.P;
  const IcellPk = Math.max(inp.Icont, inp.Ipeak) / inp.P;
  const Tk = inp.TmaxCont + 273.15;
  const end = (n: number, R: number): WeldEnd => {
    const Vpk = (IcellPk * R) / 1000;
    return { pairs: n, R_mOhm: R, V_mV: Icell * R, heat_W: (Icell * Icell * R) / 1000, dT_K: (Vpk * Vpk) / (8 * LORENZ * Tk) };
  };
  const neg = end(nNeg, Rneg(nNeg));
  const pos = end(nPos, Rpos(nPos));
  const Rtot = neg.R_mOhm + pos.R_mOhm;
  const pct = (Rtot / Rcell) * 100;
  const ok = Rtot <= Rmax + 1e-12;

  const curve = [];
  for (let n = 1; n <= caps.pos; n++) curve.push({ pairs: n, pct: ((Rneg(n) + Rpos(n)) / Rcell) * 100 });

  const mat = dict.materials[inp.matId].short;
  const warnings: string[] = [];
  if (!ok) warnings.push(family === 'nickel' ? t.wNickel : t.wNotOk);
  else if (family === 'nickel') warnings.push(t.wNickelOk);
  if (family === 'bare' && inp.matId === 'cu') warnings.push(t.wBare);
  if (inp.matId === 'al') warnings.push(t.wAl);
  if (inp.matId === 'cu' && inp.stockT_mm > 0.2 + 1e-9) warnings.push(t.wThick);
  if (bunched) warnings.push(w.mark === 'spiral' ? t.wOnMark : t.wBunched);
  if (w.fmt === '46xx') warnings.push(t.w46);

  const worst = Math.max(neg.R_mOhm, pos.R_mOhm);
  const VpkW = (IcellPk * worst) / 1000;
  const steps: Step[] = [
    {
      label: t.sCurrent,
      expr: `I_cell = I / P = ${num(inp.Icont)} / ${inp.P} = ${num(Icell)} A   (${t.peak}: ${num(IcellPk)} A)`,
    },
    {
      label: t.sLimit,
      expr: `R_max = ${num(w.pct)} %·R_cell = ${num(w.pct)} %·${num(Rcell)} = ${num(Rmax)} mΩ`,
    },
    measured
      ? { label: t.sR1meas, expr: `R₁ = ${num(R1)} mΩ` }
      : {
          label: t.sR1(mat, num(inp.stockT_mm)),
          expr:
            `R₁ = R_ref·((ρ/t) / (ρ/t)_ref)^${num(RS_EXP)}\n` +
            `(ρ/t) = ${num(Rs)} mΩ/□,  (ρ/t)_ref = ${num(RsRef)} mΩ/□,  R_ref = ${num(ref.R1)} mΩ\n` +
            `R₁ = ${num(ref.R1)}·(${num(Rs)} / ${num(RsRef)})^${num(RS_EXP)} = ${num(R1)} mΩ`,
        },
    {
      label: t.sN,
      expr:
        `R(n) = R₁·n^(−${num(ref.b)})${bunched ? ` + ${t.bunchTerm}` : ''}\n` +
        `R(−) = ${num(R1)}·${nNeg}^(−${num(ref.b)})${addNeg ? ` + ${num(addNeg)}` : ''} = ${num(neg.R_mOhm)} mΩ\n` +
        `R(+) = ${num(R1)}·${nPos}^(−${num(ref.b)})${addPos ? ` + ${num(addPos)}` : ''} = ${num(pos.R_mOhm)} mΩ`,
    },
    {
      label: t.sCheck,
      expr: `R(−) + R(+) = ${num(Rtot)} mΩ  →  ${num(Rtot)} / ${num(Rcell)} = ${num(pct)} % ${ok ? '≤' : '>'} ${num(w.pct)} %`,
    },
    {
      label: t.sHeat,
      expr:
        `P = I²·R = ${num(Icell)}²·${num(Rtot)}e-3 = ${num((Icell * Icell * Rtot) / 1000)} W\n` +
        `P_cell = ${num(Icell)}²·${num(Rcell)}e-3 = ${num((Icell * Icell * Rcell) / 1000)} W`,
    },
    {
      label: t.sHot,
      expr:
        `ΔT ≈ V² / (8·L·T),  V = I_pk·R = ${num(IcellPk)}·${num(worst)}e-3 = ${num(VpkW * 1000)} mV\n` +
        `L = ${sci(LORENZ, 3)} V²/K²,  T = ${num(Tk, 4)} K  →  ΔT = ${num(Math.max(neg.dT_K, pos.dT_K))} K`,
    },
  ];

  return {
    family, Icell, IcellPk, Rcell_mOhm: Rcell, R1_mOhm: R1, b: ref.b, neg, pos, Rtot_mOhm: Rtot, pct, ok, caps, curve,
    heatWelds_W: (Icell * Icell * Rtot) / 1000,
    heatCell_W: (Icell * Icell * Rcell) / 1000,
    warnings, steps,
  };
}

// ───────────────────────── Dibujo: dónde van los puntos ─────────────────────────

const PROBE_GAP = 3; // mm entre las dos puntas de un par (sentido de la corriente de soldadura)

/** Radio de la marca láser en el dibujo (esquemático: la real cambia con cada celda). */
export const markRadius = (mark: WeldMark, D: number) =>
  mark === 'arcs' ? D * 0.38 : mark === 'circle' ? D * 0.33 : mark === 'spiral' ? D * 0.16 : 0;

/** Radio al que se reparten los pares, en mm. */
export function pairRadius(end: 'neg' | 'pos', mark: WeldMark, D: number): number {
  if (end === 'pos') return D * 0.15;
  if (mark === 'spiral') return D * 0.29;
  if (mark === 'circle') return D * 0.2;
  return D * 0.235;
}

const ANGLES: Record<number, number[]> = {
  1: [0],
  2: [0, 180],
  3: [180, 60, -60],
  4: [45, 135, 225, 315],
  5: [180, 108, 36, -36, -108],
  6: [0, 60, 120, 180, 240, 300],
};

/** Coordenadas (mm, origen en el centro) de cada punto; la tira corre en horizontal con ancho `width`. */
export function weldLayout(n: number, end: 'neg' | 'pos', mark: WeldMark, D: number, width: number, placement: Placement): Spot[] {
  if (placement === 'bunched') {
    const out: Spot[] = [];
    for (let i = 0; i < n; i++) {
      const y = (i - (n - 1) / 2) * 1.2;
      out.push({ x: -1.1, y }, { x: 1.1, y });
    }
    return out;
  }
  const r = pairRadius(end, mark, D);
  const yMax = width / 2 - 1.1;
  const spots: Spot[] = [];
  for (const deg of ANGLES[Math.min(6, Math.max(1, n))]) {
    const a = (deg * Math.PI) / 180;
    let cx = r * Math.cos(a);
    let cy = r * Math.sin(a);
    if (Math.abs(cy) > yMax) {
      // El par no cabe en el ancho de la tira: se desliza por el mismo radio hasta entrar.
      cy = Math.sign(cy) * Math.max(0, yMax);
      cx = (Math.sign(Math.round(cx * 1e6)) || 1) * Math.sqrt(Math.max(0, r * r - cy * cy));
    }
    // Pares orientados en horizontal si están arriba/abajo y en vertical si están a los lados.
    const vertical = Math.abs(Math.sin(a)) < 0.35;
    const g = end === 'pos' ? PROBE_GAP * 0.6 : PROBE_GAP * 0.7;
    if (vertical) spots.push({ x: cx, y: cy - g / 2 }, { x: cx, y: cy + g / 2 });
    else spots.push({ x: cx - g / 2, y: cy }, { x: cx + g / 2, y: cy });
  }
  return spots;
}
