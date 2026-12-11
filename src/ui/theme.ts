import { Platform } from 'react-native';

export const C = {
  bg: '#F3EFE8',
  card: '#FFFFFF',
  ink: '#1D1B18',
  muted: '#6E685F',
  faint: '#A39C90',
  line: '#E4DDD2',
  copper: '#B4612A',
  copperSoft: '#F6E7DB',
  ok: '#2F7A4D',
  okSoft: '#E3F1E8',
  warn: '#9A6512',
  warnSoft: '#FBF0DA',
  bad: '#A63A2E',
  badSoft: '#F8E3E0',
  mathBg: '#F7F4EF',
};

export const MONO = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' });
