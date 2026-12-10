import type {
  FinalSceneRenderContract,
  NormalizedRect,
  SceneEditPlan,
  SoundEffectType,
  SpatialCollisionCheckResult,
} from '../types';
import {
  expandRectByScale,
  getHeadlineCompositionDecision,
  getVisualTreatmentCompositionDecision,
  isWithinPlatformSafeZone,
} from './sceneCompositionEngine';
import {
  buildReservedCaptionRegion,
  calculateRectOverlapArea,
  isRectClearOfProtectedZone,
} from './spatialAnalysisEngine';
import {
  resolveCaptionAdaptivePosition,
  resolveSceneSpeechTiming,
  validateSceneCaptionTiming,
} from './captionEngine';
import { getPublicHeadline, shouldRenderInternalLayer, shouldRenderUpperHeadline } from '../utils/headlineSanitizer';

function isRealSfx(name?: SoundEffectType | string): name is SoundEffectType {
  return Boolean(name && name !== 'none');
}

function validateApprovedSpatialBounds(
  scene: SceneEditPlan,
  headlineRender: boolean,
  headlineBounds: NormalizedRect | undefined,
  headlineScale: number,
  headlineEstimated: boolean,
  treatmentRender: boolean,
  treatmentBounds: NormalizedRect | undefined,
  treatmentScale: number,
  treatmentStartAfterSec: number,
  treatmentEstimated: boolean,
  reservedCaptionRegion: NormalizedRect | undefined
): SpatialCollisionCheckResult {
  const spatial = scene.spatial_analysis;
  const reasons: string[] = [];
  let platformSafeZonePassed = true;
  let subjectSafeZonePassed = true;
  let captionClearancePassed = true;
  let layerOverlapFree = true;

  const checkRegion = (label: string, bounds: NormalizedRect | undefined, scale: number) => {
    if (!bounds) return;
    const scaled = expandRectByScale(bounds, scale);
    if (!isWithinPlatformSafeZone(scaled)) {
      platformSafeZonePassed = false;
      reasons.push(`${label} bounds (${scaled.x},${scaled.y},${scaled.width}x${scaled.height}) exceed platform safe zone.`);
    }
    if (spatial?.is_talking_head && spatial.headProtectedRegion && spatial.headProtectedRegion.width > 0) {
      const pad = Math.min(4, Math.max(2, (spatial.safeClearancePadding || 4) * 0.5));
      const headPad: NormalizedRect = {
        x: Math.max(0, spatial.headProtectedRegion.x - pad),
        y: Math.max(0, spatial.headProtectedRegion.y - pad),
        width: Math.min(100, spatial.headProtectedRegion.width + pad * 2),
        height: Math.min(100, spatial.headProtectedRegion.height + pad * 2),
      };
      if (!isRectClearOfProtectedZone(scaled, headPad, 0)) {
        subjectSafeZonePassed = false;
        reasons.push(`${label} intersects heuristic subject head protection region.`);
      }
    }
    if (reservedCaptionRegion && reservedCaptionRegion.width > 0) {
      const capPad: NormalizedRect = {
        x: Math.max(0, reservedCaptionRegion.x - 1),
        y: Math.max(0, reservedCaptionRegion.y - 1.5),
        width: Math.min(100, reservedCaptionRegion.width + 2),
        height: Math.min(100, reservedCaptionRegion.height + 2.5),
      };
      if (calculateRectOverlapArea(scaled, capPad) > 0) {
        captionClearancePassed = false;
        reasons.push(`${label} overlaps reserved caption region.`);
      }
    }
  };

  if (headlineRender) {
    checkRegion('Headline', headlineBounds, headlineScale);
  }
  if (treatmentRender) {
    checkRegion('VisualTreatment', treatmentBounds, treatmentScale);
  }

  const sceneDur = Math.max(0.1, Number(scene.end || 0) - Number(scene.start || 0));
  const headlineEnd = Math.min(sceneDur, 2.8);
  const intervalsOverlap = headlineRender && treatmentRender && treatmentStartAfterSec < headlineEnd;
  if (intervalsOverlap && headlineBounds && treatmentBounds) {
    const hScaled = expandRectByScale(headlineBounds, headlineScale);
    const tScaled = expandRectByScale(treatmentBounds, treatmentScale);
    if (calculateRectOverlapArea(hScaled, tScaled) > 0) {
      layerOverlapFree = false;
      reasons.push('Active headline and visual treatment bounds overlap within the same active interval.');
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
    estimatedBoundsUsed: Boolean((headlineRender && headlineEstimated) || (treatmentRender && treatmentEstimated) || reservedCaptionRegion),
    reasons,
    headlineBounds: headlineRender ? headlineBounds : undefined,
    treatmentBounds: treatmentRender ? treatmentBounds : undefined,
    reservedCaptionRegion,
  };
}

export function buildFinalSceneRenderContract(
  scene: SceneEditPlan,
  sceneIndex: number,
  source: FinalSceneRenderContract['source'] = 'approved_scene_plan'
): FinalSceneRenderContract {
  const resolvedTiming = resolveSceneSpeechTiming(scene);
  const captionTimingValidation = validateSceneCaptionTiming(scene, undefined, resolvedTiming.timingSource);
  const headlineCandidateText = getPublicHeadline(scene);
  const adaptivePosition =
    scene.caption_adaptive_position ||
    resolveCaptionAdaptivePosition(
      scene,
      Boolean(headlineCandidateText),
      Boolean(scene.visual_evidence),
      Boolean(scene.broll)
    );
  const reservedCaptionRegion =
    scene.spatial_analysis?.reservedCaptionRegion ||
    buildReservedCaptionRegion(
      { ...scene, caption_adaptive_position: adaptivePosition },
      Boolean(headlineCandidateText),
      Boolean(scene.visual_evidence),
      Boolean(scene.broll)
    );

  // Strict Spatial Ownership Order: Speech/Captions -> Protected Head -> Editorial Headline -> Visual Treatment
  const headlineDecision = getHeadlineCompositionDecision(scene, { reservedCaptionRegion });
  const headlineRender = shouldRenderUpperHeadline(scene) && headlineDecision.render && Boolean(headlineDecision.spatialAnchor);

  const sceneDur = Math.max(0.1, Number(scene.end || 0) - Number(scene.start || 0));
  const headlineOccupiedBounds =
    headlineRender && headlineDecision.spatialAnchor
      ? [expandRectByScale(headlineDecision.spatialAnchor, headlineDecision.maxAnimationScale || 1.18)]
      : [];

  let visualTreatmentDecision = scene.visual_treatment
    ? getVisualTreatmentCompositionDecision(scene, scene.visual_treatment, undefined, { reservedCaptionRegion })
    : {
        render: false,
        startAfterSec: 0,
        placement: undefined,
        spatialPlacement: 'suppressed' as const,
        spatialAnchor: undefined,
        maxAnimationScale: 1.05,
        estimatedBoundsUsed: false,
        suppressionReason: 'NO_VISUAL_TREATMENT',
        reason: 'No approved visual treatment.',
      };

  // Re-evaluate visual treatment against active headline bounds if their display intervals overlap
  if (
    scene.visual_treatment &&
    visualTreatmentDecision.render &&
    headlineRender &&
    headlineOccupiedBounds.length > 0 &&
    visualTreatmentDecision.startAfterSec < Math.min(sceneDur, 2.8)
  ) {
    visualTreatmentDecision = getVisualTreatmentCompositionDecision(scene, scene.visual_treatment, undefined, {
      reservedCaptionRegion,
      occupiedRegions: headlineOccupiedBounds,
    });
  }

  const treatmentRender = Boolean(visualTreatmentDecision.render && visualTreatmentDecision.spatialAnchor);
  const internalLayerRender = shouldRenderInternalLayer(scene.brollFormat || '', headlineRender, scene);
  const sfxName = isRealSfx(scene.sfxName) ? scene.sfxName : isRealSfx(scene.sound_effect) ? scene.sound_effect : 'none';
  const firstLayer = scene.sfxLayers && scene.sfxLayers.length > 0 ? scene.sfxLayers[0] : undefined;
  const startOffsetSec = firstLayer ? Math.max(0, firstLayer.offsetMs / 1000) : 0;

  const spatialValidation = validateApprovedSpatialBounds(
    scene,
    headlineRender,
    headlineRender ? headlineDecision.spatialAnchor : undefined,
    headlineDecision.maxAnimationScale || 1.18,
    Boolean(headlineDecision.estimatedBoundsUsed),
    treatmentRender,
    treatmentRender ? visualTreatmentDecision.spatialAnchor : undefined,
    visualTreatmentDecision.maxAnimationScale || 1.05,
    visualTreatmentDecision.startAfterSec || 0,
    Boolean(visualTreatmentDecision.estimatedBoundsUsed),
    reservedCaptionRegion
  );

  const aiIntentPresent = Boolean(scene.aiCreativeIntent);
  const fallbackReason = aiIntentPresent
    ? undefined
    : scene.aiIntentFallbackReason ||
      (scene.role === 'continuation'
        ? 'CONTINUATION_GAP_SCENE'
        : source === 'legacy_fallback'
        ? 'LEGACY_PROJECT'
        : 'AI_RESPONSE_MISSING');

  return {
    contractVersion: 'final-scene-render-contract/v1',
    source,
    sceneId: scene.id,
    sceneIndex,
    timing: {
      start: scene.start,
      end: scene.end,
      speechStart: resolvedTiming.speechStart,
      speechEnd: resolvedTiming.speechEnd,
      speechDuration: resolvedTiming.speechDuration,
      timingSource: resolvedTiming.timingSource,
    },
    visualDecision: scene.visualDecision,
    visualTreatment: {
      plan: scene.visual_treatment,
      render: treatmentRender,
      startAfterSec: visualTreatmentDecision.startAfterSec,
      placement: visualTreatmentDecision.placement,
      spatialPlacement: treatmentRender ? visualTreatmentDecision.spatialPlacement : 'suppressed',
      spatialAnchor: treatmentRender ? visualTreatmentDecision.spatialAnchor : undefined,
      maxAnimationScale: visualTreatmentDecision.maxAnimationScale,
      estimatedBoundsUsed: Boolean(visualTreatmentDecision.estimatedBoundsUsed),
      suppressionReason: treatmentRender ? undefined : (visualTreatmentDecision.suppressionReason || visualTreatmentDecision.reason),
      reason: visualTreatmentDecision.reason,
    },
    spatialAnalysis: scene.spatial_analysis
      ? { ...scene.spatial_analysis, reservedCaptionRegion }
      : undefined,
    spatialValidation,
    aiIntentStatus: {
      present: aiIntentPresent,
      fallbackReason,
      detail: scene.aiIntentFallbackDetail,
    },
    motion: {
      preset: scene.motion,
      scale: scene.motion_scale,
    },
    internalVisualLayer: {
      brollFormat: scene.brollFormat || 'none',
      render: internalLayerRender,
      reason: internalLayerRender ? 'Approved internal visual layer is renderable.' : 'No approved renderable internal visual layer.',
    },
    evidence: {
      visualEvidence: scene.visual_evidence || null,
      visualIntent: scene.visual_intent,
      broll: scene.broll || null,
    },
    headline: {
      render: headlineRender,
      text: headlineCandidateText,
      mode: scene.typographyMode || scene.aiCreativeIntent?.typographyIntent?.mode,
      semanticPurpose: scene.typographySemanticPurpose || scene.aiCreativeIntent?.typographyIntent?.semanticPurpose,
      suppressionReason: headlineRender ? scene.typographySuppressionReason : (scene.typographySuppressionReason || headlineDecision.suppressionReason),
      duplicationSimilarity: scene.typographyDuplicationSimilarity,
      duplicationGuard: scene.typographyDuplicationGuard,
      style: scene.hook_style,
      layout: scene.hook_layout,
      spatialPlacement: headlineRender ? (headlineDecision.spatialPlacement || 'upper') : 'suppressed',
      spatialAnchor: headlineRender ? headlineDecision.spatialAnchor : undefined,
      maxAnimationScale: headlineDecision.maxAnimationScale,
      estimatedBoundsUsed: Boolean(headlineDecision.estimatedBoundsUsed),
    },
    captions: {
      caption: scene.caption,
      captionStyle: scene.caption_style,
      captionGrammar: scene.caption_grammar,
      captionMode: scene.caption_mode,
      displayMode: scene.caption_display_mode,
      highlightWords: scene.highlight_words || [],
      wordTimings: scene.word_timings,
      timingSource: resolvedTiming.timingSource,
      adaptivePosition,
      reservedRegion: reservedCaptionRegion,
      timingValidation: captionTimingValidation,
    },
    sfx: {
      approved: isRealSfx(sfxName),
      name: sfxName,
      intent: scene.sfxIntent || scene.selectedSfxIntent,
      purpose: scene.sfxPurpose,
      startOffsetSec,
      absoluteTimeSec: scene.start + startOffsetSec,
      intensity: scene.sfxIntensity ?? firstLayer?.intensity,
      reason: scene.sfxReason,
      layers: scene.sfxLayers,
      layered: scene.sfxLayered,
      layeredPattern: scene.sfxLayeredPattern,
    },
    restraint: {
      recommended: Boolean(scene.aiCreativeIntent?.restraintRecommended),
      talkingHeadPriority: scene.aiCreativeIntent?.talkingHeadPriority,
      reason: scene.aiCreativeIntent?.rationale,
    },
    aiDecisionSurvival: scene.aiDecisionSurvival,
    renderSafety: {
      status: 'UNMODIFIED',
      reasons: [],
    },
  };
}

export function attachFinalSceneRenderContract(
  scene: SceneEditPlan,
  sceneIndex: number,
  source: FinalSceneRenderContract['source'] = 'approved_scene_plan'
): SceneEditPlan {
  const contract = buildFinalSceneRenderContract(scene, sceneIndex, source);
  return {
    ...scene,
    caption_timing_validation: contract.captions?.timingValidation ?? scene.caption_timing_validation,
    spatial_validation: contract.spatialValidation ?? scene.spatial_validation,
    aiIntentFallbackReason: contract.aiIntentStatus?.fallbackReason ?? scene.aiIntentFallbackReason,
    finalRenderContract: contract,
  };
}

export function hasValidFinalSceneRenderContract(scene: Partial<SceneEditPlan> | undefined): boolean {
  return scene?.finalRenderContract?.contractVersion === 'final-scene-render-contract/v1';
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
    visual_treatment: contract.visualTreatment?.plan ?? scene.visual_treatment,
    motion: contract.motion?.preset ?? scene.motion,
    motion_scale: safeMotionScale,
    brollFormat: contract.internalVisualLayer?.brollFormat ?? scene.brollFormat,
    visual_evidence: contract.evidence?.visualEvidence ?? scene.visual_evidence,
    visual_intent: contract.evidence?.visualIntent ?? scene.visual_intent,
    broll: contract.evidence?.broll ?? scene.broll,
    headline: contract.headline?.render ? (contract.headline?.text ?? scene.headline) : undefined,
    typographyMode: contract.headline?.mode ?? scene.typographyMode,
    typographyEmphasisText: contract.headline?.text ?? scene.typographyEmphasisText,
    typographySemanticPurpose: contract.headline?.semanticPurpose ?? scene.typographySemanticPurpose,
    typographySuppressionReason: contract.headline?.suppressionReason ?? scene.typographySuppressionReason,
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
