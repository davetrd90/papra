import { describe, expect, test } from 'vitest';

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

describe('reflect theme contrast', () => {
  test('reading ink, muted labels, and cream-on-sage chrome stay readable', () => {
    expect(contrast('#243028', '#f7f4ec')).toBeGreaterThanOrEqual(7);
    expect(contrast('#3e4a3c', '#f7f4ec')).toBeGreaterThanOrEqual(4.5);
    expect(contrast('#f7f3e8', '#566042')).toBeGreaterThanOrEqual(4.5);
  });
});
