export const MIN_IMAGE_SCALE = 1;
export const MAX_IMAGE_SCALE = 5;
export const DOUBLE_TAP_IMAGE_SCALE = 2.5;

// Scale 1 is "fit the whole image". Pinch cannot shrink past that, so a tall photo is never cropped by default.
export function clampImageScale(scale: number) {
  'worklet';
  if (!Number.isFinite(scale)) {
    return MIN_IMAGE_SCALE;
  }

  return Math.min(MAX_IMAGE_SCALE, Math.max(MIN_IMAGE_SCALE, scale));
}

// Keeps a zoomed image from being panned entirely off the viewport.
export function clampImagePan({
  translation,
  size,
  scale,
}: {
  translation: number;
  size: number;
  scale: number;
}) {
  'worklet';
  if (!Number.isFinite(translation) || !Number.isFinite(size) || size <= 0) {
    return 0;
  }

  const limit = Math.max(0, ((clampImageScale(scale) - 1) * size) / 2);

  return Math.min(limit, Math.max(-limit, translation));
}
