import { hasRenderableTreatmentData, TREATMENT_REGISTRY } from '../visualTreatments/registry';
import type { ExternalVisualLayerDecision, NormalizedRect, SceneEditPlan, VisualEvidenceCard } from '../types';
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
  if (layer.placement === 'split') {
    const pair = layer.splitLayout;
    if (!pair && (layer.layoutSource === undefined || layer.layoutSource === 'legacy')) return 'EXTERNAL_SPLIT_UNSUPPORTED';
    if (!pair) return 'EXTERNAL_SPLIT_INVALID_BOUNDS';
    const { presenterBounds: presenter, mediaBounds: media } = pair;
    if (!externalLayerRectValid(presenter) || !externalLayerRectValid(media) ||
        presenter.x !== 0 || presenter.width !== 50 || media.x !== 50 || media.width !== 50 ||
        presenter.y !== media.y || presenter.height !== media.height ||
        !(['x', 'y', 'width', 'height'] as const).every((key) => media[key] === layer.spatialAnchor[key])) {
      return 'EXTERNAL_SPLIT_INVALID_BOUNDS';
    }
  }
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

export function externalSplitAtFrame(layer: ExternalVisualLayerDecision, frame: number, assetReady: boolean) {
  if (!layer.render || !assetReady || layer.placement !== 'split' || externalLayerCapability(layer)) return;
  const { from, to } = externalLayerWindow(layer);
  if (frame >= from && frame < to) return layer.splitLayout;
}

// FFmpeg's overlay filter counts its first input frame as n=0.
export function externalOverlayEnable(from: number, to: number) {
  return `gte(n,${from})*lt(n,${to})`;
}

/** Evidence chrome contains only fields approved with the asset. */
export function externalEvidenceLabels(evidence?: VisualEvidenceCard) {
  if (!evidence) return [];
  return [
    { kind: 'badge', text: evidence.badgeTag },
    { kind: evidence.type === 'CTA_CARD' ? 'cta' : 'title', text: evidence.title },
    { kind: 'metric', text: evidence.metricValue },
    { kind: 'before', text: evidence.comparisonLabels?.before },
    { kind: 'after', text: evidence.comparisonLabels?.after },
    { kind: 'subtitle', text: evidence.subtitle },
    { kind: 'callout', text: evidence.calloutPoint },
  ].flatMap(({ kind, text }) => text?.trim() ? [{ kind, text }] : []);
}

export function programmaticPlayback(scene: SceneEditPlan, contractValid: boolean, fps = VISUAL_OUTPUT.fps) {
  const contract = scene.finalRenderContract;
  const decision = contract?.visualTreatment;
  const layout = decision?.layout;
  if (layout?.mode !== 'split' && layout?.mode !== 'cutaway') return {};
  const plan = decision?.plan;
  if (!plan || plan.template === 'BROLL_CUTAWAY' || ('assetUrl' in plan.params && plan.params.assetUrl) ||
      TREATMENT_REGISTRY[plan.template]?.requiresUserAsset) return {};
  const selected = contract?.visualLayers?.find((layer) => layer.id === decision.selectedCandidateId);
  if (!decision.render || decision.spatialPlacement === 'suppressed' || selected?.render === false ||
      selected?.spatialPlacement === 'suppressed') return { suppressed: true };
  if (!contractValid || contract?.spatialValidation?.passed !== true || !hasRenderableTreatmentData(plan))
    return { issue: 'PROGRAMMATIC_CONTRACT_INVALID' };
  if (!externalLayerRectValid(layout.visualBounds) ||
      (layout.captionBounds && !externalLayerRectValid(layout.captionBounds)) ||
      (layout.mode === 'split' ? !layout.presenterBounds || !externalLayerRectValid(layout.presenterBounds) : layout.presenterBounds !== null))
    return { issue: 'PROGRAMMATIC_BOUNDS_INVALID' };
  const start = selected?.startTimeSec ?? scene.start + decision.startAfterSec;
  const end = Math.min(scene.end, selected?.endTimeSec ?? start + plan.duration);
  const from = externalFrameAt(start, fps);
  const to = externalFrameAt(end, fps);
  if (!Number.isSafeInteger(from) || !Number.isSafeInteger(to) || start < scene.start || from >= to)
    return { issue: 'PROGRAMMATIC_FRAME_WINDOW_INVALID' };
  return { window: { layout, from, to } };
}

export function programmaticAtFrame<T extends { from: number; to: number }>(window: T | undefined, frame: number, raw: boolean) {
  return !raw && window && frame >= window.from && frame < window.to ? window : undefined;
}

export function assetCutawayPlayback(scene: SceneEditPlan, contractValid: boolean) {
  const contract = scene.finalRenderContract;
  const treatment = contract?.visualTreatment;
  const plan = treatment?.plan;
  if (plan?.template !== 'BROLL_CUTAWAY' || plan.params.type !== 'BROLL_CUTAWAY') return;
  const approved = contract.visualLayers?.find((layer) => layer.id === treatment.selectedCandidateId);
  const render = treatment.render && treatment.spatialPlacement !== 'suppressed' &&
    !treatment.suppressionReason && (!approved || (approved.render &&
      approved.spatialPlacement !== 'suppressed' && !approved.suppressionReason));
  const anchor = treatment.layout?.visualBounds ?? approved?.spatialAnchor ?? treatment.spatialAnchor;
  const startTimeSec = approved?.startTimeSec ?? scene.start + treatment.startAfterSec;
  const asset = plan.params.assetUrl;
  const layer: ExternalVisualLayerDecision = {
    source: 'broll', placement: 'full', render, assetRefs: asset?.trim() ? [asset] : [],
    spatialAnchor: anchor ?? { x: 0, y: 0, width: 0, height: 0 }, startTimeSec,
    endTimeSec: Math.min(scene.end, approved?.endTimeSec ?? startTimeSec + plan.duration),
    priority: approved?.priority ?? 0,
  };
  const issue = !contractValid ? 'ASSET_CUTAWAY_CONTRACT_INVALID'
    : treatment.layout && (treatment.layout.mode === 'split' || contract.spatialValidation?.passed !== true)
      ? 'ASSET_CUTAWAY_LAYOUT_INVALID' : undefined;
  return { layer, issue, hidePresenter: treatment.layout?.mode === 'cutaway' };
}
