import type { ExternalVisualLayerDecision, NormalizedRect } from '../types';
import { VISUAL_OUTPUT } from '../visualTreatments/layoutMetrics';

export const externalFrameAt = (seconds: number, fps = VISUAL_OUTPUT.fps) =>
  Math.ceil(seconds * fps - 1e-7);

export function externalLayerWindow(layer: ExternalVisualLayerDecision, fps = VISUAL_OUTPUT.fps) {
  return { from: externalFrameAt(layer.startTimeSec, fps), to: externalFrameAt(layer.endTimeSec, fps) };
}

export function externalLayerRectValid({ x, y, width, height }: NormalizedRect) {
  return [x, y, width, height].every(Number.isFinite) && x >= 0 && y >= 0 &&
    width > 0 && height > 0 && x + width <= 100 && y + height <= 100;
}

export function externalLayerCapability(layer: ExternalVisualLayerDecision, fps = VISUAL_OUTPUT.fps) {
  if (layer.placement === 'split') return 'EXTERNAL_SPLIT_UNSUPPORTED';
  const { from, to } = externalLayerWindow(layer, fps);
  if (!Number.isSafeInteger(from) || !Number.isSafeInteger(to) || from < 0 || to <= from)
    return 'EXTERNAL_FRAME_WINDOW_INVALID';
  if (!externalLayerRectValid(layer.spatialAnchor)) return 'EXTERNAL_BOUNDS_INVALID';
  if (!layer.assetRefs.some(Boolean)) return 'EXTERNAL_ASSET_MISSING';
}

export function externalPixels(bounds: NormalizedRect, width: number, height: number) {
  const x = Math.round(bounds.x * width / 100);
  const y = Math.round(bounds.y * height / 100);
  return { x, y, width: Math.round((bounds.x + bounds.width) * width / 100) - x,
    height: Math.round((bounds.y + bounds.height) * height / 100) - y };
}

// FFmpeg's overlay filter counts its first input frame as n=0.
export function externalOverlayEnable(from: number, to: number) {
  return `gte(n,${from})*lt(n,${to})`;
}
