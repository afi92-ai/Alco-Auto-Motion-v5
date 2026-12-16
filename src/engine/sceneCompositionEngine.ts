import { isGroundedCtaAction } from '../visualTreatments/contentExtractor';
import type { InternalVisualDiagnostic } from '../types';
import { hasRenderableTreatmentData, TREATMENT_REGISTRY } from '../visualTreatments/registry';
import { estimateTreatmentHeight, READABLE_CARD_HEIGHT_PERCENT, treatmentLayoutMetrics, VISUAL_OUTPUT } from '../visualTreatments/layoutMetrics';
import type { ProgrammaticVisualLayout } from '../types';
/**
 * ALCO AUTO MOTION V5 — SCENE COMPOSITION & ATTENTION HIERARCHY ENGINE (Step 9.4B)
 *
 * Single source of truth for marketing attention hierarchy in Meta Ads / Vertical Video.
 *
 * Core Principle:
 * In any single video frame, not all elements can be focal points.
 * Every scene is assigned an explicit attention hierarchy:
 *   - Exactly 1 PRIMARY Attention Element (Dominant focus)
 *   - Exactly 1 SECONDARY Attention Element (Supporting visual/claim)
 *   - Exactly 1 SUPPORTING Text/Pacing Element (Subordinated caption or subtle background)
 *
 * Subordinates and suppresses competing elements to eliminate cognitive friction and maximize conversion.
 */

import {
  SceneEditPlan,
  UserProofAsset,
  ContentRole,
  AdRole,
  SubjectSpatialAnalysis,
  SpatialRegionId,
  NormalizedRect,
  TypographyIntentMode,
  VisualLayerCandidate,
  UnifiedVisualLayerDecision,
  VisualAdaptationStrategy,
  VisualAlternativeEvaluation,
  ExternalVisualLayerDecision,
} from '../types';
import type { VisualTreatmentPlan, TreatmentPlacement, VisualVariant } from '../visualTreatments/types';
import {
  hasStrongBrollEmotion,
  isContentBearingInternalBroll,
  getCandidateHeadline,
  evaluateCandidateHeadline,
  evaluateCandidateUpperHeadlineGate,
} from '../utils/headlineSanitizer';
import {
  isRectClearOfProtectedZone,
  calculateRectOverlapArea,
  buildReservedCaptionRegion,
} from './spatialAnalysisEngine';

export type PrimaryAttentionElement =
  | 'TALENT_TALKING_HEAD'
  | 'HOOK_PATTERN_INTERRUPT'
  | 'PROBLEM_EMOTION'
  | 'PROBLEM_VISUAL'
  | 'PRODUCT_DEMO'
  | 'EVIDENCE_DASHBOARD'
  | 'EVIDENCE_SCREENSHOT'
  | 'EVIDENCE_METRIC'
  | 'EVIDENCE_CARD'
  | 'OFFER_VALUE_STACK'
  | 'CTA_ACTION_BADGE'
  | 'RELEVANT_BROLL'
  | 'DATA_CARD_FALLBACK';

export type SecondaryAttentionElement =
  | 'UPPER_HEADLINE'
  | 'PROBLEM_STATEMENT'
  | 'KEY_BENEFIT'
  | 'KEY_METRIC_CLAIM'
  | 'OFFER_REMINDER'
  | 'MAIN_BENEFIT_ANCHOR'
  | 'SOLUTION_HEADLINE'
  | 'NONE';

export type SupportingElement =
  | 'CAPTION_NORMAL'
  | 'CAPTION_COMPACT'
  | 'CAPTION_SUBDUED'
  | 'CAPTION_MINIMAL'
  | 'CAPTION_EMPHASIZED'
  | 'SUBTLE_MOTION'
  | 'BACKGROUND_AROUND_TALENT';

export type SuppressedElement =
  | 'DECORATIVE_MOTION_GRAPHICS'
  | 'GENERIC_BROLL'
  | 'COMPETING_HEADLINE'
  | 'EXCESSIVE_CAPTION_HIGHLIGHTS'
  | 'SECONDARY_CARDS_IN_HOOK_WINDOW'
  | 'DOUBLE_UPPER_TEXT'
  | 'UPPER_HEADLINE'
  | 'VISUAL_TREATMENT';

export type PriorityLevel = 'PRIMARY' | 'SECONDARY' | 'SUPPORT' | 'SUPPRESSED';

export type CaptionTreatment = 'NORMAL' | 'COMPACT' | 'SUBDUED' | 'EMPHASIZED' | 'MINIMAL';

export type HeadlineTreatment = 'SHOW' | 'DELAYED' | 'SUPPRESSED';

export type CompositionRegion =
  | 'UPPER'
  | 'CENTER'
  | 'LOWER'
  | 'SUBJECT'
  | 'FULL_FRAME'
  | 'UPPER_LEFT'
  | 'UPPER_RIGHT'
  | 'SIDE_LEFT'
  | 'SIDE_RIGHT';

export interface CompositionRegionReservation {
  region: CompositionRegion;
  reservedBy: string;
  priority: PriorityLevel;
  untilSec?: number;
  reason: string;
}

export interface SharedCompositionContract {
  primaryFocalLayer: PrimaryAttentionElement;
  reservedUpperRegion?: CompositionRegionReservation;
  reservedCaptionRegion: CompositionRegionReservation;
  subjectProtectionRegion?: CompositionRegionReservation;
  treatmentAvailability: {
    allowed: boolean;
    preferredRegion: CompositionRegion;
    startAfterSec: number;
    maxConcurrentVisualLayers: number;
    reason: string;
  };
  evidenceAvailability: {
    allowed: boolean;
    startAfterSec: number;
    reason: string;
  };
  ctaProtection: {
    active: boolean;
    reason: string;
  };
  temporalOwnership: {
    owner: 'HOOK' | 'CTA' | 'EVIDENCE' | 'TREATMENT' | 'CAPTION' | 'TALKING_HEAD';
    startSec: number;
    endSec: number;
    reason: string;
  };
}

export interface VisualTreatmentLayerDecision {
  render: boolean;
  startAfterSec: number;
  placement: TreatmentPlacement;
  spatialPlacement?: SpatialRegionId;
  spatialAnchor?: NormalizedRect;
  variant?: VisualVariant;
  maxAnimationScale?: number;
  estimatedBoundsUsed?: boolean;
  strategy?: VisualAdaptationStrategy;
  suppressionReason?: string;
  reason: string;
  alternativesEvaluated?: VisualAlternativeEvaluation[];
}

export interface HeadlineCompositionDecision {
  render: boolean;
  text?: string;
  mode?: TypographyIntentMode;
  semanticPurpose?: string;
  spatialPlacement?: SpatialRegionId;
  spatialAnchor?: NormalizedRect;
  maxAnimationScale?: number;
  estimatedBoundsUsed?: boolean;
  strategy?: VisualAdaptationStrategy;
  suppressionReason?: string;
  reason: string;
  alternativesEvaluated?: VisualAlternativeEvaluation[];
}

export interface UnifiedVisualAuthorityResult {
  headline: HeadlineCompositionDecision;
  visualLayers: UnifiedVisualLayerDecision[];
  visualTreatment: VisualTreatmentLayerDecision;
  treatmentCandidates: VisualLayerCandidate[];
  selectedTreatment?: VisualTreatmentPlan;
  selectedTreatmentId?: string;
  treatmentLayout?: ProgrammaticVisualLayout;
  internalVisualLayer: {
    layerId?: string;
    brollFormat: NonNullable<SceneEditPlan['brollFormat']>;
    content?: string;
    render: boolean;
    startAfterSec: number;
    durationSec: number;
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
}

const UPPER_HEADLINE_OWNERSHIP_SEC = 2.8;

export interface SceneCompositionProfile {
  primaryAttention: PrimaryAttentionElement;
  secondaryAttention: SecondaryAttentionElement;
  supportingElements: SupportingElement[];
  suppressedElements: SuppressedElement[];

  captionPriority: PriorityLevel;
  headlinePriority: PriorityLevel;
  evidencePriority: PriorityLevel;
  brollPriority: PriorityLevel;
  talkingHeadPriority: PriorityLevel;

  maxVisualLayers: number;
  compositionDensity: 'MINIMAL' | 'BALANCED' | 'RICH';

  captionTreatment: CaptionTreatment;
  headlineTreatment: HeadlineTreatment;
  hookFocalLockActive: boolean;
  hookFocalLockDurationSec: number;
  sharedComposition?: SharedCompositionContract;
  spatialAnalysis?: SubjectSpatialAnalysis;

  reason: string;
}

export interface CompositionEvaluationOptions {
  availableUserAssets?: UserProofAsset[];
  index?: number;
  totalScenes?: number;
}

/**
 * Helper to test if a proof asset is genuine and available in the project or scene
 */
function hasValidProofAssetAvailable(
  scene: Partial<SceneEditPlan>,
  availableUserAssets?: UserProofAsset[]
): boolean {
  if (
    scene.visual_evidence?.type === 'SCREEN_PROOF' ||
    scene.visual_evidence?.type === 'SPLIT_COMPARE'
  ) {
    return true;
  }
  if (scene.asset_match?.asset?.type === 'dashboard' || scene.asset_match?.asset?.type === 'screenshot' || scene.asset_match?.asset?.type === 'before_after') {
    return true;
  }
  if (availableUserAssets && availableUserAssets.length > 0) {
    return availableUserAssets.some(
      (a) => a.type === 'dashboard' || a.type === 'screenshot' || a.type === 'before_after'
    );
  }
  return false;
}

/**
 * Helper to test if a demo/product asset is genuine and available in the project or scene
 */
function hasValidDemoAssetAvailable(
  scene: Partial<SceneEditPlan>,
  availableUserAssets?: UserProofAsset[]
): boolean {
  if (scene.visual_evidence?.type === 'SCREEN_DEMO') {
    return true;
  }
  if (scene.asset_match?.asset?.type === 'product' || scene.asset_match?.asset?.type === 'screen_recording') {
    return true;
  }
  if (availableUserAssets && availableUserAssets.length > 0) {
    return availableUserAssets.some(
      (a) => a.type === 'product' || a.type === 'screen_recording'
    );
  }
  return false;
}

/**
 * Enforces strict Global Attention Budget:
 * Maximum 1 Primary, 1 Secondary, 1 Supporting text/pacing element.
 */
export function applyAttentionBudget(profile: SceneCompositionProfile): SceneCompositionProfile {
  // Ensure maximum 1 primary and 1 secondary attention element
  const supporting = profile.supportingElements.slice(0, 2); // Max 2 supporting items (e.g. caption + subtle motion)
  const maxLayers = Math.min(profile.maxVisualLayers, 3);

  const budgeted: SceneCompositionProfile = {
    ...profile,
    supportingElements: supporting,
    maxVisualLayers: maxLayers,
  };

  return {
    ...budgeted,
    sharedComposition: buildSharedCompositionContract(budgeted),
  };
}

function buildSharedCompositionContract(profile: SceneCompositionProfile): SharedCompositionContract {
  const hookLockSec = profile.hookFocalLockActive ? (profile.hookFocalLockDurationSec || 1.2) : 0;
  const upperHeadlineOwnershipSec = profile.headlinePriority !== 'SUPPRESSED' ? UPPER_HEADLINE_OWNERSHIP_SEC : 0;
  const upperReserved = profile.headlinePriority !== 'SUPPRESSED' || hookLockSec > 0;
  const talkingHeadPrimary = profile.talkingHeadPriority === 'PRIMARY';
  const ctaActive = profile.primaryAttention === 'CTA_ACTION_BADGE';
  const treatmentSuppressed = profile.suppressedElements.includes('VISUAL_TREATMENT');
  const spatial = profile.spatialAnalysis;

  // Spatial awareness: if talent dominates frame (close-up / minimal negative space)
  const isDominantTalent = Boolean(spatial?.isCloseUpOrDominant);
  const treatmentAllowed =
    !treatmentSuppressed &&
    spatial?.recommendedPlacement !== 'suppressed' &&
    profile.maxVisualLayers > 1 &&
    profile.compositionDensity !== 'MINIMAL';

  // Determine preferred negative space region dynamically
  let preferredRegion: CompositionRegion = 'UPPER';
  if (spatial && spatial.is_talking_head) {
    switch (spatial.recommendedPlacement) {
      case 'suppressed':
        preferredRegion = 'SUBJECT';
        break;
      case 'upper_left':
        preferredRegion = 'UPPER_LEFT';
        break;
      case 'upper_right':
        preferredRegion = 'UPPER_RIGHT';
        break;
      case 'side_left':
        preferredRegion = 'SIDE_LEFT';
        break;
      case 'side_right':
        preferredRegion = 'SIDE_RIGHT';
        break;
      case 'lower_safe':
        preferredRegion = 'LOWER';
        break;
      case 'center':
        preferredRegion = 'CENTER';
        break;
      case 'upper':
      default:
        preferredRegion = isDominantTalent ? 'LOWER' : 'UPPER';
        break;
    }
  } else if (upperReserved || talkingHeadPrimary) {
    preferredRegion = 'CENTER';
  }

  return {
    primaryFocalLayer: profile.primaryAttention,
    reservedUpperRegion: upperReserved
      ? {
          region: 'UPPER',
          reservedBy: profile.secondaryAttention === 'UPPER_HEADLINE' ? 'UPPER_HEADLINE' : 'HOOK_FOCAL_LOCK',
          priority: profile.headlinePriority === 'SUPPRESSED' ? 'SUPPORT' : profile.headlinePriority,
          untilSec: Math.max(hookLockSec, upperHeadlineOwnershipSec) || undefined,
          reason: hookLockSec > 0
            ? 'Opening hook owns upper attention before secondary cards may enter.'
            : 'Upper headline has textual focal ownership for this scene.',
        }
      : undefined,
    reservedCaptionRegion: {
      region: 'LOWER',
      reservedBy: 'CAPTION',
      priority: profile.captionPriority,
      reason: 'Lower caption area remains reserved for spoken-message readability.',
    },
    subjectProtectionRegion: (talkingHeadPrimary || Boolean(spatial?.is_talking_head))
      ? {
          region: 'SUBJECT',
          reservedBy: 'TALKING_HEAD',
          priority: profile.talkingHeadPriority,
          reason: spatial?.note || 'Talking-head delivery is the primary visual; protected head/face region must not be overlapped.',
        }
      : undefined,
    treatmentAvailability: {
      allowed: treatmentAllowed,
      preferredRegion,
      startAfterSec: Math.max(hookLockSec, upperHeadlineOwnershipSec),
      maxConcurrentVisualLayers: Math.max(0, profile.maxVisualLayers - 1),
      reason: treatmentAllowed
        ? `Visual treatments allowed via Subject-Aware negative space [${preferredRegion}].`
        : spatial?.recommendedPlacement === 'suppressed'
        ? 'Visual treatment suppressed: no heuristic subject-protected negative space is available.'
        : 'Visual treatment is suppressed by the scene attention budget.',
    },
    evidenceAvailability: {
      allowed: profile.evidencePriority !== 'SUPPRESSED',
      startAfterSec: hookLockSec,
      reason: profile.evidencePriority === 'SUPPRESSED'
        ? 'Evidence is not the focal layer for this scene.'
        : 'Evidence can render after focal-lock timing is respected.',
    },
    ctaProtection: {
      active: ctaActive,
      reason: ctaActive
        ? 'CTA scene protects one stable action message from competing overlays.'
        : 'CTA protection is inactive for this scene.',
    },
    temporalOwnership: {
      owner: ctaActive
        ? 'CTA'
        : hookLockSec > 0
        ? 'HOOK'
        : profile.evidencePriority === 'PRIMARY'
        ? 'EVIDENCE'
        : talkingHeadPrimary
        ? 'TALKING_HEAD'
        : 'CAPTION',
      startSec: 0,
      endSec: Math.max(hookLockSec, upperHeadlineOwnershipSec),
      reason: hookLockSec > 0
        ? 'Hook focal lock owns the opening attention window.'
        : 'No delayed opening lock is required for this scene.',
    },
  };
}

/**
 * Evaluates the Meta Ads Scene Attention Hierarchy for a single scene
 * based on role, actual available assets, visual intent, and cognitive clarity.
 */
export function evaluateSceneComposition(
  scene: Partial<SceneEditPlan>,
  options: CompositionEvaluationOptions = {}
): SceneCompositionProfile {
  const { availableUserAssets = [], index = 0, totalScenes = 1 } = options;
  const spatialAnalysis = scene.spatial_analysis;

  const budgetWithSpatial = (
    p: Omit<SceneCompositionProfile, 'sharedComposition' | 'spatialAnalysis'>
  ): SceneCompositionProfile => {
    return applyAttentionBudget({
      ...p,
      spatialAnalysis,
    });
  };

  const role: ContentRole = scene.role || 'explanation';
  const adRole: AdRole = scene.adRole || 'insight';
  const caption = (scene.caption || '').trim();
  const captionUpper = caption.toUpperCase();

  const isHook = index === 0 || role === 'hook' || adRole === 'hook';
  const isCta = (totalScenes > 1 && index >= totalScenes - 1) || role === 'cta' || adRole === 'cta';
  const isOffer = adRole === 'offer' || scene.visual_evidence?.type === 'OFFER_CARD';
  const isProof = role === 'proof' || adRole === 'proof' || scene.visual_evidence?.type === 'SCREEN_PROOF';
  const isProblemOrAgitate = role === 'problem' || adRole === 'problem' || adRole === 'agitate';
  const isSolutionOrDemo = role === 'solution' || adRole === 'solution' || adRole === 'demo';

  const hasTalkingHead = Boolean(
    scene.talking_head_framing?.is_talking_head &&
    scene.talking_head_framing.protection_status !== 'SAFE_FALLBACK'
  );
  const hasUpperHeadline = evaluateCandidateHeadline(scene).render;
  const hasBroll = Boolean(scene.broll?.sourceUrl);
  const hasDataCard = scene.brollFormat === 'data_card';

  const proofAssetAvailable = hasValidProofAssetAvailable(scene, availableUserAssets);
  const demoAssetAvailable = hasValidDemoAssetAvailable(scene, availableUserAssets);

  // 1. HOOK SCENE HIERARCHY
  if (isHook) {
    const isCloseUpFace =
      scene.talking_head_framing?.framing_mode === 'close_up_impact' ||
      (scene.talking_head_framing?.eyeline_y_percent !== undefined && scene.talking_head_framing.eyeline_y_percent < 28);

    const primary: PrimaryAttentionElement = isCloseUpFace
      ? 'TALENT_TALKING_HEAD'
      : 'HOOK_PATTERN_INTERRUPT';

    const secondary: SecondaryAttentionElement = hasUpperHeadline ? 'UPPER_HEADLINE' : 'NONE';

    return budgetWithSpatial({
      primaryAttention: primary,
      secondaryAttention: secondary,
      supportingElements: ['CAPTION_NORMAL', 'SUBTLE_MOTION'],
      suppressedElements: [
        'DECORATIVE_MOTION_GRAPHICS',
        'SECONDARY_CARDS_IN_HOOK_WINDOW',
        'GENERIC_BROLL',
      ],
      captionPriority: 'SUPPORT',
      headlinePriority: hasUpperHeadline ? 'SECONDARY' : 'SUPPRESSED',
      evidencePriority: 'SUPPRESSED',
      brollPriority: 'SUPPRESSED',
      talkingHeadPriority: primary === 'TALENT_TALKING_HEAD' ? 'PRIMARY' : 'SECONDARY',
      maxVisualLayers: 2,
      compositionDensity: 'BALANCED',
      captionTreatment: 'NORMAL',
      headlineTreatment: 'DELAYED',
      hookFocalLockActive: true,
      hookFocalLockDurationSec: 1.2,
      reason: 'Hook requires pattern interrupt dominance during the opening 1.2s scroll-stop window without competing clutter.',
    });
  }

  // 2. PROBLEM / AGITATE SCENE HIERARCHY
  if (isProblemOrAgitate) {
    const primary: PrimaryAttentionElement = (!scene.broll?.sourceUrl && !scene.visual_evidence) || hasTalkingHead
      ? 'TALENT_TALKING_HEAD'
      : 'PROBLEM_EMOTION';

    return budgetWithSpatial({
      primaryAttention: primary,
      secondaryAttention: 'PROBLEM_STATEMENT',
      supportingElements: ['CAPTION_NORMAL', 'SUBTLE_MOTION'],
      suppressedElements: [
        'DECORATIVE_MOTION_GRAPHICS',
        'GENERIC_BROLL',
        'DOUBLE_UPPER_TEXT',
      ],
      captionPriority: 'SECONDARY',
      headlinePriority: hasUpperHeadline ? 'SECONDARY' : 'SUPPRESSED',
      evidencePriority: 'SUPPRESSED',
      brollPriority: hasBroll ? 'SUPPORT' : 'SUPPRESSED',
      talkingHeadPriority: 'PRIMARY',
      maxVisualLayers: 2,
      compositionDensity: 'BALANCED',
      captionTreatment: 'NORMAL',
      headlineTreatment: hasUpperHeadline ? 'SHOW' : 'SUPPRESSED',
      hookFocalLockActive: false,
      hookFocalLockDurationSec: 0,
      reason: 'Problem and Agitation scenes prioritize emotional resonance and creator delivery over decorative visual overlays.',
    });
  }

  // 3. PROOF SCENE HIERARCHY
  if (isProof) {
    if (proofAssetAvailable) {
      const proofType: PrimaryAttentionElement =
        scene.visual_evidence?.type === 'SCREEN_PROOF'
          ? 'EVIDENCE_DASHBOARD'
          : scene.visual_evidence?.type === 'SPLIT_COMPARE'
          ? 'EVIDENCE_CARD'
          : 'EVIDENCE_SCREENSHOT';

      return budgetWithSpatial({
        primaryAttention: proofType,
        secondaryAttention: 'KEY_METRIC_CLAIM',
        supportingElements: ['CAPTION_SUBDUED'],
        suppressedElements: [
          'GENERIC_BROLL',
          'DECORATIVE_MOTION_GRAPHICS',
          'EXCESSIVE_CAPTION_HIGHLIGHTS',
          'COMPETING_HEADLINE',
        ],
        captionPriority: 'SUPPORT',
        headlinePriority: 'SUPPRESSED',
        evidencePriority: 'PRIMARY',
        brollPriority: 'SUPPRESSED',
        talkingHeadPriority: 'SUPPORT',
        maxVisualLayers: 2,
        compositionDensity: 'BALANCED',
        captionTreatment: 'SUBDUED',
        headlineTreatment: 'SUPPRESSED',
        hookFocalLockActive: false,
        hookFocalLockDurationSec: 0,
        reason: 'Proof scene with verified evidence: dashboard/metrics gain primary focal attention; captions are subdued to prevent eye fatigue.',
      });
    }

    // Fallback if no uploaded screenshot/asset
    const fallbackPrimary: PrimaryAttentionElement = hasDataCard || (!proofAssetAvailable && !hasTalkingHead)
      ? 'DATA_CARD_FALLBACK'
      : (hasTalkingHead ? 'TALENT_TALKING_HEAD' : 'EVIDENCE_METRIC');

    return budgetWithSpatial({
      primaryAttention: fallbackPrimary,
      secondaryAttention: 'KEY_METRIC_CLAIM',
      supportingElements: ['CAPTION_COMPACT'],
      suppressedElements: [
        'GENERIC_BROLL',
        'DECORATIVE_MOTION_GRAPHICS',
      ],
      captionPriority: 'SUPPORT',
      headlinePriority: hasUpperHeadline ? 'SECONDARY' : 'SUPPRESSED',
      evidencePriority: hasDataCard ? 'PRIMARY' : 'SUPPORT',
      brollPriority: 'SUPPRESSED',
      talkingHeadPriority: fallbackPrimary === 'TALENT_TALKING_HEAD' ? 'PRIMARY' : 'SUPPORT',
      maxVisualLayers: 2,
      compositionDensity: 'BALANCED',
      captionTreatment: 'COMPACT',
      headlineTreatment: hasUpperHeadline ? 'SHOW' : 'SUPPRESSED',
      hookFocalLockActive: false,
      hookFocalLockDurationSec: 0,
      reason: 'Proof scene fallback: structured metric data card or talent delivery serves as verified proof focal point.',
    });
  }

  // 4. SOLUTION / DEMO SCENE HIERARCHY
  if (isSolutionOrDemo) {
    if (demoAssetAvailable) {
      return budgetWithSpatial({
        primaryAttention: 'PRODUCT_DEMO',
        secondaryAttention: 'KEY_BENEFIT',
        supportingElements: ['CAPTION_COMPACT'],
        suppressedElements: [
          'DECORATIVE_MOTION_GRAPHICS',
          'GENERIC_BROLL',
        ],
        captionPriority: 'SUPPORT',
        headlinePriority: 'SUPPRESSED',
        evidencePriority: 'PRIMARY',
        brollPriority: 'SUPPRESSED',
        talkingHeadPriority: 'SUPPORT',
        maxVisualLayers: 2,
        compositionDensity: 'BALANCED',
        captionTreatment: 'COMPACT',
        headlineTreatment: 'SUPPRESSED',
        hookFocalLockActive: false,
        hookFocalLockDurationSec: 0,
        reason: 'Solution scene with valid demo asset: product demonstration receives primary focal priority with compact captions.',
      });
    }

    // Fallback if demo asset is not available
    const solutionPrimary: PrimaryAttentionElement = hasBroll
      ? 'RELEVANT_BROLL'
      : (hasTalkingHead ? 'TALENT_TALKING_HEAD' : 'TALENT_TALKING_HEAD');

    return budgetWithSpatial({
      primaryAttention: solutionPrimary,
      secondaryAttention: 'SOLUTION_HEADLINE',
      supportingElements: ['CAPTION_NORMAL'],
      suppressedElements: [
        'DECORATIVE_MOTION_GRAPHICS',
      ],
      captionPriority: 'SECONDARY',
      headlinePriority: hasUpperHeadline ? 'SECONDARY' : 'SUPPRESSED',
      evidencePriority: 'SUPPORT',
      brollPriority: hasBroll ? 'PRIMARY' : 'SUPPORT',
      talkingHeadPriority: solutionPrimary === 'TALENT_TALKING_HEAD' ? 'PRIMARY' : 'SUPPORT',
      maxVisualLayers: 2,
      compositionDensity: 'BALANCED',
      captionTreatment: 'NORMAL',
      headlineTreatment: hasUpperHeadline ? 'SHOW' : 'SUPPRESSED',
      hookFocalLockActive: false,
      hookFocalLockDurationSec: 0,
      reason: 'Solution scene fallback to authentic presenter delivery and solution caption.',
    });
  }

  // 5. OFFER SCENE HIERARCHY
  if (isOffer) {
    return budgetWithSpatial({
      primaryAttention: 'OFFER_VALUE_STACK',
      secondaryAttention: 'MAIN_BENEFIT_ANCHOR',
      supportingElements: ['CAPTION_MINIMAL'],
      suppressedElements: [
        'GENERIC_BROLL',
        'DECORATIVE_MOTION_GRAPHICS',
        'COMPETING_HEADLINE',
      ],
      captionPriority: 'SUPPORT',
      headlinePriority: 'SUPPRESSED',
      evidencePriority: 'PRIMARY',
      brollPriority: 'SUPPRESSED',
      talkingHeadPriority: 'SUPPORT',
      maxVisualLayers: 2,
      compositionDensity: 'BALANCED',
      captionTreatment: 'MINIMAL',
      headlineTreatment: 'SUPPRESSED',
      hookFocalLockActive: false,
      hookFocalLockDurationSec: 0,
      reason: 'Offer scene: price anchor and value proposition dominate visual attention.',
    });
  }

  // 6. CTA SCENE HIERARCHY
  if (isCta) {
    return budgetWithSpatial({
      primaryAttention: 'CTA_ACTION_BADGE',
      secondaryAttention: 'OFFER_REMINDER',
      supportingElements: ['CAPTION_MINIMAL'],
      suppressedElements: [
        'UPPER_HEADLINE',
        'DECORATIVE_MOTION_GRAPHICS',
        'GENERIC_BROLL',
        'DOUBLE_UPPER_TEXT',
      ],
      captionPriority: 'SUPPORT',
      headlinePriority: 'SUPPRESSED',
      evidencePriority: 'PRIMARY',
      brollPriority: 'SUPPRESSED',
      talkingHeadPriority: 'SUPPORT',
      maxVisualLayers: 2,
      compositionDensity: 'BALANCED',
      captionTreatment: 'MINIMAL',
      headlineTreatment: 'SUPPRESSED',
      hookFocalLockActive: false,
      hookFocalLockDurationSec: 0,
      reason: 'CTA conversion scene: single decisive action command with zero competing upper headlines or graphics.',
    });
  }

  // 7. DEFAULT / EXPLANATION / INSIGHT SCENE HIERARCHY
  let defaultPrimary: PrimaryAttentionElement = hasTalkingHead
    ? 'TALENT_TALKING_HEAD'
    : (hasBroll ? 'RELEVANT_BROLL' : 'TALENT_TALKING_HEAD');

  let defaultSecondary: SecondaryAttentionElement = hasUpperHeadline
    ? 'UPPER_HEADLINE'
    : 'NONE';

  let defaultCaptionTreatment: CaptionTreatment = 'NORMAL';
  let defaultEvidencePriority: 'PRIMARY' | 'SECONDARY' | 'SUPPORT' | 'SUPPRESSED' = 'SUPPORT';
  let defaultReason = 'Standard contextual pacing with authentic presenter focus and clean captions.';

  // Check directive overrides for explanation / insight / default scenes
  const directive = scene.visual_evidence_directive;
  if (directive) {
    if (directive.preferredVisual === 'METRIC') {
      defaultPrimary = 'EVIDENCE_METRIC';
      defaultSecondary = 'KEY_METRIC_CLAIM';
      defaultEvidencePriority = 'PRIMARY';
      defaultCaptionTreatment = 'SUBDUED';
      defaultReason = `VisualEvidenceDirector: Numeric metric (${directive.requiredEvidence || 'metric'}) receives primary focal attention.`;
    } else if (directive.preferredVisual === 'SCREENSHOT') {
      defaultPrimary = 'EVIDENCE_SCREENSHOT';
      defaultSecondary = 'KEY_METRIC_CLAIM';
      defaultEvidencePriority = 'PRIMARY';
      defaultCaptionTreatment = 'SUBDUED';
      defaultReason = 'VisualEvidenceDirector: Screenshot evidence receives primary focal attention.';
    } else if (directive.preferredVisual === 'UI_DEMO') {
      defaultPrimary = 'PRODUCT_DEMO';
      defaultSecondary = 'KEY_BENEFIT';
      defaultEvidencePriority = 'PRIMARY';
      defaultCaptionTreatment = 'COMPACT';
      defaultReason = `VisualEvidenceDirector: UI demonstration (${directive.requiredEvidence || 'demo'}) receives primary focal attention.`;
    } else if (directive.preferredVisual === 'DIAGRAM') {
      defaultPrimary = 'EVIDENCE_CARD';
      defaultSecondary = 'SOLUTION_HEADLINE';
      defaultEvidencePriority = 'PRIMARY';
      defaultCaptionTreatment = 'COMPACT';
      defaultReason = `VisualEvidenceDirector: Structured diagram (${directive.requiredEvidence || 'framework'}) receives primary focal attention.`;
    } else if (directive.preferredVisual === 'TEXT_EMPHASIS') {
      defaultPrimary = 'HOOK_PATTERN_INTERRUPT';
      defaultCaptionTreatment = 'EMPHASIZED';
      defaultReason = 'VisualEvidenceDirector: Text emphasis dominates visual hierarchy.';
    }
  }

  const suppressedForDefault: SuppressedElement[] = ['DOUBLE_UPPER_TEXT'];
  if (directive && !directive.genericBrollAllowed) {
    suppressedForDefault.push('GENERIC_BROLL');
  }

  return budgetWithSpatial({
    primaryAttention: defaultPrimary,
    secondaryAttention: defaultSecondary,
    supportingElements: ['CAPTION_NORMAL'],
    suppressedElements: suppressedForDefault,
    captionPriority: directive?.preferredVisual === 'TEXT_EMPHASIS' ? 'PRIMARY' : 'SECONDARY',
    headlinePriority: hasUpperHeadline ? 'SECONDARY' : 'SUPPRESSED',
    evidencePriority: defaultEvidencePriority,
    brollPriority: (hasBroll && directive?.genericBrollAllowed !== false) ? 'SECONDARY' : 'SUPPRESSED',
    talkingHeadPriority: defaultPrimary === 'TALENT_TALKING_HEAD' ? 'PRIMARY' : 'SUPPORT',
    maxVisualLayers: 2,
    compositionDensity: 'BALANCED',
    captionTreatment: defaultCaptionTreatment,
    headlineTreatment: hasUpperHeadline ? 'SHOW' : 'SUPPRESSED',
    hookFocalLockActive: false,
    hookFocalLockDurationSec: 0,
    reason: defaultReason,
  });
}

/**
 * Evaluates composition profile for all scenes in a project
 */
export function evaluateProjectComposition(
  scenes: Partial<SceneEditPlan>[],
  availableUserAssets: UserProofAsset[] = []
): SceneCompositionProfile[] {
  return scenes.map((scene, idx) =>
    evaluateSceneComposition(scene, {
      availableUserAssets,
      index: idx,
      totalScenes: scenes.length,
    })
  );
}

/**
 * Helper to check whether Hook Focal Lock is currently active during playback
 * (e.g. within the first 1.2s of the opening scene)
 */
export function isHookFocalLockActive(
  currentTime: number,
  sceneStart: number,
  profile?: SceneCompositionProfile
): boolean {
  if (!profile || !profile.hookFocalLockActive) return false;
  const elapsed = currentTime - sceneStart;
  return elapsed >= 0 && elapsed < (profile.hookFocalLockDurationSec || 1.2);
}

/**
 * Checks if an element type is suppressed by the scene composition profile
 */
export function isElementSuppressed(
  element: SuppressedElement,
  profile?: SceneCompositionProfile
): boolean {
  if (!profile || !profile.suppressedElements) return false;
  return profile.suppressedElements.includes(element);
}

/**
 * Determines whether B-roll overlay should be rendered at the current timestamp
 */
export function shouldRenderBrollLayer(
  scene: Partial<SceneEditPlan> | any,
  currentTime?: number
): boolean {
  if (!scene || !scene.broll) return false;
  const profile = scene.composition_profile as SceneCompositionProfile | undefined;
  if (!profile) return true;

  // 1. Generic B-Roll suppression (suppresses stock/generic broll, preserves user proof assets)
  const isUserBroll = Boolean(scene.broll.isUserUploaded);
  if (!isUserBroll && isElementSuppressed('GENERIC_BROLL', profile)) {
    return false;
  }

  // 2. Hook Focal Lock suppression during opening 1.2s window
  if (
    typeof currentTime === 'number' &&
    profile.hookFocalLockActive &&
    isElementSuppressed('SECONDARY_CARDS_IN_HOOK_WINDOW', profile)
  ) {
    if (isHookFocalLockActive(currentTime, Number(scene.start) || 0, profile)) {
      return false;
    }
  }

  return true;
}

/**
 * Determines whether Visual Evidence overlay should be rendered at the current timestamp
 */
export function shouldRenderEvidenceLayer(
  scene: Partial<SceneEditPlan> | any,
  currentTime?: number
): boolean {
  if (!scene || !scene.visual_evidence) return false;
  const profile = scene.composition_profile as SceneCompositionProfile | undefined;
  if (!profile) return true;

  // Secondary cards suppressed during hook focal lock window
  if (
    typeof currentTime === 'number' &&
    profile.hookFocalLockActive &&
    isElementSuppressed('SECONDARY_CARDS_IN_HOOK_WINDOW', profile)
  ) {
    if (isHookFocalLockActive(currentTime, Number(scene.start) || 0, profile)) {
      return false;
    }
  }

  return true;
}

const externalAnchors = {
  full: { x: 0, y: 0, width: 100, height: 100 },
  pip: { x: 62.5, y: 10.15625, width: 33.33333, height: 10.546875 },
  split: { x: 50, y: 0, width: 50, height: 100 },
  evidence: { x: 7, y: 9, width: 86, height: 22 },
};

export function resolveExternalVisualLayers(
  scene: SceneEditPlan,
  treatmentRef: string | undefined,
  holdEnd: number,
  evidenceHoldActive: boolean,
  assetIdentities?: ReadonlyMap<string, string>,
  headlineReservation?: { bounds: NormalizedRect; endTimeSec: number },
): ExternalVisualLayerDecision[] {
  const layers: ExternalVisualLayerDecision[] = [];
  const { broll, visual_evidence: evidence, start, visualDecision } = scene;
  const profile = scene.composition_profile as SceneCompositionProfile | undefined;
  const startAfterLock = profile?.hookFocalLockActive && profile.suppressedElements?.includes('SECONDARY_CARDS_IN_HOOK_WINDOW')
    ? start + (profile.hookFocalLockDurationSec || 1.2) : start;
  const allowed = ['BROLL', 'PRODUCT_DEMO', 'SCREENSHOT', 'GRAPH', 'SPLIT_SCREEN'].includes(visualDecision ?? '') ||
    (!!evidence && evidenceHoldActive);
  const identity = (ref: string) => assetIdentities?.get(ref) ?? ref;
  const sameAsset = (refs: string[], ref?: string) => !!ref && refs.some((candidate) => identity(candidate) === identity(ref));
  const add = (source: ExternalVisualLayerDecision['source'], assetRefs: string[], placement: ExternalVisualLayerDecision['placement'],
    startTimeSec: number, endTimeSec: number, priority: number, suppressionReason?: string) => {
    const layer: ExternalVisualLayerDecision = { source, assetRefs, placement, spatialAnchor: externalAnchors[placement], startTimeSec, endTimeSec,
      priority, render: !suppressionReason, suppressionReason };
    layers.push(layer);
    return layer;
  };

  const brollRefs = [broll?.previewUrl, broll?.sourceUrl].filter((ref): ref is string => !!ref);
  let brollRepresentsEvidence = false;
  if (broll) {
    const style = broll.overlay_style;
    const validStyle = style === 'pip' || style === 'split' || style === 'full';
    const legacy = validStyle && !broll.overlay_style_source;
    const explicit = validStyle && broll.overlay_style_source === 'explicit';
    const compositionSplit = !explicit && !legacy && visualDecision === 'SPLIT_SCREEN';
    const placement = explicit || legacy ? style : compositionSplit ? 'split' : 'pip';
    const layoutSource = explicit ? 'explicit' : legacy ? 'legacy' : compositionSplit ? 'composition'
      : broll.overlay_style_source === 'director_default' && style === 'pip' ? 'director_default' : 'safe_default';
    const offset = Math.max(0, broll.startOffset ?? 0);
    const layerStart = Math.max(startAfterLock, start + offset);
    const faceCap = placement === 'full' && scene.talking_head_framing?.is_talking_head &&
      scene.talking_head_framing.protection_status !== 'SAFE_FALLBACK' ? layerStart + 1.5 : Infinity;
    const layerEnd = Math.min(holdEnd, faceCap, broll.duration && broll.duration > 0 ? start + offset + broll.duration : Infinity);
    let reason: string | undefined;
    if (!allowed) reason = 'Existing external-layer policy.';
    else if (!evidence && profile?.suppressedElements?.includes('GENERIC_BROLL')) reason = 'Generic B-roll suppressed by composition profile.';
    else if (sameAsset(brollRefs, treatmentRef)) reason = 'Same asset is represented by the approved treatment.';
    const decision = add('broll', brollRefs, placement, layerStart, layerEnd, 0, reason);
    decision.layoutSource = layoutSource;
    if (decision.render && placement === 'split' && !legacy) {
      const caption = scene.spatial_analysis?.reservedCaptionRegion;
      const headline = headlineReservation && layerStart < headlineReservation.endTimeSec ? headlineReservation.bounds : undefined;
      const top = headline && headline.height > 0 ? headline.y + headline.height : 0;
      const bottom = caption && caption.height > 0 ? caption.y : 100;
      const head = scene.spatial_analysis?.headProtectedRegion;
      // With contain, the complete source stays visible. Do not squeeze it into a
      // corridor shorter than the existing estimated head protection region.
      const headFits = !head || (Number.isFinite(head.height) && bottom - top >= head.height);
      if (!headFits || !Number.isFinite(top) || !Number.isFinite(bottom) || top < 0 || bottom > 100 || bottom <= top ||
          !Number.isFinite(layerStart) || !Number.isFinite(layerEnd) || layerEnd <= layerStart || layerEnd > scene.end) {
        decision.render = false;
        decision.suppressionReason = !headFits ? 'EXTERNAL_SPLIT_PRESENTER_CLEARANCE' : 'EXTERNAL_SPLIT_NO_SAFE_BOUNDS';
      } else {
        const presenterBounds = { x: 0, y: top, width: 50, height: bottom - top };
        const mediaBounds = { ...presenterBounds, x: 50 };
        decision.splitLayout = { presenterBounds, mediaBounds };
        decision.spatialAnchor = mediaBounds;
      }
    }
    brollRepresentsEvidence = decision.render && layerEnd > layerStart && sameAsset(brollRefs, evidence?.userAssetUrl);
  }
  if (evidence && evidence.type !== 'NONE') {
    const refs = evidence.userAssetUrl ? [evidence.userAssetUrl] : [];
    let reason: string | undefined;
    if (!allowed && !shouldRenderEvidenceLayer(scene, startAfterLock)) reason = 'Evidence suppressed by composition profile.';
    else if (sameAsset(refs, treatmentRef) || brollRepresentsEvidence) reason = 'Same asset is represented by an approved layer.';
    add('evidence', refs, 'evidence', startAfterLock, holdEnd, 1, reason);
  }
  return layers;
}

function getSceneElapsed(scene: Partial<SceneEditPlan> | any, currentTime?: number): number | undefined {
  if (typeof currentTime !== 'number') return undefined;
  return currentTime - (Number(scene?.start) || 0);
}

function getTreatmentText(plan?: VisualTreatmentPlan): string {
  const p: any = plan?.params || {};
  return [
    p.mainWord,
    p.supportingText,
    p.claim,
    p.title,
    p.headline,
    p.primaryText,
    p.productName,
    p.caption,
    p.calloutText,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
    .replace(/[^a-z0-9\u00c0-\u024f]+/gi, ' ')
    .trim();
}

function normalizeWordsForComparison(text: string): string[] {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\u00c0-\u024f]+/gi, ' ')
    .trim()
    .split(/\s+/)
    .filter((w) => w.length >= 3);
}

export function areVisualMessagesDuplicate(textA?: string, textB?: string): boolean {
  const wordsA = normalizeWordsForComparison(textA || '');
  const wordsB = normalizeWordsForComparison(textB || '');
  if (wordsA.length === 0 || wordsB.length === 0) return false;
  if (wordsA.join(' ') === wordsB.join(' ')) return true;
  const setA = new Set(wordsA);
  const overlaps = wordsB.filter((w) => setA.has(w)).length;
  const ratio = overlaps / Math.max(1, Math.min(wordsA.length, wordsB.length));
  return overlaps >= Math.min(2, wordsA.length, wordsB.length) && ratio >= 0.72;
}

function hasDuplicateSemanticText(scene: Partial<SceneEditPlan> | any, plan?: VisualTreatmentPlan): boolean {
  const treatmentText = getTreatmentText(plan);
  if (!treatmentText) return false;

  const comparisonTexts = [
    getCandidateHeadline(scene),
    scene.typographyEmphasisText,
    scene.caption,
  ].filter(Boolean).map((text) => String(text).toLowerCase());

  return comparisonTexts.some((text) => areVisualMessagesDuplicate(treatmentText, text));
}

function isTextHeavyTreatment(plan?: VisualTreatmentPlan): boolean {
  if (!plan) return false;
  return [
    'KEYWORD_POP',
    'CLAIM_CARD',
    'ANIMATED_LIST',
    'PROCESS_STEPS',
    'ARROW_FLOW',
    'TIMELINE',
    'ICON_NETWORK',
    'BEFORE_AFTER',
    'PRODUCT_CARD',
    'CTA_ACTION',
  ].includes(plan.template);
}

function toTreatmentPlacement(region: CompositionRegion): TreatmentPlacement {
  if (region === 'LOWER') return 'LOWER_THIRD';
  if (region === 'CENTER' || region === 'SUBJECT') return 'CENTER';
  if (region === 'FULL_FRAME') return 'FULL_SCREEN';
  if (region === 'UPPER_LEFT') return 'UPPER_LEFT';
  if (region === 'UPPER_RIGHT') return 'UPPER_RIGHT';
  if (region === 'SIDE_LEFT') return 'SIDE_LEFT';
  if (region === 'SIDE_RIGHT') return 'SIDE_RIGHT';
  return 'UPPER_THIRD';
}

function toCompositionRegion(region?: SpatialRegionId): CompositionRegion {
  if (region === 'upper_left') return 'UPPER_LEFT';
  if (region === 'upper_right') return 'UPPER_RIGHT';
  if (region === 'side_left') return 'SIDE_LEFT';
  if (region === 'side_right') return 'SIDE_RIGHT';
  if (region === 'lower_safe') return 'LOWER';
  if (region === 'center') return 'CENTER';
  return 'UPPER';
}

export function expandRectByScale(rect: NormalizedRect, maxScale: number = 1.0): NormalizedRect {
  const safeScale = Math.max(1.0, maxScale || 1.0);
  if (safeScale <= 1.001) return { ...rect };
  const cx = rect.x + rect.width / 2;
  const cy = rect.y + rect.height / 2;
  const width = Math.min(100, Number((rect.width * safeScale).toFixed(2)));
  const height = Math.min(100, Number((rect.height * safeScale).toFixed(2)));
  return {
    x: Math.max(0, Math.min(100 - width, Number((cx - width / 2).toFixed(2)))),
    y: Math.max(0, Math.min(100 - height, Number((cy - height / 2).toFixed(2)))),
    width,
    height,
  };
}

export function isWithinPlatformSafeZone(rect: NormalizedRect): boolean {
  return rect.x >= 3.5 && rect.x + rect.width <= 96.5 && rect.y >= 4.5 && rect.y + rect.height <= 90.5;
}

export interface SpatialOccupiedWindow {
  label: string;
  bounds: NormalizedRect;
  startSec: number;
  endSec: number;
}

export interface SpatialFitValidationOptions {
  maxAnimationScale?: number;
  reservedCaptionRegion?: NormalizedRect;
  occupiedRegions?: NormalizedRect[];
  occupiedWindows?: SpatialOccupiedWindow[];
  variant?: VisualVariant;
  supportsCompact?: boolean;
  baseStartAfterSec?: number;
  sceneDurationSec?: number;
  minReadableDurationSec?: number;
  treatmentParams?: VisualTreatmentPlan['params'];
  programmaticLayouts?: boolean;
  allowProgrammaticReframe?: boolean;
}

function estimateTextFit(
  text: string,
  anchor: NormalizedRect | undefined,
  category: 'headline' | 'compact_card' | 'large_card',
  spatial?: SubjectSpatialAnalysis,
  options?: SpatialFitValidationOptions
): {
  fits: boolean;
  approvedBounds?: NormalizedRect;
  maxAnimationScale: number;
  estimatedBoundsUsed: boolean;
  platformSafeZonePassed: boolean;
  subjectSafeZonePassed: boolean;
  captionClearancePassed: boolean;
  layerOverlapFree: boolean;
  readableFloorPassed: boolean;
  reason: string;
} {
  const maxScale = options?.maxAnimationScale ?? (category === 'headline' ? 1.18 : 1.05);
  const isCompact = options?.variant === 'COMPACT';
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!anchor) {
    return {
      fits: false,
      maxAnimationScale: maxScale,
      estimatedBoundsUsed: true,
      platformSafeZonePassed: false,
      subjectSafeZonePassed: false,
      captionClearancePassed: false,
      layerOverlapFree: false,
      readableFloorPassed: false,
      reason: 'No validated negative-space anchor is available.',
    };
  }

  // Enforce readable minimum bounds: never shrink text/cards below readable floor
  const minWidth = category === 'headline' ? 28 : 26;
  const minHeight = READABLE_CARD_HEIGHT_PERCENT;
  const headlineCompactTooLong = category === 'headline' && isCompact && clean.length > 28;
  const readableFloorPassed = anchor.width >= minWidth && anchor.height >= minHeight && !headlineCompactTooLong;

  const fontHeightPct = isCompact
    ? (category === 'headline' ? 4.3 : 3.5)
    : (category === 'headline' ? 5.0 : category === 'compact_card' ? 4.4 : 5.6);
  const charsFactor = isCompact
    ? (category === 'headline' ? 1.48 : 1.22)
    : (category === 'headline' ? 1.35 : 1.05);
  const maxCharsPerLine = Math.max(8, Math.floor(anchor.width * charsFactor));
  const estimatedLines = clean ? Math.max(1, Math.ceil(clean.length / maxCharsPerLine)) : 1;
  const verticalPad = isCompact ? 2.2 : (category === 'large_card' ? 6 : 3.5);
  const requiredHeight = options?.treatmentParams
    ? 100 * estimateTreatmentHeight(options.treatmentParams, anchor.width * VISUAL_OUTPUT.width / (100 * maxScale), treatmentLayoutMetrics(options.variant)) * maxScale /
      VISUAL_OUTPUT.height / 0.96
    : clean ? estimatedLines * fontHeightPct + verticalPad : anchor.height;
  const fitsWidth = Boolean(options?.treatmentParams) || !clean || clean.length <= maxCharsPerLine * (category === 'headline' ? 2 : 4);
  const fitsHeight = requiredHeight <= anchor.height + (options?.treatmentParams ? 0 : 0.5);

  // Use conservative approved bounds inside candidate anchor
  const minBoundedH = isCompact ? 7.5 : 9;
  const boundedHeight = Math.min(anchor.height, Math.max(Math.min(anchor.height, minBoundedH), Number(requiredHeight.toFixed(1))));
  const approvedBounds: NormalizedRect = {
    x: Number(anchor.x.toFixed(1)),
    y: Number(anchor.y.toFixed(1)),
    width: Number(anchor.width.toFixed(1)),
    height: boundedHeight,
  };

  const scaledBounds = expandRectByScale(approvedBounds, maxScale);
  const platformSafeZonePassed = isWithinPlatformSafeZone(scaledBounds);

  let subjectSafeZonePassed = true;
  if (spatial?.is_talking_head && spatial.headProtectedRegion && spatial.headProtectedRegion.width > 0) {
    const pad = Math.min(4, Math.max(2, (spatial.safeClearancePadding || 4) * 0.5));
    const headWithPad: NormalizedRect = {
      x: Math.max(0, spatial.headProtectedRegion.x - pad),
      y: Math.max(0, spatial.headProtectedRegion.y - pad),
      width: Math.min(100, spatial.headProtectedRegion.width + pad * 2),
      height: Math.min(100, spatial.headProtectedRegion.height + pad * 2),
    };
    subjectSafeZonePassed = isRectClearOfProtectedZone(scaledBounds, headWithPad, 0);
  }

  const reservedCaption = options?.reservedCaptionRegion ?? spatial?.reservedCaptionRegion;
  let captionClearancePassed = true;
  if (reservedCaption && reservedCaption.width > 0 && reservedCaption.height > 0) {
    const captionWithPad: NormalizedRect = {
      x: Math.max(0, reservedCaption.x - 1),
      y: Math.max(0, reservedCaption.y - 1.5),
      width: Math.min(100, reservedCaption.width + 2),
      height: Math.min(100, reservedCaption.height + 2.5),
    };
    captionClearancePassed = calculateRectOverlapArea(scaledBounds, captionWithPad) === 0;
  }

  const occupiedRegions = options?.occupiedRegions || [];
  const layerOverlapFree = occupiedRegions.every((occ) => calculateRectOverlapArea(scaledBounds, occ) === 0);

  const fits =
    readableFloorPassed &&
    fitsWidth &&
    fitsHeight &&
    platformSafeZonePassed &&
    subjectSafeZonePassed &&
    captionClearancePassed &&
    layerOverlapFree;

  return {
    fits,
    approvedBounds: fits ? approvedBounds : undefined,
    maxAnimationScale: maxScale,
    estimatedBoundsUsed: true,
    platformSafeZonePassed,
    subjectSafeZonePassed,
    captionClearancePassed,
    layerOverlapFree,
    readableFloorPassed,
    reason: `Estimated ${isCompact ? 'compact ' : ''}${category} fit (scale ${maxScale.toFixed(2)}x): chars=${clean.length}, lines=${estimatedLines}, region=${Math.round(anchor.width)}x${Math.round(anchor.height)}%, requiredH=${Math.round(requiredHeight)}%, readable=${readableFloorPassed}, platformSafe=${platformSafeZonePassed}, subjectClear=${subjectSafeZonePassed}, captionClear=${captionClearancePassed}, layerClear=${layerOverlapFree}.`,
  };
}

export function getFallbackCandidates(reservedCaption?: NormalizedRect): Array<{ region: SpatialRegionId; bounds: NormalizedRect }> {
  const candidates: Array<{ region: SpatialRegionId; bounds: NormalizedRect }> = [
    { region: 'upper', bounds: { x: 12, y: 6, width: 76, height: 14 } },
    { region: 'upper_left', bounds: { x: 5, y: 6, width: 40, height: 22 } },
    { region: 'upper_right', bounds: { x: 55, y: 6, width: 40, height: 22 } },
    { region: 'side_left', bounds: { x: 5, y: 26, width: 34, height: 28 } },
    { region: 'side_right', bounds: { x: 61, y: 26, width: 34, height: 28 } },
    { region: 'center', bounds: { x: 12, y: 28, width: 76, height: 30 } },
  ];
  if (reservedCaption) {
    const lowerY = Math.max(52, Math.round((reservedCaption.y - 14) * 10) / 10);
    if (lowerY + 11 <= reservedCaption.y - 1.5) {
      candidates.push({ region: 'lower_safe', bounds: { x: 8, y: lowerY, width: 84, height: 11 } });
    }
  } else {
    candidates.push({ region: 'lower_safe', bounds: { x: 8, y: 70, width: 84, height: 14 } });
  }
  return candidates;
}

interface AdaptiveSpatialFitResolution {
  placement: SpatialRegionId;
  anchor?: NormalizedRect;
  variant: VisualVariant;
  startAfterSec: number;
  strategy: VisualAdaptationStrategy;
  suppressionReason?: string;
  alternativesEvaluated: VisualAlternativeEvaluation[];
  fit: ReturnType<typeof estimateTextFit>;
}

/**
 * Adaptive Spatial Composition Pipeline (Order: A -> B -> C -> D -> E):
 * A. Preferred placement
 * B. Alternative safe placement
 * C. Compact presentation (only when renderer supports COMPACT and readable floor passes)
 * D. Temporal separation (when conflict is caused by another active layer and remaining window stays readable)
 * E. Suppression with explicit root reason & audit log of evaluated alternatives
 */
function resolveAdaptiveSpatialFit(
  spatial: SubjectSpatialAnalysis | undefined,
  preferred: SpatialRegionId | undefined,
  text: string,
  category: 'headline' | 'compact_card' | 'large_card',
  options?: SpatialFitValidationOptions
): AdaptiveSpatialFitResolution {
  const maxScale = options?.maxAnimationScale ?? (category === 'headline' ? 1.18 : 1.05);
  const reservedCaption = options?.reservedCaptionRegion ?? spatial?.reservedCaptionRegion;
  const initialVariant: VisualVariant = options?.variant ?? 'BOLD';
  const supportsCompact = options?.supportsCompact ?? false;
  const baseStartAfterSec = Math.max(0, options?.baseStartAfterSec ?? 0);
  const sceneDurationSec = Math.max(0.1, options?.sceneDurationSec ?? 3.0);
  const minReadableDurationSec = Math.max(0.5, options?.minReadableDurationSec ?? 0.8);

  const availableSpaces =
    spatial?.availableNegativeSpaces && spatial.availableNegativeSpaces.length > 0
      ? spatial.availableNegativeSpaces
      : getFallbackCandidates(reservedCaption).map((c) => ({
          region: c.region,
          bounds: c.bounds,
          areaRatio: 0.12,
          score: 0.8,
          suitableFor: ['headline', 'card', 'badge'] as Array<'headline' | 'card' | 'badge' | 'caption'>,
          description: 'Platform-safe layout candidate',
        }));

  const candidateRegions = Array.from(
    new Set(
      [
        preferred,
        spatial?.recommendedPlacement,
        ...(spatial?.alternativePlacements || []),
        ...availableSpaces.map((s) => s.region),
      ].filter((r): r is SpatialRegionId => Boolean(r) && r !== 'suppressed')
    )
  );

  const occupiedWindows: SpatialOccupiedWindow[] = [
    ...(options?.occupiedWindows || []),
    ...(options?.occupiedRegions || []).map((bounds, idx) => ({
      label: `occupied_${idx}`,
      bounds,
      startSec: 0,
      endSec: sceneDurationSec,
    })),
  ];

  const getOccupiedForStart = (startSec: number): NormalizedRect[] =>
    occupiedWindows
      .filter((w) => Math.min(sceneDurationSec, w.endSec) > Math.max(startSec, w.startSec) + 0.02)
      .map((w) => w.bounds);

  const alternativesEvaluated: VisualAlternativeEvaluation[] = [];
  const failedFits: Array<ReturnType<typeof estimateTextFit>> = [];

  const evaluatePlacement = (
    placement: SpatialRegionId,
    strategy: VisualAdaptationStrategy,
    variant: VisualVariant,
    startAfterSec: number,
    occupied: NormalizedRect[]
  ): AdaptiveSpatialFitResolution | null => {
    const region = availableSpaces.find((space) => space.region === placement);
    if (!region) {
      alternativesEvaluated.push({
        strategy,
        placement,
        variant,
        startAfterSec,
        accepted: false,
        reason: `Region [${placement}] is unavailable in negative space map.`,
      });
      return null;
    }

    const bounds = region.bounds.height < READABLE_CARD_HEIGHT_PERCENT
      ? { ...region.bounds, height: READABLE_CARD_HEIGHT_PERCENT,
          y: region.bounds.y - (READABLE_CARD_HEIGHT_PERCENT - region.bounds.height) / 2 }
      : region.bounds;
    const fit = estimateTextFit(text, bounds, category, spatial, {
      ...options,
      variant,
      maxAnimationScale: maxScale,
      reservedCaptionRegion: reservedCaption,
      occupiedRegions: occupied,
    });
    failedFits.push(fit);
    alternativesEvaluated.push({
      strategy,
      placement,
      variant,
      startAfterSec,
      accepted: fit.fits && Boolean(fit.approvedBounds),
      reason: fit.reason,
    });

    if (fit.fits && fit.approvedBounds) {
      return {
        placement,
        anchor: fit.approvedBounds,
        variant,
        startAfterSec,
        strategy,
        alternativesEvaluated,
        fit,
      };
    }
    return null;
  };

  const baseOccupied = getOccupiedForStart(baseStartAfterSec);
  const preferredTarget = candidateRegions[0];
  const alternativeTargets = candidateRegions.slice(1);

  // A. Preferred placement
  if (preferredTarget) {
    const preferredHit = evaluatePlacement(
      preferredTarget,
      'PREFERRED',
      initialVariant,
      baseStartAfterSec,
      baseOccupied
    );
    if (preferredHit) return preferredHit;
  }

  // B. Alternative safe placements
  for (const alt of alternativeTargets) {
    const altHit = evaluatePlacement(
      alt,
      'ALTERNATIVE_PLACEMENT',
      initialVariant,
      baseStartAfterSec,
      baseOccupied
    );
    if (altHit) return altHit;
  }

  // C. Compact presentation (only when supported and readable bounds hold)
  if (supportsCompact && initialVariant !== 'COMPACT') {
    for (const regionId of candidateRegions) {
      const compactHit = evaluatePlacement(
        regionId,
        'COMPACT_VARIANT',
        'COMPACT',
        baseStartAfterSec,
        baseOccupied
      );
      if (compactHit) return compactHit;
    }
  }

  // D. Temporal separation (shift startAfterSec after conflicting earlier layer when remaining window is readable)
  const hadLayerConflict = failedFits.some((f) => !f.layerOverlapFree);
  if (hadLayerConflict) {
    const candidateShifts = Array.from(
      new Set(
        occupiedWindows
          .filter((w) => w.endSec > baseStartAfterSec + 0.02 && w.endSec <= sceneDurationSec - minReadableDurationSec)
          .map((w) => Number(w.endSec.toFixed(2)))
      )
    ).sort((a, b) => a - b);

    for (const shiftedStart of candidateShifts) {
      const shiftedOccupied = getOccupiedForStart(shiftedStart);
      if (shiftedOccupied.length >= baseOccupied.length) continue;

      for (const regionId of candidateRegions) {
        const temporalHit = evaluatePlacement(
          regionId,
          'TEMPORAL_SEPARATION',
          initialVariant,
          shiftedStart,
          shiftedOccupied
        );
        if (temporalHit) return temporalHit;
      }

      if (supportsCompact && initialVariant !== 'COMPACT') {
        for (const regionId of candidateRegions) {
          const temporalCompactHit = evaluatePlacement(
            regionId,
            'TEMPORAL_SEPARATION',
            'COMPACT',
            shiftedStart,
            shiftedOccupied
          );
          if (temporalCompactHit) return temporalCompactHit;
        }
      }
    }
  }

  // E. Suppression with explicit root reason
  const anySubjectFail = failedFits.some((f) => !f.subjectSafeZonePassed);
  const anyCaptionFail = failedFits.some((f) => !f.captionClearancePassed);
  const anyPlatformFail = failedFits.some((f) => !f.platformSafeZonePassed);
  const anyLayerConflict = failedFits.some((f) => !f.layerOverlapFree);

  let suppressionReason = 'SPATIAL_NO_SAFE_CORRIDOR';
  if (anySubjectFail && anyCaptionFail) {
    suppressionReason = 'SPATIAL_HEAD_AND_CAPTION_CONFLICT';
  } else if (anySubjectFail) {
    suppressionReason = 'SPATIAL_SUBJECT_HEAD_CONFLICT';
  } else if (anyCaptionFail) {
    suppressionReason = 'SPATIAL_CAPTION_RESERVATION_CONFLICT';
  } else if (anyLayerConflict) {
    suppressionReason = 'SPATIAL_TEMPORAL_WINDOW_TOO_SHORT';
  } else if (anyPlatformFail) {
    suppressionReason = 'SPATIAL_PLATFORM_SAFE_ZONE_VIOLATION';
  }

  const lastReason = failedFits[failedFits.length - 1]?.reason || 'No valid spatial candidate exists.';
  alternativesEvaluated.push({
    strategy: 'SUPPRESSED',
    placement: 'suppressed',
    variant: initialVariant,
    startAfterSec: baseStartAfterSec,
    accepted: false,
    reason: `${suppressionReason}: ${lastReason}`,
  });

  return {
    placement: 'suppressed',
    anchor: undefined,
    variant: initialVariant,
    startAfterSec: baseStartAfterSec,
    strategy: 'SUPPRESSED',
    suppressionReason,
    alternativesEvaluated,
    fit: {
      fits: false,
      maxAnimationScale: maxScale,
      estimatedBoundsUsed: true,
      platformSafeZonePassed: !anyPlatformFail,
      subjectSafeZonePassed: !spatial?.is_talking_head || !anySubjectFail,
      captionClearancePassed: !anyCaptionFail,
      layerOverlapFree: !anyLayerConflict,
      readableFloorPassed: false,
      reason: `Adaptive spatial pipeline exhausted A->B->C->D (${alternativesEvaluated.length} checks). Root cause: ${suppressionReason}. Last check: ${lastReason}`,
    },
  };
}

export function getHeadlineCompositionDecision(
  scene: Partial<SceneEditPlan> | any,
  options?: SpatialFitValidationOptions
): HeadlineCompositionDecision {
  const candidateGate = evaluateCandidateUpperHeadlineGate(scene);
  if (!candidateGate.render) {
    return {
      render: false,
      text: '',
      mode: candidateGate.mode,
      semanticPurpose: candidateGate.semanticPurpose,
      spatialPlacement: 'suppressed',
      strategy: 'SUPPRESSED',
      suppressionReason: candidateGate.suppressionReason || 'NO_HEADLINE_TEXT',
      reason: `Headline candidate not eligible for display (${candidateGate.suppressionReason || 'NO_HEADLINE_TEXT'}).`,
    };
  }

  const headline = candidateGate.text;
  const spatial: SubjectSpatialAnalysis | undefined = scene?.composition_profile?.spatialAnalysis || scene?.spatial_analysis;
  const reservedCaptionRegion =
    options?.reservedCaptionRegion ||
    spatial?.reservedCaptionRegion ||
    buildReservedCaptionRegion(scene, false, Boolean(scene?.visual_evidence), Boolean(scene?.broll));

  const sceneDur = Math.max(0.1, Number(scene?.end || 0) - Number(scene?.start || 0)) || 3.0;
  const fit = resolveAdaptiveSpatialFit(spatial, spatial?.recommendedPlacement || 'upper', headline, 'headline', {
    ...options,
    maxAnimationScale: options?.maxAnimationScale ?? 1.18,
    reservedCaptionRegion,
    supportsCompact: headline.length <= 28,
    sceneDurationSec: options?.sceneDurationSec ?? sceneDur,
    minReadableDurationSec: 0.8,
  });

  if (fit.placement === 'suppressed' || !fit.anchor) {
    const suppressionReason = `${fit.suppressionReason || 'SPATIAL_NO_SAFE_CORRIDOR'}: ${fit.fit.reason}`;
    return {
      render: false,
      text: headline,
      mode: candidateGate.mode,
      semanticPurpose: candidateGate.semanticPurpose,
      spatialPlacement: 'suppressed',
      maxAnimationScale: fit.fit.maxAnimationScale,
      estimatedBoundsUsed: fit.fit.estimatedBoundsUsed,
      strategy: 'SUPPRESSED',
      suppressionReason,
      alternativesEvaluated: fit.alternativesEvaluated,
      reason: `Spatial Ownership Guard: Headline suppressed after adaptive evaluation because no safe corridor fits. ${fit.fit.reason}`,
    };
  }

  return {
    render: true,
    text: headline,
    mode: candidateGate.mode,
    semanticPurpose: candidateGate.semanticPurpose,
    spatialPlacement: fit.placement,
    spatialAnchor: fit.anchor,
    maxAnimationScale: fit.fit.maxAnimationScale,
    estimatedBoundsUsed: fit.fit.estimatedBoundsUsed,
    strategy: fit.strategy,
    alternativesEvaluated: fit.alternativesEvaluated,
    reason: spatial?.is_talking_head
      ? `Headline placed via [${fit.strategy}] in heuristic subject-protected negative space [${fit.placement}] clear of caption & frame borders.`
      : `Headline placed via [${fit.strategy}] in caption-safe and platform-safe anchor [${fit.placement}].`,
  };
}

function findVerbatimClause(caption: string): string {
  let best = '';
  for (const sentence of caption.trim().split(/(?<=[.!?])\s+/)) {
    let start = 0;
    for (const boundary of sentence.matchAll(/[,;—–]|$/g)) {
      const end = boundary.index!;
      // Keep grouped/decimal numbers and numeric ranges intact.
      if (boundary[0] && boundary[0] !== ';' &&
          /\d\s*$/.test(sentence.slice(0, end)) && /^\s*\d/.test(sentence.slice(end + 1))) continue;
      const clause = sentence.slice(start, end).trim();
      start = end + 1;
      if (clause.length > best.length && clause.length <= 72 &&
          (clause.match(/\p{L}+/gu)?.length ?? 0) >= 2) best = clause;
    }
  }
  return best;
}

function getInternalLayerContent(scene: Partial<SceneEditPlan>, format: string) {
  const explicit = isContentBearingInternalBroll(format, scene);
  const caption = scene.caption ?? '';
  const phrases = scene.caption_mode === 'verbatim'
    ? caption.replace(/\s+/g, ' ').trim().split(/(?<=[.!?])\s+/)
    : [];
  type Content = InternalVisualDiagnostic['content'];
  const describe = (text: string, source: Content['source'], sourceRef?: string, failure?: Content['failure']) => ({
    text, detail: { source, status: text ? 'RESOLVED' : 'EMPTY', sourceRef, failure,
      resolvedContentRef: text ? 'content' : undefined, sourceCharacters: sourceRef === 'caption' ? caption.length : undefined } as Content,
  });
  if (format === 'data_card' && (explicit || scene.brollSource !== 'user_asset')) {
    const numeric = phrases.filter((phrase) => /\p{Nd}/u.test(phrase));
    const text = numeric.find((phrase) => phrase.length <= 72) ?? '';
    return describe(text, 'STRUCTURED_TRANSCRIPT_DATA', 'caption',
      text ? undefined : !phrases.length ? 'NO_ELIGIBLE_SOURCE_TEXT' : numeric.length ? 'VERBATIM_PHRASE_TOO_LONG' : 'DATA_CARD_NO_NUMERIC_SOURCE');
  }
  const headline = getCandidateHeadline(scene);
  const editorial = [
    { value: headline, ref: 'candidateHeadline' },
    { value: scene.typographyEmphasisText, ref: 'typographyEmphasisText' },
    { value: scene.key_phrase, ref: 'key_phrase' },
    { value: scene.headline, ref: 'headline' },
    { value: scene.hookText, ref: 'hookText' },
  ].find(({ value }) => Boolean(value));
  const candidate = editorial?.value?.trim();
  if (candidate) return describe(candidate, editorial?.ref === 'typographyEmphasisText' || editorial?.ref === 'key_phrase'
    ? 'EDITORIAL_EMPHASIS' : 'EDITORIAL_HEADLINE', editorial?.ref);
  const text = explicit ? phrases.find((phrase) => phrase.length <= 72) ?? '' : '';
  if (text) return describe(text, 'VERBATIM_CAPTION', 'caption');
  if (explicit && phrases.some((phrase) => phrase.length > 72)) {
    const clause = format === 'data_card' ? '' : findVerbatimClause(caption);
    return describe(clause, 'VERBATIM_CAPTION', 'caption', clause ? undefined : 'VERBATIM_PHRASE_TOO_LONG');
  }
  return describe('', 'NONE', undefined, explicit ? 'NO_ELIGIBLE_SOURCE_TEXT' : 'NO_EDITORIAL_CONTENT');
}

function evaluateSingleVisualTreatment(
  scene: Partial<SceneEditPlan> | any,
  plan: VisualTreatmentPlan,
  options?: SpatialFitValidationOptions
): VisualTreatmentLayerDecision & { layout?: ProgrammaticVisualLayout } {
  const profile = scene.composition_profile as SceneCompositionProfile | undefined;
  const shared = profile ? (profile.sharedComposition || buildSharedCompositionContract(profile)) : undefined;

  if (!hasRenderableTreatmentData(plan)) {
    return { render: false, startAfterSec: 0, placement: plan.placement, spatialPlacement: 'suppressed',
      strategy: 'SUPPRESSED', suppressionReason: 'INVALID_TREATMENT_DATA', reason: 'Treatment payload or required asset reference is invalid.' };
  }
  if (plan.params.type === 'CTA_ACTION' &&
      !isGroundedCtaAction(plan.params.actionButtonText, scene.caption ?? '', scene.aiCreativeIntent)) {
    return { render: false, startAfterSec: 0, placement: plan.placement, spatialPlacement: 'suppressed',
      strategy: 'SUPPRESSED', suppressionReason: 'CTA_ACTION_UNGROUNDED', reason: 'Action lacks a matching narration or CTA intent source.' };
  }
  const programmatic = options?.programmaticLayouts && TREATMENT_REGISTRY[plan.template]?.isProgrammaticGraphic &&
    !('assetUrl' in plan.params && plan.params.assetUrl);
  if (profile && shared && shared.ctaProtection.active && plan.template !== 'CTA_ACTION') {
    return {
      render: false,
      startAfterSec: 0,
      placement: plan.placement,
      spatialPlacement: 'suppressed',
      strategy: 'SUPPRESSED',
      suppressionReason: 'CTA_PROTECTION_ACTIVE',
      reason: shared.ctaProtection.reason,
    };
  }

  // A missing corridor in the original frame can be addressed by a separately validated layout.
  const corridorCanChange = programmatic && profile?.spatialAnalysis?.recommendedPlacement === 'suppressed' &&
    profile.maxVisualLayers > 1 && profile.compositionDensity !== 'MINIMAL' && !shared?.ctaProtection.active &&
    !isElementSuppressed('VISUAL_TREATMENT', profile);
  if (profile && shared && (!shared.treatmentAvailability.allowed || isElementSuppressed('VISUAL_TREATMENT', profile)) && !corridorCanChange) {
    return {
      render: false,
      startAfterSec: shared.treatmentAvailability.startAfterSec,
      placement: plan.placement,
      spatialPlacement: 'suppressed',
      strategy: 'SUPPRESSED',
      suppressionReason: 'COMPOSITION_SUPPRESSED',
      reason: shared.treatmentAvailability.reason,
    };
  }

  const spatial: SubjectSpatialAnalysis | undefined = profile?.spatialAnalysis || scene.spatial_analysis;
  const reservedCaptionRegion =
    options?.reservedCaptionRegion ||
    spatial?.reservedCaptionRegion ||
    buildReservedCaptionRegion(scene, false, Boolean(scene?.visual_evidence), Boolean(scene?.broll));

  if (!options?.programmaticLayouts && spatial?.isCloseUpOrDominant && (plan.template === 'ANIMATED_LIST' || plan.template === 'ICON_NETWORK' || plan.template === 'BEFORE_AFTER')) {
    return {
      render: false,
      startAfterSec: 0,
      placement: 'LOWER_THIRD',
      spatialPlacement: 'suppressed',
      maxAnimationScale: 1.05,
      estimatedBoundsUsed: true,
      strategy: 'SUPPRESSED',
      suppressionReason: 'DOMINANT_TALKING_HEAD_PROTECTION',
      reason: 'Subject-Aware Protection: Dominant close-up talent requires clean talking-head delivery without large occluding graphics.',
    };
  }

  const hasUpperHeadline = profile
    ? (profile.headlinePriority !== 'SUPPRESSED' && evaluateCandidateUpperHeadlineGate(scene).render)
    : evaluateCandidateUpperHeadlineGate(scene).render;
  const textHeavy = isTextHeavyTreatment(plan);
  const diagram = ['ICON_NETWORK', 'PROCESS_STEPS', 'ARROW_FLOW', 'TIMELINE'].includes(plan.template);
  const primaryCta = shared?.ctaProtection.active && plan.template === 'CTA_ACTION';
  const duplicateText = !primaryCta && hasDuplicateSemanticText(scene, plan) && !(options?.programmaticLayouts && diagram);

  if (duplicateText && hasUpperHeadline && profile?.talkingHeadPriority === 'PRIMARY') {
    return {
      render: false,
      startAfterSec: 0,
      placement: plan.placement,
      spatialPlacement: 'suppressed',
      maxAnimationScale: 1.05,
      estimatedBoundsUsed: true,
      strategy: 'SUPPRESSED',
      suppressionReason: 'DUPLICATE_UPPER_TEXT_WITH_TALKING_HEAD',
      reason: 'Text-heavy treatment duplicates the upper headline while talking-head delivery is primary.',
    };
  }

  const conciseEmphasis = options?.programmaticLayouts && plan.params.type === 'KEYWORD_POP' &&
    !plan.params.supportingText && plan.params.mainWord.trim().split(/\s+/).length <= 3 && !hasUpperHeadline &&
    String(scene.caption ?? '').toLowerCase().includes(plan.params.mainWord.toLowerCase()) &&
    !areVisualMessagesDuplicate(String(scene.caption ?? ''), plan.params.mainWord);
  if (duplicateText && textHeavy && !conciseEmphasis) {
    return {
      render: false,
      startAfterSec: 0,
      placement: plan.placement,
      spatialPlacement: 'suppressed',
      maxAnimationScale: 1.05,
      estimatedBoundsUsed: true,
      strategy: 'SUPPRESSED',
      suppressionReason: 'SEMANTIC_DUPLICATION_GUARD',
      reason: 'Semantic occupancy guard: text-oriented treatment duplicates caption or approved editorial typography.',
    };
  }

  const sceneDur = Math.max(0.1, Number(scene?.end || 0) - Number(scene?.start || 0)) || 3.0;
  const actualHeadlineWindow = options?.occupiedWindows?.find((window) => window.label === 'Headline');
  const hookLock = profile?.hookFocalLockActive ? profile.hookFocalLockDurationSec || 1.2 : 0;
  const baseStartAfterSec = options?.baseStartAfterSec ?? (programmatic
    ? Math.max(hookLock, textHeavy ? actualHeadlineWindow?.endSec ?? 0 : 0)
    : shared?.treatmentAvailability.startAfterSec ?? 0);

  const treatmentText = getTreatmentText(plan) || getCandidateHeadline(scene) || plan.template;
  const treatmentCategory = plan.template === 'KEYWORD_POP' || plan.template === 'CLAIM_CARD'
    ? 'compact_card'
    : 'large_card';
  const maxScale = plan.template === 'KEYWORD_POP' ? 1.12 : programmatic ? 1 : 1.05;

  const minReadableDurationSec = programmatic ? treatmentLayoutMetrics().minDurationSec : Math.min(1.0, Math.max(0.6, sceneDur * 0.45));
  if ((programmatic || primaryCta) && Math.min(plan.duration, sceneDur - baseStartAfterSec) < minReadableDurationSec) {
    return { render: false, startAfterSec: baseStartAfterSec, placement: plan.placement, spatialPlacement: 'suppressed',
      strategy: 'SUPPRESSED', suppressionReason: 'READABLE_WINDOW_TOO_SHORT', reason: 'Programmatic treatment has insufficient readable time.' };
  }
  const validatedTreatmentRegion = resolveAdaptiveSpatialFit(
    spatial,
    spatial?.recommendedPlacement,
    treatmentText,
    treatmentCategory,
    {
      ...options,
      variant: plan.variant ?? 'BOLD',
      supportsCompact: true,
      maxAnimationScale: maxScale,
      reservedCaptionRegion,
      baseStartAfterSec,
      sceneDurationSec: options?.sceneDurationSec ?? sceneDur,
      minReadableDurationSec,
      treatmentParams: programmatic ? plan.params : undefined,
    }
  );

  if (programmatic && (!validatedTreatmentRegion.anchor ||
      (scene.aiCreativeIntent?.visualRepresentation === 'PROGRAMMATIC_BROLL' && scene.aiCreativeIntent?.talkingHeadPriority === 'LOW'))) {
    const creativeRole = scene.adRole || scene.role;
    const permitsReframe = options?.allowProgrammaticReframe !== false && !['hook', 'cta', 'offer', 'proof'].includes(creativeRole) && scene.role !== 'hook' &&
      !scene.broll && !scene.visual_evidence && scene.aiCreativeIntent?.talkingHeadPriority !== 'HIGH';
    const wantsCutaway = scene.aiCreativeIntent?.visualRepresentation === 'PROGRAMMATIC_BROLL' &&
      scene.aiCreativeIntent?.talkingHeadPriority === 'LOW' && profile?.talkingHeadPriority !== 'PRIMARY' &&
      !hasStrongBrollEmotion(scene.caption ?? '', scene.scores?.emotional_intensity, scene.role, scene.adRole);
    const startAfterSec = Math.max(baseStartAfterSec, ...(options?.occupiedWindows ?? []).map((window) => window.endSec));
    const modes = wantsCutaway ? (['cutaway', 'split'] as const) : (['split'] as const);
    for (const mode of modes) {
      if (!permitsReframe || Math.min(plan.duration, sceneDur - startAfterSec) < minReadableDurationSec) break;
      const presenterBounds = mode === 'split' ? { x: 8, y: 6, width: 84, height: 33 } : null;
      const top = mode === 'split' ? 45 : 8;
      const bottom = Math.min(88, reservedCaptionRegion?.y ? reservedCaptionRegion.y - 2 : 88);
      const requested = { x: 8, y: top, width: 84, height: bottom - top };
      const fit = estimateTextFit(treatmentText, requested, treatmentCategory, undefined, {
        variant: 'COMPACT', maxAnimationScale: 1, reservedCaptionRegion, treatmentParams: plan.params,
      });
      const strategy = mode === 'split' ? 'SPLIT_REFRAME' : 'PROGRAMMATIC_CUTAWAY';
      validatedTreatmentRegion.alternativesEvaluated.push({ strategy, placement: 'center', variant: 'COMPACT', startAfterSec,
        accepted: fit.fits, reason: fit.reason });
      if (!fit.approvedBounds) continue;
      return { render: true, startAfterSec, placement: 'CENTER', spatialPlacement: 'center', spatialAnchor: fit.approvedBounds,
        variant: 'COMPACT', maxAnimationScale: 1, estimatedBoundsUsed: true, strategy,
        reason: mode === 'split' ? 'Presenter retained in a separate uncropped frame.' : 'Approved programmatic visual replaces picture during narration.',
        alternativesEvaluated: validatedTreatmentRegion.alternativesEvaluated,
        layout: { mode, presenterBounds, visualBounds: fit.approvedBounds, captionBounds: reservedCaptionRegion,
          metrics: treatmentLayoutMetrics('COMPACT') } };
    }
  }

  if (validatedTreatmentRegion.placement === 'suppressed' || !validatedTreatmentRegion.anchor ||
      (programmatic && sceneDur - validatedTreatmentRegion.startAfterSec < minReadableDurationSec)) {
    return {
      render: false,
      startAfterSec: validatedTreatmentRegion.startAfterSec,
      placement: 'CENTER',
      spatialPlacement: 'suppressed',
      variant: validatedTreatmentRegion.variant,
      maxAnimationScale: validatedTreatmentRegion.fit.maxAnimationScale,
      estimatedBoundsUsed: validatedTreatmentRegion.fit.estimatedBoundsUsed,
      strategy: 'SUPPRESSED',
      suppressionReason: validatedTreatmentRegion.suppressionReason || 'SPATIAL_NO_SAFE_CORRIDOR',
      alternativesEvaluated: validatedTreatmentRegion.alternativesEvaluated,
      reason: `Spatial Ownership Guard: Visual treatment suppressed after adaptive A->B->C->D pipeline. ${validatedTreatmentRegion.fit.reason}`,
    };
  }

  const resolvedPlacement: TreatmentPlacement = toTreatmentPlacement(toCompositionRegion(validatedTreatmentRegion.placement));

  return {
    render: true,
    layout: programmatic ? {
      mode: /^(side_|upper_)/.test(validatedTreatmentRegion.placement) ? 'pip' : 'overlay',
      presenterBounds: { x: 0, y: 0, width: 100, height: 100 }, visualBounds: validatedTreatmentRegion.anchor,
      captionBounds: reservedCaptionRegion, metrics: treatmentLayoutMetrics(validatedTreatmentRegion.variant),
    } : undefined,
    startAfterSec: validatedTreatmentRegion.startAfterSec,
    placement: resolvedPlacement,
    spatialPlacement: validatedTreatmentRegion.placement,
    spatialAnchor: validatedTreatmentRegion.anchor,
    variant: validatedTreatmentRegion.variant,
    maxAnimationScale: validatedTreatmentRegion.fit.maxAnimationScale,
    estimatedBoundsUsed: validatedTreatmentRegion.fit.estimatedBoundsUsed,
    strategy: validatedTreatmentRegion.strategy,
    alternativesEvaluated: validatedTreatmentRegion.alternativesEvaluated,
    reason: validatedTreatmentRegion.startAfterSec > 0
      ? `Visual treatment placed via [${validatedTreatmentRegion.strategy}] at [${validatedTreatmentRegion.placement}] after ${validatedTreatmentRegion.startAfterSec.toFixed(2)}s.`
      : `Visual treatment placed via [${validatedTreatmentRegion.strategy}] in validated spatial corridor [${validatedTreatmentRegion.placement}].`,
  };
}

/**
 * Single Visual Authority (T02 + T03):
 * Evaluates headline + normalized visual_treatment & internal brollFormat candidates
 * through a single shared semantic, temporal, and adaptive spatial ownership pipeline.
 */
export function resolveUnifiedVisualLayersDecision(
  scene: Partial<SceneEditPlan> | any,
  options?: {
    reservedCaptionRegion?: NormalizedRect;
    headlineDecision?: HeadlineCompositionDecision;
    currentTime?: number;
    programmaticLayouts?: boolean;
    allowProgrammaticReframe?: boolean;
  }
): UnifiedVisualAuthorityResult {
  const spatial: SubjectSpatialAnalysis | undefined = scene?.composition_profile?.spatialAnalysis || scene?.spatial_analysis;
  const reservedCaptionRegion =
    options?.reservedCaptionRegion ||
    spatial?.reservedCaptionRegion ||
    buildReservedCaptionRegion(scene, false, Boolean(scene?.visual_evidence), Boolean(scene?.broll));

  const headlineDecision = options?.headlineDecision || getHeadlineCompositionDecision(scene, { reservedCaptionRegion });
  const sceneStart = Number(scene?.start || 0);
  const sceneDur = Math.max(0.1, Number(scene?.end || 0) - sceneStart) || 3.0;
  const sceneEnd = sceneStart + sceneDur;

  const occupiedWindows: SpatialOccupiedWindow[] = [];
  if (headlineDecision.render && headlineDecision.spatialAnchor) {
    occupiedWindows.push({
      label: 'Headline',
      bounds: expandRectByScale(headlineDecision.spatialAnchor, headlineDecision.maxAnimationScale || 1.18),
      startSec: 0,
      endSec: Math.min(sceneDur, 2.8),
    });
  }

  const profile = scene?.composition_profile as SceneCompositionProfile | undefined;
  const shared = profile ? (profile.sharedComposition || buildSharedCompositionContract(profile)) : undefined;

  const candidates: Array<{
    candidate: VisualLayerCandidate;
    vtPlan?: VisualTreatmentPlan;
    internalFormat?: 'typography' | 'motion_graphic' | 'data_card';
  }> = [];

  const preferredPlan = scene?.visual_treatment as VisualTreatmentPlan | undefined;
  const plans = new Map<VisualTreatmentPlan['template'], VisualTreatmentPlan>();
  for (const plan of [preferredPlan, ...(scene?.visual_treatment_candidates ?? [])]) {
    if (plan && !plans.has(plan.template)) plans.set(plan.template, plan);
  }
  for (const vtPlan of plans.values()) {
    if (vtPlan.family === 'TALKING_HEAD') continue;
    const startAfterSec = shared ? shared.treatmentAvailability.startAfterSec : 0;
    const vtDur = Math.max(0.8, Math.min(vtPlan.duration || sceneDur, sceneDur - startAfterSec));
    candidates.push({
      candidate: {
        id: `scene_${scene?.id ?? 0}_vt_${vtPlan.template.toLowerCase()}`,
        source: 'visual_treatment',
        templateOrType: vtPlan.template,
        content: getTreatmentText(vtPlan) || getCandidateHeadline(scene) || vtPlan.template,
        semanticPurpose: vtPlan.rationale || scene?.aiCreativeIntent?.visualPurpose || scene?.visual_intent || 'visual_treatment',
        priority: Math.max(61, 100 - candidates.length),
        startTimeSec: sceneStart + startAfterSec,
        endTimeSec: Math.min(sceneEnd, sceneStart + startAfterSec + vtDur),
        preferredPlacement: spatial?.recommendedPlacement,
        category: vtPlan.template === 'KEYWORD_POP' || vtPlan.template === 'CLAIM_CARD' ? 'compact_card' : 'large_card',
        maxAnimationScale: vtPlan.template === 'KEYWORD_POP' ? 1.12 : 1.05,
        supportsCompact: true,
      },
      vtPlan,
    });
  }

  let internalContent: InternalVisualDiagnostic['content'] | undefined;
  const brollFmt = scene?.brollFormat;
  if (brollFmt === 'typography' || brollFmt === 'motion_graphic' || brollFmt === 'data_card') {
    const { text: internalText, detail } = getInternalLayerContent(scene, brollFmt);
    internalContent = detail;
    candidates.push({
      candidate: {
        id: `scene_${scene?.id ?? 0}_internal_${brollFmt}`,
        source: 'internal_broll_format',
        templateOrType: brollFmt,
        content: internalText,
        semanticPurpose: scene?.typographySemanticPurpose || scene?.visualDecision || brollFmt,
        priority: 60,
        startTimeSec: sceneStart,
        endTimeSec: sceneEnd,
        preferredPlacement: spatial?.recommendedPlacement,
        category: 'compact_card',
        maxAnimationScale: 1.10,
        supportsCompact: true,
      },
      internalFormat: brollFmt,
    });
  }

  // Sort by priority descending (Single authority resolves highest priority candidate first)
  candidates.sort((a, b) => b.candidate.priority - a.candidate.priority);

  const visualLayers: UnifiedVisualLayerDecision[] = [];
  const approvedLayers: UnifiedVisualLayerDecision[] = [];

  let selectedTreatment: VisualTreatmentPlan | undefined;
  let treatmentLayout: ProgrammaticVisualLayout | undefined;
  for (const item of candidates) {
    const c = item.candidate;

    if (item.vtPlan) {
      if (selectedTreatment) continue;
      let candidatePlan = item.vtPlan;
      if (options?.programmaticLayouts && candidatePlan.params.type === 'CLAIM_CARD' && candidatePlan.params.verifiedBadge === 'VERIFIED EVIDENCE') {
        candidatePlan = { ...candidatePlan, params: { ...candidatePlan.params, verifiedBadge: 'INSIGHT', authorOrSource: undefined } };
      }
      const fitOptions: SpatialFitValidationOptions = {
        reservedCaptionRegion,
        occupiedWindows,
        sceneDurationSec: sceneDur,
        programmaticLayouts: options?.programmaticLayouts,
        allowProgrammaticReframe: options?.allowProgrammaticReframe,
      };
      let vtDecision = evaluateSingleVisualTreatment(scene, candidatePlan, fitOptions);
      const params = candidatePlan.params;
      if (!vtDecision.render && options?.programmaticLayouts && params?.type === 'KEYWORD_POP' &&
          params.supportingText && params.mainWord.trim() && params.mainWord.trim().split(/\s+/).length <= 3 &&
          String(scene.caption ?? '').toLowerCase().includes(params.mainWord.toLowerCase()) &&
          ['SEMANTIC_DUPLICATION_GUARD', 'SPATIAL_NO_SAFE_CORRIDOR', 'SPATIAL_HEAD_AND_CAPTION_CONFLICT', 'SPATIAL_SUBJECT_HEAD_CONFLICT',
            'SPATIAL_CAPTION_RESERVATION_CONFLICT', 'SPATIAL_PLATFORM_SAFE_ZONE_VIOLATION'].includes(vtDecision.suppressionReason ?? '')) {
        const compact = { ...candidatePlan, variant: 'COMPACT' as const, params: { ...params, supportingText: undefined } };
        const decision = evaluateSingleVisualTreatment(scene, compact, fitOptions);
        const alternatives: VisualAlternativeEvaluation[] = [
          ...(vtDecision.alternativesEvaluated ?? []), ...(decision.alternativesEvaluated ?? []),
          { strategy: 'SEMANTIC_COMPRESSION', accepted: decision.render, reason: decision.reason },
        ];
        if (decision.render) {
          candidatePlan = compact;
          vtDecision = { ...decision, strategy: 'SEMANTIC_COMPRESSION', alternativesEvaluated: alternatives,
            reason: 'Short transcript emphasis retained after removing redundant supporting text.' };
        } else vtDecision = { ...vtDecision, alternativesEvaluated: alternatives };
      }

      const vtDur = Math.max(0.6, Math.min(candidatePlan.duration || sceneDur, sceneDur - vtDecision.startAfterSec));
      const unifiedVt: UnifiedVisualLayerDecision = {
        id: c.id,
        source: 'visual_treatment',
        templateOrType: c.templateOrType,
        content: getTreatmentText(candidatePlan) || c.content,
        semanticPurpose: c.semanticPurpose,
        priority: c.priority,
        startTimeSec: sceneStart + vtDecision.startAfterSec,
        endTimeSec: Math.min(sceneEnd, sceneStart + vtDecision.startAfterSec + vtDur),
        startAfterSec: vtDecision.startAfterSec,
        durationSec: vtDur,
        placement: vtDecision.placement,
        spatialPlacement: vtDecision.render ? (vtDecision.spatialPlacement || 'upper') : 'suppressed',
        spatialAnchor: vtDecision.render ? vtDecision.spatialAnchor : undefined,
        spatialBounds: vtDecision.render ? vtDecision.spatialAnchor : undefined,
        variant: vtDecision.variant,
        maxAnimationScale: vtDecision.maxAnimationScale,
        estimatedBoundsUsed: vtDecision.estimatedBoundsUsed,
        strategy: vtDecision.strategy,
        render: vtDecision.render,
        suppressionReason: vtDecision.render ? undefined : vtDecision.suppressionReason,
        reason: vtDecision.reason,
        alternativesEvaluated: vtDecision.alternativesEvaluated,
      };

      visualLayers.push(unifiedVt);
      if (unifiedVt.render && unifiedVt.spatialAnchor) {
        selectedTreatment = candidatePlan;
        treatmentLayout = vtDecision.layout;
        approvedLayers.push(unifiedVt);
        occupiedWindows.push({
          label: c.id,
          bounds: expandRectByScale(unifiedVt.spatialAnchor, unifiedVt.maxAnimationScale || 1.05),
          startSec: unifiedVt.startAfterSec,
          endSec: Math.min(sceneDur, unifiedVt.startAfterSec + unifiedVt.durationSec),
        });
      }
      continue;
    }

    if (item.internalFormat) {
      const fmt = item.internalFormat;
      const programmatic = isContentBearingInternalBroll(fmt, scene);
      const minReadableDuration = 0.8;
      const hookDelay = profile?.hookFocalLockActive ? profile.hookFocalLockDurationSec || 1.2 : 0;
      const layerLimit = shared ? Math.max(1, shared.treatmentAvailability.maxConcurrentVisualLayers) : undefined;
      const competition = () => {
        for (const approved of approvedLayers) {
          if (approved.source !== 'visual_treatment') continue;
          const outcome = treatmentLayout?.mode === 'split' || treatmentLayout?.mode === 'cutaway' ? 'EXCLUSIVE_LAYOUT'
            : areVisualMessagesDuplicate(approved.content, c.content) ? 'SEMANTIC_DUPLICATION'
            : layerLimit !== undefined && approvedLayers.length >= layerLimit ? 'LAYER_LIMIT' : undefined;
          if (outcome) return { winner: approved, outcome } as const;
        }
      };
      const guardrails = [
        ['NO_INTERNAL_LAYER_CONTENT', 'CONTENT', () => !c.content, 'Internal visual layer skipped because no editorial content is available.'],
        ['CREATIVE_RESTRAINT', 'GUARDRAIL', () => programmatic && (scene.aiCreativeIntent?.visualRepresentation === 'CLEAN_TALKING_HEAD' ||
          scene.aiCreativeIntent?.visualNeed === 'NONE' || scene.aiCreativeIntent?.restraintRecommended), 'Creative intent reserves the scene for the presenter.'],
        ['STRONG_EMOTIONAL_AROLL', 'GUARDRAIL', () => programmatic && hasStrongBrollEmotion(scene.caption ?? '', scene.scores?.emotional_intensity, scene.role, scene.adRole),
          'Strong emotional delivery retains the presenter focus.'],
        ['READABLE_WINDOW_TOO_SHORT', 'GUARDRAIL', () => sceneDur - hookDelay < minReadableDuration,
          'Internal graphic cannot fit a readable interval after the focal lock.'],
        ['UNIFIED_WITH_APPROVED_VISUAL_TREATMENT', 'ARBITRATION', () => Boolean(competition()),
          'Internal visual layer suppressed because unified Composition Engine approved a higher-priority visual treatment for this scene.'],
        ['DUPLICATE_UPPER_TEXT_WITH_HEADLINE', 'GUARDRAIL', () => headlineDecision.render && headlineDecision.text &&
          areVisualMessagesDuplicate(headlineDecision.text, c.content), 'Internal visual layer suppressed because it repeats the approved headline message.'],
        ['DECORATIVE_MOTION_GRAPHICS_SUPPRESSED', 'GUARDRAIL', () => profile && ['motion_graphic', 'typography'].includes(fmt) && !programmatic &&
          isElementSuppressed('DECORATIVE_MOTION_GRAPHICS', profile), 'Composition profile suppressed decorative motion graphics / typography in this scene.'],
        ['CTA_PROTECTION_ACTIVE', 'GUARDRAIL', () => profile && shared && shared.ctaProtection.active, shared?.ctaProtection.reason ?? ''],
      ] as const;
      const blockedAt = guardrails.findIndex(([, , applies]) => applies());
      const blocked = guardrails[blockedAt];
      const preSuppressReason = blocked?.[0];
      const preReason = blocked?.[3];
      const competed = preSuppressReason === 'UNIFIED_WITH_APPROVED_VISUAL_TREATMENT' ? competition() : undefined;
      const diagnostics: InternalVisualDiagnostic = {
        sceneId: scene?.id ?? 0, candidateId: c.id, format: fmt, content: internalContent!,
        suppression: blocked ? { code: blocked[0], stage: blocked[1] } : undefined,
        guardrails: guardrails.map(([code, stage, applies], index) => ({
          code, outcome: blockedAt < 0 || index < blockedAt ? 'PASSED' : index === blockedAt ? 'BLOCKED'
            : stage !== 'ARBITRATION' && code !== 'DUPLICATE_UPPER_TEXT_WITH_HEADLINE' && applies()
              ? 'WOULD_APPLY' : 'NOT_EVALUATED',
        })),
        measurements: { sceneSeconds: sceneDur, hookDelaySeconds: hookDelay, minReadableSeconds: minReadableDuration,
          remainingSeconds: sceneDur - hookDelay, emotionalIntensity: scene.scores?.emotional_intensity, layerLimit,
          approvedLayers: approvedLayers.length },
        arbitration: competed ? {
          winnerId: competed.winner.id, loserId: c.id, outcome: competed.outcome,
          competitors: candidates.map(({ candidate }) => ({ id: candidate.id, type: candidate.templateOrType, priority: candidate.priority })),
        } : undefined,
      };

      if (preSuppressReason) {
        diagnostics.guardrails.push({ code: 'ADAPTIVE_SPATIAL_FIT', outcome: 'NOT_EVALUATED' });
        visualLayers.push({
          id: c.id,
          diagnostics,
          source: 'internal_broll_format',
          templateOrType: fmt,
          content: c.content,
          semanticPurpose: c.semanticPurpose,
          priority: c.priority,
          startTimeSec: sceneStart,
          endTimeSec: sceneEnd,
          startAfterSec: 0,
          durationSec: 0,
          spatialPlacement: 'suppressed',
          variant: 'COMPACT',
          maxAnimationScale: c.maxAnimationScale,
          estimatedBoundsUsed: true,
          strategy: 'SUPPRESSED',
          render: false,
          suppressionReason: preSuppressReason,
          reason: preReason,
        });
        continue;
      }

      const fit = resolveAdaptiveSpatialFit(spatial, spatial?.recommendedPlacement, c.content, 'compact_card', {
        reservedCaptionRegion,
        occupiedWindows,
        variant: 'BOLD',
        supportsCompact: true,
        maxAnimationScale: c.maxAnimationScale,
        baseStartAfterSec: hookDelay,
        sceneDurationSec: sceneDur,
        minReadableDurationSec: minReadableDuration,
      });

      const approved = fit.placement !== 'suppressed' && Boolean(fit.anchor) && sceneDur - fit.startAfterSec >= minReadableDuration;
      const startAfter = fit.startAfterSec;
      const durSec = approved ? sceneDur - startAfter : 0;

      diagnostics.guardrails.push({ code: 'ADAPTIVE_SPATIAL_FIT', outcome: approved ? 'PASSED' : 'BLOCKED' });
      if (!approved) diagnostics.suppression = { stage: 'SPATIAL', code: fit.suppressionReason || 'SPATIAL_NO_SAFE_CORRIDOR' };
      const unifiedInternal: UnifiedVisualLayerDecision = {
        diagnostics,
        id: c.id,
        source: 'internal_broll_format',
        templateOrType: fmt,
        content: c.content,
        semanticPurpose: c.semanticPurpose,
        priority: c.priority,
        startTimeSec: sceneStart + startAfter,
        endTimeSec: Math.min(sceneEnd, sceneStart + startAfter + durSec),
        startAfterSec: startAfter,
        durationSec: durSec,
        placement: approved ? toTreatmentPlacement(toCompositionRegion(fit.placement)) : 'UPPER_THIRD',
        spatialPlacement: approved ? fit.placement : 'suppressed',
        spatialAnchor: approved ? fit.anchor : undefined,
        spatialBounds: approved ? fit.anchor : undefined,
        variant: fit.variant,
        maxAnimationScale: fit.fit.maxAnimationScale,
        estimatedBoundsUsed: fit.fit.estimatedBoundsUsed,
        strategy: fit.strategy,
        render: approved,
        suppressionReason: approved ? undefined : (fit.suppressionReason || 'SPATIAL_NO_SAFE_CORRIDOR'),
        reason: approved
          ? `Internal visual layer [${fmt}] placed via [${fit.strategy}] in [${fit.placement}].`
          : `Internal visual layer [${fmt}] suppressed after adaptive A->B->C->D check: ${fit.fit.reason}`,
        alternativesEvaluated: fit.alternativesEvaluated,
      };

      visualLayers.push(unifiedInternal);
      if (unifiedInternal.render && unifiedInternal.spatialAnchor) {
        approvedLayers.push(unifiedInternal);
        occupiedWindows.push({
          label: c.id,
          bounds: expandRectByScale(unifiedInternal.spatialAnchor, unifiedInternal.maxAnimationScale || 1.1),
          startSec: unifiedInternal.startAfterSec,
          endSec: Math.min(sceneDur, unifiedInternal.startAfterSec + unifiedInternal.durationSec),
        });
      }
    }
  }

  // Project legacy fields strictly from unified visualLayers decision
  const vtLayer = approvedLayers.find((l) => l.source === 'visual_treatment') ??
    visualLayers.find((l) => l.source === 'visual_treatment');
  const elapsed = getSceneElapsed(scene, options?.currentTime);
  const temporalWait = vtLayer && vtLayer.render && elapsed !== undefined && elapsed < vtLayer.startAfterSec;

  const visualTreatment: VisualTreatmentLayerDecision = vtLayer
    ? {
        render: temporalWait ? false : vtLayer.render,
        startAfterSec: vtLayer.startAfterSec,
        placement: vtLayer.placement || 'CENTER',
        spatialPlacement: vtLayer.spatialPlacement,
        spatialAnchor: vtLayer.spatialAnchor,
        variant: vtLayer.variant,
        maxAnimationScale: vtLayer.maxAnimationScale,
        estimatedBoundsUsed: vtLayer.estimatedBoundsUsed,
        strategy: vtLayer.strategy,
        suppressionReason: temporalWait ? 'TEMPORAL_HOOK_OWNERSHIP_ACTIVE' : vtLayer.suppressionReason,
        reason: temporalWait
          ? 'Layer waits until its approved temporal separation window begins.'
          : vtLayer.reason,
        alternativesEvaluated: vtLayer.alternativesEvaluated,
      }
    : {
        render: false,
        startAfterSec: 0,
        placement: 'CENTER',
        spatialPlacement: 'suppressed',
        strategy: 'SUPPRESSED',
        suppressionReason: 'NO_VISUAL_TREATMENT',
        reason: 'No visual treatment is available for this frame.',
      };

  const internalLayer = visualLayers.find((l) => l.source === 'internal_broll_format');
  const internalVisualLayer = internalLayer
    ? {
        layerId: internalLayer.id,
        brollFormat: (internalLayer.templateOrType as SceneEditPlan['brollFormat']) || 'none',
        content: internalLayer.content,
        render: internalLayer.render,
        startAfterSec: internalLayer.startAfterSec,
        durationSec: internalLayer.durationSec,
        spatialPlacement: internalLayer.spatialPlacement,
        spatialAnchor: internalLayer.spatialAnchor,
        variant: internalLayer.variant,
        maxAnimationScale: internalLayer.maxAnimationScale,
        estimatedBoundsUsed: internalLayer.estimatedBoundsUsed,
        strategy: internalLayer.strategy,
        suppressionReason: internalLayer.suppressionReason,
        reason: internalLayer.reason,
        alternativesEvaluated: internalLayer.alternativesEvaluated,
      }
    : {
        brollFormat: (scene?.brollFormat || 'none') as NonNullable<SceneEditPlan['brollFormat']>,
        content: undefined,
        render: false,
        startAfterSec: 0,
        durationSec: 0,
        spatialPlacement: 'suppressed' as const,
        strategy: 'SUPPRESSED' as const,
        suppressionReason: 'NO_INTERNAL_LAYER',
        reason: 'No approved renderable internal visual layer.',
      };

  return {
    headline: headlineDecision,
    visualLayers,
    treatmentCandidates: candidates.filter((item) => item.vtPlan).map((item) => item.candidate),
    selectedTreatment,
    selectedTreatmentId: vtLayer?.render ? vtLayer.id : undefined,
    treatmentLayout,
    visualTreatment,
    internalVisualLayer,
  };
}

export function getVisualTreatmentCompositionDecision(
  scene: Partial<SceneEditPlan> | any,
  plan?: VisualTreatmentPlan,
  currentTime?: number,
  options?: SpatialFitValidationOptions
): VisualTreatmentLayerDecision {
  const explicitNull = scene?.finalRenderContract?.visualTreatment?.plan === null;
  if (!scene || !plan || plan.family === 'TALKING_HEAD' || explicitNull) {
    return {
      render: false,
      startAfterSec: 0,
      placement: 'CENTER',
      spatialPlacement: 'suppressed',
      strategy: 'SUPPRESSED',
      suppressionReason: explicitNull ? 'CONTRACT_EXPLICIT_NULL' : 'NO_VISUAL_TREATMENT',
      reason: explicitNull ? 'Final contract explicitly suppresses visual treatment.' : 'No visual treatment is available for this frame.',
    };
  }

  // If scene already has an approved unified contract decision for this treatment and no explicit custom occupied regions were passed, honor it cleanly
  if (
    scene.finalRenderContract?.visualTreatment &&
    !options?.occupiedRegions &&
    !options?.occupiedWindows &&
    scene.finalRenderContract.visualTreatment.plan?.template === plan.template &&
    (plan.params.type !== 'CTA_ACTION' ||
      isGroundedCtaAction(plan.params.actionButtonText, scene.caption ?? '', scene.aiCreativeIntent))
  ) {
    const cvt = scene.finalRenderContract.visualTreatment;
    const elapsed = getSceneElapsed(scene, currentTime);
    if (cvt.render && elapsed !== undefined && elapsed < (cvt.startAfterSec || 0)) {
      return {
        render: false,
        startAfterSec: cvt.startAfterSec || 0,
        placement: cvt.placement || plan.placement,
        spatialPlacement: cvt.spatialPlacement,
        spatialAnchor: cvt.spatialAnchor,
        variant: cvt.variant,
        maxAnimationScale: cvt.maxAnimationScale,
        estimatedBoundsUsed: cvt.estimatedBoundsUsed,
        strategy: cvt.strategy,
        suppressionReason: 'TEMPORAL_HOOK_OWNERSHIP_ACTIVE',
        reason: 'Layer waits until its approved temporal separation window begins.',
        alternativesEvaluated: cvt.alternativesEvaluated,
      };
    }
    return {
      render: cvt.render,
      startAfterSec: cvt.startAfterSec || 0,
      placement: cvt.placement || plan.placement,
      spatialPlacement: cvt.spatialPlacement,
      spatialAnchor: cvt.spatialAnchor,
      variant: cvt.variant,
      maxAnimationScale: cvt.maxAnimationScale,
      estimatedBoundsUsed: cvt.estimatedBoundsUsed,
      strategy: cvt.strategy,
      suppressionReason: cvt.suppressionReason,
      reason: cvt.reason,
      alternativesEvaluated: cvt.alternativesEvaluated,
    };
  }

  const decision = evaluateSingleVisualTreatment(scene, plan, options);
  const elapsed = getSceneElapsed(scene, currentTime);
  if (decision.render && elapsed !== undefined && elapsed < decision.startAfterSec) {
    return {
      ...decision,
      render: false,
      suppressionReason: 'TEMPORAL_HOOK_OWNERSHIP_ACTIVE',
      reason: 'Layer waits until its approved temporal separation window begins.',
    };
  }
  return decision;
}

export function shouldRenderVisualTreatmentLayer(
  scene: Partial<SceneEditPlan> | any,
  plan?: VisualTreatmentPlan,
  currentTime?: number
): boolean {
  return getVisualTreatmentCompositionDecision(scene, plan, currentTime).render;
}

export function getVisualTreatmentTimingOffsetSec(
  scene: Partial<SceneEditPlan> | any,
  plan?: VisualTreatmentPlan
): number {
  return getVisualTreatmentCompositionDecision(scene, plan).startAfterSec;
}

/**
 * Resolves effective caption treatment ('NORMAL' | 'COMPACT' | 'SUBDUED' | 'EMPHASIZED' | 'MINIMAL')
 */
export function getEffectiveCaptionTreatment(
  scene: Partial<SceneEditPlan> | any
): CaptionTreatment {
  return scene?.composition_profile?.captionTreatment || 'NORMAL';
}

