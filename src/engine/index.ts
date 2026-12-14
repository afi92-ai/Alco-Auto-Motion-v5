import { CREATIVE_VISUAL_REPRESENTATIONS } from '../types';
import {
  AlcoEditingProject,
  ContentAnalysisItem,
  ContentType,
  SceneEditPlan,
  TranscriptSegment,
  CaptionMode,
  CaptionPreset,
  ContentRole,
  AdRole,
  StylePresetProfile,
  UserProofAsset,
  AssetUsageHistory,
  AiCreativeIntent,
  AiIntentFallbackReason,
} from '../types';
import { calculateSceneIntelligence, calculateOverallPacingProfile } from './scoringEngine';
import { decideSceneMotion } from './motionDirector';
import { calculateEditingRhythm } from './rhythmEngine';
import {
  formatCaptionByMode,
  extractPowerHighlightWords,
  generateWordTimings,
  determineCaptionDisplayMode,
  resolveSceneSpeechTiming,
} from './captionEngine';
import { determineBrollDecision } from './brollDirector';
import { mapContentTypeToFunnelStage, selectCaptionGrammar } from './funnelEngine';
import { generateVisualEvidence } from './evidenceEngine';
import { validateCreativePerformance } from './creativeValidator';
import { runCreativeQualityGate } from './creativeQualityGate';
import { runRenderCertification } from './renderCertification';
import { STYLE_PRESET_PROFILES, getStyleProfile } from './styleProfiles';
import { analyzeTalkingHeadScene, analyzeProjectTalkingHeadDominance } from './talkingHeadDirector';
import { analyzeSubjectSpatialLayout } from './spatialAnalysisEngine';
import { analyzeSceneVisualCorrection, summarizeProjectVisualQuality } from './lightingDirector';
import { enrichSceneWithDecisionEngine } from './decisionEngine';
import { recordAssetUsage } from './assetMatcher';
import { directVisualEvidence } from './visualEvidenceDirector';
import { resolveVisualEvidence } from '../visualTreatments/resolver';
import { routeVisualTreatmentCandidates } from '../visualTreatments/router';
import { TreatmentTemplateType, TreatmentFamily } from '../visualTreatments/types';
import { attachFinalSceneRenderContract } from './renderContract';

export * from './scoringEngine';
export * from './captionEngine';
export * from './motionDirector';
export * from './rhythmEngine';
export * from './brollDirector';
export * from './stockCatalog';
export * from './funnelEngine';
export * from './evidenceEngine';
export * from './creativeValidator';
export * from './styleProfiles';
export * from './talkingHeadDirector';
export * from './lightingDirector';
export * from './outputQualityAuditor';
export * from './visualDesignAudit';
export * from './decisionEngine';
export * from './assetMatcher';
export * from './sceneCompositionEngine';
export * from './editingRhythmEngine';
export * from './creativeQualityGate';
export * from './visualEvidenceDirector';
export * from './renderCertification';
export * from '../visualTreatments';

export const STYLE_PROFILES: Record<ContentType, StylePresetProfile> = {
  clean_creator: {
    id: 'clean_creator',
    name: 'Clean Creator',
    tagline: 'Authentic Talking-Head & Clean Aesthetic',
    funnelStage: 'TOFU',
    pacingSummary: 'Balanced 3.5s - 5s rhythm with natural breathing room',
    motionGrammar: 'Subtle push-in (1.08x - 1.12x), zero jarring cuts, smooth transitions',
    brollDensity: 'selective',
    captionStyle: 'Clean Frosted Pill, high-contrast readable typography',
    hookRule: 'Direct human eye contact, subtle 1.15x push, no audio distraction',
    badgeColor: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20',
  },
  fast_tiktok: {
    id: 'fast_tiktok',
    name: 'Fast TikTok / Reels',
    tagline: 'Aggressive Pattern Interrupts & Maximum Retention',
    funnelStage: 'TOFU',
    pacingSummary: 'Hyper-fast 1.8s - 3.2s rapid-fire scene cuts',
    motionGrammar: '1.25x Punch Zooms, Flash Cuts, Whip Pans & Whoosh SFX every 2-3s',
    brollDensity: 'high',
    captionStyle: 'Dynamic Karaoke Badge with active glowing word highlight',
    hookRule: '1.25x punch zoom + flash transition + whoosh sound in 0-2s window',
    badgeColor: 'bg-rose-500/10 text-rose-600 border-rose-500/20',
  },
  meta_ads: {
    id: 'meta_ads',
    name: 'Meta Ads (Direct Response)',
    tagline: 'Conversion-Optimized Hook-Problem-Proof-CTA Funnel',
    funnelStage: 'META_ADS',
    pacingSummary: 'Strategic 2.5s - 4.0s rhythm tailored to customer decision stages',
    motionGrammar: 'Pain zoom-in (1.10x), Solution zoom-out (1.0x relief), Proof pan with Ding SFX',
    brollDensity: 'strategic',
    captionStyle: 'High-Impact Hook Box & Green/Amber/Cyan conversion tokens',
    hookRule: 'Pain callout + instant zoom + speaker eye lock for 3s retention spike',
    badgeColor: 'bg-indigo-500/10 text-indigo-600 border-indigo-500/20',
  },
  educational: {
    id: 'educational',
    name: 'Educational / Authority',
    tagline: 'Framework Breakdown, Step-by-Step & Clear Concept Proof',
    funnelStage: 'MOFU',
    pacingSummary: 'Informative 3.5s - 5.0s pacing giving viewers time to absorb insights',
    motionGrammar: 'Steady lateral pans, split-screen contrast, diagram callouts',
    brollDensity: 'strategic',
    captionStyle: 'Structured Takeaway Badges & keyword emphasis',
    hookRule: 'Contrarian question or secret reveal with steady eye contact',
    badgeColor: 'bg-blue-500/10 text-blue-600 border-blue-500/20',
  },
  storytelling: {
    id: 'storytelling',
    name: 'Storytelling / Cinematic',
    tagline: 'Emotional Arc, Problem Agitation & Transformation Reveal',
    funnelStage: 'MOFU',
    pacingSummary: 'Dynamic pacing that slows down on pain and accelerates on triumph',
    motionGrammar: 'Dramatic slow zooms (1.14x), cinematic full-frame metaphor B-rolls',
    brollDensity: 'high',
    captionStyle: 'Subtle cinematic bottom third with yellow highlight accents',
    hookRule: 'Open curiosity loop and vulnerability anchor',
    badgeColor: 'bg-purple-500/10 text-purple-600 border-purple-500/20',
  },
  affiliate: {
    id: 'affiliate',
    name: 'Affiliate / Product Showcase',
    tagline: 'Demonstration, Problem-Solution Contrast & Keranjang Kuning Tap',
    funnelStage: 'BOFU',
    pacingSummary: 'Snappy 2.2s - 3.5s demo-driven rhythm',
    motionGrammar: 'Punch zoom on product feature, PIP live in-use demo, Ding on discount',
    brollDensity: 'high',
    captionStyle: 'High-energy hook box with cyan/amber product tags',
    hookRule: 'Direct pain visual or immediate product transformation hook',
    badgeColor: 'bg-amber-500/10 text-amber-600 border-amber-500/20',
  },
  reels_tiktok: {
    id: 'reels_tiktok',
    name: 'Fast TikTok / Reels',
    tagline: 'Aggressive Pattern Interrupts & Maximum Retention',
    funnelStage: 'TOFU',
    pacingSummary: 'Hyper-fast 1.8s - 3.2s rapid-fire scene cuts',
    motionGrammar: '1.25x Punch Zooms, Flash Cuts, Whip Pans & Whoosh SFX every 2-3s',
    brollDensity: 'high',
    captionStyle: 'Dynamic Karaoke Badge with active glowing word highlight',
    hookRule: '1.25x punch zoom + flash transition + whoosh sound in 0-2s window',
    badgeColor: 'bg-rose-500/10 text-rose-600 border-rose-500/20',
  },
  education: {
    id: 'education',
    name: 'Educational / Authority',
    tagline: 'Framework Breakdown, Step-by-Step & Clear Concept Proof',
    funnelStage: 'MOFU',
    pacingSummary: 'Informative 3.5s - 5.0s pacing giving viewers time to absorb insights',
    motionGrammar: 'Steady lateral pans, split-screen contrast, diagram callouts',
    brollDensity: 'strategic',
    captionStyle: 'Structured Takeaway Badges & keyword emphasis',
    hookRule: 'Contrarian question or secret reveal with steady eye contact',
    badgeColor: 'bg-blue-500/10 text-blue-600 border-blue-500/20',
  }
};

export function normalizeAiCreativeIntent(raw: any): {
  intent?: AiCreativeIntent;
  invalidReason?: AiIntentFallbackReason;
  detail?: string;
} {
  if (raw === undefined || raw === null) {
    return { invalidReason: 'AI_RESPONSE_MISSING', detail: 'No aiCreativeIntent object returned for scene.' };
  }
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    return { invalidReason: 'INVALID_INTENT', detail: 'aiCreativeIntent was not a valid object.' };
  }

  const typoRaw = raw.typographyIntent || raw.typography_intent;
  const normalizedTypo =
    typoRaw && typeof typoRaw === 'object' && !Array.isArray(typoRaw) && (typoRaw.mode || typoRaw.emphasisText || typoRaw.emphasis_text)
      ? {
          mode: typoRaw.mode || 'CAPTION_ONLY',
          emphasisText: typoRaw.emphasisText ?? typoRaw.emphasis_text,
          semanticPurpose: typoRaw.semanticPurpose ?? typoRaw.semantic_purpose ?? 'editorial_emphasis',
          importance: typeof typoRaw.importance === 'number' ? typoRaw.importance : undefined,
          confidence: typeof typoRaw.confidence === 'number' ? typoRaw.confidence : undefined,
          rationale: typoRaw.rationale,
        }
      : undefined;

  const representation = raw.visualRepresentation ?? raw.visual_representation;
  const normalized: AiCreativeIntent = {
    focalMessage: typeof (raw.focalMessage ?? raw.focal_message) === 'string'
      ? raw.focalMessage ?? raw.focal_message : undefined,
    typographyIntent: normalizedTypo,
    visualNeed: raw.visualNeed ?? raw.visual_need,
    visualRepresentation: CREATIVE_VISUAL_REPRESENTATIONS.find((mode) => mode === representation),
    visualPurpose: raw.visualPurpose ?? raw.visual_purpose,
    restraintRecommended:
      typeof raw.restraintRecommended === 'boolean'
        ? raw.restraintRecommended
        : typeof raw.restraint_recommended === 'boolean'
        ? raw.restraint_recommended
        : undefined,
    evidenceNeed: raw.evidenceNeed ?? raw.evidence_need,
    treatmentFamilySuggestion: raw.treatmentFamilySuggestion ?? raw.treatment_family_suggestion,
    motionIntent: raw.motionIntent ?? raw.motion_intent,
    sfxIntent: raw.sfxIntent ?? raw.sfx_intent,
    editingIntensityIntent: raw.editingIntensityIntent ?? raw.editing_intensity_intent,
    pacingIntent: raw.pacingIntent ?? raw.pacing_intent,
    talkingHeadPriority: raw.talkingHeadPriority ?? raw.talking_head_priority,
    coexistenceGuidance: Array.isArray(raw.coexistenceGuidance ?? raw.coexistence_guidance)
      ? (raw.coexistenceGuidance ?? raw.coexistence_guidance)
      : undefined,
    confidence: typeof raw.confidence === 'number' ? raw.confidence : undefined,
    rationale: raw.rationale,
  };

  const hasSubstantiveDirection = Boolean(
    normalized.visualNeed || normalized.visualRepresentation ||
      normalized.typographyIntent ||
      normalized.treatmentFamilySuggestion ||
      normalized.motionIntent ||
      normalized.sfxIntent ||
      normalized.focalMessage ||
      normalized.restraintRecommended !== undefined ||
      normalized.talkingHeadPriority ||
      normalized.pacingIntent ||
      normalized.evidenceNeed
  );

  if (!hasSubstantiveDirection) {
    return {
      invalidReason: 'INVALID_INTENT',
      detail: 'aiCreativeIntent contained no recognized creative direction fields.',
    };
  }

  return { intent: normalized };
}

export function matchItemBySceneIdentity<T extends { id?: any; start?: number; end?: number }>(
  target: { id?: any; start?: number; end?: number },
  candidates: T[],
  fallbackIndex: number,
  totalExpected?: number
): { item?: T; mappedBy: 'id' | 'timestamp' | 'index' | 'none' } {
  if (!Array.isArray(candidates) || candidates.length === 0) {
    return { mappedBy: 'none' };
  }
  if (target?.id !== undefined && target?.id !== null) {
    const exactId = candidates.find((c) => c?.id !== undefined && c?.id !== null && String(c.id) === String(target.id));
    if (exactId) return { item: exactId, mappedBy: 'id' };
  }
  if (typeof target?.start === 'number' && typeof target?.end === 'number') {
    let bestOverlap = 0;
    let bestCandidate: T | undefined;
    for (const c of candidates) {
      if (typeof c?.start !== 'number' || typeof c?.end !== 'number') continue;
      const overlap = Math.min(target.end, c.end) - Math.max(target.start, c.start);
      if (overlap > bestOverlap) {
        bestOverlap = overlap;
        bestCandidate = c;
      }
    }
    if (bestCandidate && bestOverlap >= 0.25) {
      return { item: bestCandidate, mappedBy: 'timestamp' };
    }
  }
  if ((totalExpected === undefined || candidates.length === totalExpected) && candidates[fallbackIndex]) {
    return { item: candidates[fallbackIndex], mappedBy: 'index' };
  }
  return { mappedBy: 'none' };
}

/**
 * Master AI Creative Performance Engine Orchestrator
 * Transforms transcript segments and 6-stage marketing framework into an elite edit plan
 */
export function buildIntelligentEditPlan(
  segments: TranscriptSegment[],
  analysis: ContentAnalysisItem[],
  contentType: ContentType = 'meta_ads',
  goal: string = '',
  cta: string = '',
  totalDuration?: number,
  captionMode: CaptionMode = 'verbatim',
  userAssets?: UserProofAsset[]
): AlcoEditingProject {
  const duration = totalDuration || (segments.length > 0 ? segments[segments.length - 1].end : 25);
  const funnelStage = mapContentTypeToFunnelStage(contentType);
  const scenes: SceneEditPlan[] = [];

  let previousMotion: any = undefined;
  let previousFatigue = 20;
  let assetUsageHistory: AssetUsageHistory = {};
  const recentTreatments: TreatmentTemplateType[] = [];
  const recentFamilies: TreatmentFamily[] = [];

  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i] as any;
    const matchedAna = matchItemBySceneIdentity(seg, (analysis || []) as any[], i, segments.length);
    const ana: any = matchedAna.item || {};
    const rawIntent = ana?.aiCreativeIntent || ana?.ai_creative_intent || seg?.aiCreativeIntent || seg?.ai_creative_intent;
    const normalizedIntent = normalizeAiCreativeIntent(rawIntent);
    const aiCreativeIntent = normalizedIntent.intent;
    const aiIntentFallbackReason: AiIntentFallbackReason | undefined = aiCreativeIntent
      ? undefined
      : matchedAna.mappedBy === 'none' && Array.isArray(analysis) && analysis.length > 0
      ? 'MAPPING_FAILURE'
      : normalizedIntent.invalidReason || (ana?._fallbackReason as AiIntentFallbackReason) || 'AI_RESPONSE_MISSING';
    const aiIntentFallbackDetail: string | undefined = aiCreativeIntent
      ? undefined
      : (ana?._fallbackDetail || normalizedIntent.detail || (aiIntentFallbackReason === 'MAPPING_FAILURE' ? 'Analysis item could not be mapped to segment ID or time range.' : undefined));
    const segDur = Math.max(0.5, seg.end - seg.start);

    // Determine Role using 6-stage marketing framework
    let role: ContentRole = (ana?.content_role as ContentRole) || (
      i === 0 ? 'hook' :
      i === 1 ? 'problem' :
      i === 2 ? 'curiosity' :
      i === segments.length - 2 ? 'proof' :
      i === segments.length - 1 ? 'cta' :
      'solution'
    );

    // 1. Calculate Multi-Factor Intelligence Scores
    const scores = calculateSceneIntelligence(
      seg,
      role,
      contentType,
      i,
      segments.length,
      { duration: segDur, motion: previousMotion, fatigue: previousFatigue }
    );
    previousFatigue = scores.visual_fatigue_risk;

    // 1.5 Visual Evidence Director (ALCO Auto Motion V5)
    let visualEvidenceDirective = directVisualEvidence({
      transcript: seg.text,
      role,
      adRole: ((analysis[i] as any)?.ad_role as AdRole) || (role as unknown as AdRole),
      scores,
      index: i,
      totalScenes: segments.length,
      contentType,
    });

    if (aiCreativeIntent) {
      const aiPreferredVisual =
        aiCreativeIntent.evidenceNeed === 'AUTHENTIC_SCREENSHOT' ? 'SCREENSHOT' :
        aiCreativeIntent.evidenceNeed === 'AUTHENTIC_METRIC' ? 'METRIC' :
        aiCreativeIntent.evidenceNeed === 'PRODUCT_DEMO' ? 'UI_DEMO' :
        aiCreativeIntent.treatmentFamilySuggestion === 'DIAGRAM' ? 'DIAGRAM' :
        aiCreativeIntent.visualNeed === 'NONE' ? 'PERSON' :
        visualEvidenceDirective.preferredVisual;

      visualEvidenceDirective = {
        ...visualEvidenceDirective,
        visualPurpose: aiCreativeIntent.visualPurpose || visualEvidenceDirective.visualPurpose,
        preferredVisual: aiPreferredVisual,
        requiredEvidence:
          aiCreativeIntent.evidenceNeed && aiCreativeIntent.evidenceNeed !== 'NONE'
            ? aiCreativeIntent.evidenceNeed
            : visualEvidenceDirective.requiredEvidence,
        genericBrollAllowed: aiCreativeIntent.restraintRecommended ? false : visualEvidenceDirective.genericBrollAllowed,
        emphasisTarget: aiCreativeIntent.focalMessage || visualEvidenceDirective.emphasisTarget,
        confidence: Math.max(visualEvidenceDirective.confidence, aiCreativeIntent.confidence || 0),
        reason: `AI Creative Intent proposal translated through Visual Evidence guardrails. ${aiCreativeIntent.rationale || visualEvidenceDirective.reason}`,
      };
    }

    // 1.6 Visual Evidence Resolver (ALCO Auto Motion V5)
    const visualEvidenceResolution = resolveVisualEvidence({
      transcript: seg.text,
      role,
      adRole: ((analysis[i] as any)?.ad_role as AdRole) || (role as unknown as AdRole),
      directive: visualEvidenceDirective,
      userAssets,
      history: assetUsageHistory,
      sceneIndex: i,
    });

    // 1.7 Visual Treatment Router & Library (ALCO Auto Motion V5)
    let productRoutingDiagnostic: SceneEditPlan['productRoutingDiagnostic'];
    const visualTreatmentCandidates = routeVisualTreatmentCandidates({
      onProductRouting: (diagnostic) => { productRoutingDiagnostic = diagnostic; },
      role,
      adRole: ((analysis[i] as any)?.ad_role as AdRole) || (role as unknown as AdRole),
      visualPurpose: visualEvidenceDirective.visualPurpose,
      preferredVisual: visualEvidenceDirective.preferredVisual,
      directive: visualEvidenceDirective,
      resolution: visualEvidenceResolution,
      emphasisTarget: visualEvidenceDirective.emphasisTarget,
      motionIntent: visualEvidenceDirective.motionIntent,
      transcript: seg.text,
      duration: segDur,
      availableUserAssets: userAssets || [],
      sceneIndex: i,
      totalScenes: segments.length,
      recentTreatments: recentTreatments.slice(-3),
      recentFamilies: recentFamilies.slice(-3),
      aiCreativeIntent,
    });

    const visualTreatmentPlan = visualTreatmentCandidates[0];

    // Record to rolling visual treatment history
    recentTreatments.push(visualTreatmentPlan.template);
    recentFamilies.push(visualTreatmentPlan.family);

    // 2. Decide Context-Aware Motion & Camera Dynamics
    const nextRole = analysis[i + 1]?.content_role;
    const previousMotionScale = scenes[i - 1]?.motion_scale;
    const hasStructuredVisualTreatment =
      visualTreatmentPlan.family !== 'TALKING_HEAD' &&
      visualTreatmentPlan.template !== 'TALKING_HEAD_FOCUS' &&
      visualTreatmentPlan.template !== 'BROLL_CUTAWAY';
    const motionResult = decideSceneMotion(
      role,
      scores,
      i,
      segments.length,
      contentType,
      previousMotion,
      nextRole,
      seg.text,
      undefined,
      previousMotionScale,
      hasStructuredVisualTreatment,
      aiCreativeIntent
    );
    previousMotion = motionResult.motion;

    // 3. Caption Grammar, Formatting & Smart Highlight Selection
    const captionGrammar = selectCaptionGrammar(role, funnelStage, i);
    const captionText = formatCaptionByMode(seg.text, captionMode, role);
    const highlightWords = extractPowerHighlightWords(captionText, role === 'hook' ? 3 : 2);
    const speechTiming = resolveSceneSpeechTiming(seg);
    const speechTimingSource = speechTiming.timingSource;
    const wordTimingsSource = speechTimingSource === 'actual_word' ? 'actual_word' : 'estimated';
    const wordTimings = wordTimingsSource === 'actual_word'
      ? seg.word_timings
      : generateWordTimings(captionText, speechTiming.speechDuration, highlightWords, role);

    let captionStyle: CaptionPreset = 'highlight';
    if (role === 'hook' || scores.hook_strength >= 85) {
      captionStyle = 'hook';
    } else if (role === 'cta') {
      captionStyle = 'hook';
    } else if (scores.emotional_intensity < 6) {
      captionStyle = 'normal';
    }

    // 4. B-Roll & Visual Intent Decisioning (Centralized Asset Relevance & Ranking Layer)
    const brollDecision = determineBrollDecision(
      role,
      seg.text,
      scores,
      i,
      segments.length,
      contentType,
      userAssets,
      assetUsageHistory,
      { directive: visualEvidenceDirective }
    );

    // 5. Visual Evidence Engine Card Generation (Centralized Asset Relevance & Ranking Layer)
    const visualEvidence = generateVisualEvidence(
      role,
      seg.text,
      funnelStage,
      scores.proof_strength,
      userAssets,
      assetUsageHistory,
      i
    );

    // Track usage if an asset was matched
    const matchedAssetId =
      brollDecision.matchResult?.asset?.id ||
      (visualEvidence?.userAssetUrl ? userAssets?.find(u => u.url === visualEvidence.userAssetUrl)?.id : undefined);
    if (matchedAssetId) {
      assetUsageHistory = recordAssetUsage(assetUsageHistory, matchedAssetId, i);
    }

    // 6. Calculate Editing Rhythm & Pattern Interrupt Cadence
    const editingRhythm = calculateEditingRhythm(role, scores, i, segments.length, contentType, segDur);

    // 7. Calculate Talking Head Intelligence & Eyeline Safeguards
    const talkingHeadFraming = analyzeTalkingHeadScene(
      role,
      seg.text,
      contentType,
      scores,
      i,
      brollDecision.broll,
      visualEvidence
    );

    // 8. Calculate Lighting & Visual Quality Correction
    const visualCorrection = analyzeSceneVisualCorrection(
      role,
      contentType,
      talkingHeadFraming,
      brollDecision.broll,
      visualEvidence
    );

    // 9. Calculate Subject Spatial Analysis & Negative Space
    const spatialAnalysis = analyzeSubjectSpatialLayout(
      {
        id: seg.id || i + 1,
        start: seg.start,
        end: seg.end,
        role,
        caption: captionText,
      } as Partial<SceneEditPlan>,
      talkingHeadFraming,
      brollDecision.broll,
      visualEvidence
    );

    // 10. Calculate Caption Display Mode
    const captionDisplayMode = determineCaptionDisplayMode(role, captionGrammar, visualEvidence?.type);

    // Combine director notes
    const combinedDirectorNote = [motionResult.directorNote, brollDecision.directorNote, editingRhythm.description, talkingHeadFraming.note, visualCorrection.note, spatialAnalysis.note]
      .filter(Boolean)
      .join(' ');

    const rawScene: SceneEditPlan = {
      id: seg.id || i + 1,
      start: seg.start,
      end: seg.end,
      speech_start: speechTiming.conflict ? seg.speech_start : speechTiming.speechStart,
      speech_end: speechTiming.conflict ? seg.speech_end : speechTiming.speechEnd,
      speech_duration: speechTiming.speechDuration,
      word_timing_origin: wordTimingsSource === 'actual_word' ? seg.start : undefined,
      speech_timing_source: speechTimingSource,
      word_timings_source: wordTimingsSource,
      role,
      aiCreativeIntent,
      aiIntentFallbackReason,
      aiIntentFallbackDetail,
      motion: motionResult.motion,
      motion_scale: talkingHeadFraming.is_talking_head ? talkingHeadFraming.smart_reframe_scale : motionResult.motion_scale,
      caption: captionText,
      caption_style: captionStyle,
      caption_grammar: captionGrammar,
      caption_mode: captionMode,
      caption_display_mode: captionDisplayMode,
      highlight_words: highlightWords,
      word_timings: wordTimings,
      broll: brollDecision.broll,
      visual_evidence: visualEvidence,
      visual_intent: brollDecision.intent,
      transition: motionResult.transition,
      sound_effect: motionResult.sound_effect,
      director_note: combinedDirectorNote,
      scores,
      camera_dynamics: {
        ...motionResult.camera_dynamics,
        focalPoint: talkingHeadFraming.is_talking_head ? 'speaker_eyes' : motionResult.camera_dynamics.focalPoint,
      },
      editing_rhythm: editingRhythm,
      talking_head_framing: talkingHeadFraming,
      visual_correction: visualCorrection,
      spatial_analysis: spatialAnalysis,
      asset_match: brollDecision.matchResult,
      visual_evidence_directive: visualEvidenceDirective,
      visual_evidence_resolution: visualEvidenceResolution,
      visual_treatment: visualTreatmentPlan,
      visual_treatment_candidates: visualTreatmentCandidates,
      productRoutingDiagnostic,
    };

    const enrichedScene = enrichSceneWithDecisionEngine(rawScene, i, segments.length, !!(userAssets && userAssets.length > 0), scenes);
    enrichedScene.aiDecisionSurvival = {
      ...enrichedScene.aiDecisionSurvival,
      visualTreatment: {
        status: aiCreativeIntent?.treatmentFamilySuggestion
          ? (visualTreatmentPlan.rationale.startsWith('AI Creative Intent accepted') ? 'PRESERVED' : 'MODIFIED_BY_GUARDRAIL')
          : 'FALLBACK',
        proposed: aiCreativeIntent?.treatmentFamilySuggestion,
        final: visualTreatmentPlan.template,
        reason: visualTreatmentPlan.rationale,
      },
    };
    scenes.push(enrichedScene);
  }

  // Calculate project pacing profile, talking head dominance, lighting summary & retention metrics
  const pacingProfile = calculateOverallPacingProfile(scenes);
  const talkingHeadSummary = analyzeProjectTalkingHeadDominance(scenes.map(s => s.talking_head_framing!).filter(Boolean));
  const visualQualitySummary = summarizeProjectVisualQuality(scenes.map(s => s.visual_correction!).filter(Boolean));
  const styleProfile = STYLE_PROFILES[contentType] || STYLE_PROFILES['meta_ads'];

  // Build partial project for validation
  const partialProject: AlcoEditingProject = {
    video_type: contentType,
    funnel_stage: funnelStage,
    title: `Alco Creative Performance Plan (${styleProfile.name})`,
    target_goal: goal || 'High Retention & Direct Response Marketing',
    cta_text: cta,
    total_duration: duration,
    transcript: segments,
    analysis,
    scenes,
    user_proof_assets: userAssets,
    pacing_profile: pacingProfile,
    talking_head_summary: talkingHeadSummary,
    visual_quality_summary: visualQualitySummary,
    stats: {
      hook_strength: Math.min(100, Math.max(85, scenes[0]?.scores?.hook_strength || 94)),
      pacing_score: pacingProfile.pacing_grade === 'S' ? 98 : pacingProfile.pacing_grade === 'A+' ? 92 : 86,
      visual_variety: Math.min(98, 78 + pacingProfile.pattern_interrupt_count * 4),
      retention_estimate: `${pacingProfile.hook_retention_index}% projected 3s hook retention`,
    },
  };

  // 6. Step 9.6: Run Creative Quality Gate & Final Editing Validation (Auto-Fix & Safety Validation)
  const qualityGateResult = runCreativeQualityGate(scenes, {
    autoFix: true,
    userAssets,
    project: partialProject,
    totalDuration: duration,
  });
  partialProject.scenes = qualityGateResult.validatedScenes.map((scene, idx) =>
    attachFinalSceneRenderContract(scene, idx)
  );
  partialProject.finalRenderContracts = partialProject.scenes
    .map((scene) => scene.finalRenderContract)
    .filter(Boolean) as NonNullable<AlcoEditingProject['finalRenderContracts']>;
  partialProject.creative_quality_report = qualityGateResult.report;

  // 7. Final Creative Validation Layer (Prioritas 4 & Step 9.6.1)
  // Recompute creative audit on the final validated scenes
  const finalAuditResult = validateCreativePerformance(partialProject);
  partialProject.creative_audit = finalAuditResult;

  // 8. Step 9.7: Production Render Certification & Multi-Renderer Parity Layer
  const certificationReport = runRenderCertification(partialProject);
  partialProject.render_certification = certificationReport;

  return partialProject;
}

/**
 * Deterministic local heuristic segmentation fallback
 */
export function generateHeuristicSegments(rawText: string, totalDur: number): TranscriptSegment[] {
  const clean = (rawText || '').trim();
  const sentences = clean
    ? clean
        .split(/(?<=[.!?\n])\s+/)
        .map((s) => s.trim())
        .filter((s) => s.length > 0)
    : [
        'Kebanyakan orang salah ketika mulai jualan produk digital.',
        'Mereka langsung membuat produknya berbulan-bulan tanpa validasi.',
        'Padahal seharusnya mereka riset dan validasi pasar dulu.',
        'Cari tahu masalah target audiensmu sebelum bikin modul.',
        'Klik link di bio sekarang untuk dapat template validasi kilat!',
      ];

  const count = sentences.length || 1;
  const dur = Number(totalDur) > 0 ? Number(totalDur) : 25;
  const timePerSegment = dur / count;

  return sentences.map((text, idx) => ({
    id: idx + 1,
    start: Number((idx * timePerSegment).toFixed(1)),
    end: Number(((idx + 1) * timePerSegment).toFixed(1)),
    text: String(text || '').trim(),
  }));
}

/**
 * Deterministic local heuristic content analysis fallback
 */
export function generateHeuristicAnalysis(segments: any[]): ContentAnalysisItem[] {
  const safeList = Array.isArray(segments) && segments.length > 0 ? segments : generateHeuristicSegments('', 25);
  const roles: Array<'hook' | 'problem' | 'explanation' | 'solution' | 'proof' | 'cta'> = [
    'hook',
    'problem',
    'explanation',
    'solution',
    'proof',
    'cta',
  ];

  return safeList.map((seg, idx) => {
    let role: 'hook' | 'problem' | 'explanation' | 'solution' | 'proof' | 'cta' = 'explanation';
    let emotion: 'warning' | 'curious' | 'urgent' | 'authoritative' | 'excitement' | 'empathy' | 'neutral' = 'neutral';
    let importance = 7;

    if (idx === 0) {
      role = 'hook';
      emotion = 'curious';
      importance = 10;
    } else if (idx === 1) {
      role = 'problem';
      emotion = 'warning';
      importance = 8;
    } else if (idx === safeList.length - 1) {
      role = 'cta';
      emotion = 'urgent';
      importance = 9;
    } else if (idx === safeList.length - 2) {
      role = 'solution';
      emotion = 'excitement';
      importance = 8;
    } else {
      role = roles[idx % roles.length] || 'explanation';
      emotion = 'authoritative';
    }

    const segText = String(seg?.text || '').trim();
    const words = segText.split(/\s+/).filter((w: string) => w.length > 3);
    const key_phrase = words.slice(0, 3).join(' ').toUpperCase() || 'POINT UTAMA';

    return {
      id: seg?.id || idx + 1,
      start: Number(seg?.start) || 0,
      end: Number(seg?.end) || 3,
      content_role: role as any,
      importance,
      emotion: emotion as any,
      key_phrase,
      reasoning: `Segmen ke-${idx + 1} diarahkan sebagai ${role} untuk menjaga ritme retensi penonton.`,
    };
  });
}


