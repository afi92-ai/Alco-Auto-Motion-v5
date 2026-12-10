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
} from '../types';
import type { VisualTreatmentPlan, TreatmentPlacement } from '../visualTreatments/types';
import { getPublicHeadline } from '../utils/headlineSanitizer';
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
  maxAnimationScale?: number;
  estimatedBoundsUsed?: boolean;
  suppressionReason?: string;
  reason: string;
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
    !ctaActive &&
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
  const hasUpperHeadline = Boolean(scene.hookText || scene.headline);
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

function hasDuplicateSemanticText(scene: Partial<SceneEditPlan> | any, plan?: VisualTreatmentPlan): boolean {
  const treatmentText = getTreatmentText(plan);
  if (!treatmentText) return false;

  const comparisonTexts = [
    getPublicHeadline(scene),
    scene.typographyEmphasisText,
    scene.finalRenderContract?.headline?.text,
    scene.caption,
  ].filter(Boolean).map((text) => String(text).toLowerCase());

  const treatmentWords = new Set(treatmentText.split(/\s+/).filter((w) => w.length >= 4));
  if (treatmentWords.size === 0) return false;

  return comparisonTexts.some((text) => {
    const words = text.split(/\s+/).filter((w) => w.length >= 4);
    if (words.length === 0) return false;
    const overlaps = words.filter((w) => treatmentWords.has(w)).length;
    const overlapRatio = overlaps / Math.max(1, Math.min(words.length, treatmentWords.size));
    return overlaps >= Math.min(2, words.length) || overlapRatio >= 0.72;
  });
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

export interface SpatialFitValidationOptions {
  maxAnimationScale?: number;
  reservedCaptionRegion?: NormalizedRect;
  occupiedRegions?: NormalizedRect[];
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
  reason: string;
} {
  const maxScale = options?.maxAnimationScale ?? (category === 'headline' ? 1.18 : 1.05);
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
      reason: 'No validated negative-space anchor is available.',
    };
  }

  const fontHeightPct = category === 'headline' ? 5.0 : category === 'compact_card' ? 4.4 : 5.6;
  const maxCharsPerLine = Math.max(8, Math.floor(anchor.width * (category === 'headline' ? 1.35 : 1.05)));
  const estimatedLines = clean ? Math.max(1, Math.ceil(clean.length / maxCharsPerLine)) : 1;
  const requiredHeight = clean ? estimatedLines * fontHeightPct + (category === 'large_card' ? 6 : 3.5) : anchor.height;
  const fitsWidth = !clean || clean.length <= maxCharsPerLine * (category === 'headline' ? 2 : 4);
  const fitsHeight = requiredHeight <= anchor.height + 0.5;

  // Use conservative approved bounds inside candidate anchor
  const boundedHeight = Math.min(anchor.height, Math.max(Math.min(anchor.height, 9), Number(requiredHeight.toFixed(1))));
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
    reason: `Estimated ${category} fit (scale ${maxScale.toFixed(2)}x): chars=${clean.length}, lines=${estimatedLines}, region=${Math.round(anchor.width)}x${Math.round(anchor.height)}%, requiredH=${Math.round(requiredHeight)}%, platformSafe=${platformSafeZonePassed}, subjectClear=${subjectSafeZonePassed}, captionClear=${captionClearancePassed}, layerClear=${layerOverlapFree}.`,
  };
}

function getFallbackCandidates(reservedCaption?: NormalizedRect): Array<{ region: SpatialRegionId; bounds: NormalizedRect }> {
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

function findValidatedAnchor(
  spatial: SubjectSpatialAnalysis | undefined,
  preferred: SpatialRegionId | undefined,
  text: string,
  category: 'headline' | 'compact_card' | 'large_card',
  options?: SpatialFitValidationOptions
): { placement: SpatialRegionId; anchor?: NormalizedRect; fit: ReturnType<typeof estimateTextFit> } {
  const maxScale = options?.maxAnimationScale ?? (category === 'headline' ? 1.18 : 1.05);
  const reservedCaption = options?.reservedCaptionRegion ?? spatial?.reservedCaptionRegion;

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
      ].filter(Boolean) as SpatialRegionId[]
    )
  );

  let lastReason = 'No spatial candidate available.';
  for (const placement of candidateRegions) {
    if (placement === 'suppressed') continue;
    const region = availableSpaces.find((space) => space.region === placement);
    if (!region) continue;
    const fit = estimateTextFit(text, region.bounds, category, spatial, {
      ...options,
      maxAnimationScale: maxScale,
      reservedCaptionRegion: reservedCaption,
    });
    lastReason = fit.reason;
    if (fit.fits && fit.approvedBounds) {
      return { placement, anchor: fit.approvedBounds, fit };
    }
  }

  return {
    placement: 'suppressed',
    anchor: undefined,
    fit: {
      fits: false,
      maxAnimationScale: maxScale,
      estimatedBoundsUsed: true,
      platformSafeZonePassed: false,
      subjectSafeZonePassed: !spatial?.is_talking_head,
      captionClearancePassed: false,
      layerOverlapFree: false,
      reason: `No valid spatial corridor fits ${category} without violating head protection, caption reservation, layer overlap, or platform safe zone. Last check: ${lastReason}`,
    },
  };
}

export function getHeadlineCompositionDecision(
  scene: Partial<SceneEditPlan> | any,
  options?: SpatialFitValidationOptions
): {
  render: boolean;
  spatialPlacement?: SpatialRegionId;
  spatialAnchor?: NormalizedRect;
  maxAnimationScale?: number;
  estimatedBoundsUsed?: boolean;
  suppressionReason?: string;
  reason: string;
} {
  const headline = getPublicHeadline(scene);
  if (!headline) {
    return { render: false, suppressionReason: 'NO_HEADLINE_TEXT', reason: 'No public headline text is available.' };
  }

  const spatial: SubjectSpatialAnalysis | undefined = scene?.composition_profile?.spatialAnalysis || scene?.spatial_analysis;
  const reservedCaptionRegion =
    options?.reservedCaptionRegion ||
    spatial?.reservedCaptionRegion ||
    buildReservedCaptionRegion(scene, false, Boolean(scene?.visual_evidence), Boolean(scene?.broll));

  const fit = findValidatedAnchor(spatial, spatial?.recommendedPlacement || 'upper', headline, 'headline', {
    ...options,
    maxAnimationScale: options?.maxAnimationScale ?? 1.18,
    reservedCaptionRegion,
  });

  if (fit.placement === 'suppressed' || !fit.anchor) {
    const suppressionReason = `SPATIAL_NO_SAFE_CORRIDOR: ${fit.fit.reason}`;
    return {
      render: false,
      spatialPlacement: 'suppressed',
      maxAnimationScale: fit.fit.maxAnimationScale,
      estimatedBoundsUsed: fit.fit.estimatedBoundsUsed,
      suppressionReason,
      reason: `Spatial Ownership Guard: Headline suppressed because no candidate cleared subject head, active caption reservation, layer bounds, and frame safe zone. ${fit.fit.reason}`,
    };
  }

  return {
    render: true,
    spatialPlacement: fit.placement,
    spatialAnchor: fit.anchor,
    maxAnimationScale: fit.fit.maxAnimationScale,
    estimatedBoundsUsed: fit.fit.estimatedBoundsUsed,
    reason: spatial?.is_talking_head
      ? `Headline placed in heuristic subject-protected negative space clear of caption & frame borders. ${fit.fit.reason}`
      : `Headline placed in caption-safe and platform-safe anchor [${fit.placement}]. ${fit.fit.reason}`,
  };
}

export function getVisualTreatmentCompositionDecision(
  scene: Partial<SceneEditPlan> | any,
  plan?: VisualTreatmentPlan,
  currentTime?: number,
  options?: SpatialFitValidationOptions
): VisualTreatmentLayerDecision {
  if (!scene || !plan || plan.family === 'TALKING_HEAD') {
    return {
      render: false,
      startAfterSec: 0,
      placement: 'CENTER',
      suppressionReason: 'NO_VISUAL_TREATMENT',
      reason: 'No visual treatment is available for this frame.',
    };
  }

  const profile = scene.composition_profile as SceneCompositionProfile | undefined;
  const shared = profile ? (profile.sharedComposition || buildSharedCompositionContract(profile)) : undefined;

  if (profile && shared && (!shared.treatmentAvailability.allowed || isElementSuppressed('VISUAL_TREATMENT', profile))) {
    return {
      render: false,
      startAfterSec: shared.treatmentAvailability.startAfterSec,
      placement: plan.placement,
      suppressionReason: 'COMPOSITION_SUPPRESSED',
      reason: shared.treatmentAvailability.reason,
    };
  }

  if (profile && shared && shared.ctaProtection.active && plan.template !== 'CTA_ACTION') {
    return {
      render: false,
      startAfterSec: 0,
      placement: plan.placement,
      suppressionReason: 'CTA_PROTECTION_ACTIVE',
      reason: shared.ctaProtection.reason,
    };
  }

  const spatial: SubjectSpatialAnalysis | undefined = profile?.spatialAnalysis || scene.spatial_analysis;
  const reservedCaptionRegion =
    options?.reservedCaptionRegion ||
    spatial?.reservedCaptionRegion ||
    buildReservedCaptionRegion(scene, false, Boolean(scene?.visual_evidence), Boolean(scene?.broll));

  const treatmentText = getTreatmentText(plan) || getPublicHeadline(scene) || plan.template;
  const treatmentCategory = plan.template === 'KEYWORD_POP' || plan.template === 'CLAIM_CARD'
    ? 'compact_card'
    : 'large_card';
  const maxScale = plan.template === 'KEYWORD_POP' ? 1.12 : 1.05;

  const validatedTreatmentRegion = findValidatedAnchor(
    spatial,
    spatial?.recommendedPlacement,
    treatmentText,
    treatmentCategory,
    {
      ...options,
      maxAnimationScale: maxScale,
      reservedCaptionRegion,
    }
  );

  if (validatedTreatmentRegion.placement === 'suppressed' || !validatedTreatmentRegion.anchor) {
    return {
      render: false,
      startAfterSec: 0,
      placement: 'CENTER',
      spatialPlacement: 'suppressed',
      maxAnimationScale: validatedTreatmentRegion.fit.maxAnimationScale,
      estimatedBoundsUsed: validatedTreatmentRegion.fit.estimatedBoundsUsed,
      suppressionReason: 'SPATIAL_NO_SAFE_CORRIDOR',
      reason: `Spatial Ownership Guard: Visual treatment suppressed because no region clears protected subject, caption zone, active headline, and platform safe zone. ${validatedTreatmentRegion.fit.reason}`,
    };
  }

  if (spatial?.isCloseUpOrDominant && (plan.template === 'ANIMATED_LIST' || plan.template === 'ICON_NETWORK' || plan.template === 'BEFORE_AFTER')) {
    return {
      render: false,
      startAfterSec: 0,
      placement: 'LOWER_THIRD',
      spatialPlacement: 'suppressed',
      maxAnimationScale: maxScale,
      estimatedBoundsUsed: true,
      suppressionReason: 'DOMINANT_TALKING_HEAD_PROTECTION',
      reason: 'Subject-Aware Protection: Dominant close-up talent requires clean talking-head delivery without large occluding graphics.',
    };
  }

  const hasUpperHeadline = profile ? (profile.headlinePriority !== 'SUPPRESSED' && Boolean(getPublicHeadline(scene))) : Boolean(getPublicHeadline(scene));
  const textHeavy = isTextHeavyTreatment(plan);
  const duplicateText = hasDuplicateSemanticText(scene, plan);
  const startAfterSec = shared
    ? (hasUpperHeadline && textHeavy
        ? Math.max(shared.treatmentAvailability.startAfterSec, profile?.hookFocalLockDurationSec || 0)
        : shared.treatmentAvailability.startAfterSec)
    : 0;
  const elapsed = getSceneElapsed(scene, currentTime);

  if (elapsed !== undefined && elapsed < startAfterSec) {
    return {
      render: false,
      startAfterSec,
      placement: toTreatmentPlacement(toCompositionRegion(validatedTreatmentRegion.placement)),
      spatialPlacement: validatedTreatmentRegion.placement,
      spatialAnchor: validatedTreatmentRegion.anchor,
      maxAnimationScale: validatedTreatmentRegion.fit.maxAnimationScale,
      estimatedBoundsUsed: validatedTreatmentRegion.fit.estimatedBoundsUsed,
      suppressionReason: 'TEMPORAL_HOOK_OWNERSHIP_ACTIVE',
      reason: 'Hook temporal ownership is active; visual treatment waits until the focal lock releases.',
    };
  }

  if (duplicateText && hasUpperHeadline && profile?.talkingHeadPriority === 'PRIMARY') {
    return {
      render: false,
      startAfterSec,
      placement: toTreatmentPlacement(toCompositionRegion(validatedTreatmentRegion.placement)),
      spatialPlacement: 'suppressed',
      maxAnimationScale: validatedTreatmentRegion.fit.maxAnimationScale,
      estimatedBoundsUsed: validatedTreatmentRegion.fit.estimatedBoundsUsed,
      suppressionReason: 'DUPLICATE_UPPER_TEXT_WITH_TALKING_HEAD',
      reason: 'Text-heavy treatment duplicates the upper headline while talking-head delivery is primary.',
    };
  }

  if (duplicateText && textHeavy) {
    return {
      render: false,
      startAfterSec,
      placement: toTreatmentPlacement(toCompositionRegion(validatedTreatmentRegion.placement)),
      spatialPlacement: 'suppressed',
      maxAnimationScale: validatedTreatmentRegion.fit.maxAnimationScale,
      estimatedBoundsUsed: validatedTreatmentRegion.fit.estimatedBoundsUsed,
      suppressionReason: 'SEMANTIC_DUPLICATION_GUARD',
      reason: 'Semantic occupancy guard: text-oriented treatment duplicates caption or approved editorial typography.',
    };
  }

  const resolvedPlacement: TreatmentPlacement = toTreatmentPlacement(toCompositionRegion(validatedTreatmentRegion.placement));

  return {
    render: true,
    startAfterSec,
    placement: resolvedPlacement,
    spatialPlacement: validatedTreatmentRegion.placement,
    spatialAnchor: validatedTreatmentRegion.anchor,
    maxAnimationScale: validatedTreatmentRegion.fit.maxAnimationScale,
    estimatedBoundsUsed: validatedTreatmentRegion.fit.estimatedBoundsUsed,
    reason: startAfterSec > 0
      ? `Visual treatment is allowed after the hook-owned opening window. ${validatedTreatmentRegion.fit.reason}`
      : `Visual treatment placed in validated spatial corridor [${validatedTreatmentRegion.placement}]. ${validatedTreatmentRegion.fit.reason}`,
  };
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

