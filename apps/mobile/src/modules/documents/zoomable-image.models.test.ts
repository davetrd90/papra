import { describe, expect, test } from 'vitest';
import { clampImagePan, clampImageScale } from './zoomable-image.models';

describe('zoomable image', () => {
  test('the fitted image cannot be pinched smaller than the screen, and zoom is capped', () => {
    expect(clampImageScale(0.2)).toBe(1);
    expect(clampImageScale(1)).toBe(1);
    expect(clampImageScale(2.5)).toBe(2.5);
    expect(clampImageScale(12)).toBe(5);
    expect(clampImageScale(Number.NaN)).toBe(1);
  });

  test('panning is locked while the whole image fits, and limited once zoomed', () => {
    expect(clampImagePan({ translation: 80, size: 400, scale: 1 })).toBe(0);
    expect(clampImagePan({ translation: 300, size: 400, scale: 2 })).toBe(200);
    expect(clampImagePan({ translation: -40, size: 800, scale: 1.5 })).toBe(-40);
  });
});
