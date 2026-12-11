// Propiedades de materiales conductores a 20 °C.
// rho20: resistividad (Ω·m) · alpha: coef. de temperatura de la resistividad (1/K)
// cv: capacidad calorífica volumétrica = densidad × calor específico (J/(m³·K))
// k: conductividad térmica (W/(m·K))

export type MatId = 'cu' | 'ni' | 'nps' | 'ss304' | 'al' | 'brass';

export type Material = {
  id: MatId;
  rho20: number;
  alpha: number;
  cv: number;
  k: number; // conductividad térmica (W/(m·K))
};
// Los nombres y notas de cada material están en los diccionarios de idioma (src/i18n).

export const MATERIALS: Material[] = [
  {
    id: 'cu',
    rho20: 1.724e-8,
    alpha: 0.00393,
    cv: 8960 * 385,
    k: 390,
  },
  {
    id: 'ni',
    rho20: 8.5e-8,
    alpha: 0.0058,
    cv: 8890 * 456,
    k: 75,
  },
  {
    id: 'nps',
    rho20: 1.4e-7,
    alpha: 0.0045,
    cv: 7850 * 486,
    k: 55,
  },
  {
    id: 'ss304',
    rho20: 7.2e-7,
    alpha: 0.00097,
    cv: 8000 * 500,
    k: 16,
  },
  {
    id: 'al',
    rho20: 2.82e-8,
    alpha: 0.00403,
    cv: 2700 * 900,
    k: 220,
  },
  {
    id: 'brass',
    rho20: 6.6e-8,
    alpha: 0.0015,
    cv: 8440 * 377,
    k: 120,
  },
];

export const materialById = (id: MatId): Material =>
  MATERIALS.find((m) => m.id === id) ?? MATERIALS[0];

/** ρ(T) = ρ20 · (1 + α · (T − 20)) */
export const rhoAt = (m: Material, T: number): number => m.rho20 * (1 + m.alpha * (T - 20));

// Formatos de celda: diámetro nominal en mm
export const CELL_FORMATS = [
  { id: '18650', d: 18.4 },
  { id: '21700', d: 21.2 },
  { id: '26650', d: 26.5 },
  { id: '4680', d: 46.0 },
];

// Tabla AWG: sección en mm²
export const AWG_TABLE: { awg: string; mm2: number }[] = [
  { awg: '30', mm2: 0.0509 },
  { awg: '28', mm2: 0.081 },
  { awg: '26', mm2: 0.129 },
  { awg: '24', mm2: 0.205 },
  { awg: '22', mm2: 0.326 },
  { awg: '20', mm2: 0.518 },
  { awg: '18', mm2: 0.823 },
  { awg: '16', mm2: 1.31 },
  { awg: '14', mm2: 2.08 },
  { awg: '12', mm2: 3.31 },
  { awg: '10', mm2: 5.26 },
  { awg: '8', mm2: 8.37 },
  { awg: '6', mm2: 13.3 },
  { awg: '4', mm2: 21.2 },
  { awg: '2', mm2: 33.6 },
  { awg: '1', mm2: 42.4 },
  { awg: '1/0', mm2: 53.5 },
  { awg: '2/0', mm2: 67.4 },
  { awg: '3/0', mm2: 85.0 },
  { awg: '4/0', mm2: 107.2 },
];

export const METRIC_MM2 = [0.25, 0.5, 0.75, 1, 1.5, 2.5, 4, 6, 10, 16, 25, 35, 50, 70, 95, 120];

// Coeficiente de convección + radiación (W/(m²·K))
export const COOLING_PRESETS = [
  { id: 'closed', h: 6 },
  { id: 'open', h: 12 },
  { id: 'flow', h: 30 },
] as const;
