import { analyzeSubjectSpatialLayout } from './spatialAnalysisEngine';
import { evaluateSceneComposition, getVisualTreatmentCompositionDecision } from './sceneCompositionEngine';
import { buildFinalSceneRenderContract } from './renderContract';
import type { TalkingHeadFraming, SceneEditPlan } from '../types';
import type { VisualTreatmentPlan } from '../visualTreatments/types';

function runTests() {
  console.log('--- RUNNING SPATIAL ANALYSIS & SUBJECT-AWARE COMPOSITION TESTS ---');
  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, name: string) {
    if (condition) {
      console.log(`✅ PASS: ${name}`);
      passed++;
    } else {
      console.error(`❌ FAIL: ${name}`);
      failed++;
    }
  }

  // 1. Center Talking Head Framing
  const centerFraming: TalkingHeadFraming = {
    is_talking_head: true,
    confidence: 0.95,
    framing_mode: 'medium_talking_head',
    eyeline_y_percent: 32,
    head_safe_zone: {
      top: 0.12,
      bottom: 0.45,
      left: 0.25,
      right: 0.75,
    },
    smart_reframe_scale: 1.05,
    overlay_safe_placement: 'upper',
    protection_status: 'FACE_SAFEGUARDED',
    note: 'Center framing test',
  };

  const centerSpatial = analyzeSubjectSpatialLayout(
    { id: 1, role: 'explanation' },
    centerFraming
  );

  assert(centerSpatial.is_talking_head === true, 'Center framing detected as talking head');
  assert(centerSpatial.headProtectedRegion.y >= 10, 'Head protected region Y coordinate calculated');
  assert(centerSpatial.headProtectedRegion.height > 15, 'Head protected region height calculated');
  assert(centerSpatial.availableNegativeSpaces.length >= 2, 'Multiple negative space regions identified');
  assert(
    centerSpatial.recommendedPlacement === 'upper' ||
    centerSpatial.recommendedPlacement === 'upper_left' ||
    centerSpatial.recommendedPlacement === 'upper_right',
    'Center framing places headline/card in upper zone'
  );

  // 2. Left-aligned / Rule of Thirds Left Talking Head
  const leftFraming: TalkingHeadFraming = {
    is_talking_head: true,
    confidence: 0.92,
    framing_mode: 'medium_talking_head',
    eyeline_y_percent: 30,
    head_safe_zone: {
      top: 0.15,
      bottom: 0.45,
      left: 0.10,
      right: 0.45,
    },
    crop_shift_offset: { x: -2.0, y: 0 },
    smart_reframe_scale: 1.0,
    overlay_safe_placement: 'upper',
    protection_status: 'EYELINE_LOCKED',
    note: 'Left framed talking head',
  };

  const leftSpatial = analyzeSubjectSpatialLayout(
    { id: 2, role: 'explanation' },
    leftFraming
  );

  assert(
    leftSpatial.recommendedPlacement === 'upper_right' || leftSpatial.recommendedPlacement === 'side_right',
    'Subject on left side routes overlays to upper_right / side_right'
  );
  const rightSpace = leftSpatial.availableNegativeSpaces.find(
    (ns) => ns.region === 'upper_right' || ns.region === 'side_right'
  );
  assert(Boolean(rightSpace && rightSpace.score > 0.5), 'Right negative space has high availability score');

  // 3. Right-aligned Talking Head
  const rightFraming: TalkingHeadFraming = {
    is_talking_head: true,
    confidence: 0.92,
    framing_mode: 'medium_talking_head',
    eyeline_y_percent: 30,
    head_safe_zone: {
      top: 0.15,
      bottom: 0.45,
      left: 0.55,
      right: 0.90,
    },
    crop_shift_offset: { x: 2.0, y: 0 },
    smart_reframe_scale: 1.0,
    overlay_safe_placement: 'upper',
    protection_status: 'EYELINE_LOCKED',
    note: 'Right framed talking head',
  };

  const rightSpatial = analyzeSubjectSpatialLayout(
    { id: 3, role: 'explanation' },
    rightFraming
  );

  assert(
    rightSpatial.recommendedPlacement === 'upper_left' || rightSpatial.recommendedPlacement === 'side_left',
    'Subject on right side routes overlays to upper_left / side_left'
  );

  // 4. Close-Up Dominant Face (Low Negative Space)
  const closeUpFraming: TalkingHeadFraming = {
    is_talking_head: true,
    confidence: 0.98,
    framing_mode: 'close_up_impact',
    eyeline_y_percent: 24,
    head_safe_zone: {
      top: 0.05,
      bottom: 0.65,
      left: 0.15,
      right: 0.85,
    },
    smart_reframe_scale: 1.15,
    overlay_safe_placement: 'lower_safe',
    protection_status: 'FACE_SAFEGUARDED',
    note: 'Dominant close-up face',
  };

  const closeUpSpatial = analyzeSubjectSpatialLayout(
    { id: 4, role: 'hook' },
    closeUpFraming
  );

  assert(closeUpSpatial.isCloseUpOrDominant === true, 'Close-up dominant face flagged correctly');
  assert(
    closeUpSpatial.recommendedPlacement === 'lower_safe' || closeUpSpatial.recommendedPlacement === 'upper',
    'Close-up face avoids occluding head region'
  );

  // 5. Non-talking-head (B-roll or full screen asset)
  const brollSpatial = analyzeSubjectSpatialLayout(
    { id: 5, role: 'solution' },
    {
      is_talking_head: false,
      confidence: 0.90,
      framing_mode: 'broll_overlay',
      eyeline_y_percent: 50,
      smart_reframe_scale: 1.0,
      overlay_safe_placement: 'upper',
      protection_status: 'SAFE_FALLBACK',
      note: 'Broll',
    },
    { query: 'product showcase', sourceUrl: 'https://example.com/broll.mp4', mediaType: 'video', duration: 4 }
  );

  assert(brollSpatial.is_talking_head === false, 'Non-talking-head recognized');
  assert(
    brollSpatial.availableNegativeSpaces.some((ns) => ns.region === 'center'),
    'Center negative space available when no subject is present'
  );

  // 6. Composition Engine Integration with Spatial Analysis
  const sampleScene: SceneEditPlan = {
    id: 6,
    start: 0,
    end: 4,
    speech_start: 0,
    speech_end: 3.5,
    speech_duration: 3.5,
    role: 'explanation',
    caption: 'Berikut tiga tips penting untuk kamu',
    caption_style: 'normal',
    caption_grammar: 'CAPTION_STANDARD',
    caption_mode: 'punchy',
    highlight_words: ['tips', 'penting'],
    motion: 'slow_zoom_in',
    motion_scale: 1.05,
    sound_effect: 'none',
    visualDecision: 'KEEP_AROLL',
    broll: null,
    visual_intent: 'result',
    transition: 'cut',
    scores: {
      hook_strength: 70,
      emotional_intensity: 6,
      clarity_score: 8,
      urgency_score: 5,
      proof_strength: 6,
      cta_pressure: 4,
      visual_fatigue_risk: 10,
      pacing_need: 'moderate',
    },
    camera_dynamics: {
      zoomSpeed: 'linear',
      intensity: 'subtle',
      focalPoint: 'speaker_eyes',
    },
    talking_head_framing: leftFraming,
    spatial_analysis: leftSpatial,
  };

  const compositionProfile = evaluateSceneComposition(sampleScene);

  const sampleTreatment: VisualTreatmentPlan = {
    family: 'CALLOUT',
    template: 'KEYWORD_POP',
    duration: 2,
    params: {
      type: 'KEYWORD_POP',
      duration: 2,
      mainWord: 'TIPS PENTING',
      supportingText: 'PENTING',
    },
    rationale: 'Highlight core message',
    evidenceResolved: false,
    requiresHold: false,
    placement: 'UPPER_THIRD',
  };

  const treatmentDecision = getVisualTreatmentCompositionDecision(
    { ...sampleScene, composition_profile: compositionProfile },
    sampleTreatment
  );

  assert(treatmentDecision.render === true, 'Visual treatment is allowed');
  assert(
    treatmentDecision.placement === 'UPPER_RIGHT' ||
    treatmentDecision.placement === 'SIDE_RIGHT' ||
    treatmentDecision.placement === 'UPPER_THIRD',
    'Treatment placement adapts to left-aligned subject negative space'
  );

  // 7. FinalSceneRenderContract Integration
  const renderContract = buildFinalSceneRenderContract(sampleScene, 0);
  assert(renderContract.contractVersion === 'final-scene-render-contract/v1', 'Final scene render contract built');
  assert(Boolean(renderContract.spatialAnalysis), 'Spatial analysis attached to render contract');
  assert(Boolean(renderContract.headline.spatialPlacement), 'Headline spatial placement attached');

  console.log(`\nTEST SUMMARY: ${passed} passed, ${failed} failed.`);
  if (failed > 0) {
    process.exit(1);
  }
}

runTests();
