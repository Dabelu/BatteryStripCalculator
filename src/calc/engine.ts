// Motor de cálculo: sección mínima de conductor para un pack de baterías.
// Calculation engine: minimum conductor cross-section for a battery pack.
//
// Tres criterios independientes; manda el más exigente:
//  1. Térmico continuo: el calor Joule por metro (I²·R') debe evacuarse sin
//     superar la temperatura máxima. Dos vías de evacuación:
//       · convección + radiación por la superficie: h·p·(T − Ta)
//       · (modo "soldada") conducción a lo largo de la tira hacia las celdas,
//         que actúan de sumidero a Tc: tramo de longitud l con generación
//         uniforme y extremos a Tc → T_máx − Tc = q′·l² / (8·k·A)
//         ⇒ conductancia equivalente K′ = 8·Σ(k·A) / l²
//  2. Térmico de pico: modelo de primer orden (masa térmica + evacuación) para
//     un pulso de corriente de duración t partiendo del equilibrio en continua.
//  3. Cuello de botella: la resistencia del conductor no debe superar un % de la
//     resistencia interna de las propias celdas del pack.
//
// Todo en SI internamente (m, A, Ω, °C). Entradas en mm y mΩ por comodidad.
// Los textos del desglose vienen del diccionario del idioma (src/i18n).

import { AWG_TABLE, METRIC_MM2, MatId, Material, materialById, rhoAt } from './materials';
import { num, sci } from './format';
import type { Dict } from '../i18n/en';

export type ConductorKind = 'strip' | 'wire';

export type Inputs = {
  // Pack
  S: number;
  P: number;
  cellIR_mOhm: number;
  cellV: number;
  cellDiam_mm: number;
  gap_mm: number;
  extraLen_mm: number;
  pathOverride_mm: number | null; // si se indica, sustituye a la estimación
  // Corriente
  Icont: number;
  Ipeak: number;
  tPeak: number;
  // Conductor
  kind: ConductorKind;
  matId: MatId;
  width_mm: number; // solo tira
  nParallel: number; // tiras o cables en paralelo
  auxOn: boolean; // capa fija adicional (p. ej. inox 0,1 mm para soldar)
  auxMatId: MatId;
  auxT_mm: number;
  stockT_mm: number; // grosor de la tira que tienes (para nº de capas)
  // Condiciones
  thermalMode: 'welded' | 'free'; // tramo soldado entre celdas / conductor libre
  segLen_mm: number | null; // distancia entre puntos de soldadura (null = paso de celda)
  Tcell: number; // temperatura de las celdas (sumidero) en modo soldado
  Ta: number;
  TmaxCont: number;
  TmaxPeak: number;
  h: number;
  bottleneckPct: number;
};

export type Step = { label: string; expr: string };

export type Criterion = {
  id: 'cont' | 'peak' | 'drop';
  title: string;
  applies: boolean;
  xReq: number; // grosor (tira) o diámetro (cable) mínimo del material principal, en m
  steps: Step[];
};

export type Final = {
  description: string;
  x: number; // m
  areaMain_mm2: number; // por elemento
  areaTotal_mm2: number; // todos los elementos, todas las capas
  Rprime_mOhm_m: number; // conjunto, a T de trabajo
  Rpath_mOhm: number;
  Rpack_mOhm: number;
  ratioPct: number;
  dropCont_V: number;
  dropPeak_V: number;
  lossCont_W: number;
  lossPct: number;
  Teq: number;
  TpeakEnd: number;
  J_A_mm2: number;
};

export type Result = {
  ok: boolean;
  errors: string[];
  warnings: string[];
  L_m: number;
  Lsteps: Step[];
  criteria: Criterion[];
  limiting: Criterion['id'] | null;
  xReq: number;
  // Recomendación
  layers: number | null; // tira
  awg: string | null; // cable
  metric_mm2: number | null;
  final: Final | null;
  perCell: { I: number; Ipk: number; xReq: number; layers: number | null; steps: Step[] } | null;
  stripBuy_m: { main: number; aux: number } | null;
};

// ───────────────────────── Geometría de un elemento ─────────────────────────

type Element = {
  G: (T: number) => number; // conductancia por metro (S·m)
  p: number; // perímetro que disipa (m)
  C: number; // capacidad calorífica por metro (J/(m·K))
  Amain: number; // m²
  Aaux: number; // m²
  Kp: number; // conductancia térmica hacia las celdas por metro (W/(m·K)); 0 en modo libre
};

type Ctx = {
  inp: Inputs;
  m: Material;
  aux: Material | null;
  w: number;
  ta: number;
  l: number; // longitud del tramo entre soldaduras (m)
  welded: boolean;
  t: Dict['engine'];
  mName: string; // nombre corto del material principal en el idioma
  auxName: string;
};

function element(ctx: Ctx, x: number): Element {
  const { inp, m, aux, w, ta, l, welded } = ctx;
  const kp = (kA: number) => (welded ? (8 * kA) / (l * l) : 0);
  if (inp.kind === 'wire') {
    const A = (Math.PI * x * x) / 4;
    return { G: (T) => A / rhoAt(m, T), p: Math.PI * x, C: A * m.cv, Amain: A, Aaux: 0, Kp: kp(A * m.k) };
  }
  const Amain = w * x;
  const Aaux = aux ? w * ta : 0;
  return {
    G: (T) => Amain / rhoAt(m, T) + (aux ? Aaux / rhoAt(aux, T) : 0),
    p: 2 * (w + x + (aux ? ta : 0)),
    C: Amain * m.cv + (aux ? Aaux * aux.cv : 0),
    Amain,
    Aaux,
    Kp: kp(Amain * m.k + (aux ? Aaux * aux.k : 0)),
  };
}

/** Calor evacuado por metro a temperatura T (W/m). */
const dissip = (el: Element, T: number, inp: Inputs) =>
  inp.h * el.p * (T - inp.Ta) + el.Kp * (T - inp.Tcell);

/** Temperatura de equilibrio de un elemento con corriente Ie. Infinity = embalamiento. */
function equilibrium(el: Element, Ie: number, inp: Inputs): number {
  const g = (T: number) => dissip(el, T, inp) - (Ie * Ie) / el.G(T);
  let lo = el.Kp > 0 ? Math.min(inp.Ta, inp.Tcell) : inp.Ta;
  let hi = Math.max(inp.Ta, inp.Tcell) + 5000;
  if (Ie === 0 && el.Kp === 0) return inp.Ta;
  if (el.G(lo) <= 0 || g(hi) < 0) return Infinity;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (g(mid) < 0) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/** Temperatura al final de un pulso (modelo de 1er orden, R' a Tref). */
function pulseEnd(el: Element, Ipk: number, T0: number, inp: Inputs, Tref: number) {
  const Rp = 1 / el.G(Tref);
  const H = inp.h * el.p + el.Kp; // conductancia térmica total por metro
  const Tinf = (inp.h * el.p * inp.Ta + el.Kp * inp.Tcell + Ipk * Ipk * Rp) / H;
  const tau = el.C / H;
  const T = Tinf + (T0 - Tinf) * Math.exp(-inp.tPeak / tau);
  return { T, Rp, Tinf, tau, H };
}

/** Mínimo x ≥ 0 que cumple `ok`, suponiendo monotonía. Infinity si no hay solución. */
function minX(ok: (x: number) => boolean, hi = 0.1): number {
  if (ok(0)) return 0;
  if (!ok(hi)) return Infinity;
  let lo = 0;
  for (let i = 0; i < 90; i++) {
    const mid = (lo + hi) / 2;
    if (ok(mid)) hi = mid;
    else lo = mid;
  }
  return hi;
}

const mm = (m: number) => m * 1000;
const mm2 = (m2: number) => m2 * 1e6;

// ───────────────────────── Criterios ─────────────────────────

function criterionCont(ctx: Ctx, I: number, n: number, Tmax: number): Criterion {
  const { inp, m, aux, w, ta, l, welded, t } = ctx;
  const Ie = I / n;
  const dT = Tmax - inp.Ta;
  const dTc = Tmax - inp.Tcell;
  const ok = (x: number) => {
    const el = element(ctx, x);
    if (el.G(Tmax) <= 0) return false;
    return (Ie * Ie) / el.G(Tmax) <= dissip(el, Tmax, inp);
  };
  const x = minX(ok);
  const rho = rhoAt(m, Tmax);
  const steps: Step[] = [];
  steps.push({ label: t.currentPerEl, expr: `Iₑ = I / n = ${num(I)} / ${n} = ${num(Ie)} A` });
  steps.push({
    label: t.rhoAtTmax(ctx.mName),
    expr: `ρ(T) = ρ₂₀·(1 + α·(T − 20))\nρ(${num(Tmax)} °C) = ${sci(m.rho20)}·(1 + ${num(m.alpha)}·${num(Tmax - 20)}) = ${sci(rho)} Ω·m`,
  });
  if (aux) {
    steps.push({
      label: t.rhoAux(ctx.auxName),
      expr: `ρₐ(${num(Tmax)} °C) = ${sci(aux.rho20)}·(1 + ${num(aux.alpha)}·${num(Tmax - 20)}) = ${sci(rhoAt(aux, Tmax))} Ω·m`,
    });
  }
  if (welded) {
    steps.push({
      label: t.balWelded,
      expr: `${t.balWeldedText}\nIₑ²·R′(Tmax) = h·p·(Tmax − Ta) + K′·(Tmax − Tc)\nK′ = 8·Σ(k·A) / l²  (${t.spanNote(num(mm(l)), num(inp.Tcell))})`,
    });
    if (inp.kind === 'strip') {
      const tApprox = ((Ie * l) / w) * Math.sqrt(rho / (8 * m.k * dTc));
      steps.push({
        label: t.approxCond,
        expr: `Iₑ²·ρ/(w·t) = 8·k·w·t·ΔTc / l²  →  t = (Iₑ·l / w)·√(ρ / (8·k·ΔTc))\nt ≈ (${num(Ie)}·${num(mm(l))}e-3 / ${num(mm(w))}e-3)·√(${sci(rho)} / (8·${num(m.k)}·${num(dTc)})) = ${num(mm(tApprox), 4)} mm\n${t.approxNote(!!aux)}`,
      });
    }
  } else {
    steps.push({
      label: t.balFree,
      expr: `${t.balFreeText}\nIₑ²·R′(Tmax) = h·p·ΔT,  ΔT = Tmax − Ta = ${num(dT)} K,  h = ${num(inp.h)} W/(m²·K)`,
    });
    if (inp.kind === 'strip' && !aux) {
      const C = (Ie * Ie * rho) / (2 * w * inp.h * dT);
      const tt = (-w + Math.sqrt(w * w + 4 * C)) / 2;
      steps.push({
        label: t.substStrip,
        expr: `t·(w + t) = Iₑ²·ρ / (2·w·h·ΔT)  →  t² + w·t − K = 0\nK = ${num(Ie)}²·${sci(rho)} / (2·${num(mm(w))}e-3·${num(inp.h)}·${num(dT)}) = ${sci(C)} m²\nt = (−w + √(w² + 4K)) / 2 = ${num(mm(tt), 4)} mm`,
      });
    } else if (inp.kind === 'wire') {
      const d3 = (4 * Ie * Ie * rho) / (Math.PI * Math.PI * inp.h * dT);
      steps.push({
        label: t.substWire,
        expr: `d³ = 4·Iₑ²·ρ / (π²·h·ΔT) = 4·${num(Ie)}²·${sci(rho)} / (π²·${num(inp.h)}·${num(dT)}) = ${sci(d3)} m³\nd = ${num(mm(Math.cbrt(d3)), 4)} mm  →  A = π·d²/4 = ${num(mm2((Math.PI * Math.cbrt(d3) ** 2) / 4), 4)} mm²`,
      });
    } else {
      steps.push({
        label: t.withAux,
        expr: `R′ = 1 / (w·t/ρ + w·tₐ/ρₐ),  p = 2·(w + t + tₐ),  tₐ = ${num(mm(ta))} mm\n${t.noClosedForm}`,
      });
    }
  }
  if (isFinite(x) && x > 0) {
    const el = element(ctx, x);
    const conv = inp.h * el.p * dT;
    const cond = el.Kp * dTc;
    steps.push({
      label: t.checkAtSol,
      expr:
        `R′ = ${num(1000 / el.G(Tmax), 4)} mΩ/m  →  Q_gen = Iₑ²·R′ = ${num((Ie * Ie) / el.G(Tmax), 4)} W/m\n` +
        `Q_conv = h·p·ΔT = ${num(inp.h)}·${num(mm(el.p), 4)}e-3·${num(dT)} = ${num(conv, 4)} W/m` +
        (welded ? `\nQ_cond = K′·ΔTc = ${num(el.Kp, 4)}·${num(dTc)} = ${num(cond, 4)} W/m` : '') +
        `\nQ_dis = ${num(conv + cond, 4)} W/m`,
    });
  }
  steps.push({ label: t.result, expr: resultText(ctx, x) });
  return { id: 'cont', title: t.critCont, applies: true, xReq: x, steps };
}

function criterionPeak(ctx: Ctx, Icont: number, Ipk: number, n: number): Criterion {
  const { inp, welded, t } = ctx;
  const applies = inp.tPeak > 0 && Ipk > Icont;
  if (!applies) {
    return {
      id: 'peak',
      title: t.critPeak,
      applies: false,
      xReq: 0,
      steps: [{ label: t.notApplies, expr: t.notAppliesText }],
    };
  }
  const Ie = Icont / n;
  const Ipe = Ipk / n;
  const ok = (x: number) => {
    const el = element(ctx, x);
    if (el.G(inp.TmaxPeak) <= 0) return false;
    const T0 = equilibrium(el, Ie, inp);
    if (!isFinite(T0)) return false;
    return pulseEnd(el, Ipe, T0, inp, inp.TmaxPeak).T <= inp.TmaxPeak;
  };
  const x = minX(ok);
  const steps: Step[] = [
    {
      label: t.model,
      expr:
        `${t.modelText}\n` +
        `C′·dT/dt = Iₚ²·R′ − h·p·(T − Ta)${welded ? ' − K′·(T − Tc)' : ''}\n` +
        `T(t) = T∞ + (T₀ − T∞)·e^(−t/τ),  τ = C′ / H,  H = h·p${welded ? ' + K′' : ''}`,
    },
    { label: t.peakPerEl, expr: `Iₚₑ = ${num(Ipk)} / ${n} = ${num(Ipe)} A ${t.during(num(inp.tPeak))}` },
  ];
  if (isFinite(x) && x > 0) {
    const el = element(ctx, x);
    const T0 = equilibrium(el, Ie, inp);
    const r = pulseEnd(el, Ipe, T0, inp, inp.TmaxPeak);
    steps.push(
      { label: t.T0, expr: `T₀ = ${num(T0, 4)} °C` },
      { label: t.RpAtTpk, expr: `R′ = ${num(r.Rp * 1000, 4)} mΩ/m` },
      {
        label: t.massTau,
        expr:
          `C′ = Σ A·cᵥ = ${num(el.C, 4)} J/(m·K)\n` +
          `H = ${num(inp.h)}·${num(mm(el.p), 4)}e-3${welded ? ` + ${num(el.Kp, 4)}` : ''} = ${num(r.H, 4)} W/(m·K)\n` +
          `τ = C′ / H = ${num(r.tau, 4)} s`,
      },
      { label: t.Tinf, expr: `T∞ = (h·p·Ta${welded ? ' + K′·Tc' : ''} + Iₚₑ²·R′) / H = ${num(r.Tinf, 4)} °C` },
      {
        label: t.Tend,
        expr: `T(${num(inp.tPeak)} s) = ${num(r.Tinf, 4)} + (${num(T0, 4)} − ${num(r.Tinf, 4)})·e^(−${num(inp.tPeak)}/${num(r.tau, 4)}) = ${num(r.T, 4)} °C ≤ ${num(inp.TmaxPeak)} °C`,
      },
      {
        label: t.interp,
        expr: inp.tPeak < 0.2 * r.tau ? t.interpAdiab : inp.tPeak > 3 * r.tau ? t.interpSteady : t.interpTrans,
      },
    );
  }
  steps.push({ label: t.result, expr: resultText(ctx, x) });
  return { id: 'peak', title: t.critPeak, applies: true, xReq: x, steps };
}

function criterionDrop(ctx: Ctx, L: number): Criterion {
  const { inp, m, aux, w, ta, t } = ctx;
  const n = inp.nParallel;
  const Rpack = (inp.S * inp.cellIR_mOhm) / 1000 / inp.P;
  const Rmax = (inp.bottleneckPct / 100) * Rpack;
  const RpMax = Rmax / L; // Ω/m del conjunto
  const T = inp.TmaxCont;
  const ok = (x: number) => {
    const el = element(ctx, x);
    const G = n * el.G(T);
    return G > 0 && 1 / G <= RpMax;
  };
  const x = minX(ok);
  const rho = rhoAt(m, T);
  const steps: Step[] = [
    {
      label: t.Rpack,
      expr: `R_pack = S·R_cell / P = ${inp.S}·${num(inp.cellIR_mOhm)} / ${inp.P} = ${num(Rpack * 1000, 4)} mΩ`,
    },
    {
      label: t.Rmax,
      expr: `R_max = k·R_pack = ${num(inp.bottleneckPct)} %·${num(Rpack * 1000, 4)} = ${num(Rmax * 1000, 4)} mΩ`,
    },
    {
      label: t.RpMax,
      expr: `R′_max = R_max / L = ${num(Rmax * 1000, 4)} / ${num(L, 4)} = ${num(RpMax * 1000, 4)} mΩ/m`,
    },
  ];
  if (inp.kind === 'strip' && !aux) {
    steps.push({
      label: t.areaNeeded(num(T)),
      expr: `A = ρ / R′_max = ${sci(rho)} / ${sci(RpMax)} = ${num(mm2(rho / RpMax), 4)} mm² ${t.inTotal}\nt = A / (n·w) = ${num(mm2(rho / RpMax), 4)} / (${n}·${num(mm(w))}) = ${num(mm(rho / RpMax / (n * w)), 4)} mm`,
    });
  } else if (inp.kind === 'wire') {
    const A = rho / RpMax / n;
    steps.push({
      label: t.areaPerWire(num(T)),
      expr: `A = ρ / (n·R′_max) = ${sci(rho)} / (${n}·${sci(RpMax)}) = ${num(mm2(A), 4)} mm²  →  d = ${num(mm(Math.sqrt((4 * A) / Math.PI)), 4)} mm`,
    });
  } else if (aux) {
    const Gneed = 1 / RpMax;
    const Gaux = (n * w * ta) / rhoAt(aux, T);
    steps.push({
      label: t.layerSplit,
      expr: `G′_req = 1/R′_max = ${num(Gneed, 4)} S·m\nG′_aux = n·w·tₐ/ρₐ = ${n}·${num(mm(w))}e-3·${num(mm(ta))}e-3 / ${sci(rhoAt(aux, T))} = ${num(Gaux, 4)} S·m\nt = (G′_req − G′_aux)·ρ / (n·w) = ${num(Math.max(0, mm(((Gneed - Gaux) * rho) / (n * w))), 4)} mm`,
    });
  }
  steps.push({ label: t.result, expr: resultText(ctx, x) });
  return { id: 'drop', title: t.critDrop, applies: true, xReq: x, steps };
}

function resultText(ctx: Ctx, x: number): string {
  const { t } = ctx;
  if (!isFinite(x)) return t.noSol;
  if (ctx.inp.kind === 'wire') return t.resWire(num(mm(x), 4), num(mm2((Math.PI * x * x) / 4), 4));
  if (x === 0) return t.auxEnough;
  return t.resStrip(ctx.mName, num(mm(x), 4));
}

// ───────────────────────── Cálculo principal ─────────────────────────

export function validate(inp: Inputs, t: Dict['engine']): string[] {
  const e: string[] = [];
  const pos = (v: number, name: string) => {
    if (!(v > 0)) e.push(t.mustBePos(name));
  };
  pos(inp.S, t.f.S);
  pos(inp.P, t.f.P);
  pos(inp.cellIR_mOhm, t.f.cellIR);
  pos(inp.Icont, t.f.Icont);
  pos(inp.h, t.f.h);
  pos(inp.bottleneckPct, t.f.pct);
  pos(inp.nParallel, t.f.nPar);
  if (inp.kind === 'strip') {
    pos(inp.width_mm, t.f.width);
    pos(inp.stockT_mm, t.f.stockT);
    if (inp.auxOn) pos(inp.auxT_mm, t.f.auxT);
  }
  if (!(inp.TmaxCont > inp.Ta)) e.push(t.errTmaxTa);
  if (inp.thermalMode === 'welded' && !(inp.TmaxCont > inp.Tcell)) e.push(t.errTmaxTc);
  if (inp.thermalMode === 'welded' && inp.segLen_mm !== null && !(inp.segLen_mm > 0)) e.push(t.errSeg);
  if (inp.Ipeak > inp.Icont && inp.tPeak > 0 && !(inp.TmaxPeak > inp.Ta)) e.push(t.errTpkTa);
  if (!(inp.Ipeak >= 0) || !(inp.tPeak >= 0)) e.push(t.errNeg);
  return e;
}

export function pathLength(inp: Inputs, t: Dict['engine']): { L: number; steps: Step[] } {
  const pitch = inp.cellDiam_mm + inp.gap_mm;
  if (inp.pathOverride_mm && inp.pathOverride_mm > 0) {
    return {
      L: inp.pathOverride_mm / 1000,
      steps: [{ label: t.pathManual, expr: `L = ${num(inp.pathOverride_mm)} mm` }],
    };
  }
  const Lmm = (inp.S - 1) * pitch + inp.extraLen_mm;
  return {
    L: Lmm / 1000,
    steps: [
      { label: t.pitch, expr: t.pitchExpr(num(inp.cellDiam_mm), num(inp.gap_mm), num(pitch)) },
      {
        label: t.pathEst,
        expr: `${t.pathExpr(String(inp.S - 1), num(pitch), num(inp.extraLen_mm), num(Lmm, 4))}\n${t.pathNote}`,
      },
    ],
  };
}

export function compute(inp: Inputs, dict: Dict): Result {
  const t = dict.engine;
  const errors = validate(inp, t);
  const empty: Result = {
    ok: false,
    errors,
    warnings: [],
    L_m: 0,
    Lsteps: [],
    criteria: [],
    limiting: null,
    xReq: NaN,
    layers: null,
    awg: null,
    metric_mm2: null,
    final: null,
    perCell: null,
    stripBuy_m: null,
  };
  if (errors.length) return empty;

  const m = materialById(inp.matId);
  const aux = inp.kind === 'strip' && inp.auxOn ? materialById(inp.auxMatId) : null;
  const welded = inp.thermalMode === 'welded';
  const segLen = (inp.segLen_mm && inp.segLen_mm > 0 ? inp.segLen_mm : inp.cellDiam_mm + inp.gap_mm) / 1000;
  const mName = dict.materials[m.id].short;
  const auxName = aux ? dict.materials[aux.id].short : '';
  const ctx: Ctx = { inp, m, aux, w: inp.width_mm / 1000, ta: inp.auxT_mm / 1000, l: segLen, welded, t, mName, auxName };
  const n = inp.nParallel;
  const { L, steps: Lsteps } = pathLength(inp, t);

  const criteria = [
    criterionCont(ctx, inp.Icont, n, inp.TmaxCont),
    criterionPeak(ctx, inp.Icont, inp.Ipeak, n),
    criterionDrop(ctx, L),
  ];
  let limiting: Criterion | null = null;
  for (const c of criteria) if (c.applies && (!limiting || c.xReq > limiting.xReq)) limiting = c;
  const xReq = limiting ? limiting.xReq : 0;

  const warnings: string[] = [];
  if (!welded && inp.kind === 'strip') warnings.push(t.wFree);
  if (inp.TmaxCont > 60 || inp.TmaxPeak > 80) warnings.push(t.wLiion);
  if (m.id === 'ss304' || m.id === 'nps') warnings.push(t.wHighRho(mName.charAt(0).toUpperCase() + mName.slice(1)));

  const res: Result = { ...empty, ok: isFinite(xReq), warnings, L_m: L, Lsteps, criteria, limiting: limiting?.id ?? null, xReq };
  if (!isFinite(xReq)) {
    res.errors = [t.errNoSolution];
    return res;
  }

  // Recomendación concreta
  let xFinal = xReq;
  let description = '';
  if (inp.kind === 'strip') {
    const stock = inp.stockT_mm / 1000;
    const layers = xReq <= 0 ? 0 : Math.ceil(xReq / stock - 1e-9);
    res.layers = layers;
    xFinal = layers * stock;
    const auxTxt = aux ? t.descAux(num(inp.auxT_mm), auxName) : '';
    description = t.descStrip(String(layers), num(inp.stockT_mm), mName, auxTxt, num(inp.width_mm), n);
    if (layers > 4) warnings.push(t.wLayers);
    const pitch = (inp.cellDiam_mm + inp.gap_mm) / 1000;
    const per = (inp.S + 1) * inp.P * pitch * n;
    res.stripBuy_m = { main: per * layers, aux: aux ? per : 0 };
  } else {
    const Areq = mm2((Math.PI * xReq * xReq) / 4);
    const awg = AWG_TABLE.find((a) => a.mm2 >= Areq) ?? null;
    res.awg = awg ? awg.awg : null;
    res.metric_mm2 = METRIC_MM2.find((s) => s >= Areq) ?? null;
    const A = awg ? awg.mm2 : Areq;
    xFinal = Math.sqrt((4 * A) / 1e6 / Math.PI);
    description = awg ? t.descWire(n, awg.awg, num(awg.mm2), mName) : t.descWireOut(num(Areq));
  }

  // Evaluación de la recomendación
  const el = element(ctx, xFinal);
  const Teq = equilibrium(el, inp.Icont / n, inp);
  const Tref = isFinite(Teq) ? Teq : inp.TmaxCont;
  const Rp = 1 / (n * el.G(Tref));
  const Rpath = Rp * L;
  const Rpack = (inp.S * inp.cellIR_mOhm) / 1000 / inp.P;
  const Vpack = inp.S * inp.cellV;
  const peakApplies = inp.tPeak > 0 && inp.Ipeak > inp.Icont;
  const TpeakEnd =
    peakApplies && isFinite(Teq) ? pulseEnd(el, inp.Ipeak / n, Teq, inp, inp.TmaxPeak).T : Teq;
  res.final = {
    description,
    x: xFinal,
    areaMain_mm2: mm2(el.Amain),
    areaTotal_mm2: mm2((el.Amain + el.Aaux) * n),
    Rprime_mOhm_m: Rp * 1000,
    Rpath_mOhm: Rpath * 1000,
    Rpack_mOhm: Rpack * 1000,
    ratioPct: (Rpath / Rpack) * 100,
    dropCont_V: inp.Icont * Rpath,
    dropPeak_V: Math.max(inp.Icont, inp.Ipeak) * Rpath,
    lossCont_W: inp.Icont * inp.Icont * Rpath,
    lossPct: ((inp.Icont * inp.Icont * Rpath) / (Vpack * inp.Icont)) * 100,
    Teq,
    TpeakEnd,
    J_A_mm2: inp.Icont / mm2((el.Amain + el.Aaux) * n),
  };

  // Unión de cada celda a la tira (solo lleva I/P)
  if (inp.P > 1 && inp.kind === 'strip') {
    const Ic = inp.Icont / inp.P;
    const Ipc = inp.Ipeak / inp.P;
    const cc = criterionCont(ctx, Ic, 1, inp.TmaxCont);
    const cp = criterionPeak(ctx, Ic, Ipc, 1);
    const xr = Math.max(cc.xReq, cp.applies ? cp.xReq : 0);
    res.perCell = {
      I: Ic,
      Ipk: Ipc,
      xReq: xr,
      layers: isFinite(xr) ? (xr <= 0 ? 0 : Math.ceil(xr / (inp.stockT_mm / 1000) - 1e-9)) : null,
      steps: [...cc.steps],
    };
  }

  return res;
}

export const DEFAULTS: Inputs = {
  S: 6,
  P: 2,
  cellIR_mOhm: 12,
  cellV: 3.6,
  cellDiam_mm: 21.2,
  gap_mm: 1,
  extraLen_mm: 0,
  pathOverride_mm: null,
  Icont: 40,
  Ipeak: 80,
  tPeak: 10,
  kind: 'strip',
  matId: 'cu',
  width_mm: 10,
  nParallel: 1,
  auxOn: true,
  auxMatId: 'ss304',
  auxT_mm: 0.1,
  stockT_mm: 0.2,
  thermalMode: 'welded',
  segLen_mm: null,
  Tcell: 45,
  Ta: 25,
  TmaxCont: 60,
  TmaxPeak: 70,
  h: 6,
  bottleneckPct: 10,
};
