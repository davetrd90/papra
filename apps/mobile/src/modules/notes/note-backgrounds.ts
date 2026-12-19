export const NOTE_BACKGROUNDS = [
  'default',
  'coral',
  'amber',
  'sage',
  'sky',
  'lilac',
  'rose',
  'stone',
  'ink',
  'ruled',
  'grid',
  'dots',
  'waves',
] as const;

export type NoteBackgroundId = (typeof NOTE_BACKGROUNDS)[number];

export const NOTE_SURFACE: Record<
  NoteBackgroundId,
  { backgroundColor?: string; color?: string; pattern?: 'ruled' | 'grid' | 'dots' | 'waves' }
> = {
  default: {},
  coral: { backgroundColor: '#f7c1b4', color: '#3b1d1a' },
  amber: { backgroundColor: '#f6d48a', color: '#3a2a08' },
  sage: { backgroundColor: '#cde5c2', color: '#1d3320' },
  sky: { backgroundColor: '#c5dff5', color: '#163044' },
  lilac: { backgroundColor: '#e0d4f5', color: '#2c2342' },
  rose: { backgroundColor: '#f6d0df', color: '#40202c' },
  stone: { backgroundColor: '#e6e1d8', color: '#2c2924' },
  ink: { backgroundColor: '#3a4154', color: '#f4f6fb' },
  ruled: { backgroundColor: '#f7f1e3', color: '#3a2e22', pattern: 'ruled' },
  grid: { backgroundColor: '#f3f7fb', color: '#1c2c3a', pattern: 'grid' },
  dots: { backgroundColor: '#f6f3ea', color: '#33291c', pattern: 'dots' },
  waves: { backgroundColor: '#e7f4f0', color: '#16332e', pattern: 'waves' },
};

export function noteSurface(background: string | undefined) {
  if (background?.startsWith('kit-')) {
    return { color: '#f7f4ec' };
  }

  if (background !== undefined && background in NOTE_SURFACE) {
    return NOTE_SURFACE[background as NoteBackgroundId];
  }

  return NOTE_SURFACE.default;
}
