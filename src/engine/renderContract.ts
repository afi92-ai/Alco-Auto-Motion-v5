import type { FinalSceneRenderContract, SceneEditPlan, SoundEffectType } from '../types';
import { getHeadlineCompositionDecision, getVisualTreatmentCompositionDecision } from './sceneCompositionEngine';
import { getPublicHeadline, shouldRenderInternalLayer, shouldRenderUpperHeadline } from '../utils/headlineSanitizer';

function isRealSfx(name?: SoundEffectType | string): name is SoundEffectType {
  return Boolean(name && name !== 'none');
}

export function buildFinalSceneRenderContract(
  scene: SceneEditPlan,
  sceneIndex: number,
  source: FinalSceneRenderContract['source'] = 'approved_scene_plan'
): FinalSceneRenderContract {
  const visualTreatmentDecision = scene.visual_treatment
    ? getVisualTreatmentCompositionDecision(scene, scene.visual_treatment)
    : { render: false, startAfterSec: 0, placement: undefined, reason: 'No approved visual treatment.' };
  const headlineText = getPublicHeadline(scene);
  const headlineDecision = getHeadlineCompositionDecision(scene);
  const headlineRender = shouldRenderUpperHeadline(scene) && headlineDecision.render;
  const internalLayerRender = shouldRenderInternalLayer(scene.brollFormat || '', headlineRender, scene);
  const sfxName = isRealSfx(scene.sfxName) ? scene.sfxName : isRealSfx(scene.sound_effect) ? scene.sound_effect : 'none';
  const firstLayer = scene.sfxLayers && scene.sfxLayers.length > 0 ? scene.sfxLayers[0] : undefined;
  const startOffsetSec = firstLayer ? Math.max(0, firstLayer.offsetMs / 1000) : 0;

  return {
    contractVersion: 'final-scene-render-contract/v1',
    source,
    sceneId: scene.id,
    sceneIndex,
    timing: {
      start: scene.start,
      end: scene.end,
      speechStart: scene.speech_start,
      speechEnd: scene.speech_end,
      speechDuration: scene.speech_duration,
    },
    visualDecision: scene.visualDecision,
    visualTreatment: {
      plan: scene.visual_treatment,
      render: visualTreatmentDecision.render,
      startAfterSec: visualTreatmentDecision.startAfterSec,
      placement: visualTreatmentDecision.placement,
      spatialPlacement: visualTreatmentDecision.spatialPlacement || scene.spatial_analysis?.recommendedPlacement,
      spatialAnchor: visualTreatmentDecision.spatialAnchor || scene.spatial_analysis?.availableNegativeSpaces?.find(
        (ns) => ns.region === (visualTreatmentDecision.spatialPlacement || scene.spatial_analysis?.recommendedPlacement)
      )?.bounds,
      reason: visualTreatmentDecision.reason,
    },
    spatialAnalysis: scene.spatial_analysis,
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
      text: headlineText,
      mode: scene.typographyMode || scene.aiCreativeIntent?.typographyIntent?.mode,
      semanticPurpose: scene.typographySemanticPurpose || scene.aiCreativeIntent?.typographyIntent?.semanticPurpose,
      suppressionReason: scene.typographySuppressionReason,
      duplicationSimilarity: scene.typographyDuplicationSimilarity,
      duplicationGuard: scene.typographyDuplicationGuard,
      style: scene.hook_style,
      layout: scene.hook_layout,
      spatialPlacement: headlineDecision.spatialPlacement || scene.spatial_analysis?.recommendedPlacement || 'upper',
      spatialAnchor: headlineDecision.spatialAnchor,
    },
    captions: {
      caption: scene.caption,
      captionStyle: scene.caption_style,
      captionGrammar: scene.caption_grammar,
      captionMode: scene.caption_mode,
      displayMode: scene.caption_display_mode,
      highlightWords: scene.highlight_words || [],
      wordTimings: scene.word_timings,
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
  return {
    ...scene,
    finalRenderContract: buildFinalSceneRenderContract(scene, sceneIndex, source),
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
    spatial_analysis: contract.spatialAnalysis ?? scene.spatial_analysis,
    visualDecision: contract.visualDecision ?? scene.visualDecision,
    visual_treatment: contract.visualTreatment?.plan ?? scene.visual_treatment,
    motion: contract.motion?.preset ?? scene.motion,
    motion_scale: safeMotionScale,
    brollFormat: contract.internalVisualLayer?.brollFormat ?? scene.brollFormat,
    visual_evidence: contract.evidence?.visualEvidence ?? scene.visual_evidence,
    visual_intent: contract.evidence?.visualIntent ?? scene.visual_intent,
    broll: contract.evidence?.broll ?? scene.broll,
    headline: contract.headline?.text ?? scene.headline,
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
    highlight_words: contract.captions?.highlightWords ?? scene.highlight_words,
    word_timings: contract.captions?.wordTimings ?? scene.word_timings,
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
