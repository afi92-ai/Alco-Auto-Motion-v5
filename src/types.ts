import type { TalkingHeadMotionProfile } from './config/talkingHeadMotionConfig';
import type {
  TreatmentTemplateType,
  VisualEvidenceResolution,
  VisualTreatmentPlan,
  VisualVariant,
} from './visualTreatments/types';

export type ContentType =
  | 'clean_creator'
  | 'fast_tiktok'
  | 'meta_ads'
  | 'educational'
  | 'storytelling'
  | 'affiliate'
  | 'reels_tiktok'
  | 'education';

export type FunnelStage = 'TOFU' | 'MOFU' | 'BOFU' | 'META_ADS';

export type ContentRole =
  | 'hook'
  | 'problem'
  | 'curiosity'
  | 'explanation'
  | 'solution'
  | 'proof'
  | 'cta'
  | 'continuation';

export type MotionPreset =
  | 'normal'
  | 'slow_zoom_in'
  | 'slow_zoom_out'
  | 'punch_zoom'
  | 'pan_left'
  | 'pan_right';

export type CaptionPreset = 'normal' | 'highlight' | 'hook';

export type CaptionGrammarType = 'HOOK_HEADLINE' | 'CAPTION_STANDARD' | 'KEYWORD_EMPHASIS';

export type CaptionDisplayMode = 'clean_floating' | 'hook_headline' | 'proof_badge' | 'cta_emphasis';

export type HookTextStyle = 'clean_creator' | 'fast_tiktok' | 'meta_ads' | 'educational' | 'premium_authority';
export type HookTextLayout = 'center_top_impact' | 'left_editorial' | 'split_emphasis' | 'stacked_punch';

export type CaptionMode = 'verbatim' | 'punchy' | 'summary';

export type EvidenceType =
  | 'SCREEN_DEMO'
  | 'SCREEN_PROOF'
  | 'SPLIT_COMPARE'
  | 'CALLOUT_POINTER'
  | 'OFFER_CARD'
  | 'CTA_CARD'
  | 'NONE';

export interface UserProofAsset {
  id: string;
  name: string;
  url: string; // Blob URL or http image URL
  type: 'dashboard' | 'product' | 'screenshot' | 'logo' | 'screen_recording' | 'before_after';
  label?: string;
  file?: File;
}

export interface AssetUsageRecord {
  lastUsedSceneIndex: number;
  usageCount: number;
}

export type AssetUsageHistory = Record<string, AssetUsageRecord>;

export interface RankedAssetCandidate {
  asset: UserProofAsset;
  score: number;
  reason: string;
  typeScore: number;
  keywordScore: number;
  roleScore: number;
  contextScore: number;
  reusePenalty: number;
  matchedKeywords: string[];
}

export interface AssetMatchResult {
  asset: UserProofAsset | null;
  score: number;
  reason: string;
  matchedKeywords: string[];
  typeScore: number;
  keywordScore: number;
  roleScore: number;
  contextScore: number;
  reusePenalty: number;
  allRanked?: RankedAssetCandidate[];
}

export interface VisualEvidenceCard {
  type: EvidenceType;
  title: string;
  metricValue?: string;
  subtitle?: string;
  badgeTag?: string;
  comparisonLabels?: { before: string; after: string };
  calloutPoint?: string;
  userAssetUrl?: string;
  userAssetType?: 'dashboard' | 'product' | 'screenshot' | 'logo' | 'screen_recording' | 'before_after';
  isUserAsset?: boolean;
}

export type VisualIntent =
  | 'proof'
  | 'metaphor'
  | 'process'
  | 'contrast'
  | 'product'
  | 'result'
  | 'urgency'
  | 'none';

export type TransitionType = 'cut' | 'flash' | 'whip_pan' | 'zoom_cut';

export type SoundEffectType =
  | 'none'
  | 'whoosh'
  | 'fast_whoosh'
  | 'swipe'
  | 'pop'
  | 'soft_pop'
  | 'click'
  | 'button_click'
  | 'ding'
  | 'success_chime'
  | 'notification'
  | 'impact'
  | 'short_impact'
  | 'soft_impact'
  | 'riser'
  | 'soft_riser'
  | 'dark_riser'
  | 'tension_pulse'
  | 'low_hit'
  | 'data_blip'
  | 'glitch'
  | 'error_beep'
  | 'tick'
  | 'cash_register'
  | 'downlifter'
  | 'camera_shutter';

export type SFXPurpose =
  | 'none'
  | 'curiosity'
  | 'tension'
  | 'transition'
  | 'visual_appear'
  | 'ui_interaction'
  | 'emphasis'
  | 'impact'
  | 'reveal'
  | 'success'
  | 'error'
  | 'urgency'
  | 'closing';

export type SFXIntent =
  | 'hook_interrupt'
  | 'punch_emphasis'
  | 'transition'
  | 'data_reveal'
  | 'proof_pop'
  | 'ui_click'
  | 'success'
  | 'cta_push'
  | 'tension'
  | 'soft_reset'
  | 'none';

export type BrollTypeUsed =
  | 'user_asset_image'
  | 'user_asset_video'
  | 'screen_recording'
  | 'screenshot_overlay'
  | 'typography_broll'
  | 'motion_graphic_broll'
  | 'data_card_broll'
  | 'no_broll';

export type BrollSource =
  | 'user_asset'
  | 'internal_typography'
  | 'internal_motion'
  | 'internal_data_card'
  | 'none';

export type CreativeRhythmProfile =
  | 'punchy_hook'
  | 'tension_build'
  | 'solution_clarity'
  | 'proof_focus'
  | 'cta_conversion'
  | 'balanced_flow';

export type MarketingCategory = 'problem' | 'benefit_result' | 'offer_mechanism' | 'urgency_cta' | 'general';

export interface WordTiming {
  word: string;
  startOffset: number; // relative to scene start
  endOffset: number;   // relative to scene start
  isHighlight: boolean;
  marketingCategory?: MarketingCategory;
}

export interface SceneIntelligenceScore {
  hook_strength: number;      // 1 - 100
  emotional_intensity: number;// 1 - 10
  clarity_score: number;       // 1 - 10
  urgency_score: number;       // 1 - 10
  proof_strength: number;      // 1 - 10
  cta_pressure: number;        // 1 - 10
  curiosity_tension?: number;  // 1 - 10
  problem_agitation?: number;  // 1 - 10
  importance?: number;         // 1 - 10
  visual_fatigue_risk: number; // 0 - 100
  pacing_need: 'rapid' | 'moderate' | 'dramatic_pause' | 'punchy';
  marketing_role?: ContentRole;
}

export interface TranscriptSegment {
  id: number;
  start: number; // in seconds
  end: number;   // in seconds
  text: string;
}

export interface ContentAnalysisItem {
  id: number;
  start: number;
  end: number;
  content_role: ContentRole;
  importance: number; // 1 - 10
  emotion: 'warning' | 'curious' | 'urgent' | 'authoritative' | 'excitement' | 'empathy' | 'neutral';
  key_phrase: string;
  reasoning: string;
  scores?: SceneIntelligenceScore;
}

export interface BRollItem {
  query: string;
  title?: string;
  sourceUrl?: string;
  previewUrl?: string;
  mediaType?: 'video' | 'image';
  visual_intent?: VisualIntent;
  overlay_style?: 'full' | 'pip' | 'split';
  overlay_style_source?: 'explicit' | 'director_default';
  opacity?: number;
  startOffset?: number;
  duration?: number;
  badgeTag?: string;
  entryTransition?: 'fade' | 'zoom_in' | 'slide_left';
  isUserAsset?: boolean;
}

export interface CameraDynamics {
  zoomSpeed: 'instant' | 'linear' | 'ease_in_out';
  intensity: 'subtle' | 'moderate' | 'high' | 'punch';
  focalPoint: 'center' | 'speaker_eyes' | 'lower_third';
}

export interface VisualCorrectionProfile {
  scene_type: 'talking_head' | 'screen_demo' | 'broll_overlay' | 'natural_balanced';
  brightness: number; // e.g., 100 to 106 (%)
  contrast: number;   // e.g., 100 to 110 (%)
  saturate: number;   // e.g., 100 to 106 (%)
  css_filter: string; // e.g. "brightness(1.05) contrast(1.05) saturate(1.03)"
  status: 'FACE_CLARITY_ENHANCED' | 'SCREEN_TEXT_CRISP' | 'CINEMATIC_OVERLAY_ENHANCED' | 'NATURAL_OPTIMIZED';
  text_legibility_boost: boolean;
  note: string;
}

export interface TalkingHeadFraming {
  is_talking_head: boolean;
  confidence: number; // 0.0 to 1.0
  face_center?: { x: number; y: number }; // e.g. { x: 50, y: 34 }
  eyeline_y_percent: number; // Upper 1/3 rule (ideal: 33%)
  headroom_percent?: number; // Headroom buffer (ideal: 12-15%)
  smart_reframe_scale: number; // Scaled to prevent face cutoffs (1.05x - 1.22x)
  crop_shift_offset?: { x: number; y: number }; // Calibrated offset to keep eyes centered
  head_safe_zone?: { top: number; bottom: number; left: number; right: number };
  overlay_safe_placement?: 'upper' | 'lower_safe' | 'suppress';
  framing_mode: 'close_up_impact' | 'medium_talking_head' | 'wide_talking_head' | 'broll_overlay' | 'safe_fallback';
  protection_status: 'EYELINE_LOCKED' | 'FACE_SAFEGUARDED' | 'SAFE_FALLBACK';
  note: string;
}

export type SpatialRegionId =
  | 'upper'
  | 'upper_left'
  | 'upper_right'
  | 'side_left'
  | 'side_right'
  | 'lower_safe'
  | 'center'
  | 'suppressed';

export interface NormalizedRect {
  x: number; // 0..100 percentage from left
  y: number; // 0..100 percentage from top
  width: number; // 0..100 percentage
  height: number; // 0..100 percentage
}

export interface NegativeSpaceRegion {
  region: SpatialRegionId;
  bounds: NormalizedRect;
  areaRatio: number; // 0..1 percentage of total canvas area
  score: number; // 0..1 quality score for text/overlay readability
  suitableFor: Array<'headline' | 'card' | 'badge' | 'caption'>;
  description: string;
}

export interface SubjectSpatialAnalysis {
  is_talking_head: boolean;
  confidence: number; // 0..1
  subjectBounds: NormalizedRect;
  headProtectedRegion: NormalizedRect;
  upperBodyRegion?: NormalizedRect;
  reservedCaptionRegion?: NormalizedRect;
  subjectProtectionMethod?: 'none' | 'heuristic_subject_estimate';
  isFaceDetection?: false;
  safeClearancePadding: number; // % padding around head/subject (e.g. 5%)
  occupancyRatio: number; // 0..1 proportion of frame filled by subject
  isCloseUpOrDominant: boolean; // true if talent dominates frame (close-up or minimal negative space)
  availableNegativeSpaces: NegativeSpaceRegion[];
  recommendedPlacement: SpatialRegionId;
  alternativePlacements: SpatialRegionId[];
  overlayCapacity: 'FULL' | 'COMPACT_ONLY' | 'SIDE_ONLY' | 'MINIMAL_OR_SUPPRESS';
  crowdingPenalty: number; // 0..1
  note: string;
}

export type SpeechTimingSource = 'actual_word' | 'actual_speech' | 'estimated';

export type AiIntentFallbackReason =
  | 'AI_RESPONSE_MISSING'
  | 'INVALID_INTENT'
  | 'MAPPING_FAILURE'
  | 'LEGACY_PROJECT'
  | 'CONTINUATION_GAP_SCENE'
  | 'OTHER';

export interface CaptionTimingValidationResult {
  passed: boolean;
  timingSource: SpeechTimingSource;
  durationViolations: Array<{ chunkIndex: number; durationSec: number; wordCount: number; text: string }>;
  wordCountViolations: Array<{ chunkIndex: number; wordCount: number; text: string }>;
  lineCountViolations: Array<{ chunkIndex: number; lineCount: number; text: string }>;
  intervalViolations: Array<{ chunkIndex: number; reason: string; startOffset: number; endOffset: number }>;
  longActualSpeechWarnings: Array<{ chunkIndex: number; durationSec: number; wordCount: number; text: string }>;
  singleWordCappedCount: number;
  recommendations: string[];
}

export interface SpatialCollisionCheckResult {
  passed: boolean;
  platformSafeZonePassed: boolean;
  subjectSafeZonePassed: boolean;
  captionClearancePassed: boolean;
  layerOverlapFree: boolean;
  estimatedBoundsUsed: boolean;
  reasons: string[];
  headlineBounds?: NormalizedRect;
  treatmentBounds?: NormalizedRect;
  internalLayerBounds?: NormalizedRect;
  reservedCaptionRegion?: NormalizedRect;
}

export interface EditingRhythm {
  rhythm_preset:
    | 'SPECIAL_HOOK_0_3S'
    | 'TENSE_PAIN_BUILD'
    | 'STEADY_EXPLANATION'
    | 'PROUD_PROOF'
    | 'CONVERSION_CTA'
    | 'FAST_TIKTOK_HYPER'
    | 'META_ADS_ROAS'
    | 'AFFILIATE_SHOWCASE'
    | 'EDUCATIONAL_AUTHORITY'
    | 'STORYTELLING_CINEMATIC'
    | 'CLEAN_CREATOR_STEADY';
  cut_cadence_ms: number;
  crop_offset: { x: number; y: number };
  pattern_interrupt_type: 'PUNCH_ZOOM_SLAM' | 'CROP_SHIFT' | 'TOP_HEADLINE_FLASH' | 'PROOF_OVERLAY_CARD' | 'CTA_PULSE' | 'NONE';
  hook_stage_dynamic?: {
    stage1DurationSec: number;
    stage1Scale: number;
    stage1CropOffset: { x: number; y: number };
    stage2Scale: number;
    stage2CropOffset: { x: number; y: number };
  };
  description: string;
}

export type EditingIntensity = 'LOW' | 'MEDIUM' | 'HIGH';

// Step 9.5B Central Meta Ads Editing Rhythm Plan contracts
export type PaceLevel = 'FAST' | 'MEDIUM_FAST' | 'MEDIUM' | 'CONTROLLED' | 'STABLE';
export type MotionBudget = 'HIGH' | 'MEDIUM' | 'LOW' | 'MINIMAL';
export type SpeechDensityLevel = 'SPARSE' | 'NORMAL' | 'DENSE';
export type ReadabilityPriority = 'LOW' | 'NORMAL' | 'HIGH' | 'CRITICAL';
export type RefreshStrategy =
  | 'NONE'
  | 'CROP_SHIFT'
  | 'SUBTLE_REFRAME'
  | 'PUNCH_REFRESH'
  | 'BROLL_REFRESH'
  | 'EVIDENCE_HOLD';

export interface EditingRhythmPlan {
  paceLevel: PaceLevel;
  targetVisualIntervalMs: number;
  minimumReadableDurationMs: number;
  motionBudget: MotionBudget;
  noveltyIntervalMs: number;
  preferredTransition: TransitionType;
  transitionDurationMs: number;
  allowMidSceneRefresh: boolean;
  refreshStrategy: RefreshStrategy;
  midSceneRefreshPointsSec?: number[];
  preserveSpeechBoundary: boolean;
  preserveCompositionFocus: boolean;
  speechDensityLevel: SpeechDensityLevel;
  readabilityPriority: ReadabilityPriority;
  requiresVisualHold?: boolean;
  reason: string;
}

// Step 9.5B.3 Minimum Readable Visual Hold contracts
export interface EvidenceHoldWindow {
  holdRequired: boolean;
  holdStartSec: number;
  holdUntilSec: number;
  minimumReadableDurationMs: number;
  sourceSceneEndSec: number;
  canExtendWithinTimeline: boolean;
  reason: string;
}

export interface EvidenceResolution {
  scene: SceneEditPlan | null;
  isCarriedOver: boolean;
  holdWindow: EvidenceHoldWindow | null;
}

// Step 9.5B.2 Shared Runtime Rhythm Directive contract
export interface RuntimeRhythmDirective {
  effectiveMotionScale: number;
  effectiveCropXOffset: number;
  effectiveCropYOffset: number;
  motionMultiplier: number;
  refreshActive: boolean;
  refreshStage: number;
  refreshStrategy: RefreshStrategy;
  effectiveTransition: TransitionType;
  effectiveTransitionDurationMs: number;
  evidenceHoldActive: boolean;
  suppressAggressiveMotion: boolean;
  preserveCompositionFocus: boolean;
  reason: string;
}

export type AdRole =
  | 'hook'
  | 'problem'
  | 'agitate'
  | 'insight'
  | 'solution'
  | 'demo'
  | 'proof'
  | 'benefit'
  | 'offer'
  | 'cta';

export type BrollType =
  | 'literal'
  | 'problem'
  | 'product'
  | 'demo'
  | 'proof'
  | 'outcome'
  | 'ui'
  | 'data'
  | 'comparison'
  | 'metaphor'
  | 'context'
  | 'reaction'
  | 'pattern_interrupt';

export type BrollFormat =
  | 'none'
  | 'footage'
  | 'image'
  | 'screen_recording'
  | 'motion_graphic'
  | 'typography'
  | 'data_card'
  | 'ui_overlay';

export type VisualDecision =
  | 'KEEP_AROLL'
  | 'PUNCH_IN'
  | 'BROLL'
  | 'PRODUCT_DEMO'
  | 'SCREENSHOT'
  | 'GRAPH'
  | 'TEXT_EMPHASIS'
  | 'SPLIT_SCREEN';

export type VisualPurpose =
  | 'CONTEXT'
  | 'PROOF'
  | 'DEMO'
  | 'EXPLANATION'
  | 'EMOTION'
  | 'OFFER'
  | 'CTA';

export type PreferredVisual =
  | 'BROLL'
  | 'SCREENSHOT'
  | 'METRIC'
  | 'UI_DEMO'
  | 'TEXT_EMPHASIS'
  | 'PERSON'
  | 'PRODUCT'
  | 'DIAGRAM'
  | 'NONE';

export type VisualEvidenceMotionIntent =
  | 'HOLD'
  | 'HOLD_AND_HIGHLIGHT'
  | 'SLOW_PUSH'
  | 'TRACK'
  | 'STATIC'
  | 'CUT_FAST'
  | 'NONE';

export interface VisualEvidenceDirective {
  visualPurpose: VisualPurpose;
  preferredVisual: PreferredVisual;
  requiredEvidence: string | null;
  genericBrollAllowed: boolean;
  emphasisTarget: string | null;
  motionIntent: VisualEvidenceMotionIntent;
  confidence: number; // 0..1
  reason: string;
}

export const CREATIVE_VISUAL_REPRESENTATIONS = ["EDITORIAL_TYPOGRAPHY","CONCEPTUAL_ILLUSTRATION","PROCESS_ANIMATION","RELATIONSHIP_DIAGRAM","DATA_VISUALIZATION","PROGRAMMATIC_BROLL","AUTHENTIC_BROLL","EVIDENCE","CLEAN_TALKING_HEAD"] as const;
export type CreativeVisualRepresentation = typeof CREATIVE_VISUAL_REPRESENTATIONS[number];

export type AiVisualNeed = 'NONE' | 'TEXT_EMPHASIS' | 'STRUCTURED_VISUAL' | 'AUTHENTIC_EVIDENCE' | 'CTA_FOCUS';
export type AiEvidenceNeed = 'NONE' | 'AUTHENTIC_SCREENSHOT' | 'AUTHENTIC_METRIC' | 'PRODUCT_DEMO' | 'USER_ASSET' | 'TRANSCRIPT_ONLY';
export type AiTreatmentFamilySuggestion =
  | 'TALKING_HEAD'
  | 'KINETIC_TYPOGRAPHY'
  | 'METRIC'
  | 'DIAGRAM'
  | 'SCREENSHOT'
  | 'PRODUCT'
  | 'CTA'
  | 'NONE';
export type AiMotionIntent = 'STATIC' | 'SUBTLE_PUSH' | 'PUNCH' | 'PAN' | 'REVEAL' | 'HOLD';
export type AiPacingIntent = 'CALM' | 'BALANCED' | 'FAST' | 'HOLD_FOR_READABILITY';
export type AiTalkingHeadPriority = 'LOW' | 'MEDIUM' | 'HIGH';
export type TypographyIntentMode =
  | 'CAPTION_ONLY'
  | 'KEYWORD_EMPHASIS'
  | 'SHORT_HEADLINE'
  | 'CLAIM'
  | 'METRIC'
  | 'CTA'
  | 'NONE';
export type AiCoexistenceGuidance =
  | 'AVOID_COMPETING_TEXT'
  | 'PRESERVE_TALKING_HEAD'
  | 'EVIDENCE_SHOULD_DOMINATE'
  | 'KEEP_VISUALLY_CLEAN'
  | 'CAPTION_ONLY_SUPPORT';
export type AiDecisionSurvivalStatus = 'PRESERVED' | 'MODIFIED_BY_GUARDRAIL' | 'REJECTED' | 'FALLBACK';

export interface AiCreativeIntent {
  focalMessage?: string;
  typographyIntent?: {
    mode: TypographyIntentMode;
    emphasisText?: string;
    semanticPurpose?: string;
    importance?: number;
    confidence?: number;
    rationale?: string;
  };
  visualNeed?: AiVisualNeed;
  visualRepresentation?: CreativeVisualRepresentation;
  visualPurpose?: VisualPurpose;
  restraintRecommended?: boolean;
  evidenceNeed?: AiEvidenceNeed;
  treatmentFamilySuggestion?: AiTreatmentFamilySuggestion;
  motionIntent?: AiMotionIntent;
  sfxIntent?: SFXIntent | 'none';
  editingIntensityIntent?: EditingIntensity;
  pacingIntent?: AiPacingIntent;
  talkingHeadPriority?: AiTalkingHeadPriority;
  coexistenceGuidance?: AiCoexistenceGuidance[];
  confidence?: number;
  rationale?: string;
}

export interface AiDecisionSurvivalTrace {
  visualTreatment?: {
    status: AiDecisionSurvivalStatus;
    proposed?: string;
    final?: string;
    reason: string;
  };
  motion?: {
    status: AiDecisionSurvivalStatus;
    proposed?: string;
    final?: string;
    reason: string;
  };
  sfx?: {
    status: AiDecisionSurvivalStatus;
    proposed?: string;
    final?: string;
    reason: string;
  };
}

export type VisualLayerSource = 'visual_treatment' | 'internal_broll_format';

export type VisualAdaptationStrategy =
  | 'PREFERRED'
  | 'ALTERNATIVE_PLACEMENT'
  | 'COMPACT_VARIANT'
  | 'TEMPORAL_SEPARATION'
  | 'SEMANTIC_COMPRESSION'
  | 'ALTERNATIVE_REPRESENTATION'
  | 'SPLIT_REFRAME'
  | 'PROGRAMMATIC_CUTAWAY'
  | 'SUPPRESSED';

export interface ProgrammaticVisualLayout {
  mode: 'overlay' | 'pip' | 'split' | 'cutaway';
  presenterBounds: NormalizedRect | null;
  visualBounds: NormalizedRect;
  captionBounds?: NormalizedRect;
  metrics: import('./visualTreatments/layoutMetrics').TreatmentLayoutMetrics;
}

export interface VisualAlternativeEvaluation {
  strategy: VisualAdaptationStrategy;
  placement?: SpatialRegionId;
  variant?: VisualVariant;
  startAfterSec?: number;
  accepted: boolean;
  reason: string;
}

export interface VisualLayerCandidate {
  id: string;
  source: VisualLayerSource;
  templateOrType: TreatmentTemplateType | 'typography' | 'motion_graphic' | 'data_card';
  content: string;
  semanticPurpose: string;
  priority: number;
  startTimeSec: number;
  endTimeSec: number;
  preferredPlacement?: SpatialRegionId;
  category: 'compact_card' | 'large_card';
  maxAnimationScale: number;
  supportsCompact: boolean;
}

export interface InternalVisualDiagnostic {
  sceneId: number;
  candidateId: string;
  format: string;
  content: {
    source: 'EDITORIAL_HEADLINE' | 'EDITORIAL_EMPHASIS' | 'VERBATIM_CAPTION' | 'STRUCTURED_TRANSCRIPT_DATA' | 'USER_ASSET' | 'NONE';
    status: 'RESOLVED' | 'EMPTY';
    sourceRef?: string;
    resolvedContentRef?: 'content';
    failure?: 'NO_EDITORIAL_CONTENT' | 'VERBATIM_PHRASE_TOO_LONG' | 'DATA_CARD_NO_NUMERIC_SOURCE' | 'NO_ELIGIBLE_SOURCE_TEXT';
    sourceCharacters?: number;
  };
  suppression?: { stage: 'CONTENT' | 'GUARDRAIL' | 'ARBITRATION' | 'SPATIAL'; code: string };
  guardrails: { code: string; outcome: 'BLOCKED' | 'PASSED' | 'WOULD_APPLY' | 'NOT_EVALUATED' }[];
  measurements: { sceneSeconds: number; hookDelaySeconds: number; minReadableSeconds: number; remainingSeconds: number; emotionalIntensity?: number; layerLimit?: number; approvedLayers: number };
  arbitration?: { winnerId: string; loserId: string; outcome: 'EXCLUSIVE_LAYOUT' | 'SEMANTIC_DUPLICATION' | 'LAYER_LIMIT';
    competitors: { id: string; type: string; priority: number }[] };
}

export interface UnifiedVisualLayerDecision {
  diagnostics?: InternalVisualDiagnostic;
  id: string;
  source: VisualLayerSource;
  templateOrType: TreatmentTemplateType | 'typography' | 'motion_graphic' | 'data_card';
  content: string;
  semanticPurpose: string;
  priority: number;
  startTimeSec: number;
  endTimeSec: number;
  startAfterSec: number;
  durationSec: number;
  placement?: VisualTreatmentPlan['placement'];
  spatialPlacement: SpatialRegionId;
  spatialAnchor?: NormalizedRect;
  spatialBounds?: NormalizedRect;
  variant?: VisualVariant;
  maxAnimationScale?: number;
  estimatedBoundsUsed?: boolean;
  strategy?: VisualAdaptationStrategy;
  render: boolean;
  suppressionReason?: string;
  reason: string;
  alternativesEvaluated?: VisualAlternativeEvaluation[];
}

export interface ExternalSplitLayout {
  presenterBounds: NormalizedRect;
  mediaBounds: NormalizedRect;
}

export interface ExternalVisualLayerDecision {
  spatialAdaptation?: {
    strategy: 'ALTERNATE_POSITION' | 'COMPACT' | 'TEMPORAL_SEPARATION' | 'UNRESOLVED';
    reason: string;
    conflicts: string[];
  };
  layoutSource?: 'explicit' | 'composition' | 'director_default' | 'safe_default' | 'legacy';
  splitLayout?: ExternalSplitLayout;
  source: 'broll' | 'evidence';
  render: boolean;
  suppressionReason?: string;
  assetRefs: string[];
  startTimeSec: number;
  endTimeSec: number;
  spatialAnchor: NormalizedRect;
  placement: 'full' | 'pip' | 'split' | 'evidence';
  priority: number;
}

export interface FinalSceneRenderContract {
  contractVersion: 'final-scene-render-contract/v1';
  visualCapabilityVersion?: number;
  visualInputFingerprint?: string;
  treatmentInputFingerprint?: string;
  externalInputFingerprints?: { broll: string; visualEvidence: string };
  visualContextFingerprint?: string;
  source: 'approved_scene_plan' | 'legacy_fallback';
  sceneId: number;
  sceneIndex?: number;
  timing: {
    start: number;
    end: number;
    speechStart?: number;
    speechEnd?: number;
    speechDuration?: number;
    timingSource?: SpeechTimingSource;
  };
  spatialAnalysis?: SubjectSpatialAnalysis;
  visualDecision?: VisualDecision;
  visualLayers?: UnifiedVisualLayerDecision[];
  visualTreatment?: {
    plan?: VisualTreatmentPlan | null;
    selectedCandidateId?: string;
    fallback?: 'CLEAN_TALKING_HEAD' | 'NO_CANDIDATE';
    contentProvenance?: 'programmatic' | 'authentic_asset';
    candidates?: VisualLayerCandidate[];
    layout?: ProgrammaticVisualLayout;
    render: boolean;
    startAfterSec: number;
    placement?: VisualTreatmentPlan['placement'];
    spatialPlacement?: SpatialRegionId;
    spatialAnchor?: NormalizedRect;
    variant?: VisualVariant;
    maxAnimationScale?: number;
    estimatedBoundsUsed?: boolean;
    strategy?: VisualAdaptationStrategy;
    suppressionReason?: string;
    reason: string;
    alternativesEvaluated?: VisualAlternativeEvaluation[];
  };
  motion: {
    preset: MotionPreset;
    scale: number;
    cameraProfile?: TalkingHeadMotionProfile;
    transition?: TransitionType;
  };
  internalVisualLayer?: {
    layerId?: string;
    brollFormat?: BrollFormat;
    content?: string;
    render: boolean;
    startAfterSec?: number;
    durationSec?: number;
    spatialPlacement?: SpatialRegionId;
    spatialAnchor?: NormalizedRect;
    variant?: VisualVariant;
    maxAnimationScale?: number;
    estimatedBoundsUsed?: boolean;
    strategy?: VisualAdaptationStrategy;
    suppressionReason?: string;
    reason: string;
    alternativesEvaluated?: VisualAlternativeEvaluation[];
  };
  evidence?: {
    visualEvidence?: VisualEvidenceCard | null;
    visualIntent?: VisualIntent;
    broll?: BRollItem | null;
    externalLayers?: ExternalVisualLayerDecision[];
  };
  headline?: {
    render: boolean;
    startTimeSec?: number;
    endTimeSec?: number;
    text?: string;
    mode?: TypographyIntentMode;
    semanticPurpose?: string;
    suppressionReason?: string;
    duplicationSimilarity?: number;
    duplicationGuard?: 'PASSED' | 'DOWNGRADED_TO_CAPTION_ONLY' | 'SUPPRESSED';
    style?: HookTextStyle;
    layout?: HookTextLayout;
    spatialPlacement?: SpatialRegionId;
    spatialAnchor?: NormalizedRect;
    maxAnimationScale?: number;
    estimatedBoundsUsed?: boolean;
    strategy?: VisualAdaptationStrategy;
    alternativesEvaluated?: VisualAlternativeEvaluation[];
  };
  captions?: {
    render?: boolean;
    text?: string;
    caption: string;
    captionStyle: CaptionPreset;
    captionGrammar: CaptionGrammarType;
    captionMode: CaptionMode;
    treatment?: 'NORMAL' | 'COMPACT' | 'SUBDUED' | 'EMPHASIZED' | 'MINIMAL';
    displayMode?: CaptionDisplayMode;
    highlightWords: string[];
    wordTimings?: WordTiming[];
    wordTimingTimebase?: 'scene_relative' | 'speech_relative';
    wordTimingOrigin?: number;
    timingSource?: SpeechTimingSource;
    adaptivePosition?: 'LOWER' | 'CENTER-LOW' | 'UPPER-LOW';
    reservedRegion?: NormalizedRect;
    timingValidation?: CaptionTimingValidationResult;
  };
  spatialValidation?: SpatialCollisionCheckResult;
  aiIntentStatus?: {
    present: boolean;
    fallbackReason?: AiIntentFallbackReason;
    detail?: string;
  };
  sfx?: {
    approved: boolean;
    name: SoundEffectType;
    intent?: string;
    purpose?: SFXPurpose;
    startOffsetSec: number;
    absoluteTimeSec: number;
    intensity?: number;
    reason?: string;
    layers?: Array<{ purpose: SFXPurpose; name: SoundEffectType; offsetMs: number; intensity: number }>;
    layered?: boolean;
    layeredPattern?: string;
  };
  restraint?: {
    recommended: boolean;
    talkingHeadPriority?: AiTalkingHeadPriority;
    reason?: string;
  };
  aiDecisionSurvival?: AiDecisionSurvivalTrace;
  renderSafety?: {
    status: 'UNMODIFIED' | 'MODIFIED_FOR_RENDER_SAFETY' | 'REJECTED_FOR_RENDER_SAFETY';
    reasons: string[];
  };
}

export interface SceneEditPlan {
  id: number;
  start: number;
  end: number;
  role: ContentRole;
  aiCreativeIntent?: AiCreativeIntent;
  aiDecisionSurvival?: AiDecisionSurvivalTrace;
  typographyIntent?: AiCreativeIntent['typographyIntent'];
  typographyMode?: TypographyIntentMode;
  typographyEmphasisText?: string;
  typographySemanticPurpose?: string;
  typographySuppressionReason?: string;
  typographyDuplicationSimilarity?: number;
  typographyDuplicationGuard?: 'PASSED' | 'DOWNGRADED_TO_CAPTION_ONLY' | 'SUPPRESSED';
  typographyDensityReason?: string;
  adRole?: AdRole;
  brollNeedScore?: number;
  brollNeedReasons?: string[];
  visualDecision?: VisualDecision;
  brollType?: BrollType;
  brollFormat?: BrollFormat;
  sfxIntent?: string;
  hookText?: string;
  hook_style?: HookTextStyle;
  hook_layout?: HookTextLayout;
  textEmphasisWords?: string[];
  motion: MotionPreset;
  motion_scale: number; // e.g. 1.0, 1.08, 1.18, 1.25
  caption: string;
  caption_style: CaptionPreset;
  caption_grammar: CaptionGrammarType;
  caption_mode: CaptionMode;
  caption_display_mode?: CaptionDisplayMode;
  highlight_words: string[];
  word_timings?: WordTiming[];
  broll: BRollItem | null;
  visual_evidence?: VisualEvidenceCard | null;
  visual_intent: VisualIntent;
  transition: TransitionType;
  sound_effect: SoundEffectType;
  sfxPurpose?: SFXPurpose;
  sfxName?: SoundEffectType;
  sfxIntensity?: number;
  sfxReason?: string;
  sfxLayered?: boolean;
  sfxLayers?: Array<{ purpose: SFXPurpose; name: SoundEffectType; offsetMs: number; intensity: number }>;
  sfxLayerSkipReason?: string;
  sfxLayeredEligible?: boolean;
  sfxLayeredPattern?: string;
  director_note?: string;
  scores: SceneIntelligenceScore;
  camera_dynamics: CameraDynamics;
  editing_rhythm?: EditingRhythm;
  talking_head_framing?: TalkingHeadFraming;
  spatial_analysis?: SubjectSpatialAnalysis;
  visual_correction?: VisualCorrectionProfile;
  headline?: string;
  key_phrase?: string;
  is_manually_edited?: boolean;
  // Batch 4 Creative Editing & Quality fields
  creativeRhythmProfile?: CreativeRhythmProfile | string;
  selectedSfxIntent?: SFXIntent | string;
  selectedSfxName?: SoundEffectType;
  sfxCooldownApplied?: boolean;
  sfxPeakDb?: number;
  sfxVoiceBalanceStatus?: 'balanced' | 'voice_dominant' | 'unbalanced';
  brollTypeUsed?: BrollTypeUsed;
  brollSource?: BrollSource;
  brollRelevanceReason?: string;
  brollSkippedReason?: string;
  brollRandomAssetBlocked?: boolean;
  editingRationale?: string;
  // Step 9.1 Editing Quality & Natural Pacing fields
  editing_intensity?: EditingIntensity;
  visual_complexity_score?: number;
  motion_cooldown_applied?: boolean;
  effects_budget?: { maxEffects: number; activeEffects: string[]; simplified: boolean };
  // Step 9.2 Caption & Typography Intelligence fields
  caption_adaptive_position?: 'LOWER' | 'CENTER-LOW' | 'UPPER-LOW';
  caption_font_size_pt?: number;
  caption_density_status?: 'clean_minimal' | 'selective_emphasis' | 'power_highlight';
  // Step 9.2.2 Caption Sync & Speech Boundary Tracking
  speech_start?: number;
  speech_end?: number;
  speech_duration?: number;
  speech_timing_source?: SpeechTimingSource;
  /** Original absolute scene start for actual word offsets. */
  word_timing_origin?: number;
  word_timings_source?: 'actual_word' | 'estimated';
  caption_timing_validation?: CaptionTimingValidationResult;
  spatial_validation?: SpatialCollisionCheckResult;
  aiIntentFallbackReason?: AiIntentFallbackReason;
  aiIntentFallbackDetail?: string;
  // Step 9.3 Asset Relevance & Ranking Intelligence fields
  asset_match?: AssetMatchResult;
  // Step 9.4B Scene Composition & Attention Hierarchy
  composition_profile?: any;
  // Step 9.5B Central Meta Ads Editing Rhythm Plan
  editing_rhythm_plan?: EditingRhythmPlan;
  // Visual Evidence Director
  visual_evidence_directive?: VisualEvidenceDirective;
  // Visual Evidence Resolver
  visual_evidence_resolution?: VisualEvidenceResolution;
  // Visual Treatment Router & Library
  visual_treatment?: VisualTreatmentPlan;
  visual_treatment_candidates?: VisualTreatmentPlan[];
  productRoutingDiagnostic?: import('./visualTreatments/types').ProductRoutingDiagnostic;
  finalRenderContract?: FinalSceneRenderContract;
}

export interface StylePresetProfile {
  id: ContentType;
  name: string;
  tagline: string;
  funnelStage: FunnelStage;
  pacingSummary: string;
  motionGrammar: string;
  brollDensity: 'selective' | 'high' | 'strategic';
  captionStyle: string;
  hookRule: string;
  badgeColor: string;
}

export interface CreativeRecommendation {
  id: string;
  sceneId?: number;
  category: 'hook' | 'readability' | 'proof' | 'cta' | 'fatigue' | 'safe_zone' | 'sfx' | 'broll' | 'rhythm';
  severity: 'high' | 'medium' | 'low' | 'passed';
  title: string;
  description: string;
  actionableFix: string;
}

export interface CreativeAuditResult {
  overallScore: number;
  grade: 'S' | 'A+' | 'A' | 'B' | 'C';
  passed?: boolean;
  breakdown?: {
    penalties: string[];
    bonuses: string[];
    baseScore: number;
  };
  categoryScores: {
    hookStrength: number;
    captionReadability: number;
    proofPresence: number;
    ctaClarity: number;
    fatigueRiskControl: number;
    safeZoneCompliance: number;
    sfxQuality?: number;
    brollRelevance?: number;
    rhythmQuality?: number;
    captionPolish?: number;
  };
  sfxQualityScore?: number;
  brollRelevanceScore?: number;
  rhythmQualityScore?: number;
  captionPolishScore?: number;
  creativeEditingScore?: number;
  recommendations: CreativeRecommendation[];
}

export interface PacingProfile {
  avg_scene_duration: number;
  pattern_interrupt_count: number;
  retention_risk_points: number[];
  pacing_grade: 'S' | 'A+' | 'A' | 'B';
  overall_rhythm_description: string;
  hook_retention_index: number;
}

export interface AlcoEditingProject {
  video_type: ContentType;
  funnel_stage: FunnelStage;
  title: string;
  target_goal?: string;
  cta_text?: string;
  total_duration: number;
  raw_video_url?: string;
  transcript: TranscriptSegment[];
  analysis: ContentAnalysisItem[];
  scenes: SceneEditPlan[];
  finalRenderContracts?: FinalSceneRenderContract[];
  user_proof_assets?: UserProofAsset[];
  pacing_profile?: PacingProfile;
  creative_audit?: CreativeAuditResult;
  talking_head_summary?: {
    dominant: boolean;
    confidence: number;
    ratio_percent: number;
    primary_framing_mode: string;
    eyeline_lock_active: boolean;
  };
  visual_quality_summary?: {
    overall_grade: 'OPTIMAL' | 'ENHANCED_FACE_CLARITY' | 'SCREEN_TEXT_OPTIMIZED';
    face_clarity_boost_applied: boolean;
    screen_text_crisp_applied: boolean;
    lighting_note: string;
  };
  stats?: {
    hook_strength: number; // 1-100
    pacing_score: number;  // 1-100
    visual_variety: number; // 1-100
    retention_estimate: string;
  };
  output_audit?: OutputQualityAuditResult;
  creative_quality_report?: CreativeQualityReport;
  render_certification?: RenderCertificationReport;
}

// ============================================================================
// STEP 9.6 CREATIVE QUALITY GATE & FINAL EDITING VALIDATION CONTRACTS
// ============================================================================

export type CreativeQualitySeverity = 'INFO' | 'WARNING' | 'ERROR' | 'BLOCKING';

export type CreativeQualityCategory =
  | 'CAPTION'
  | 'ASSET'
  | 'COMPOSITION'
  | 'RHYTHM'
  | 'MOTION'
  | 'TRANSITION'
  | 'EVIDENCE'
  | 'AUDIO'
  | 'PARITY';

export interface CreativeQualityIssue {
  code: string;
  severity: CreativeQualitySeverity;
  category: CreativeQualityCategory;
  message: string;
  sceneId?: number | string;
  autoFixAvailable: boolean;
  autoFixApplied?: boolean;
  resolved?: boolean;
  resolution?: string;
}

export type CreativeQualityStatus = 'PASS' | 'PASS_WITH_WARNINGS' | 'FAIL';
export type CreativeQualityClassification = 'READY' | 'READY_WITH_WARNINGS' | 'NEEDS_REVIEW' | 'NOT_READY';

export interface SceneVisualComplexityAnalysis {
  sceneId: number | string;
  score: number;
  category: 'SAFE' | 'MODERATE' | 'HIGH' | 'OVERLOADED';
  attentionTargetCount: number;
  factors: string[];
}

export interface CreativeQualityReport {
  status: CreativeQualityStatus;
  score: number;
  classification: CreativeQualityClassification;
  issues: CreativeQualityIssue[];
  blockingIssueCount: number;
  warningCount: number;
  autoFixCount: number;
  resolvedIssueCount?: number;
  resolvedWarningCount?: number;
  sceneComplexity?: SceneVisualComplexityAnalysis[];
}

// ============================================================================
// STEP 9.7 PRODUCTION RENDER CERTIFICATION & RENDERER PARITY CONTRACTS
// ============================================================================

export type RenderCertificationSeverity = 'INFO' | 'WARNING' | 'ERROR' | 'BLOCKING';

export type RenderCertificationRenderer = 'PREVIEW' | 'CANVAS' | 'WEBM' | 'MP4' | 'ALL';

export type RenderCertificationCategory =
  | 'CAPTION'
  | 'COMPOSITION'
  | 'MOTION'
  | 'EVIDENCE'
  | 'TRANSITION'
  | 'TIMELINE'
  | 'ASSET'
  | 'AUDIO'
  | 'PARITY'
  | 'OUTPUT';

export type RenderCertificationStatus = 'CERTIFIED' | 'CERTIFIED_WITH_WARNINGS' | 'NOT_CERTIFIED';

export type RenderCertificationClassification = 'CERTIFIED' | 'CERTIFIED_WITH_WARNINGS' | 'NOT_CERTIFIED';

export type Mp4RuntimeVerification = 'VERIFIED' | 'UNAVAILABLE' | 'PLACEHOLDER' | 'NOT_VERIFIED';

export interface RenderCertificationIssue {
  code: string;
  severity: RenderCertificationSeverity;
  renderer?: RenderCertificationRenderer;
  category: RenderCertificationCategory;
  sceneId?: string | number;
  message: string;
}

export interface RendererCapabilityMatrix {
  hookFocalLock: { preview: boolean; canvas: boolean; mp4: boolean };
  motionBudget: { preview: boolean; canvas: boolean; mp4: boolean };
  midSceneRefresh: { preview: boolean; canvas: boolean; mp4: boolean };
  evidenceHold: { preview: boolean; canvas: boolean; mp4: boolean };
  proofStability: { preview: boolean; canvas: boolean; mp4: boolean };
  ctaStability: { preview: boolean; canvas: boolean; mp4: boolean };
  captionTreatment: { preview: boolean; canvas: boolean; mp4: boolean };
  transition: { preview: boolean; canvas: boolean; mp4: boolean };
  brollSuppression: { preview: boolean; canvas: boolean; mp4: boolean };
}

export interface ExpectedRenderState {
  sceneId: number | string;
  primaryAttention: string;
  motionLevel: string;
  effectiveTransition: string;
  captionTreatment: string;
  evidenceVisible: boolean;
  evidenceSourceSceneId: number | string | null;
  brollAllowed: boolean;
  aggressiveMotionAllowed: boolean;
  refreshStage: { stage: number; refreshActive: boolean; timeSinceRefresh: number };
}

export type AuditCheckStatus = 'PASS' | 'FAIL' | 'NOT_APPLICABLE';
export type PreRenderReadinessStatus = 'READY' | 'READY_WITH_WARNINGS' | 'BLOCKED';
export type EncodingExecutionStatus = 'NOT_VERIFIED' | 'SUCCESS' | 'FAILED';
export type OutputValidationStatus = 'NOT_VERIFIED' | 'PASS' | 'FAIL';
export type FinalExportApprovalStatus = 'NOT_APPROVED' | 'APPROVED' | 'BLOCKED';

export type LayerValidationStatus = 'PASS' | 'FAIL' | 'NOT_APPLICABLE' | 'NOT_VERIFIED';

export interface SceneLayerExecutionRecord {
  sceneId: number | string;
  sceneIndex: number;
  layerType: 'headline' | 'internal_visual_layer' | 'visual_treatment' | 'external_broll';
  layerIdentity: string;
  expectedRenderStatus: 'REQUIRED' | 'SUPPRESSED' | 'NONE';
  preparationStatus?: 'PREPARED' | 'NOT_PREPARED' | 'SUPPRESSED' | 'NOT_APPLICABLE';
  executionStatus?: 'EXECUTED' | 'NOT_EXECUTED' | 'SKIPPED_SUPPRESSED' | 'NOT_VERIFIED';
  actualExecutionStatus: 'EXECUTED' | 'NOT_EXECUTED' | 'SKIPPED_SUPPRESSED' | 'NOT_VERIFIED';
  validationStatus: LayerValidationStatus;
  failureReason?: string;
}

export interface StructuredQaFailureItem {
  sceneId?: number | string;
  layer: string;
  expectedCondition: string;
  actualCondition: string;
  failureReason: string;
}

export interface RenderCertificationReport {
  status: RenderCertificationStatus;
  score: number;
  issues: RenderCertificationIssue[];
  previewPass: boolean;
  canvasPass: boolean;
  mp4Pass: boolean;
  mp4Verified: boolean;
  parityPass: boolean;
  fullParityVerified: boolean;
  blockingIssueCount: number;
  warningCount: number;
  generatedAt?: string;
  capabilityMatrix?: RendererCapabilityMatrix;
  rendererVerification?: {
    preview: 'VERIFIED';
    canvas: 'VERIFIED';
    mp4: Mp4RuntimeVerification;
  };
  mp4CertificationReason?: string;
  contractCertification?: {
    status: RenderCertificationStatus;
    score: number;
    previewPass: boolean;
    canvasPass: boolean;
    mp4Pass: boolean;
    blockingIssueCount: number;
    warningCount: number;
    issues?: RenderCertificationIssue[];
  };
  runtimeCertification?: {
    status: 'NOT_VERIFIED' | 'VERIFIED' | 'FAILED';
    encodingSucceeded: boolean | 'NOT_VERIFIED';
    outputValidationPassed: boolean | 'NOT_VERIFIED';
    actualVisualParityStatus: 'PASS' | 'FAIL' | 'NOT_VERIFIED';
    finalExportApproved: boolean;
    renderAttemptId?: string;
    verifiedAt?: string;
    reason?: string;
  };
}

export interface RenderFrameTelemetry {
  sampledFramesCount: number;
  scalesHistory: number[];
  videoCoverageRatios: number[];
  sceneChangesDetected: number;
  captionYPositions: number[];
  faceOcclusionViolations: number;
  sfxTriggeredCount: number;
  durationRendered: number;
  actualDurationSeconds?: number;
  fileSizeBytes?: number;
  frameDropRatio?: number;
  playbackHealthy?: boolean;
  targetFrameCount?: number;
  actualRenderedFrames?: number;
  duplicateFrameRisk?: number;
  averageFrameRenderMs?: number;
  maxFrameRenderMs?: number;
  droppedFrameCount?: number;
  effectiveFps?: number;
  encodedFrameCount?: number;
  effectiveEncodedFps?: number;
  maxEncodedFrameGapMs?: number;
  hasValidMetadataFps?: boolean;
  encodedWidth?: number;
  encodedHeight?: number;
}

export interface OutputQualityCheckItem {
  id: string;
  label: string;
  passed: boolean;
  score: number;
  details: string;
  impact: 'CRITICAL' | 'WARNING' | 'INFO';
}

export interface OutputQualityAuditResult {
  passed: boolean;
  status: 'CERTIFIED_READY' | 'VALIDATION_FAILED';
  qualityScore: number; // 0 - 100
  renderAttemptId?: string;
  metrics: {
    mainVideoCoveragePercent: number; // e.g. 98%
    motionDynamicsScore: number;     // e.g. 94%
    sceneVarietyScore: number;       // e.g. 92%
    captionSafeZoneScore: number;    // e.g. 100%
    editCadenceScore: number;        // e.g. 95%
    playbackHealthScore?: number;    // e.g. 98%
    encodedFps?: number;
    encodedFrames?: number;
    targetFrames?: number;
    maxFrameGapMs?: number;
    sourceDuration?: number;
    outputDuration?: number;
    sourceAudioStatus?: 'detected' | 'not detected';
    outputAudioStatus?: 'detected' | 'missing' | 'unknown';
    renderMode?: 'Full Duration' | 'Test 15s';
    usedSyntheticFallback?: boolean;
    outputAudioIsSilent?: boolean;
    audioPeakDb?: number;
    audioRmsDb?: number;
    visualVarianceScore?: number;
    isSyntheticLooking?: boolean;
    sampledFrameCount?: number;
  };
  checks: OutputQualityCheckItem[];
  failureReasons: string[];
  suggestedFixes: string[];
  isPosterLike: boolean;
  isTooStatic: boolean;
  isMainVideoTooSmall: boolean;
  isCaptionOccluding: boolean;
  isPlaybackCorrupt?: boolean;
}

export interface SampleVideoOption {
  id: string;
  title: string;
  duration: number;
  contentType: ContentType;
  description: string;
  videoUrl: string;
  thumbnail: string;
  rawTranscript: string;
  goal: string;
  cta: string;
  prebuiltSegments: TranscriptSegment[];
  defaultUserAssets?: UserProofAsset[];
}

export type ProcessingStepId =
  | 'init'
  | 'segmentation'
  | 'content_analysis'
  | 'edit_plan'
  | 'finalizing';

export interface ProcessingStepInfo {
  id: ProcessingStepId;
  title: string;
  subtitle: string;
  status: 'pending' | 'running' | 'completed' | 'error';
  progress: number; // 0 - 100
  durationMs?: number;
  details?: string;
  badge?: string;
}

export interface ProcessingLogEntry {
  id: string;
  timestamp: number;
  relativeTime: string;
  stepId: ProcessingStepId;
  message: string;
  type: 'info' | 'success' | 'warning' | 'error' | 'metric';
}

export interface ProcessingState {
  isProcessing: boolean;
  currentStepId: ProcessingStepId;
  overallProgress: number; // 0 - 100
  startTime: number | null;
  elapsedMs: number;
  estimatedRemainingMs: number;
  steps: ProcessingStepInfo[];
  logs: ProcessingLogEntry[];
  error: string | null;
  failedStepId?: ProcessingStepId;
}

export type RenderFailedStage =
  | 'client_prepare_source'
  | 'client_send_upload'
  | 'server_receive_upload'
  | 'server_probe_input'
  | 'server_ffmpeg_missing'
  | 'server_ffprobe_missing'
  | 'server_ffmpeg_encode'
  | 'server_probe_output'
  | 'server_audio_validate'
  | 'server_visual_validate'
  | 'server_response_parse'
  | 'client_preview_output'
  | 'final_download_validation'
  | 'final_export_readiness_audit';

export interface RenderParityDiagnostics {
  sourceMatched: boolean;
  motion: 'planned' | 'attempted' | 'applied' | 'visible' | 'failed';
  broll: 'planned' | 'attempted' | 'applied' | 'visible' | 'failed';
  sfx: 'planned' | 'attempted' | 'applied' | 'audible' | 'failed';
  captions: 'planned' | 'applied' | 'visible' | 'failed';
  talkingHead: 'planned' | 'applied' | 'safe' | 'failed';
  motionApplied?: boolean;
  motionFilterGraphUsed?: boolean;
  motionFallbackUsed?: boolean;
  motionFallbackReason?: string;
  ffmpegFullGraphError?: string;
  brollApplied?: boolean;
  brollOverlayApplied?: boolean;
  brollOverlayCount?: number;
  sourceSceneChangeDetected?: boolean;
  visualEvidenceApplied?: boolean;
  sfxApplied?: boolean;
  sfxPlannedCount?: number;
  sfxMixedCount?: number;
  sfxMixGraphApplied?: boolean;
  sfxAudioAnalysisStatus?: 'success' | 'failed';
  sfxPeakDb?: number;
  sfxActuallyAudible?: boolean;
  sfxFailureReason?: string;
  audioAnalysisStatus?: 'success' | 'failed';
  audioAnalysisError?: string;
  audioTimelineMode?: 'scene_trim_concat';
  audioSegmentsCount?: number;
  videoSegmentsCount?: number;
  audioVideoTimelineMatched?: boolean;
  audioTimelineDuration?: number;
  videoTimelineDuration?: number;
  audioDuration?: number;
  videoDuration?: number;
  audioVideoDurationDeltaMs?: number;
  sceneCoverageStart?: number;
  sceneCoverageEnd?: number;
  sceneCoverageGapCount?: number;
  lastSceneExtended?: boolean;
  // Scene Duration Reconciliation Diagnostics
  sourceDuration?: number;
  originalPlannedDuration?: number;
  reconciledPlannedDuration?: number;
  addedFallbackSceneCount?: number;
  gapFilledRanges?: Array<{ start: number; end: number; duration: number }>;
  finalTargetDuration?: number;
  reconciliationApplied?: boolean;
  captionStyleMatched?: boolean;
  brollReason?: string;
  sfxDetails?: string;
  sfxSelectedByIntent?: string;
  sfxReason?: string;
  sfxDensity?: string;
  sfxVoiceSafeMix?: boolean;
  motionDetails?: string;
  visualDecisionPerScene?: string;
  brollNeedScorePerScene?: string;
  brollDecisionReasons?: string;
  selectedBrollType?: string;
  selectedSfxIntent?: string;
  strongEmotionProtectedScenes?: string;
  userAssetCount?: number;
  brollMode?: 'user_asset_only' | 'disabled_no_asset' | 'demo_stock_only';
  sceneVisualDecision?: string;
  brollBlockedReason?: string;
  assetUsedPerScene?: string;
  brollFormatPerScene?: string;
  externalAssetUsed?: 'yes' | 'no';
  internalVisualLayerUsed?: 'typography' | 'motion_graphic' | 'data_card' | 'none';
  blockedGenericBroll?: 'yes' | 'no';
  blockedReason?: string;
  // SFX Decision Engine Diagnostics (Batch 3)
  plannedSfxCount?: number;
  renderedSfxCount?: number;
  audibleSfxCount?: number;
  audibleSfxStatus?: 'audible' | 'silent' | 'unknown';
  sfxDensityTarget?: number | string;
  sfxDensityActual?: number | string;
  sfxPurposePerScene?: string;
  selectedSfxPerScene?: string;
  skippedSfxReasons?: string[];
  sfxLayersApplied?: string;
  sfxLayerSkipReasons?: string[];
  layeredSfxEligibleScenes?: string[];
  layeredSfxAppliedCount?: number;
  sfxLayerIntensitySummary?: string;
  sfxAudibilityMethod?: string;
  sfxAudibilityConfidence?: number | string;
  // Hook Typography Diagnostics
  hookTypographyRendered?: boolean;
  hookText?: string;
  hookSafeZone?: 'top_safe' | 'mid_safe' | 'face_protected';
  hookBlockedByFace?: boolean;
  subjectSafetyMethod?: 'none' | 'heuristic_subject_estimate';
  subjectProtectedRegionUsed?: boolean;
  subjectProtectionIsFaceDetection?: boolean;
  subjectProtectionReason?: string;
  typographyModePerScene?: string;
  editorialTypographyRenderedCount?: number;
  typographyDensity?: string;
  consecutiveEmphasisMax?: number;
  typographySuppressionReasons?: string[];
  semanticDuplicationGuardSummary?: string;
  hookHeadlineVisible?: boolean;
  hookHeadlineText?: string;
  hookFontFamily?: string;
  hookFontResolved?: boolean;
  hookFontSize?: number;
  hookLayout?: string;
  editorGuideVisible?: boolean;
  previewFinalHookParity?: boolean;
  previewHookFontSize?: number;
  finalHookFontSize?: number;
  previewHookScaleRatio?: number;
  finalHookScaleRatio?: number;
  hookSizeDeltaPercent?: number;
  previewFinalHookSizeMatched?: boolean;
  premiumSpacingApplied?: boolean;
  browserConfigHasNoServerImports?: boolean;
  actualHookStyleUsed?: HookTextStyle | string;
  visualAuditMethod?: string;
  captionBoxAuditReason?: string;
  configImportAuditReason?: string;
  visualAuditConfidence?: number | string;
  // Visual Polish Audit Diagnostics
  hookLooksTooSmall?: boolean;
  captionLooksTooLong?: boolean;
  longCaptionChunks?: string[];
  captionDurationViolations?: number;
  captionWordCountViolations?: number;
  captionLineCountViolations?: number;
  captionIntervalViolations?: number;
  captionDiagnostics?: string[];
  longActualSpeechWarnings?: string[];
  captionTimingValidationPassed?: boolean;
  captionTimingSourceSummary?: string;
  captionBoxTooHeavy?: boolean;
  hookCaptionCollision?: boolean;
  platformSafeZonePassed?: boolean;
  subjectSafeZonePassed?: boolean;
  estimatedBoundsUsed?: boolean;
  spatialCollisionMethod?: string;
  finalVisualPolishScore?: number;
  recommendedDesignFix?: string;
  // B-roll Policy Diagnostics
  brollFormatSelected?: string;
  userAssetMatched?: boolean;
  fallbackInternalLayerUsed?: 'none' | 'typography' | 'motion_graphic' | 'data_card' | 'punch_in';
  // Render Parity Audit
  previewInternalLayerCount?: number;
  finalInternalLayerCount?: number;
  requiredTypographyCount?: number;
  renderedTypographyCount?: number;
  requiredMotionGraphicCount?: number;
  renderedMotionGraphicCount?: number;
  requiredDataCardCount?: number;
  renderedDataCardCount?: number;
  internalLayerParityPassed?: boolean;
  externalBrollParityPassed?: boolean;
  usedFallbackGraph?: boolean;
  typographyRenderedInFinal?: 'rendered' | 'missing' | 'not_required';
  motionGraphicRenderedInFinal?: 'rendered' | 'missing' | 'not_required';
  dataCardRenderedInFinal?: 'rendered' | 'missing' | 'not_required';
  // Data Card Sanitization Diagnostics (Batch 1)
  dataCardSanitizationMode?: 'render_safety_first' | 'context_guessing' | string;
  dataCardPreservedCount?: number;
  dataCardDowngradedCount?: number;
  dataCardDowngradeReasons?: string[];
  // Shared Media Mapping Diagnostics (Batch 2)
  sharedMappingVersion?: string;
  previewFinalSfxConfigMatched?: boolean;
  previewFinalLayerConfigMatched?: boolean;
  previewFinalParityStatus?: 'passed' | 'failed';
  parityFailureReasons?: string[];
  previewRendererMode?: string;
  finalRendererMode?: string;
  previewFinalSfxMatched?: boolean;
  previewFinalSfxMatchReason?: string;
  previewSfxNames?: string[];
  finalSfxNames?: string[];
  previewSfxTiming?: string[];
  finalSfxTiming?: string[];
  previewFinalInternalLayerMatched?: boolean;
  // Final MP4 Frame Sampling & Real Overlay Visual QA (Batch 3)
  finalFrameAuditPassed?: boolean;
  hookVisibleInSampledFrames?: boolean;
  captionVisibleInSampledFrames?: boolean;
  brollVisibleInSampledFrames?: boolean;
  // Task 5 Audit Diagnostics
  hookTextSanitized?: boolean;
  previewFinalHookMatched?: boolean;
  previewFinalHookLayoutMatched?: boolean;
  faceOverlayCollisionDetected?: boolean;
  talkingHeadParityMatched?: boolean;
  visualChangeDetected?: boolean;
  overlayRiskDetected?: boolean;
  finalVisualQAReason?: string;
  sampledFrameTimestamps?: number[];
  finalFrameAuditMethod?: string;
  sampledFrameCount?: number;
  averageFrameDifference?: number;
  minFrameDifference?: number;
  visualChangeDetectedByPixelDiff?: boolean;
  staticFrameRisk?: boolean;
  talkingHeadScaleStart?: number;
  talkingHeadScaleEnd?: number;
  talkingHeadEyelineTarget?: number;
  talkingHeadCropY?: number;
  talkingHeadMotionProfile?: string;
  previewFinalTalkingHeadMatched?: boolean;
  visualQAConfidenceReason?: string;
  // Batch 3 Fix — Accurate Pixel-Diff & Talking-Head Parity Diagnostics
  rawFrameBufferCount?: number;
  expectedRawFrameBufferCount?: number;
  frameSamplingFailed?: boolean;
  frameSamplingFailureReason?: string;
  previewTalkingHeadProfile?: string;
  finalTalkingHeadProfile?: string;
  talkingHeadParityDelta?: number | string;
  talkingHeadParityReason?: string;
  // Batch 4 Quality Editing Diagnostics
  selectedSfxName?: string;
  sfxCooldownApplied?: boolean | string;
  sfxVoiceBalanceStatus?: 'balanced' | 'voice_dominant' | 'unbalanced';
  brollTypeUsed?: string;
  brollSource?: string;
  brollRelevanceReason?: string;
  brollSkippedReason?: string;
  brollRandomAssetBlocked?: boolean;
  sfxQualityScore?: number;
  brollRelevanceScore?: number;
  rhythmQualityScore?: number;
  captionPolishScore?: number;
  creativeEditingScore?: number;
  sfxIntentMapVerified?: boolean;
  brollRelevanceAuditPassed?: boolean;
  captionSanitizationVerified?: boolean;
  creativeAuditScore?: number;
  editingRationaleSummary?: string;
  perSceneCreativeRhythm?: string;
  perSceneEditingRationale?: string;
  // Batch 5 SFX Parity, Voice Balance, and Quality Gate Diagnostics
  plannedSfxTimeline?: string[];
  renderedSfxTimeline?: string[];
  sfxTimelineMatched?: boolean;
  sfxDroppedByRenderer?: boolean;
  sfxDropReason?: string;
  sfxCooldownConfigUsed?: number;
  sfxVoiceSafetyConfigUsed?: number;
  sfxPeakTargetRange?: string;
  sfxPeakWithinTarget?: boolean;
  sfxClippingRisk?: boolean;
  voicePeakDb?: number;
  sfxBusPeakDb?: number;
  finalMixPeakDb?: number;
  candidateSfxCount?: number;
  approvedSfxCount?: number;
  intentionallySkippedSfxCount?: number;
  candidateSfxTimeline?: string[];
  approvedSfxTimeline?: string[];
  intentionallySkippedSfx?: string[];
  skippedByDensityQuota?: number;
  skippedByVoiceSafety?: number;
  skippedByCleanNarration?: number;
  skippedByContinuationScene?: number;
  skippedByCooldown?: number;
  sfxCandidateCount?: number;
  sfxApprovedCount?: number;
  sfxVoiceBalanceReason?: string;
  finalRenderContractTrace?: {
    totalSceneCount: number;
    scenesWithContract: number;
    scenesWithoutContract: number;
    normalContractPathCount: number;
    legacyFallbackPathCount: number;
    legacyFallbackSceneIds: Array<number | string>;
    aiIntentPresentCount?: number;
    aiIntentFallbackReasonSummary?: Record<string, number>;
    contractVersion?: string;
    legacyFallbackWarnings?: string[];
    sceneTrace: Array<{
      sceneIndex: number;
      sceneId: number | string;
      contractPresent: boolean;
      renderPath: 'CONTRACT' | 'LEGACY_FALLBACK';
      aiCreativeIntentPresent: boolean;
      aiIntentFallbackReason?: AiIntentFallbackReason;
      aiDecisionSurvival: {
        visual?: string;
        motion?: string;
        sfx?: string;
      };
      finalVisualDecision?: string;
      finalVisualTreatment?: string;
      treatmentRendered: boolean;
      spatialPlacement?: SpatialRegionId;
      spatialAnchor?: NormalizedRect;
      spatialSuppressedReason?: string;
      finalMotion?: string;
      restraintRecommended: boolean;
      talkingHeadPriority?: string;
      approvedSfx?: string;
      sfxTiming?: number;
      sfxVolume?: number;
      sfxReachedMp4Renderer: boolean;
      sfxSynthesized: boolean;
      sfxMixedByFfmpeg: boolean;
      renderSafetyStatus?: string;
      renderSafetyReasons: string[];
    }>;
  };
  ffmpegAvailable?: boolean;
  encodingSucceeded?: boolean;
  outputValidationPassed?: boolean;
  technicalValidationPassed?: boolean;
  creativeApprovalPassed?: boolean;
  finalExportApproved?: boolean;
  encodingStatus?: EncodingExecutionStatus;
  outputValidationStatus?: OutputValidationStatus;
  decisionParityStatus?: 'PASS' | 'FAIL' | 'NOT_VERIFIED';
  actualVisualParityStatus?: 'PASS' | 'FAIL' | 'NOT_VERIFIED';
  actualVisualVerificationStatus?: 'PASS' | 'FAIL' | 'NOT_VERIFIED';
  finalExportReadinessStatus?: 'APPROVED' | 'BLOCKED' | 'NOT_VERIFIED';
  renderAttemptId?: string;
  qaFailureDetails?: StructuredQaFailureItem[];
  hookVisibilityStatus?: AuditCheckStatus;
  hookSizeStatus?: AuditCheckStatus;
  hookScaleParityStatus?: AuditCheckStatus;
  hookSpacingStatus?: AuditCheckStatus;
  internalLayerStatus?: AuditCheckStatus;
  visualTreatmentRequiredCount?: number;
  visualTreatmentRenderedCount?: number;
  captionAssRendered?: boolean;
  captionActualVisualStatus?: 'PASS' | 'FAIL' | 'NOT_VERIFIED';
  contractDecisionVerified?: boolean;
  rendererExecutionVerified?: boolean;
  contractDecisionStatus?: 'PASS' | 'FAIL' | 'NOT_VERIFIED';
  layerPreparationStatus?: 'PASS' | 'FAIL' | 'NOT_VERIFIED';
  rendererExecutionStatus?: 'PASS' | 'FAIL' | 'NOT_VERIFIED';
  pixelVisualStatus?: 'PASS' | 'FAIL' | 'NOT_VERIFIED';
  outputFileExists?: boolean;
  outputFileReadable?: boolean;
  outputFileSizeBytes?: number;
  ffprobeOutputSucceeded?: boolean;
  outputVideoStreamValid?: boolean;
  outputDurationValid?: boolean;
  outputFrameCountValid?: boolean;
  sceneLayerValidations?: SceneLayerExecutionRecord[];
  sfxSurvivalTrace?: {
    aiSfxIntentCount: number;
    approvedSfxContractCount: number;
    sfxReceivedByMp4RendererCount: number;
    sfxSynthesizedCount: number;
    sfxMixedCount: number;
    sfxRejectedByRenderSafetyCount: number;
    status: 'NO_SFX_INTENTIONALLY' | 'SFX_SURVIVED' | 'SFX_LOST_DURING_RENDER';
    failureSceneIds: Array<number | string>;
    failureDetails: string[];
  };
  decisionContractParity?: {
    status: 'PASS' | 'FAIL' | 'LEGACY_FALLBACK_PRESENT';
    visualTreatmentContractMatch: boolean;
    motionContractMatch: boolean;
    sfxContractMatch: boolean;
    restraintContractMatch: boolean;
    reason: string;
  };
  renderSafetyTrace?: Array<{
    sceneIndex: number;
    sceneId: number | string;
    originalApprovedDecision: string;
    rendererResult: string;
    technicalReason: string;
  }>;
  creativeGrade?: 'S' | 'A+' | 'A' | 'B' | 'C';
  creativeGatePassed?: boolean;
  creativeScoreBreakdown?: {
    penalties?: string[];
    bonuses?: string[];
    baseScore?: number;
  };
  // Duplicate Upper Text & Meta Ads Safe Zone Audit (Batch 6)
  duplicateUpperText?: boolean;
  duplicateUpperTextStatus?: 'PASS' | 'FAIL';
  duplicateUpperTextReason?: string;
  upperTextCountPerScene?: string;
  metaAdsSafeZonePassed?: boolean;
  metaAdsSafeZoneStatus?: 'PASS' | 'FAIL';
  metaAdsSafeZoneReason?: string;
  hookYPosition?: string;
  captionYPosition?: string;
}

export interface RenderDiagnosticInfo {
  failedStage?: RenderFailedStage;
  error?: string;
  technicalDetail?: string;
  recommendedFix?: string;
  httpStatus?: number;
  httpContentType?: string;
  responsePreview?: string;
  responseJsonValid?: boolean;
  success?: boolean;
  renderId?: string;
  renderAttemptId?: string;
  streamUrl?: string;
  downloadUrl?: string;
  renderedBlobUrl?: string;
  fileSizeBytes?: number;
  rendererKind?: 'server' | 'browser';
  diagnostics?: Record<string, any>;
  renderParity?: RenderParityDiagnostics;
}

