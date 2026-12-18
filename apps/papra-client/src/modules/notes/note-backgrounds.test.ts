import { describe, expect, test } from 'vitest';
import { NOTE_BACKGROUNDS, NOTE_BACKGROUND_STYLES } from './note-backgrounds';

function channel(value: number) {
  const scaled = value / 255;
  return scaled <= 0.03928 ? scaled / 12.92 : ((scaled + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string) {
  const parsed = Number.parseInt(hex.slice(1), 16);
  return (
    0.2126 * channel((parsed >> 16) & 255) +
    0.7152 * channel((parsed >> 8) & 255) +
    0.0722 * channel(parsed & 255)
  );
}

function contrast(foreground: string, background: string) {
  const lighter = Math.max(luminance(foreground), luminance(background));
  const darker = Math.min(luminance(foreground), luminance(background));
  return (lighter + 0.05) / (darker + 0.05);
}

function mix(foreground: string, background: string, amount: number) {
  const parse = (hex: string) => Number.parseInt(hex.slice(1), 16);
  const ink = parse(foreground);
  const paper = parse(background);
  const blend = (shift: number) =>
    Math.round(((ink >> shift) & 255) * amount + ((paper >> shift) & 255) * (1 - amount));

  return `#${[16, 8, 0].map((shift) => blend(shift).toString(16).padStart(2, '0')).join('')}`;
}

describe('note background contrast', () => {
  test('every colored note ink stays readable, including the softer completed-task ink', () => {
    for (const background of NOTE_BACKGROUNDS) {
      if (background === 'default') {
        continue;
      }

      const surface = NOTE_BACKGROUND_STYLES[background];
      const ink = surface.color ?? '';
      const paper = surface.backgroundColor ?? '';
      const ratio = contrast(ink, paper);
      const completed = contrast(mix(ink, paper, 0.8), paper);

      expect(ratio).toBeGreaterThanOrEqual(7);
      expect(completed).toBeGreaterThanOrEqual(4.5);
    }
  });
});
