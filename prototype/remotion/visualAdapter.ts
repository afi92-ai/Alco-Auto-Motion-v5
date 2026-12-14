import type { NormalizedRect, SceneEditPlan } from '../../src/types';
import { hasRenderableTreatmentData, TREATMENT_REGISTRY } from '../../src/visualTreatments/registry';
import type { AssetMap, ExternalLayer, InternalLayer, LayerDiagnostic, Treatment, VisualState, VisualLayer } from './visualTypes';

export type VisualScene = Pick<SceneEditPlan, 'id' | 'start' | 'end' | 'role' | 'finalRenderContract'> &
  Partial<Pick<SceneEditPlan, 'adRole' | 'composition_profile' | 'editing_rhythm_plan' | 'talking_head_framing' |
    'camera_dynamics' | 'visual_correction' | 'transition' | 'editing_intensity'>>;
const full: NormalizedRect = { x: 0, y: 0, width: 100, height: 100 };

export function validAnchor(a: NormalizedRect | undefined): a is NormalizedRect {
  return !!a && [a.x, a.y, a.width, a.height].every(Number.isFinite) &&
    a.x >= 0 && a.y >= 0 && a.width > 0 && a.height > 0 && a.x + a.width <= 100.000001 && a.y + a.height <= 100.000001;
}

export function mapVisuals(scenes: VisualScene[], assets: AssetMap) {
  const treatments: Treatment[] = [];
  const internal: InternalLayer[] = [];
  const external: ExternalLayer[] = [];
  const diagnostics: LayerDiagnostic[] = [];
  for (const scene of scenes) {
    const c = scene.finalRenderContract;
    if (!c) continue;
    const sceneDiagnosticStart = diagnostics.length;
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
    const vtLayer = decision('visual_treatment', vt?.selectedCandidateId);
    const overlaySuppressed = (item?: { render: boolean; spatialPlacement?: string; suppressionReason?: string }) =>
      !!item && (!item.render || item.spatialPlacement === 'suppressed' || !!item.suppressionReason);

    if (!plan && !vt?.render) {
      diagnostic('visual_treatment', vt?.plan === null ? ['SUPPRESSED'] : ['NO_CANDIDATE'], vt?.suppressionReason);
    } else {
      const identity = plan?.template ?? 'visual_treatment';
      if (plan?.template === 'TALKING_HEAD_FOCUS' && !vt?.render) {
        diagnostic(identity, ['NOT_REQUIRED'], vt?.reason);
      } else if (overlaySuppressed(vt) || overlaySuppressed(vtLayer)) {
        diagnostic(identity, ['SUPPRESSED'], vt?.suppressionReason ?? vtLayer?.suppressionReason);
      } else if (!plan || !vt || !hasRenderableTreatmentData(plan)) {
        diagnostic(identity, ['APPROVED', 'UNSUPPORTED'], 'Registry or approved parameter mismatch.');
      } else if (vt.layout && c.spatialValidation?.passed !== true) {
        diagnostic(identity, ['APPROVED', 'UNSUPPORTED'], 'Programmatic layout failed spatial validation.');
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
          const window = makeWindow(layerStart, layerEnd, vt.layout?.visualBounds ?? vtLayer?.spatialAnchor ?? vt.spatialAnchor,
            vtLayer?.spatialPlacement ?? vt.spatialPlacement ?? vt.placement ?? plan.placement, vtLayer?.priority);
          if ((ref || TREATMENT_REGISTRY[plan.template].requiresUserAsset || plan.template === 'BROLL_CUTAWAY') && !asset) {
            diagnostic(identity, ['APPROVED', 'SUPPORTED', 'MISSING_ASSET'], 'Approved treatment asset is unavailable.');
          } else if (!window || (vt.layout?.mode === 'split' && !validAnchor(vt.layout.presenterBounds ?? undefined))) {
            diagnostic(identity, ['APPROVED', 'SUPPORTED'], 'Approved treatment anchor/window is incomplete.');
          } else {
            treatments.push({ ...window, params, asset, layout: vt.layout, variant: vtLayer?.variant ?? vt.variant ?? plan.variant,
              maxAnimationScale: vtLayer?.maxAnimationScale ?? vt.maxAnimationScale });
            mapped(identity, window, asset?.identity);
            if (vt.selectedCandidateId && (vt.candidates?.[0]?.id !== vt.selectedCandidateId || vt.strategy !== 'PREFERRED')) {
              diagnostics[diagnostics.length - 1].states.push('TRANSFORMED');
            }
          }
        }
      }
    }

    const internalDiagnosticStart = diagnostics.length;
    for (const item of diagnostics.slice(sceneDiagnosticStart)) item.candidateId = vtLayer?.id;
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
        const layerStart = innerLayer?.startTimeSec ?? (inner.startAfterSec === undefined ? NaN : start + inner.startAfterSec);
        const layerEnd = innerLayer?.endTimeSec ?? layerStart + (inner.durationSec ?? NaN);
        const window = makeWindow(layerStart, layerEnd, innerLayer?.spatialAnchor ?? inner.spatialAnchor,
          innerLayer?.spatialPlacement ?? inner.spatialPlacement ?? '', innerLayer?.priority);
        if (!window || !inner.content?.trim()) diagnostic(identity, ['APPROVED', 'SUPPORTED'], 'Approved internal content, anchor or timing is missing.');
        else {
          internal.push({ ...window, format, text: inner.content, maxAnimationScale: innerLayer?.maxAnimationScale ?? inner.maxAnimationScale });
          mapped(identity, window);
        }
      }
    }

    if (diagnostics.length === internalDiagnosticStart) diagnostic('internal', ['NO_CANDIDATE'], 'NO_INTERNAL_FORMAT_SELECTED');
    const entry = diagnostics[internalDiagnosticStart];
    entry.candidateId = innerLayer?.id;
    entry.pipeline = {
      creation: innerLayer ? 'CANDIDATE_CREATED' : entry.states.includes('NO_CANDIDATE') ? 'NOT_GENERATED' : 'NOT_VERIFIED',
      content: innerLayer ? innerLayer.content ? 'CONTENT_RESOLVED' : 'EMPTY' : 'NOT_VERIFIED',
      decision: entry.states.includes('SUPPRESSED') ? 'SUPPRESSED' : entry.states.includes('APPROVED') ? 'APPROVED' : 'NOT_VERIFIED',
      scheduling: entry.states.includes('SCHEDULED') ? 'SCHEDULED' : 'NOT_SCHEDULED',
      mapping: entry.states.includes('MAPPED') ? 'MAPPED_TO_RENDERER' : 'NOT_MAPPED',
      execution: 'NOT_VERIFIED', pixels: 'NOT_VERIFIED',
    };

    const broll = c.evidence?.broll;
    const evidence = c.evidence?.visualEvidence;
    for (const layer of c.evidence?.externalLayers ?? []) {
      const isBroll = layer.source === 'broll';
      const name = isBroll ? 'B-roll' : 'Evidence:' + (evidence?.type ?? 'unknown');
      if (!layer.render) {
        diagnostic(name, ['SUPPRESSED'], layer.suppressionReason);
        continue;
      }
      if (isBroll ? !broll : !evidence) {
        diagnostic(name, ['APPROVED', 'UNSUPPORTED'], 'External decision conflicts with the approved visual payload.');
        continue;
      }
      const placements = isBroll ? ['full', 'pip', 'split'] : ['evidence'];
      if (!placements.includes(layer.placement) || !Array.isArray(layer.assetRefs)) {
        diagnostic(name, ['APPROVED', 'UNSUPPORTED'], 'Approved external placement or asset mapping is unsupported.');
        continue;
      }
      const pair = layer.splitLayout;
      const requiresPair = layer.placement === 'split' && layer.layoutSource !== undefined && layer.layoutSource !== 'legacy';
      if ((requiresPair && !pair) || (pair && (layer.placement !== 'split' ||
          !validAnchor(pair.presenterBounds) || !validAnchor(pair.mediaBounds) ||
          pair.presenterBounds.x !== 0 || pair.presenterBounds.width !== 50 ||
          pair.mediaBounds.x !== 50 || pair.mediaBounds.width !== 50 ||
          pair.presenterBounds.y !== pair.mediaBounds.y || pair.presenterBounds.height !== pair.mediaBounds.height ||
          !validAnchor(layer.spatialAnchor) || layer.spatialAnchor.x !== pair.mediaBounds.x || layer.spatialAnchor.y !== pair.mediaBounds.y ||
          layer.spatialAnchor.width !== pair.mediaBounds.width || layer.spatialAnchor.height !== pair.mediaBounds.height))) {
        diagnostic(name, ['APPROVED', 'UNSUPPORTED'], 'EXTERNAL_SPLIT_INVALID_BOUNDS');
        continue;
      }
      const asset = layer.assetRefs.map(assetAt).find((candidate) =>
        candidate && (!isBroll || !broll?.mediaType || candidate.kind === broll.mediaType));
      const window = makeWindow(layer.startTimeSec, layer.endTimeSec, pair?.mediaBounds ?? layer.spatialAnchor, layer.placement, layer.priority);
      if (!asset) {
        diagnostic(name, ['APPROVED', 'SUPPORTED', 'MISSING_ASSET'], 'Approved asset is unavailable or its media type differs.');
      } else if (!window) {
        diagnostic(name, ['APPROVED', 'SUPPORTED'], 'Approved external anchor or interval cannot be scheduled.', asset.identity);
      } else {
        external.push(isBroll ? {
          ...window, asset, splitLayout: pair, fit: 'cover', opacity: Math.max(0, Math.min(1, broll?.opacity ?? 1)),
          transition: broll?.entryTransition, badge: broll?.badgeTag,
        } : {
          ...window, asset, fit: 'contain', opacity: 1, title: evidence?.title, badge: evidence?.badgeTag,
          metric: evidence?.metricValue,
          subtitle: [evidence?.subtitle, evidence?.calloutPoint, evidence?.comparisonLabels?.before, evidence?.comparisonLabels?.after]
            .filter(Boolean).join(' · '),
        });
        mapped(name, window, asset.identity);
      }
    }
    for (const entry of diagnostics.slice(sceneDiagnosticStart)) {
      entry.pipeline ??= {
        creation: entry.candidateId ? 'CANDIDATE_CREATED' : entry.states.includes('NO_CANDIDATE') ? 'NOT_GENERATED' : 'NOT_VERIFIED',
        content: 'NOT_VERIFIED',
        decision: entry.states.includes('SUPPRESSED') ? 'SUPPRESSED' : entry.states.includes('APPROVED') ? 'APPROVED' : 'NOT_VERIFIED',
        scheduling: entry.states.includes('SCHEDULED') ? 'SCHEDULED' : 'NOT_SCHEDULED',
        mapping: entry.states.includes('MAPPED') ? 'MAPPED_TO_RENDERER' : 'NOT_MAPPED',
        execution: 'NOT_VERIFIED', pixels: 'NOT_VERIFIED',
      };
    }
  }
  return { treatments, internal, external, diagnostics };
}
