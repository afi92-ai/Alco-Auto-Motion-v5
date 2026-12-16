import { isGroundedCtaAction } from '../visualTreatments/contentExtractor';
import type {
  ExternalVisualLayerDecision,
  FinalSceneRenderContract,
  ProgrammaticVisualLayout,
  NormalizedRect,
  SceneEditPlan,
  SoundEffectType,
  SpatialCollisionCheckResult,
} from '../types';
import {
  expandRectByScale,
  getFallbackCandidates,
  type SpatialOccupiedWindow,
  isWithinPlatformSafeZone,
  resolveUnifiedVisualLayersDecision,
  resolveExternalVisualLayers,
} from './sceneCompositionEngine';
import { resolveTalkingHeadMotionProfile } from '../config/talkingHeadMotionConfig';
import { getEvidenceHoldWindow, isEvidenceHoldActive, getRhythmAdjustedTransition } from './editingRhythmRuntime';
import {
  analyzeSubjectSpatialLayout,
  buildReservedCaptionRegion,
  calculateRectOverlapArea,
  isRectClearOfProtectedZone,
} from './spatialAnalysisEngine';
import {
  resolveCaptionAdaptivePosition,
  resolveSceneCaptionTiming,
  getActualWordOrigin,
  validateSceneCaptionTiming,
} from './captionEngine';
import {
  evaluateCandidateHeadline,
  isSpatialOrPostHocHeadlineSuppression,
} from '../utils/headlineSanitizer';

function isRealSfx(name?: SoundEffectType | string): name is SoundEffectType {
  return Boolean(name && name !== 'none');
}

import { READABLE_CARD_HEIGHT_PERCENT, VISUAL_OUTPUT } from '../visualTreatments/layoutMetrics';

function intervalsOverlap(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  const frame = (sec: number) => Math.ceil(sec * VISUAL_OUTPUT.fps - 1e-7);
  return Math.min(frame(aEnd), frame(bEnd)) > Math.max(frame(aStart), frame(bStart));
}

export function validateApprovedSpatialBounds(
  scene: SceneEditPlan,
  speechStartOffset: number,
  speechEndOffset: number,
  hasActiveCaption: boolean,
  headlineRender: boolean,
  headlineBounds: NormalizedRect | undefined,
  headlineScale: number,
  headlineEstimated: boolean,
  treatmentRender: boolean,
  treatmentBounds: NormalizedRect | undefined,
  treatmentScale: number,
  treatmentStartAfterSec: number,
  treatmentDurationSec: number,
  treatmentEstimated: boolean,
  internalRender: boolean,
  internalBounds: NormalizedRect | undefined,
  internalScale: number,
  internalStartAfterSec: number,
  internalDurationSec: number,
  internalEstimated: boolean,
  reservedCaptionRegion: NormalizedRect | undefined,
  treatmentLayout: ProgrammaticVisualLayout | undefined,
  external: readonly ExternalVisualLayerDecision[],
): SpatialCollisionCheckResult {
  const spatial = scene.spatial_analysis;
  const sceneDur = scene.end - scene.start;
  const reasons: string[] = [];
  const overlap = (a: number, b: number, c: number, d: number) =>
    intervalsOverlap(scene.start + a, scene.start + b, scene.start + c, scene.start + d);
  let platformSafeZonePassed = true;
  let subjectSafeZonePassed = true;
  let captionClearancePassed = true;
  let layerOverlapFree = true;

  const media = external.filter((layer) => layer.render);
  const programmatic = treatmentRender && treatmentBounds &&
    (treatmentLayout?.mode === 'split' || treatmentLayout?.mode === 'cutaway') ? {
      mode: treatmentLayout.mode,
      presenter: treatmentLayout.presenterBounds,
      start: Math.max(0, treatmentStartAfterSec),
      end: Math.min(sceneDur, Math.max(0, treatmentStartAfterSec) + treatmentDurationSec),
    } : undefined;
  const mediaWindow = (layer: ExternalVisualLayerDecision) => ({
    start: Math.max(0, layer.startTimeSec - scene.start),
    end: Math.min(sceneDur, layer.endTimeSec - scene.start),
  });
  const reframes = [
    ...(programmatic ? [programmatic] : []),
    ...media.flatMap((layer) => layer.splitLayout ? [{
      ...mediaWindow(layer), presenter: layer.splitLayout.presenterBounds,
    }] : []),
  ];
  const hasUnreframedFrames = (start: number, end: number) => {
    let cursor = start;
    for (const window of [...reframes].sort((a, b) => a.start - b.start)) {
      if (!overlap(cursor, end, window.start, window.end)) continue;
      if (overlap(cursor, Math.min(end, window.start), cursor, Math.min(end, window.start))) return true;
      cursor = Math.max(cursor, window.end);
    }
    return overlap(cursor, end, cursor, end);
  };
  const checkRegion = (
    label: string,
    bounds: NormalizedRect | undefined,
    scale: number,
    activeStartOffset: number,
    activeEndOffset: number
  ) => {
    if (!bounds) return;
    const scaled = expandRectByScale(bounds, scale);
    if (!isWithinPlatformSafeZone(scaled)) {
      platformSafeZonePassed = false;
      reasons.push(`${label} bounds (${scaled.x},${scaled.y},${scaled.width}x${scaled.height}) exceed platform safe zone.`);
    }
    const protectedBounds = spatial?.is_talking_head && hasUnreframedFrames(activeStartOffset, activeEndOffset)
      ? spatial.headProtectedRegion : undefined;
    if (protectedBounds && protectedBounds.width > 0) {
      const pad = Math.min(4, Math.max(2, (spatial?.safeClearancePadding || 4) * 0.5));
      const headPad: NormalizedRect = {
        x: Math.max(0, protectedBounds.x - pad),
        y: Math.max(0, protectedBounds.y - pad),
        width: Math.min(100, protectedBounds.width + pad * 2),
        height: Math.min(100, protectedBounds.height + pad * 2),
      };
      if (!isRectClearOfProtectedZone(scaled, headPad, 0)) {
        subjectSafeZonePassed = false;
        reasons.push(`${label} intersects heuristic subject head protection region.`);
      }
    }
    if (
      hasActiveCaption &&
      reservedCaptionRegion &&
      reservedCaptionRegion.width > 0 &&
      overlap(activeStartOffset, activeEndOffset, speechStartOffset, speechEndOffset)
    ) {
      const capPad: NormalizedRect = {
        x: Math.max(0, reservedCaptionRegion.x - 1),
        y: Math.max(0, reservedCaptionRegion.y - 1.5),
        width: Math.min(100, reservedCaptionRegion.width + 2),
        height: Math.min(100, reservedCaptionRegion.height + 2.5),
      };
      if (calculateRectOverlapArea(scaled, capPad) > 0) {
        captionClearancePassed = false;
        reasons.push(`${label} overlaps active reserved caption region.`);
      }
    }
  };

  const activeRects: Array<{ label: string; scaled: NormalizedRect; startSec: number; endSec: number }> = [];

  if (headlineRender && headlineBounds) {
    const hEnd = Math.min(sceneDur, 2.8);
    checkRegion('Headline', headlineBounds, headlineScale, 0, hEnd);
    activeRects.push({
      label: 'Headline',
      scaled: expandRectByScale(headlineBounds, headlineScale),
      startSec: 0,
      endSec: hEnd,
    });
  }
  if (treatmentRender && treatmentBounds) {
    const tStart = Math.max(0, treatmentStartAfterSec);
    const tEnd = Math.min(sceneDur, tStart + treatmentDurationSec);
    checkRegion('VisualTreatment', treatmentBounds, treatmentScale, tStart, tEnd);
    activeRects.push({
      label: 'VisualTreatment',
      scaled: expandRectByScale(treatmentBounds, treatmentScale),
      startSec: tStart,
      endSec: tEnd,
    });
  }
  if (internalRender && internalBounds) {
    const iStart = Math.max(0, internalStartAfterSec);
    const iEnd = Math.min(sceneDur, iStart + internalDurationSec);
    checkRegion('InternalVisualLayer', internalBounds, internalScale, iStart, iEnd);
    activeRects.push({
      label: 'InternalVisualLayer',
      scaled: expandRectByScale(internalBounds, internalScale),
      startSec: iStart,
      endSec: iEnd,
    });
  }

  for (let i = 0; i < activeRects.length; i++) {
    for (let j = i + 1; j < activeRects.length; j++) {
      const a = activeRects[i];
      const b = activeRects[j];
      if (overlap(a.startSec, a.endSec, b.startSec, b.endSec) && calculateRectOverlapArea(a.scaled, b.scaled) > 0) {
        layerOverlapFree = false;
        reasons.push(`${a.label} and ${b.label} bounds overlap within the same active interval.`);
      }
    }
  }

  const validRect = ({ x, y, width, height }: NormalizedRect) =>
    [x, y, width, height].every(Number.isFinite) && x >= 0 && y >= 0 &&
    width > 0 && height > 0 && x + width <= 100 && y + height <= 100;
  for (const [index, layer] of media.entries()) {
    const label = layer.source === 'evidence' ? 'ExternalEvidence' : 'ExternalBroll';
    const bounds = layer.splitLayout?.mediaBounds ?? layer.spatialAnchor;
    const { start, end } = mediaWindow(layer);
    if (!validRect(bounds) || (layer.splitLayout && !validRect(layer.splitLayout.presenterBounds))) {
      platformSafeZonePassed = false;
      reasons.push(label + ' has invalid normalized bounds.');
      continue;
    }
    if (![layer.startTimeSec, layer.endTimeSec].every(Number.isFinite) ||
        !intervalsOverlap(layer.startTimeSec, layer.endTimeSec, layer.startTimeSec, layer.endTimeSec)) {
      layerOverlapFree = false;
      reasons.push(label + ' has no valid active frame interval.');
      continue;
    }
    if (!overlap(start, end, start, end)) continue;
    if (layer.placement === 'pip' || layer.placement === 'evidence') checkRegion(label, bounds, 1, start, end);
    if (layer.splitLayout && hasActiveCaption && reservedCaptionRegion &&
        overlap(start, end, speechStartOffset, speechEndOffset) &&
        calculateRectOverlapArea(bounds, reservedCaptionRegion) > 0) {
      captionClearancePassed = false;
      reasons.push(label + ' split media overlaps active reserved caption region.');
    }
    // Programmatic layout owns presenter placement in the renderer. A second
    // split or a full-screen replacement in that window is a competing layout.
    if (programmatic && overlap(start, end, programmatic.start, programmatic.end) &&
        (layer.splitLayout || layer.placement === 'split' || layer.placement === 'full')) {
      layerOverlapFree = false;
      reasons.push(label + ' conflicts with active programmatic ' + programmatic.mode + ' layout.');
    }
    // Full-screen media intentionally sits behind captions and graphics.
    if (layer.placement !== 'full') {
      for (const other of activeRects) {
        if (overlap(start, end, other.startSec, other.endSec) && calculateRectOverlapArea(bounds, other.scaled) > 0) {
          layerOverlapFree = false;
          reasons.push(label + ' overlaps ' + other.label + ' on active frames.');
        }
      }
    }
    for (const other of media.slice(index + 1)) {
      if (overlap(start, end, Math.max(0, other.startTimeSec - scene.start),
          Math.min(scene.end - scene.start, other.endTimeSec - scene.start)) &&
          calculateRectOverlapArea(bounds, other.splitLayout?.mediaBounds ?? other.spatialAnchor) > 0) {
        layerOverlapFree = false;
        reasons.push(label + ' overlaps another external media layer on active frames.');
      }
    }
  }

  const presenterOccupants = [
    ...activeRects,
    ...media.map((layer) => {
      const { start, end } = mediaWindow(layer);
      return {
        label: layer.source === 'evidence' ? 'ExternalEvidence' : 'ExternalBroll',
        scaled: layer.splitLayout?.mediaBounds ?? layer.spatialAnchor,
        startSec: start, endSec: end,
      };
    }),
  ];
  for (const { presenter, start, end } of reframes) {
    if (!presenter) continue; // Cutaway deliberately removes the presenter.
    if (!validRect(presenter)) {
      platformSafeZonePassed = false;
      reasons.push('Reframed presenter has invalid normalized bounds.');
      continue;
    }
    for (const layer of presenterOccupants) {
      if (overlap(start, end, layer.startSec, layer.endSec) && calculateRectOverlapArea(presenter, layer.scaled) > 0) {
        subjectSafeZonePassed = false;
        reasons.push(layer.label + ' overlaps the reframed presenter panel.');
      }
    }
    if (hasActiveCaption && reservedCaptionRegion && overlap(start, end, speechStartOffset, speechEndOffset) &&
        calculateRectOverlapArea(presenter, reservedCaptionRegion) > 0) {
      captionClearancePassed = false;
      reasons.push('Reframed presenter panel overlaps active reserved caption region.');
    }
  }

  const passed =
    platformSafeZonePassed &&
    subjectSafeZonePassed &&
    captionClearancePassed &&
    layerOverlapFree;

  return {
    passed,
    platformSafeZonePassed,
    subjectSafeZonePassed,
    captionClearancePassed,
    layerOverlapFree,
    estimatedBoundsUsed: Boolean(
      (headlineRender && headlineEstimated) ||
      (treatmentRender && treatmentEstimated) ||
      (internalRender && internalEstimated) ||
      reservedCaptionRegion
    ),
    reasons,
    headlineBounds: headlineRender ? headlineBounds : undefined,
    treatmentBounds: treatmentRender ? treatmentBounds : undefined,
    internalLayerBounds: internalRender ? internalBounds : undefined,
    reservedCaptionRegion,
  };
}


/** Try contract-only adjustments against the existing final validator. */
export function adaptExternalSpatialLayers(
  layers: ExternalVisualLayerDecision[],
  scene: SceneEditPlan,
  windows: readonly SpatialOccupiedWindow[],
  validate: (layers: ExternalVisualLayerDecision[]) => SpatialCollisionCheckResult,
): ExternalVisualLayerDecision[] {
  const resolved = [...layers];
  if (validate(resolved).passed) return resolved;
  const spatial = scene.spatial_analysis;
  const regions = [
    ...(spatial?.availableNegativeSpaces ?? []),
    ...getFallbackCandidates(spatial?.reservedCaptionRegion),
  ];
  const ordered = layers.map((layer, index) => ({ layer, index }))
    .sort((a, b) => a.layer.priority - b.layer.priority || a.index - b.index);
  for (const { layer, index } of ordered) {
    if (!layer.render) continue;
    const without = validate(resolved.filter((_, i) => i !== index));
    const current = validate(resolved);
    // Compare reason multiplicity so an unrelated existing collision remains visible.
    const introduced = (result: SpatialCollisionCheckResult) => {
      const existing = [...without.reasons];
      return result.reasons.filter((reason) => {
        const match = existing.indexOf(reason);
        if (match < 0) return true;
        existing.splice(match, 1);
        return false;
      });
    };
    const conflicts = introduced(current);
    if (!conflicts.length) continue;
    const record = (strategy: NonNullable<ExternalVisualLayerDecision['spatialAdaptation']>['strategy'], reason: string,
      candidate = layer) => {
      resolved[index] = { ...candidate, spatialAdaptation: { strategy, reason, conflicts } };
    };
    if (layer.layoutSource === 'explicit' || layer.layoutSource === 'legacy' ||
        (layer.placement !== 'pip' && layer.placement !== 'evidence') ||
        layer.startTimeSec < scene.start || layer.endTimeSec > scene.end) {
      record('UNRESOLVED', 'Preserved explicit or legacy placement, reframe mode, or cross-scene hold.');
      continue;
    }
    const tryCandidate = (candidate: ExternalVisualLayerDecision) =>
      introduced(validate(resolved.map((entry, i) => i === index ? candidate : entry))).length === 0;
    const { width, height } = layer.spatialAnchor;
    const position = (w: number, h: number) => regions.map(({ bounds }) => ({
      ...layer, spatialAnchor: {
        x: Math.max(3.5, Math.min(bounds.x + (bounds.width - w) / 2, 96.5 - w)),
        y: Math.max(4.5, Math.min(bounds.y + (bounds.height - h) / 2, 90.5 - h)),
        width: w, height: h,
      },
    }));
    const alternate = position(width, height).find(tryCandidate);
    if (alternate) {
      record('ALTERNATE_POSITION', 'Moved within the approved layout mode at the original size and time.', alternate);
      continue;
    }
    // Evidence may contain text baked into the asset; its approved size is a floor.
    if (layer.source === 'broll' && width * 0.9 >= 26 && height * 0.9 >= READABLE_CARD_HEIGHT_PERCENT) {
      const compact = position(width * 0.9, height * 0.9).find(tryCandidate);
      if (compact) {
        record('COMPACT', 'Reduced PIP proportionally within the existing readable card floor.', compact);
        continue;
      }
    }
    if (layer.source === 'broll' && !scene.visual_evidence) {
      const frame = (sec: number) => Math.ceil(sec * VISUAL_OUTPUT.fps - 1e-7);
      const duration = frame(layer.endTimeSec) - frame(layer.startTimeSec);
      const after = [...windows.map(({ endSec }) => endSec), ...resolved.filter((item) => item.render).map((item) => item.endTimeSec)]
        .map(frame).filter((start) => start > frame(layer.startTimeSec) && start + duration <= frame(scene.end))
        .sort((a, b) => a - b);
      const shifted = after.map((start) => ({ ...layer, startTimeSec: start / VISUAL_OUTPUT.fps,
        endTimeSec: (start + duration) / VISUAL_OUTPUT.fps })).find(tryCandidate);
      if (shifted) {
        record('TEMPORAL_SEPARATION', 'Delayed PIP without shortening its approved frame count.', shifted);
        continue;
      }
    }
    record('UNRESOLVED', 'No safe alternative; kept the approved layer and left the conflict blocking instead of suppressing it.');
  }
  return resolved;
}

const visualCapabilityVersion = 6;

function fingerprint(value: unknown): string {
  const canonical = JSON.stringify(value, (_key, item) => {
    if (typeof item === 'number' && !Number.isFinite(item)) return { nonFinite: String(item) };
    if (!item || typeof item !== 'object' || Array.isArray(item)) return item;
    return Object.fromEntries(Object.keys(item).sort().map((key) => [key, item[key]]));
  });
  let left = 2166136261;
  let right = 5381;
  for (let i = 0; i < canonical.length; i++) {
    const code = canonical.charCodeAt(i);
    left = Math.imul(left ^ code, 16777619);
    right = Math.imul(right, 33) ^ code;
  }
  return (left >>> 0).toString(16) + ':' + (right >>> 0).toString(16);
}

export function projectRenderContractInputKey(scenes: SceneEditPlan[], assets: readonly { url: string; id: string }[] = []): string {
  return fingerprint([scenes, assets.map(({ id, url }) => [id, url])]);
}

function visualInputFingerprint(scene: Partial<SceneEditPlan>): string {
  const { finalRenderContract, caption_timing_validation, spatial_validation, ...inputs } = scene;
  return fingerprint(inputs);
}

function approvedValue<T>(value: T | undefined, fallback: T): T {
  return value === undefined ? fallback : value;
}

export function applyFinalEvidenceDecision(scene: SceneEditPlan): SceneEditPlan {
  const evidence = scene.finalRenderContract?.evidence;
  const visualEvidence = approvedValue(evidence?.visualEvidence, scene.visual_evidence);
  const broll = approvedValue(evidence?.broll, scene.broll);
  return visualEvidence === scene.visual_evidence && broll === scene.broll
    ? scene : { ...scene, visual_evidence: visualEvidence, broll };
}

function externalInputFingerprints(scene: SceneEditPlan) {
  return {
    broll: fingerprint([scene.broll]),
    visualEvidence: fingerprint([scene.visual_evidence]),
  };
}

function externalInputs(scene: SceneEditPlan): SceneEditPlan {
  const previous = scene.finalRenderContract;
  const candidates = externalInputFingerprints(scene);
  const recorded = previous?.externalInputFingerprints;
  const unchangedLegacyInput = !recorded && previous?.visualCapabilityVersion !== undefined &&
    previous.visualInputFingerprint === visualInputFingerprint(scene);
  const keepNullBroll = previous?.evidence?.broll === null &&
    (unchangedLegacyInput || recorded?.broll === candidates.broll);
  const keepNullEvidence = previous?.evidence?.visualEvidence === null &&
    (unchangedLegacyInput || recorded?.visualEvidence === candidates.visualEvidence);
  return {
    ...scene,
    broll: keepNullBroll ? null : approvedValue(scene.broll, previous?.evidence?.broll ?? null),
    visual_evidence: keepNullEvidence ? null : approvedValue(scene.visual_evidence, previous?.evidence?.visualEvidence),
  };
}

function treatmentInputFingerprint(scene: SceneEditPlan): string {
  return fingerprint([scene.visual_treatment, scene.visual_treatment_candidates]);
}

export function buildFinalSceneRenderContract(
  scene: SceneEditPlan,
  sceneIndex: number,
  source: FinalSceneRenderContract['source'] = 'approved_scene_plan',
  timeline?: readonly SceneEditPlan[],
  assetIdentities?: ReadonlyMap<string, string>,
  programmaticLayouts = false,
  incomingExternal: readonly ExternalVisualLayerDecision[] = [],
): FinalSceneRenderContract {
  // Strip any previous finalRenderContract and any post-hoc/spatial suppression so rebuilds remain idempotent
  const semanticSuppression =
    scene.typographySuppressionReason && !isSpatialOrPostHocHeadlineSuppression(scene.typographySuppressionReason)
      ? scene.typographySuppressionReason
      : undefined;
  const previous = scene.finalRenderContract;
  const treatmentInput = treatmentInputFingerprint(scene);
  const keepNullTreatment = previous?.visualTreatment?.plan === null &&
    (previous.treatmentInputFingerprint === treatmentInput ||
      (!previous.treatmentInputFingerprint && previous.visualInputFingerprint === visualInputFingerprint(scene)));
  const cleanScene: SceneEditPlan = {
    ...externalInputs(scene),
    visual_treatment: keepNullTreatment ? undefined : scene.visual_treatment,
    visual_treatment_candidates: keepNullTreatment || (scene.visual_treatment &&
      fingerprint([scene.visual_treatment]) !== fingerprint([scene.visual_treatment_candidates?.[0]]))
      ? undefined : scene.visual_treatment_candidates,
    typographySuppressionReason: semanticSuppression,
    finalRenderContract: undefined,
  };

  const resolvedTiming = resolveSceneCaptionTiming(scene, sceneIndex);
  const captionTimingValidation = validateSceneCaptionTiming(scene, undefined, undefined, sceneIndex);
  const actualWords = resolvedTiming.timingSource === 'actual_word';
  const candidateHeadline = evaluateCandidateHeadline(cleanScene);
  const headlineCandidateText = candidateHeadline.text;

  const adaptivePosition =
    cleanScene.caption_adaptive_position ||
    resolveCaptionAdaptivePosition(
      cleanScene,
      Boolean(candidateHeadline.render && headlineCandidateText),
      Boolean(cleanScene.visual_evidence),
      Boolean(cleanScene.broll)
    );
  const reservedCaptionRegion = buildReservedCaptionRegion(
    { ...cleanScene, caption_adaptive_position: adaptivePosition },
    Boolean(candidateHeadline.render && headlineCandidateText),
    Boolean(cleanScene.visual_evidence),
    Boolean(cleanScene.broll)
  );

  const baseSpatial =
    cleanScene.spatial_analysis ||
    analyzeSubjectSpatialLayout(cleanScene, cleanScene.talking_head_framing, cleanScene.broll, cleanScene.visual_evidence);
  const refreshedSpatial = {
    ...baseSpatial,
    reservedCaptionRegion,
  };

  const evaluationScene: SceneEditPlan = {
    ...cleanScene,
    caption_adaptive_position: adaptivePosition,
    spatial_analysis: refreshedSpatial,
    composition_profile: cleanScene.composition_profile
      ? {
          ...cleanScene.composition_profile,
          spatialAnalysis: refreshedSpatial,
        }
      : undefined,
  };

  // Single Visual Authority (T01 + T02 + T03): evaluates headline + visual_treatment + internal brollFormat cleanly
  const carriesEvidence = programmaticLayouts && timeline?.slice(0, sceneIndex).some((previous, index) => {
    if (!previous.visual_evidence) return false;
    const hold = getEvidenceHoldWindow(previous, timeline, index, timeline.at(-1)?.end);
    return hold.holdRequired && hold.holdUntilSec > cleanScene.start;
  });
  const unified = resolveUnifiedVisualLayersDecision(evaluationScene, {
    reservedCaptionRegion,
    programmaticLayouts,
    allowProgrammaticReframe: !carriesEvidence,
  });

  const headlineDecision = unified.headline;
  const headlineMode = headlineDecision.mode || cleanScene.typographyMode || cleanScene.aiCreativeIntent?.typographyIntent?.mode;
  const headlineRender = Boolean(headlineDecision.render && headlineDecision.spatialAnchor &&
    cleanScene.typographyDuplicationGuard !== 'SUPPRESSED' &&
    cleanScene.typographyDuplicationGuard !== 'DOWNGRADED_TO_CAPTION_ONLY' &&
    headlineMode !== 'CAPTION_ONLY' && headlineMode !== 'NONE');

  const visualTreatmentDecision = unified.visualTreatment;
  const treatmentRender = Boolean(visualTreatmentDecision.render && visualTreatmentDecision.spatialAnchor);
  const vtLayer = unified.visualLayers.find((l) => l.id === unified.selectedTreatmentId);

  const internalDecision = unified.internalVisualLayer;
  const internalRender = Boolean(internalDecision.render && internalDecision.spatialAnchor);

  const sfxName = isRealSfx(cleanScene.sfxName)
    ? cleanScene.sfxName
    : isRealSfx(cleanScene.sound_effect)
    ? cleanScene.sound_effect
    : 'none';
  const firstLayer = cleanScene.sfxLayers && cleanScene.sfxLayers.length > 0 ? cleanScene.sfxLayers[0] : undefined;
  const startOffsetSec = firstLayer ? Math.max(0, firstLayer.offsetMs / 1000) : 0;

  const sceneDur = Math.max(0.1, Number(cleanScene.end || 0) - Number(cleanScene.start || 0));
  const speechStartOffset = Math.max(0, (resolvedTiming.speechStart ?? cleanScene.start) - cleanScene.start);
  const speechEndOffset = Math.min(sceneDur, Math.max(speechStartOffset, (resolvedTiming.speechEnd ?? cleanScene.end) - cleanScene.start));
  const hasActiveCaption = Boolean(cleanScene.caption && cleanScene.caption.trim() && cleanScene.role !== 'continuation');

  const timelineEnd = timeline?.at(-1)?.end ?? cleanScene.end;
  const evidenceHold = cleanScene.visual_evidence
    ? getEvidenceHoldWindow(evaluationScene, timeline, sceneIndex, timelineEnd) : undefined;
  const holdEnd = evidenceHold?.holdRequired && evidenceHold.canExtendWithinTimeline
    ? Math.min(timelineEnd, evidenceHold.holdUntilSec) : cleanScene.end;

  const requestedExternal = resolveExternalVisualLayers(
    evaluationScene,
    treatmentRender && unified.selectedTreatment && 'assetUrl' in unified.selectedTreatment.params
      ? unified.selectedTreatment.params.assetUrl : undefined,
    holdEnd, isEvidenceHoldActive(evaluationScene, cleanScene.start), assetIdentities,
    headlineRender && headlineDecision.spatialAnchor ? {
      bounds: expandRectByScale(headlineDecision.spatialAnchor, headlineDecision.maxAnimationScale || 1.18),
      endTimeSec: Math.min(cleanScene.end, cleanScene.start + 2.8),
    } : undefined,
  );

  const validateExternal = (layers: ExternalVisualLayerDecision[]) => validateApprovedSpatialBounds(
    evaluationScene,
    speechStartOffset,
    speechEndOffset,
    hasActiveCaption,
    headlineRender,
    headlineRender ? headlineDecision.spatialAnchor : undefined,
    headlineDecision.maxAnimationScale || 1.18,
    Boolean(headlineDecision.estimatedBoundsUsed),
    treatmentRender,
    treatmentRender ? visualTreatmentDecision.spatialAnchor : undefined,
    visualTreatmentDecision.maxAnimationScale || 1.05,
    visualTreatmentDecision.startAfterSec || 0,
    vtLayer?.durationSec ?? (cleanScene.visual_treatment?.duration || sceneDur),
    Boolean(visualTreatmentDecision.estimatedBoundsUsed),
    internalRender,
    internalRender ? internalDecision.spatialAnchor : undefined,
    internalDecision.maxAnimationScale || 1.1,
    internalDecision.startAfterSec || 0,
    internalDecision.durationSec || sceneDur,
    Boolean(internalDecision.estimatedBoundsUsed),
    reservedCaptionRegion,
    unified.treatmentLayout,
    [...incomingExternal, ...layers],
  );
  const occupiedWindows: SpatialOccupiedWindow[] = unified.visualLayers.filter((layer) => layer.render && layer.spatialAnchor)
    .map((layer) => ({ label: layer.id, bounds: layer.spatialAnchor!, startSec: layer.startTimeSec, endSec: layer.endTimeSec }));
  if (hasActiveCaption && reservedCaptionRegion) occupiedWindows.push({
    label: 'Caption', bounds: reservedCaptionRegion, startSec: cleanScene.start + speechStartOffset,
    endSec: cleanScene.start + speechEndOffset,
  });
  if (headlineRender && headlineDecision.spatialAnchor) occupiedWindows.push({
    label: 'Headline', bounds: headlineDecision.spatialAnchor,
    startSec: cleanScene.start, endSec: Math.min(cleanScene.end, cleanScene.start + 2.8),
  });
  occupiedWindows.push(...incomingExternal.filter((layer) => layer.render).map((layer) => ({
    label: layer.source, bounds: layer.spatialAnchor, startSec: layer.startTimeSec, endSec: layer.endTimeSec,
  })));
  const externalLayers = adaptExternalSpatialLayers(requestedExternal, evaluationScene, occupiedWindows, validateExternal);
  const spatialValidation = validateExternal(externalLayers);

  const aiIntentPresent = Boolean(cleanScene.aiCreativeIntent);
  const fallbackReason = aiIntentPresent
    ? undefined
    : cleanScene.aiIntentFallbackReason ||
      (cleanScene.role === 'continuation'
        ? 'CONTINUATION_GAP_SCENE'
        : source === 'legacy_fallback'
        ? 'LEGACY_PROJECT'
        : 'AI_RESPONSE_MISSING');

  const resolvedHeadlineSuppressionReason = headlineRender
    ? undefined
    : (headlineDecision.suppressionReason || semanticSuppression || 'SPATIAL_NO_SAFE_CORRIDOR');

  const framing = cleanScene.talking_head_framing;
  const protectedFallback = framing?.protection_status === 'SAFE_FALLBACK';
  const cameraProfile = resolveTalkingHeadMotionProfile({
    role: cleanScene.role, motion: cleanScene.motion, motion_scale: cleanScene.motion_scale,
    talking_head_framing: protectedFallback ? undefined : framing,
  }, cleanScene.adRole, framing?.is_talking_head !== false && !protectedFallback, sceneIndex);

  return {
    contractVersion: 'final-scene-render-contract/v1',
    visualCapabilityVersion,
    visualInputFingerprint: visualInputFingerprint(scene),
    treatmentInputFingerprint: treatmentInput,
    externalInputFingerprints: externalInputFingerprints(scene),
    source,
    sceneId: cleanScene.id,
    sceneIndex,
    timing: {
      start: cleanScene.start,
      end: cleanScene.end,
      speechStart: resolvedTiming.speechStart,
      speechEnd: resolvedTiming.speechEnd,
      speechDuration: resolvedTiming.speechDuration,
      timingSource: resolvedTiming.timingSource,
    },
    visualDecision: cleanScene.visualDecision,
    visualLayers: unified.visualLayers,
    visualTreatment: {
      plan: keepNullTreatment ? null : unified.selectedTreatment ?? cleanScene.visual_treatment,
      selectedCandidateId: unified.selectedTreatmentId,
      fallback: treatmentRender ? undefined : cleanScene.role === 'continuation' ? 'NO_CANDIDATE' : 'CLEAN_TALKING_HEAD',
      contentProvenance: unified.selectedTreatment
        ? ('assetUrl' in unified.selectedTreatment.params && unified.selectedTreatment.params.assetUrl ? 'authentic_asset' : 'programmatic')
        : undefined,
      candidates: unified.treatmentCandidates,
      layout: unified.treatmentLayout,
      render: treatmentRender,
      startAfterSec: visualTreatmentDecision.startAfterSec,
      placement: visualTreatmentDecision.placement,
      spatialPlacement: treatmentRender ? visualTreatmentDecision.spatialPlacement : 'suppressed',
      spatialAnchor: treatmentRender ? visualTreatmentDecision.spatialAnchor : undefined,
      variant: visualTreatmentDecision.variant,
      maxAnimationScale: visualTreatmentDecision.maxAnimationScale,
      estimatedBoundsUsed: Boolean(visualTreatmentDecision.estimatedBoundsUsed),
      strategy: visualTreatmentDecision.strategy,
      suppressionReason: treatmentRender ? undefined : (visualTreatmentDecision.suppressionReason || visualTreatmentDecision.reason),
      reason: visualTreatmentDecision.reason,
      alternativesEvaluated: visualTreatmentDecision.alternativesEvaluated,
    },
    spatialAnalysis: refreshedSpatial,
    spatialValidation,
    aiIntentStatus: {
      present: aiIntentPresent,
      fallbackReason,
      detail: cleanScene.aiIntentFallbackDetail,
    },
    motion: {
      preset: cleanScene.motion,
      scale: cleanScene.motion_scale,
      cameraProfile,
      transition: getRhythmAdjustedTransition(cleanScene).transition,
    },
    internalVisualLayer: {
      layerId: internalDecision.layerId,
      brollFormat: internalDecision.brollFormat || cleanScene.brollFormat || 'none',
      content: internalDecision.content,
      render: internalRender,
      startAfterSec: internalDecision.startAfterSec,
      durationSec: internalDecision.durationSec,
      spatialPlacement: internalRender ? internalDecision.spatialPlacement : 'suppressed',
      spatialAnchor: internalRender ? internalDecision.spatialAnchor : undefined,
      variant: internalDecision.variant,
      maxAnimationScale: internalDecision.maxAnimationScale,
      estimatedBoundsUsed: Boolean(internalDecision.estimatedBoundsUsed),
      strategy: internalDecision.strategy,
      suppressionReason: internalRender ? undefined : internalDecision.suppressionReason,
      reason: internalDecision.reason,
      alternativesEvaluated: internalDecision.alternativesEvaluated,
    },
    evidence: {
      visualEvidence: cleanScene.visual_evidence === null && scene.finalRenderContract?.evidence?.visualEvidence !== null
        ? undefined : cleanScene.visual_evidence,
      visualIntent: cleanScene.visual_intent,
      broll: cleanScene.broll ?? (scene.finalRenderContract?.evidence?.broll === null ? null : undefined),
      externalLayers,
    },
    headline: {
      render: headlineRender,
      startTimeSec: cleanScene.start,
      endTimeSec: Math.min(cleanScene.end, cleanScene.start + 2.8),
      text: headlineRender ? (headlineDecision.text || headlineCandidateText) : (headlineDecision.text || headlineCandidateText),
      mode: headlineMode,
      semanticPurpose: headlineDecision.semanticPurpose || cleanScene.typographySemanticPurpose || cleanScene.aiCreativeIntent?.typographyIntent?.semanticPurpose,
      suppressionReason: resolvedHeadlineSuppressionReason,
      duplicationSimilarity: cleanScene.typographyDuplicationSimilarity,
      duplicationGuard: cleanScene.typographyDuplicationGuard,
      style: cleanScene.hook_style,
      layout: cleanScene.hook_layout,
      spatialPlacement: headlineRender ? (headlineDecision.spatialPlacement || 'upper') : 'suppressed',
      spatialAnchor: headlineRender ? headlineDecision.spatialAnchor : undefined,
      maxAnimationScale: headlineDecision.maxAnimationScale,
      estimatedBoundsUsed: Boolean(headlineDecision.estimatedBoundsUsed),
      strategy: headlineDecision.strategy,
      alternativesEvaluated: headlineDecision.alternativesEvaluated,
    },
    captions: {
      caption: cleanScene.caption,
      captionStyle: cleanScene.caption_style,
      captionGrammar: cleanScene.caption_grammar,
      captionMode: cleanScene.caption_mode,
      displayMode: resolvedTiming.displayMode,
      highlightWords: cleanScene.highlight_words || [],
      wordTimings: actualWords
        ? scene.word_timings ?? scene.finalRenderContract?.captions?.wordTimings
        : resolvedTiming.wordTimings,
      wordTimingTimebase: actualWords ? 'scene_relative' : 'speech_relative',
      wordTimingOrigin: actualWords ? getActualWordOrigin(scene) : undefined,
      timingSource: resolvedTiming.timingSource,
      adaptivePosition,
      reservedRegion: reservedCaptionRegion,
      timingValidation: captionTimingValidation,
    },
    sfx: {
      approved: isRealSfx(sfxName),
      name: sfxName,
      intent: cleanScene.sfxIntent || cleanScene.selectedSfxIntent,
      purpose: cleanScene.sfxPurpose,
      startOffsetSec,
      absoluteTimeSec: cleanScene.start + startOffsetSec,
      intensity: cleanScene.sfxIntensity ?? firstLayer?.intensity,
      reason: cleanScene.sfxReason,
      layers: cleanScene.sfxLayers,
      layered: cleanScene.sfxLayered,
      layeredPattern: cleanScene.sfxLayeredPattern,
    },
    restraint: {
      recommended: Boolean(cleanScene.aiCreativeIntent?.restraintRecommended),
      talkingHeadPriority: cleanScene.aiCreativeIntent?.talkingHeadPriority,
      reason: cleanScene.aiCreativeIntent?.rationale,
    },
    aiDecisionSurvival: cleanScene.aiDecisionSurvival,
    renderSafety: {
      status: 'UNMODIFIED',
      reasons: [],
    },
  };
}

export function attachFinalSceneRenderContract(
  scene: SceneEditPlan,
  sceneIndex: number,
  source: FinalSceneRenderContract['source'] = 'approved_scene_plan',
  timeline?: readonly SceneEditPlan[],
  assetIdentities?: ReadonlyMap<string, string>,
  programmaticLayouts = false,
  incomingExternal: readonly ExternalVisualLayerDecision[] = [],
): SceneEditPlan {
  const contract = buildFinalSceneRenderContract(scene, sceneIndex, source, timeline, assetIdentities, programmaticLayouts, incomingExternal);
  const semanticSuppression =
    contract.headline?.suppressionReason && !isSpatialOrPostHocHeadlineSuppression(contract.headline.suppressionReason)
      ? contract.headline.suppressionReason
      : (!isSpatialOrPostHocHeadlineSuppression(scene.typographySuppressionReason)
        ? scene.typographySuppressionReason
        : undefined);

  const attached: SceneEditPlan = {
    ...scene,
    speech_start: contract.timing.timingSource === 'estimated' ? contract.timing.speechStart : scene.speech_start,
    speech_end: contract.timing.timingSource === 'estimated' ? contract.timing.speechEnd : scene.speech_end,
    speech_duration: contract.timing.speechDuration,
    speech_timing_source: contract.timing.timingSource,
    word_timings_source: contract.captions?.wordTimingTimebase === 'scene_relative' ? 'actual_word' : 'estimated',
    word_timings: contract.captions?.wordTimings,
    word_timing_origin: contract.captions?.wordTimingOrigin,
    spatial_analysis: contract.spatialAnalysis ?? scene.spatial_analysis,
    caption_adaptive_position: contract.captions?.adaptivePosition ?? scene.caption_adaptive_position,
    caption_timing_validation: contract.captions?.timingValidation ?? scene.caption_timing_validation,
    spatial_validation: contract.spatialValidation ?? scene.spatial_validation,
    typographySuppressionReason: semanticSuppression,
    aiIntentFallbackReason: contract.aiIntentStatus?.fallbackReason ?? scene.aiIntentFallbackReason,
    finalRenderContract: contract,
  };
  contract.visualInputFingerprint = visualInputFingerprint(attached);
  return attached;
}

/** Resolve project-wide hold windows and asset aliases before either Remotion consumer receives the contract. */
export function resolveProjectVisualContracts(
  scenes: SceneEditPlan[],
  assets: readonly { url: string; id: string }[] = [],
  programmaticLayouts = false,
): SceneEditPlan[] {
  const identities = new Map(assets.map(({ url, id }) => [url, id]));
  const timeline = scenes.map(externalInputs);
  const context = fingerprint({
    programmaticLayouts,
    timeline: timeline.map(({ start, end, role, adRole, visual_evidence, broll, composition_profile }) => ({
      start, end, role, adRole, visual_evidence, broll,
      primaryAttention: composition_profile?.primaryAttention,
      hookFocalLockActive: composition_profile?.hookFocalLockActive,
    })),
    identities: Object.fromEntries(identities),
  });
  const previousMedia: ExternalVisualLayerDecision[] = [];
  return scenes.map((scene, index) => {
    const previous = scene.finalRenderContract;
    const incoming = previousMedia.filter((layer) =>
      intervalsOverlap(scene.start, scene.end, layer.startTimeSec, layer.endTimeSec));
    const sceneContext = fingerprint([context, incoming]);
    const attached = previous?.sceneIndex === index && previous.visualContextFingerprint === sceneContext &&
      hasValidFinalSceneRenderContract(scene) ? scene :
      attachFinalSceneRenderContract(scene, index, previous?.source ?? 'legacy_fallback', timeline, identities, programmaticLayouts, incoming);
    if (attached !== scene) attached.finalRenderContract!.visualContextFingerprint = sceneContext;
    previousMedia.push(...(attached.finalRenderContract?.evidence?.externalLayers ?? []).filter((layer) => layer.render));
    return attached;
  });
}

export function resolveProgrammaticRendererContracts(scenes: SceneEditPlan[], assets: readonly { id: string; url: string }[] = []) {
  const resolved = resolveProjectVisualContracts(scenes, assets, true);
  return resolved.map((candidate, index) => {
    const original = scenes[index];
    if (!hasValidFinalSceneRenderContract(original)) return candidate;
    const previous = original.finalRenderContract!;
    const next = candidate.finalRenderContract!;
    const before = previous.visualTreatment;
    const after = next.visualTreatment;
    // Upgrade an approved treatment's layout without substituting its content
    // or changing approved external layers.
    if (!before?.layout && before?.render && after?.render &&
        (after.layout?.mode === 'split' || after.layout?.mode === 'cutaway') &&
        before.plan?.template === after.plan?.template &&
        JSON.stringify(before.plan?.params) === JSON.stringify(after.plan?.params) &&
        JSON.stringify(previous.evidence?.externalLayers) === JSON.stringify(next.evidence?.externalLayers) &&
        next.spatialValidation?.passed) return candidate;
    return original;
  });
}

export function hasValidFinalSceneRenderContract(scene: Partial<SceneEditPlan> | undefined): boolean {
  const contract = scene?.finalRenderContract;
  if (!scene || contract?.contractVersion !== 'final-scene-render-contract/v1' ||
      contract.visualCapabilityVersion !== visualCapabilityVersion ||
      !Array.isArray(contract.evidence?.externalLayers) ||
      contract.visualInputFingerprint !== visualInputFingerprint(scene) ||
      contract.timing.start !== scene.start || contract.timing.end !== scene.end ||
      !contract.captions?.wordTimingTimebase || contract.captions.timingValidation?.passed !== true) return false;

  const cta = contract.visualTreatment?.plan?.params;
  if (contract.visualTreatment?.render && cta?.type === 'CTA_ACTION' &&
      !isGroundedCtaAction(cta.actionButtonText, scene.caption ?? '', scene.aiCreativeIntent)) return false;

  const timing = resolveSceneCaptionTiming(scene, contract.sceneIndex);
  const contractTiming = contract.timing;
  const actualWords = timing.timingSource === 'actual_word';
  const expectedWords = actualWords ? scene.word_timings ?? contract.captions.wordTimings : timing.wordTimings;
  const contractWords = contract.captions.wordTimings;
  const sameWords = (contractWords?.length ?? 0) === (expectedWords?.length ?? 0) &&
    (contractWords?.every((word, idx) => word && word.word === expectedWords?.[idx]?.word &&
      word.startOffset === expectedWords?.[idx]?.startOffset && word.endOffset === expectedWords?.[idx]?.endOffset) ?? true);
  return sameWords && contract.captions.caption === scene.caption &&
    contract.captions.displayMode === timing.displayMode &&
    contract.captions.wordTimingTimebase === (actualWords ? 'scene_relative' : 'speech_relative') &&
    (!actualWords || contract.captions.wordTimingOrigin === getActualWordOrigin(scene)) &&
    contractTiming.speechStart === timing.speechStart && contractTiming.speechEnd === timing.speechEnd &&
    contractTiming.speechDuration === timing.speechDuration && contractTiming.timingSource === timing.timingSource &&
    validateSceneCaptionTiming(scene, undefined, undefined, contract.sceneIndex).passed;
}

export function applyFinalSceneRenderContract(scene: SceneEditPlan): SceneEditPlan {
  const contract = scene.finalRenderContract;
  if (!contract || contract.contractVersion !== 'final-scene-render-contract/v1') {
    return scene;
  }

  const sfxName = contract.sfx?.name || scene.sound_effect || 'none';
  const renderSafety = contract.renderSafety || { status: 'UNMODIFIED' as const, reasons: [] };
  const safeMotionScale = Number.isFinite(contract.motion?.scale)
    ? Math.max(0.9, Math.min(1.6, contract.motion.scale))
    : scene.motion_scale;
  const safetyReasons = [...(renderSafety.reasons || [])];
  if (safeMotionScale !== contract.motion?.scale) {
    safetyReasons.push('Motion scale clamped for FFmpeg compatibility.');
  }

  // Never overwrite candidate headline or poison typographySuppressionReason with spatial suppressions
  const preservedHeadline = contract.headline?.render
    ? (contract.headline?.text || scene.headline)
    : scene.headline;
  const semanticSuppression =
    contract.headline?.suppressionReason && !isSpatialOrPostHocHeadlineSuppression(contract.headline.suppressionReason)
      ? contract.headline.suppressionReason
      : (!isSpatialOrPostHocHeadlineSuppression(scene.typographySuppressionReason)
        ? scene.typographySuppressionReason
        : undefined);

  return {
    ...scene,
    start: contract.timing.start,
    end: contract.timing.end,
    speech_start: contract.timing.speechStart ?? scene.speech_start,
    speech_end: contract.timing.speechEnd ?? scene.speech_end,
    speech_duration: contract.timing.speechDuration ?? scene.speech_duration,
    speech_timing_source: contract.timing.timingSource ?? contract.captions?.timingSource ?? scene.speech_timing_source,
    spatial_analysis: contract.spatialAnalysis ?? scene.spatial_analysis,
    spatial_validation: contract.spatialValidation ?? scene.spatial_validation,
    visualDecision: contract.visualDecision ?? scene.visualDecision,
    visual_treatment: approvedValue(contract.visualTreatment?.plan, scene.visual_treatment) ?? undefined,
    motion: contract.motion?.preset ?? scene.motion,
    motion_scale: safeMotionScale,
    brollFormat: contract.internalVisualLayer?.brollFormat ?? scene.brollFormat,
    visual_evidence: approvedValue(contract.evidence?.visualEvidence, scene.visual_evidence),
    visual_intent: contract.evidence?.visualIntent ?? scene.visual_intent,
    broll: approvedValue(contract.evidence?.broll, scene.broll),
    headline: preservedHeadline,
    typographyMode: contract.headline?.mode ?? scene.typographyMode,
    typographyEmphasisText: contract.headline?.text || scene.typographyEmphasisText,
    typographySemanticPurpose: contract.headline?.semanticPurpose ?? scene.typographySemanticPurpose,
    typographySuppressionReason: semanticSuppression,
    typographyDuplicationSimilarity: contract.headline?.duplicationSimilarity ?? scene.typographyDuplicationSimilarity,
    typographyDuplicationGuard: contract.headline?.duplicationGuard ?? scene.typographyDuplicationGuard,
    hook_style: contract.headline?.style ?? scene.hook_style,
    hook_layout: contract.headline?.layout ?? scene.hook_layout,
    caption: contract.captions?.caption ?? scene.caption,
    caption_style: contract.captions?.captionStyle ?? scene.caption_style,
    caption_grammar: contract.captions?.captionGrammar ?? scene.caption_grammar,
    caption_mode: contract.captions?.captionMode ?? scene.caption_mode,
    caption_display_mode: contract.captions?.displayMode ?? scene.caption_display_mode,
    caption_adaptive_position: contract.captions?.adaptivePosition ?? scene.caption_adaptive_position,
    highlight_words: contract.captions?.highlightWords ?? scene.highlight_words,
    word_timings: contract.captions?.wordTimings ?? scene.word_timings,
    caption_timing_validation: contract.captions?.timingValidation ?? scene.caption_timing_validation,
    aiIntentFallbackReason: contract.aiIntentStatus?.fallbackReason ?? scene.aiIntentFallbackReason,
    sound_effect: sfxName,
    sfxName,
    sfxIntent: contract.sfx?.intent ?? scene.sfxIntent,
    sfxPurpose: contract.sfx?.purpose ?? scene.sfxPurpose,
    sfxIntensity: contract.sfx?.intensity ?? scene.sfxIntensity,
    sfxReason: contract.sfx?.reason ?? scene.sfxReason,
    sfxLayers: contract.sfx?.layers ?? scene.sfxLayers,
    sfxLayered: contract.sfx?.layered ?? scene.sfxLayered,
    sfxLayeredPattern: contract.sfx?.layeredPattern ?? scene.sfxLayeredPattern,
    aiDecisionSurvival: contract.aiDecisionSurvival ?? scene.aiDecisionSurvival,
    finalRenderContract: {
      ...contract,
      renderSafety: {
        status: safetyReasons.length > 0 ? 'MODIFIED_FOR_RENDER_SAFETY' : 'UNMODIFIED',
        reasons: safetyReasons,
      },
    },
  };
}
