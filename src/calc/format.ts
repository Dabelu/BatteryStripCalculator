// Formateo numérico en estilo español (coma decimal) y notación científica legible.

const SUP: Record<string, string> = {
  '-': '⁻',
  '0': '⁰',
  '1': '¹',
  '2': '²',
  '3': '³',
  '4': '⁴',
  '5': '⁵',
  '6': '⁶',
  '7': '⁷',
  '8': '⁸',
  '9': '⁹',
};

let DEC = ',';
/** Separador decimal según idioma ('.' o ','). */
export function setDecimal(sep: string) {
  DEC = sep;
}
const comma = (s: string) => s.replace('.', DEC);

/** Número con `sig` cifras significativas, sin ceros sobrantes. */
export function num(v: number, sig = 3): string {
  if (!isFinite(v)) return v > 0 ? '∞' : '—';
  if (v === 0) return '0';
  const a = Math.abs(v);
  if (a >= 1e5 || a < 1e-3) return sci(v, sig);
  const digits = Math.max(0, sig - 1 - Math.floor(Math.log10(a)));
  let s = v.toFixed(Math.min(digits, 6));
  if (s.includes('.')) s = s.replace(/0+$/, '').replace(/\.$/, '');
  return comma(s);
}

/** Notación científica: 8,5·10⁻⁸ */
export function sci(v: number, sig = 4): string {
  if (!isFinite(v)) return '∞';
  if (v === 0) return '0';
  const e = Math.floor(Math.log10(Math.abs(v)));
  let m = (v / Math.pow(10, e)).toFixed(sig - 1);
  if (m.includes('.')) m = m.replace(/0+$/, '').replace(/\.$/, '');
  if (e === 0) return comma(m);
  const exp = String(e)
    .split('')
    .map((c) => SUP[c] ?? c)
    .join('');
  return `${comma(m)}·10${exp}`;
}

/** Interpreta texto del usuario admitiendo coma decimal. */
export function parseNum(s: string): number {
  const v = parseFloat(s.replace(',', '.').trim());
  return isFinite(v) ? v : NaN;
}
