import type { NormalizedRect, SceneEditPlan } from '../../src/types';
import { TREATMENT_REGISTRY } from '../../src/visualTreatments/registry';
import { isEvidenceHoldActive, getEvidenceHoldWindow } from '../../src/engine/editingRhythmRuntime';
import { shouldRenderEvidenceLayer } from '../../src/engine/sceneCompositionEngine';
import { getLayerTiming } from '../../src/utils/sharedMediaMapping';
import type { AssetMap, ExternalLayer, InternalLayer, LayerDiagnostic, Treatment, VisualState, VisualLayer } from './visualTypes';

export type VisualScene = Pick<SceneEditPlan, 'id' | 'start' | 'end' | 'role' | 'finalRenderContract'> &
  Partial<Pick<SceneEditPlan, 'adRole' | 'composition_profile' | 'editing_rhythm_plan' | 'talking_head_framing' |
    'camera_dynamics' | 'visual_correction' | 'transition' | 'editing_intensity'>>;
const full: NormalizedRect = { x: 0, y: 0, width: 100, height: 100 };
const pip: NormalizedRect = { x: 62.5, y: 10.15625, width: 33.33333, height: 10.546875 };
const split: NormalizedRect = { x: 50, y: 0, width: 50, height: 100 };
const evidenceAnchor: NormalizedRect = { x: 7, y: 9, width: 86, height: 22 };
const externalDecisions = ['BROLL', 'PRODUCT_DEMO', 'SCREENSHOT', 'GRAPH', 'SPLIT_SCREEN'];

export function validAnchor(a: NormalizedRect | undefined): a is NormalizedRect {
  return !!a && [a.x, a.y, a.width, a.height].every(Number.isFinite) &&
    a.x >= 0 && a.y >= 0 && a.width > 0 && a.height > 0 && a.x + a.width <= 100.000001 && a.y + a.height <= 100.000001;
}

export function mapVisuals(scenes: VisualScene[], assets: AssetMap) {
  const treatments: Treatment[] = [];
  const internal: InternalLayer[] = [];
  const external: ExternalLayer[] = [];
  const diagnostics: LayerDiagnostic[] = [];
  const total = scenes.at(-1)?.end ?? 0;
  const timeline = scenes.map((scene) => ({ ...scene, visual_evidence: scene.finalRenderContract?.evidence?.visualEvidence,
    broll: scene.finalRenderContract?.evidence?.broll, visualDecision: scene.finalRenderContract?.visualDecision }));
  for (const [index, scene] of scenes.entries()) {
    const c = scene.finalRenderContract;
    if (!c) continue;
    const { start, end } = scene;
    const diagnostic = (layer: string, states: VisualState[], reason?: string, assetIdentity?: string) =>
      diagnostics.push({ sceneId: scene.id, layer, states, reason, assetIdentity, runtime: 'NOT_VERIFIED' });
    const mapped = (layer: string, window: Pick<VisualLayer, 'start' | 'end'>, assetIdentity?: string) => {
      const frame = (time: number) => Math.ceil(time * 24 - 1e-7);
      const represented = scenes.some((candidate) => frame(Math.min(window.end, candidate.end)) > frame(Math.max(window.start, candidate.start)));
      diagnostic(layer, ['APPROVED', 'MAPPED', 'SUPPORTED', ...(represented ? ['SCHEDULED' as const] : [])],
        represented ? undefined : 'No output frame intersects the approved window.', assetIdentity);
      diagnostics[diagnostics.length - 1].sourceFrames = { from: frame(window.start), to: frame(window.end) };
    };
    const decision = (source: 'visual_treatment' | 'internal_broll_format', id?: string) =>
      c.visualLayers?.find((item) => item.source === source && (!id || item.id === id)) ??
      c.visualLayers?.find((item) => item.source === source);
    const assetAt = (ref?: string) => ref && Object.hasOwn(assets, ref) ? assets[ref] : undefined;
    const makeWindow = (layerStart: number, layerEnd: number, anchor: NormalizedRect | undefined, placement: string, priority?: number) =>
      validAnchor(anchor) && Number.isFinite(layerStart) && Number.isFinite(layerEnd) && layerStart >= start &&
      layerEnd > layerStart ? { start: layerStart, end: layerEnd, anchor, placement, priority } : undefined;
    const vt = c.visualTreatment;
    const plan = vt?.plan;
    const vtLayer = decision('visual_treatment');
    const overlaySuppressed = (item?: { render: boolean; spatialPlacement?: string; suppressionReason?: string }) =>
      !!item && (!item.render || item.spatialPlacement === 'suppressed' || !!item.suppressionReason);
    let representedRef: string | undefined;

    if (plan || vt?.render) {
      const identity = plan?.template ?? 'visual_treatment';
      if (overlaySuppressed(vt) || overlaySuppressed(vtLayer)) {
        diagnostic(identity, ['SUPPRESSED'], vt?.suppressionReason ?? vtLayer?.suppressionReason);
      } else if (!plan || !vt || !Object.hasOwn(TREATMENT_REGISTRY, plan.template) || plan.params.type !== plan.template) {
        diagnostic(identity, ['APPROVED', 'UNSUPPORTED'], 'Registry or approved parameter mismatch.');
      } else {
        const layerStart = vtLayer?.startTimeSec ?? start + vt.startAfterSec;
        const layerEnd = Math.min(end, vtLayer?.endTimeSec ?? layerStart + plan.duration);
        if (plan.template === 'TALKING_HEAD_FOCUS') {
          if (Number.isFinite(layerStart) && layerStart >= start && layerEnd > layerStart) {
            treatments.push({ start: layerStart, end: layerEnd, params: plan.params, anchor: full,
              placement: 'base-camera', priority: vtLayer?.priority });
            mapped(identity, { start: layerStart, end: layerEnd });
          } else diagnostic(identity, ['APPROVED', 'SUPPORTED'], 'Approved A-roll window is invalid.');
        } else {
          const params = plan.params;
          const ref = 'assetUrl' in params ? params.assetUrl : undefined;
          const asset = assetAt(ref);
          const window = makeWindow(layerStart, layerEnd, vtLayer?.spatialAnchor ?? vt.spatialAnchor,
            vtLayer?.spatialPlacement ?? vt.spatialPlacement ?? vt.placement ?? plan.placement, vtLayer?.priority);
          if ((ref || TREATMENT_REGISTRY[plan.template].requiresUserAsset || plan.template === 'BROLL_CUTAWAY') && !asset) {
            diagnostic(identity, ['APPROVED', 'SUPPORTED', 'MISSING_ASSET'], 'Approved treatment asset is unavailable.');
          } else if (!window) {
            diagnostic(identity, ['APPROVED', 'SUPPORTED'], 'Approved treatment anchor/window is incomplete.');
          } else {
            representedRef = ref;
            treatments.push({ ...window, params, asset, variant: vtLayer?.variant ?? vt.variant ?? plan.variant,
              maxAnimationScale: vtLayer?.maxAnimationScale ?? vt.maxAnimationScale });
            mapped(identity, window, asset?.identity);
          }
        }
      }
    }

    const inner = c.internalVisualLayer;
    const innerLayer = decision('internal_broll_format', inner?.layerId);
    const format = inner?.brollFormat;
    if (inner?.render || (format && format !== 'none')) {
      const identity = 'internal:' + (format ?? 'unknown');
      if (overlaySuppressed(inner) || overlaySuppressed(innerLayer)) {
        diagnostic(identity, ['SUPPRESSED'], inner?.suppressionReason ?? innerLayer?.suppressionReason);
      } else if (!inner || (format !== 'typography' && format !== 'motion_graphic' && format !== 'data_card')) {
        diagnostic(identity, ['APPROVED', 'UNSUPPORTED'], 'Unsupported internal format.');
      } else {
        const fallback = getLayerTiming(start, end, format);
        const layerStart = innerLayer?.startTimeSec ?? (inner.startAfterSec === undefined ? fallback.start : start + inner.startAfterSec);
        const layerEnd = Math.min(end, innerLayer?.endTimeSec ?? (inner.durationSec ? layerStart + inner.durationSec : fallback.end));
        const window = makeWindow(layerStart, layerEnd, innerLayer?.spatialAnchor ?? inner.spatialAnchor,
          innerLayer?.spatialPlacement ?? inner.spatialPlacement ?? '', innerLayer?.priority);
        if (!window || !inner.content?.trim()) diagnostic(identity, ['APPROVED', 'SUPPORTED'], 'Approved internal content, anchor or timing is missing.');
        else {
          internal.push({ ...window, format, text: inner.content, maxAnimationScale: innerLayer?.maxAnimationScale ?? inner.maxAnimationScale });
          mapped(identity, window);
        }
      }
    }

    const broll = c.evidence?.broll;
    const evidence = c.evidence?.visualEvidence;
    const profile = scene.composition_profile;
    const rhythmScene = timeline[index];
    const startAfterLock = profile?.hookFocalLockActive && profile.suppressedElements?.includes('SECONDARY_CARDS_IN_HOOK_WINDOW')
      ? start + (profile.hookFocalLockDurationSec || 1.2) : start;
    const allowed = externalDecisions.includes(c.visualDecision ?? '') || (!!evidence && isEvidenceHoldActive(rhythmScene, start));
    const candidates = [broll?.previewUrl, broll?.sourceUrl];
    const brollRef = candidates.find((ref) => {
      const candidate = assetAt(ref);
      return candidate && (!broll?.mediaType || candidate.kind === broll.mediaType);
    });
    const evidenceRef = evidence?.userAssetUrl;
    const isRepresented = (ref?: string) => !!ref && (ref === representedRef ||
      (!!representedRef && assetAt(ref)?.identity === assetAt(representedRef)?.identity && !!assetAt(ref)));
    const hold = evidence ? getEvidenceHoldWindow(rhythmScene, timeline, index, total) : undefined;
    const holdEnd = hold?.holdRequired && hold.canExtendWithinTimeline ? Math.min(total, hold.holdUntilSec) : end;

    let scheduledBrollIdentity: string | undefined;
    if (broll) {
      const isGenericSuppressed = profile?.suppressedElements?.includes('GENERIC_BROLL') && !evidence;
      if (!allowed || isGenericSuppressed || isRepresented(brollRef)) {
        diagnostic('B-roll', ['SUPPRESSED'], isRepresented(brollRef) ? 'Same asset is represented by the approved treatment.' : 'Existing external-layer policy.');
      } else {
        const asset = assetAt(brollRef);
        if (!asset) diagnostic('B-roll', ['APPROVED', 'SUPPORTED', 'MISSING_ASSET'], 'Approved B-roll asset is unavailable or its media type differs.');
        else {
          const style = broll.overlay_style ?? (c.visualDecision === 'SPLIT_SCREEN' ? 'split' : 'pip');
          const layerStart = Math.max(startAfterLock, start + Math.max(0, broll.startOffset ?? 0));
          const faceCap = style === 'full' && scene.talking_head_framing?.is_talking_head &&
            scene.talking_head_framing.protection_status !== 'SAFE_FALLBACK' ? layerStart + 1.5 : Infinity;
          const layerEnd = Math.min(holdEnd, faceCap,
            broll.duration && broll.duration > 0 ? start + Math.max(0, broll.startOffset ?? 0) + broll.duration : Infinity);
          const window = makeWindow(layerStart, layerEnd, style === 'full' ? full : style === 'split' ? split : pip, style, 0);
          if (!window) diagnostic('B-roll', ['APPROVED', 'SUPPORTED'], 'B-roll interval cannot be scheduled.');
          else {
            external.push({ ...window, asset, fit: 'cover', opacity: Math.max(0, Math.min(1, broll.opacity ?? 1)),
              transition: broll.entryTransition, badge: broll.badgeTag });
            mapped('B-roll', window, asset.identity);
            scheduledBrollIdentity = asset.identity;
          }
        }
      }
    }
    if (evidence && evidence.type !== 'NONE') {
      if ((!allowed && !shouldRenderEvidenceLayer(rhythmScene, startAfterLock)) ||
          isRepresented(evidenceRef) || (!!scheduledBrollIdentity && scheduledBrollIdentity === assetAt(evidenceRef)?.identity)) {
        diagnostic('Evidence:' + evidence.type, ['SUPPRESSED'], 'Existing suppression or asset already represented by an approved layer.');
      } else {
        const identity = 'Evidence:' + evidence.type;
        const asset = assetAt(evidenceRef);
        const window = makeWindow(startAfterLock, holdEnd, evidenceAnchor, 'evidence', 1);
        if (!asset) diagnostic(identity, ['APPROVED', 'SUPPORTED', 'MISSING_ASSET'], 'Approved evidence asset is unavailable.');
        else if (!window) diagnostic(identity, ['APPROVED', 'SUPPORTED'], 'Evidence interval cannot be scheduled.');
        else {
          external.push({ ...window, asset, fit: 'contain', opacity: 1, title: evidence.title,
            subtitle: [evidence.subtitle, evidence.calloutPoint, evidence.comparisonLabels?.before, evidence.comparisonLabels?.after].filter(Boolean).join(' · '),
            badge: evidence.badgeTag, metric: evidence.metricValue });
          mapped(identity, window, asset.identity);
        }
      }
    }
  }
  return { treatments, internal, external, diagnostics };
}
