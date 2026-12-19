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

export const NOTE_BACKGROUND_STYLES: Record<
  NoteBackgroundId,
  {
    backgroundColor?: string;
    color?: string;
    backgroundImage?: string;
    backgroundSize?: string;
  }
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
  ruled: {
    backgroundColor: '#f7f1e3',
    color: '#3a2e22',
    backgroundImage:
      'repeating-linear-gradient(to bottom, transparent, transparent 27px, rgba(92, 68, 32, 0.22) 28px)',
  },
  grid: {
    backgroundColor: '#f3f7fb',
    color: '#1c2c3a',
    backgroundImage:
      'linear-gradient(rgba(40, 70, 100, 0.16) 1px, transparent 1px), linear-gradient(90deg, rgba(40, 70, 100, 0.16) 1px, transparent 1px)',
    backgroundSize: '22px 22px',
  },
  dots: {
    backgroundColor: '#f6f3ea',
    color: '#33291c',
    backgroundImage: 'radial-gradient(rgba(70, 58, 36, 0.32) 1.2px, transparent 1.3px)',
    backgroundSize: '16px 16px',
  },
  waves: {
    backgroundColor: '#e7f4f0',
    color: '#16332e',
    backgroundImage:
      'radial-gradient(120% 40px at 0% 100%, rgba(20, 90, 80, 0.18), transparent 70%), radial-gradient(120% 36px at 100% 0%, rgba(20, 90, 80, 0.14), transparent 72%)',
  },
};

export const NOTE_BACKGROUND_LABEL_KEYS = {
  default: 'notes.background.default',
  coral: 'notes.background.coral',
  amber: 'notes.background.amber',
  sage: 'notes.background.sage',
  sky: 'notes.background.sky',
  lilac: 'notes.background.lilac',
  rose: 'notes.background.rose',
  stone: 'notes.background.stone',
  ink: 'notes.background.ink',
  ruled: 'notes.background.ruled',
  grid: 'notes.background.grid',
  dots: 'notes.background.dots',
  waves: 'notes.background.waves',
} as const;

export const KEEP_IMAGE_IDS = [
  'kit-acid',
  'kit-army',
  'kit-baloons',
  'kit-beach',
  'kit-blue-lightning',
  'kit-brainstorm',
  'kit-burger',
  'kit-burn',
  'kit-carrot',
  'kit-coffee',
  'kit-forest-path',
  'kit-game',
  'kit-git',
  'kit-gym',
  'kit-icecream',
  'kit-milkyway',
  'kit-nana',
  'kit-ocean-waves',
  'kit-pattern',
  'kit-red',
  'kit-samurai',
  'kit-scifi',
  'kit-snorkling',
  'kit-surreal-forest',
  'kit-techogym',
  'kit-twilight',
  'kit-wood',
  'kit-yellow-lightning',
] as const;

export function keepImageUrl(background: string) {
  return background.startsWith('kit-') ? `/note-backgrounds/${background.slice(4)}.webp` : undefined;
}
