// Celdas de ion-litio "tabless" (full-tab) del mercado.
// Tabless (full-tab) lithium-ion cells on the market. Data compiled December 2026.
//
// Reglas de los datos / data rules:
//  · Solo lo que publica una fuente; lo que no se publica es null, nunca una estimación.
//    Only what a source publishes; anything unpublished is null, never a guess.
//  · I     = continua SIN corte por temperatura (o la medida por un tercero, ver iBasis)
//            continuous current WITHOUT a temperature cut-off (or independently tested, see iBasis)
//  · iHot  = máxima "continua" que solo vale hasta llegar a tCut (°C). tCut null = la fuente no dice la condición.
//            max "continuous" valid only until tCut (°C) is reached. tCut null = condition not stated.
//  · mass  = la publicada; en Highstar y BAK 50D, calculada de sus Wh/kg publicados.
//            as published; for Highstar and BAK 50D, worked out from their published Wh/kg.
//  · V     = 3,6 V cuando la fuente no la da / 3.6 V where the source does not state it.
//  · d, h  = medidas publicadas; si faltan, las nominales del formato (se muestran con ≈, ver isNominalSize).
//            published size; where missing, the nominal size of the format (shown with ≈, see isNominalSize).
//  · acir  = 1 kHz AC, dcir = DC. Son métodos distintos: la DC suele ser mayor.

export type CellFormat = '18650' | '21700' | '46xx';

/**
 * Marca de la soldadura láser de fábrica en el fondo (negativo): por ahí sale la corriente del colector.
 * Factory laser-weld mark on the can bottom (negative): that is where the collector current comes out.
 */
export type WeldMark = 'spiral' | 'arcs' | 'circle' | 'unknown';

export type CellStatus = 'stock' | 'new' | 'industrial' | 'salvage';

export type Cell = {
  id: string;
  brand: string;
  model: string;
  fmt: CellFormat;
  cap_mAh: number;
  V: number;
  acir: number | null; // mΩ
  acirTyp?: boolean; // true = valor típico o medido; si no, es el límite del datasheet (≤)
  dcir: number | null; // mΩ
  I: number | null; // A
  iBasis?: 'sheet' | 'test';
  iHot: number | null; // A
  tCut: number | null; // °C
  pulse: { A: number; s: number | null } | null;
  charge: number | null; // A, máximo declarado (no la carga estándar ni la de un ensayo)
  mass: number | null; // g
  d: number; // mm
  h: number; // mm
  mark: WeldMark;
  status: CellStatus;
  src: SourceId[];
};

export const SOURCES = {
  bak45d: { label: 'NKON – BAK N21700-45D', url: 'https://www.nkon.nl/en/bak-n21700-45d-4400mah-60a.html' },
  large: {
    label: 'Large Battery – tabless OEM guide (BAK, EVE, Tenpower)',
    url: 'https://www.large-battery.com/blog/tabless-18650-and-21700-cells-an-oem-guide-to-high-power-battery-pack-design',
  },
  kury: { label: 'Kurybees – cell library', url: 'https://kurybees.com/en/cell-library/' },
  shli: {
    label: 'Shlizone – tabless 21700 cells in 2026',
    url: 'https://shlizone.com/blogs/%E6%96%B0%E9%97%BB/best-tabless-21700-battery-cells-in-2026-technology-specifications-and-market-availability',
  },
  saviors: { label: 'Cell Saviors – cell database', url: 'https://cellsaviors.com/cell-database/21700' },
  jp30shop: { label: 'DIY500AMP – Ampace JP30P1', url: 'https://diy500amp.com/products/ampace-jp30-18650-3000mah-56a' },
  jp30mooch: {
    label: 'Mooch – JP30 bench test and teardown',
    url: 'https://www.e-cigarette-forum.com/threads/bench-test-results-lt-19660a-ampace-jp30-ratings-unknown-18650.990555/',
  },
  jp40bd: { label: 'Battery Design – Ampace JP40', url: 'https://www.batterydesign.net/ampace-jp40/' },
  jp40mooch: {
    label: 'Mooch – JP40 bench test',
    url: 'https://www.e-cigarette-forum.com/threads/bench-test-results-ampace-jp40-45a-4000mah-21700-all-diff-serial-num-and-code-boxes.988706/',
  },
  jp50ds: {
    label: 'Ampace JP50P1 datasheet',
    url: 'https://batteryrealdata.com/assets/datasheets/ampace-jp50p1-21700-5000mah-40a-lithium-ion-cell-datasheet.pdf',
  },
  eve30: { label: 'EVE – 18650 30PL', url: 'https://www.evemall.eu/consumer-battery/cylindrical-ncm-cell/18650-30pl' },
  eve30shop: {
    label: 'DIY500AMP – EVE 30PL',
    url: 'https://diy500amp.com/products/eve-30pl-18650-3000mah-60a-tabless-battery-cell',
  },
  eve30mooch: {
    label: 'Mooch – EVE 30PL bench test',
    url: 'https://www.e-cigarette-forum.com/threads/bench-test-results-eve-30pl-60a-3000mah-tabless-18650-with-ccc-logo.991749/',
  },
  eve30tear: { label: 'Mooch – EVE 30PL teardown', url: 'https://patreon.com/posts/eve-30pl-138751543' },
  eve40ds: {
    label: 'EVE INR21700-40PL datasheet',
    url: 'https://18650pro.ru/upload/iblock/998/pnbyifhy47i4gfcxhbx4uihsh1zvtl3v.pdf',
  },
  eve50ds: {
    label: 'EVE INR21700/50PL datasheet',
    url: 'https://cdn.shopify.com/s/files/1/0721/2761/1190/files/EVE_50PL_21700_datasheet.pdf?v=1778265982',
  },
  eve50dim: { label: 'Bicycle Motor Works – EVE 50PL', url: 'https://www.bicyclemotorworks.com/cell-brand-data-1/eve-50pl' },
  rs40ds: {
    label: 'Reliance INR21700-RS40 datasheet',
    url: 'https://cdn.shopify.com/s/files/1/0670/0125/3945/files/RELIANCE-RS40_Datasheet.pdf?v=1757089817',
  },
  rs50ds: {
    label: 'Reliance INR21700-RS50 specification',
    url: 'https://manuals.plus/m/25641b0d89a05cc0f8b879f1eb52fcab8ca7032b89a10769bc7a32d40949503f',
  },
  rs50mooch: {
    label: 'Mooch – Reliance RS50 bench test',
    url: 'https://www.e-cigarette-forum.com/threads/bench-test-results-reliance-rs50-70a-4950mah-21700-pre-production-samples.991482/',
  },
  ten30: { label: 'Coninno – Tenpower 18650-30XG', url: 'https://www.coninnopower.com/product/tabless-battery-18650/' },
  ten30db: { label: 'Cell Saviors – Tenpower 30XG', url: 'https://cellsaviors.com/cell-database/tenpower-30xg' },
  ten40: { label: 'CH-AmpX – Tenpower 21700-40XG', url: 'https://ch-ampx.com/product/tenpower-21700-40xg-4000mah-45a/' },
  ten40b: { label: 'Coninno – Tenpower 21700-40XG', url: 'https://www.coninnopower.com/product/tabless-21700-40xg-battery/' },
  ten40db: { label: 'Cell Saviors – Tenpower 40XG', url: 'https://cellsaviors.com/cell-database/tenpower-40xg' },
  ten50: { label: 'Coninno – Tenpower 21700-50XG', url: 'https://www.coninnopower.com/product/21700-tabless-cells/' },
  ten50b: {
    label: 'RC Flightpath – Tenpower 50XG',
    url: 'https://www.rcflightpath.com/articles/batteries/Tabless_LiON_Cell_Batteries.html',
  },
  sam50u: {
    label: 'United Lithium – Samsung SDI 50U',
    url: 'https://unitedlithium.us/blogs/news/samsung-sdi-50u-the-new-benchmark-for-high-power-21700-cells',
  },
  tesla: { label: 'Battery Design – Tesla 4680', url: 'https://www.batterydesign.net/tesla-4680-cell/' },
  eve4695: { label: 'LFP Battery – 46xx overview', url: 'https://lfp-battery.com/4680-battery-cell.html' },
  // Soldadura / welding
  spot: {
    label: 'esk8.news – spot-weld resistance tests on JP40 (SternWake)',
    url: 'https://forum.esk8.news/t/the-unofficial-spot-weld-resistance-testing-and-discussion-thread/91305',
  },
  sandwich: {
    label: 'Endless Sphere – copper/nickel sandwich buses',
    url: 'https://endless-sphere.com/sphere/threads/copper-nickel-sandwich-buses-for-series-connections.108006/',
  },
  kweld: {
    label: 'Endless Sphere – kWeld thread (copper thickness limit)',
    url: 'https://endless-sphere.com/sphere/threads/kweld-next-level-diy-battery-spot-welder.89039/page-63',
  },
} as const;

export type SourceId = keyof typeof SOURCES;

const D18 = { fmt: '18650' as const, d: 18.4, h: 65.2 };
const D21 = { fmt: '21700' as const, d: 21.2, h: 70.4 };

export const CELLS: Cell[] = [
  // ───────── 18650 ─────────
  {
    ...D18, id: 'jp30', brand: 'Ampace', model: 'JP30', cap_mAh: 3000, V: 3.68, acir: 5, dcir: null,
    I: 36, iBasis: 'sheet', iHot: 56, tCut: 80, pulse: null, charge: 9, mass: 50, mark: 'arcs', status: 'stock',
    src: ['jp30shop', 'jp30mooch'],
  },
  {
    ...D18, id: 'eve30pl', brand: 'EVE', model: '30PL', cap_mAh: 3000, V: 3.65, acir: 6, dcir: 6.5,
    I: 45, iBasis: 'test', iHot: 60, tCut: 75, pulse: { A: 140, s: null }, charge: 9, mass: 47, d: 18.35, h: 65.15, mark: 'circle', status: 'stock',
    src: ['eve30', 'eve30shop', 'eve30mooch', 'eve30tear'],
  },
  {
    ...D18, id: 'ten30xg', brand: 'Tenpower', model: '30XG', cap_mAh: 3000, V: 3.6, acir: 5, dcir: 5,
    I: 40, iBasis: 'sheet', iHot: null, tCut: null, pulse: null, charge: 15, mass: 48, d: 18.5, h: 65.3, mark: 'unknown', status: 'stock',
    src: ['ten30', 'ten30db'],
  },
  {
    ...D18, id: 'bak30d', brand: 'BAK', model: '30D', cap_mAh: 3000, V: 3.6, acir: 5, dcir: null,
    I: null, iHot: 60, tCut: null, pulse: { A: 120, s: 10 }, charge: null, mass: null, mark: 'unknown', status: 'new',
    src: ['large'],
  },
  {
    ...D18, id: 'hs30ps', brand: 'Highstar', model: '30PS', cap_mAh: 3000, V: 3.6, acir: 5, acirTyp: true, dcir: null,
    I: null, iHot: 60, tCut: null, pulse: null, charge: 9, mass: 45, mark: 'unknown', status: 'industrial',
    src: ['kury'],
  },
  // ───────── 21700 · 4–4,5 Ah ─────────
  {
    ...D21, id: 'jp40', brand: 'Ampace', model: 'JP40', cap_mAh: 4000, V: 3.6, acir: 4, acirTyp: true, dcir: null,
    I: 45, iBasis: 'sheet', iHot: 60, tCut: 75, pulse: { A: 140, s: null }, charge: null, mass: 69, d: 21.22, h: 70.3, mark: 'spiral', status: 'stock',
    src: ['jp40bd', 'jp40mooch'],
  },
  {
    ...D21, id: 'eve40pl', brand: 'EVE', model: '40PL', cap_mAh: 4000, V: 3.6, acir: null, dcir: 5,
    I: null, iHot: 70, tCut: 75, pulse: null, charge: 8, mass: 67, mark: 'unknown', status: 'stock',
    src: ['eve40ds', 'saviors'],
  },
  {
    ...D21, id: 'ten40xg', brand: 'Tenpower', model: '40XG', cap_mAh: 4000, V: 3.6, acir: 3.5, dcir: null,
    I: 45, iBasis: 'sheet', iHot: 90, tCut: 80, pulse: { A: 160, s: 5 }, charge: 12, mass: 70, d: 21.5, h: 70.5, mark: 'unknown', status: 'stock',
    src: ['ten40', 'ten40b', 'ten40db'],
  },
  {
    ...D21, id: 'rs40', brand: 'Reliance', model: 'RS40', cap_mAh: 4000, V: 3.6, acir: null, dcir: 4.8,
    I: null, iHot: 70, tCut: 80, pulse: null, charge: null, mass: 67, mark: 'unknown', status: 'stock',
    src: ['rs40ds', 'saviors'],
  },
  {
    ...D21, id: 'bak40d', brand: 'BAK', model: '40D', cap_mAh: 4000, V: 3.6, acir: null, dcir: null,
    I: null, iHot: 100, tCut: null, pulse: null, charge: null, mass: null, mark: 'unknown', status: 'industrial',
    src: ['shli'],
  },
  {
    ...D21, id: 'hs40ps', brand: 'Highstar', model: '40PS', cap_mAh: 4000, V: 3.6, acir: 4, acirTyp: true, dcir: null,
    I: null, iHot: 60, tCut: null, pulse: null, charge: 8, mass: 66, mark: 'unknown', status: 'industrial',
    src: ['kury', 'shli'],
  },
  {
    ...D21, id: 'bak45d', brand: 'BAK', model: '45D', cap_mAh: 4500, V: 3.6, acir: null, dcir: 5,
    I: 30, iBasis: 'sheet', iHot: 60, tCut: 80, pulse: null, charge: null, mass: 69, d: 21.3, h: 70.5, mark: 'unknown', status: 'stock',
    src: ['bak45d', 'saviors'],
  },
  // ───────── 21700 · 5 Ah ─────────
  {
    ...D21, id: 'jp50', brand: 'Ampace', model: 'JP50', cap_mAh: 5000, V: 3.6, acir: 4, dcir: null,
    I: 40, iBasis: 'sheet', iHot: 60, tCut: 80, pulse: { A: 180, s: 5 }, charge: null, mass: 72, d: 21.35, h: 70.45, mark: 'unknown', status: 'stock',
    src: ['jp50ds'],
  },
  {
    ...D21, id: 'eve50pl', brand: 'EVE', model: '50PL', cap_mAh: 5000, V: 3.6, acir: 5, dcir: null,
    I: null, iHot: 50, tCut: 75, pulse: null, charge: 10, mass: 72, d: 21.15, h: 70.15, mark: 'unknown', status: 'stock',
    src: ['eve50ds', 'eve50dim'],
  },
  {
    ...D21, id: 'ten50xg', brand: 'Tenpower', model: '50XG', cap_mAh: 5000, V: 3.6, acir: 4, dcir: null,
    I: 40, iBasis: 'sheet', iHot: 90, tCut: 75, pulse: { A: 140, s: 3 }, charge: 15, mass: 71, d: 21.5, h: 70.5, mark: 'unknown', status: 'stock',
    src: ['ten50', 'ten50b'],
  },
  {
    ...D21, id: 'rs50', brand: 'Reliance', model: 'RS50', cap_mAh: 4950, V: 3.6, acir: 4, dcir: 5.3,
    I: null, iHot: 70, tCut: 80, pulse: null, charge: 15, mass: null, mark: 'unknown', status: 'stock',
    src: ['rs50ds', 'rs50mooch'],
  },
  {
    ...D21, id: 'bak50d', brand: 'BAK', model: '50D', cap_mAh: 5000, V: 3.6, acir: 5, dcir: null,
    I: null, iHot: 50, tCut: null, pulse: null, charge: 10, mass: 70, mark: 'unknown', status: 'stock',
    src: ['large', 'kury'],
  },
  {
    ...D21, id: 'hs50ps', brand: 'Highstar', model: '50PS', cap_mAh: 5000, V: 3.6, acir: 5, acirTyp: true, dcir: null,
    I: null, iHot: 60, tCut: null, pulse: null, charge: 8, mass: 67, mark: 'unknown', status: 'industrial',
    src: ['kury', 'shli'],
  },
  {
    ...D21, id: 'sam50u', brand: 'Samsung SDI', model: '50U', cap_mAh: 5000, V: 3.6, acir: 3.3, acirTyp: true, dcir: 8.1,
    I: null, iHot: 40, tCut: null, pulse: null, charge: null, mass: null, d: 21.4, h: 70.62, mark: 'unknown', status: 'new',
    src: ['sam50u'],
  },
  {
    ...D21, id: 'amp50q', brand: 'Amprius', model: '50Q (SA124)', cap_mAh: 5000, V: 3.6, acir: null, dcir: 5,
    I: null, iHot: 50, tCut: null, pulse: null, charge: null, mass: null, mark: 'unknown', status: 'new',
    src: ['shli', 'saviors'],
  },
  // ───────── 21700 · 6 Ah ─────────
  {
    ...D21, id: 'ten60xg', brand: 'Tenpower', model: '60XG', cap_mAh: 6000, V: 3.6, acir: null, dcir: null,
    I: null, iHot: 50, tCut: null, pulse: null, charge: null, mass: null, mark: 'unknown', status: 'new',
    src: ['shli'],
  },
  {
    ...D21, id: 'rs60', brand: 'Reliance', model: 'RS60', cap_mAh: 5850, V: 3.6, acir: null, dcir: null,
    I: null, iHot: 50, tCut: null, pulse: null, charge: null, mass: null, mark: 'unknown', status: 'new',
    src: ['shli', 'saviors'],
  },
  {
    ...D21, id: 'amp60q', brand: 'Amprius', model: '60Q', cap_mAh: 6000, V: 3.5, acir: null, dcir: null,
    I: null, iHot: 60, tCut: null, pulse: null, charge: null, mass: null, mark: 'unknown', status: 'new',
    src: ['shli'],
  },
  // ───────── 46xx ─────────
  {
    fmt: '46xx', id: 'tesla4680', brand: 'Tesla', model: '4680', cap_mAh: 23400, V: 3.7, acir: null, dcir: 7,
    I: null, iHot: null, tCut: null, pulse: null, charge: null, mass: 355, d: 46, h: 80, mark: 'unknown', status: 'salvage',
    src: ['tesla'],
  },
  {
    fmt: '46xx', id: 'eve4695', brand: 'EVE', model: '4695E', cap_mAh: 30000, V: 3.67, acir: null, dcir: null,
    I: null, iHot: null, tCut: null, pulse: null, charge: null, mass: null, d: 46, h: 95, mark: 'unknown', status: 'industrial',
    src: ['eve4695'],
  },
];

/** true si no hay medidas publicadas y se usan las nominales del formato. */
export const isNominalSize = (c: Cell): boolean =>
  (c.d === D18.d && c.h === D18.h) || (c.d === D21.d && c.h === D21.h);

export const cellById = (id: string | null): Cell | null => CELLS.find((c) => c.id === id) ?? null;

/**
 * Resistencia interna que usa la calculadora: DC si se conoce, si no el límite AC, si no un valor supuesto.
 * Internal resistance used by the calculator: DC if known, else the AC limit, else an assumed value.
 */
export function cellIR(c: Cell): { value: number; basis: 'dc' | 'ac' | 'assumed' } {
  if (c.dcir !== null) return { value: c.dcir, basis: 'dc' };
  if (c.acir !== null) return { value: c.acir, basis: 'ac' };
  return { value: c.fmt === '46xx' ? 2 : 5, basis: 'assumed' };
}

/**
 * Corriente por celda frente a lo publicado: 'ok', 'hot' (solo dentro del límite con corte por temperatura) u 'over'.
 * Si solo se publica el límite con corte, se considera 'hot' a partir de la mitad.
 */
export function cellLoadLevel(c: Cell, Icell: number): 'ok' | 'hot' | 'over' {
  const free = c.I ?? (c.iHot !== null ? c.iHot / 2 : Infinity);
  if (!(Icell > free)) return 'ok';
  return c.iHot !== null && Icell <= c.iHot ? 'hot' : 'over';
}
