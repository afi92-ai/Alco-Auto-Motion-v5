/**
 * ALCO AUTO MOTION V5 — SUBJECT-AWARE COMPOSITION & SPATIAL ANALYSIS FOUNDATION
 *
 * Replaces fixed/generic talking-head safe zone assumptions with true spatial analysis:
 * - Detects Subject / Head / Face regions with protected clearance buffers
 * - Computes available negative spaces across frame (upper, upper-left, upper-right, side-left, side-right, lower-safe)
 * - Identifies dominant/close-up framing where talent fills the frame, prioritizing clean delivery
 * - Selects dynamic placement anchors for typography, visual treatments, and evidence badges
 */

import {
  TalkingHeadFraming,
  BRollItem,
  VisualEvidenceCard,
  SceneEditPlan,
  SubjectSpatialAnalysis,
  NegativeSpaceRegion,
  NormalizedRect,
  SpatialRegionId,
} from '../types';
import { calculateCaptionLineWrapping, resolveCaptionAdaptivePosition } from './captionEngine';

/**
 * Computes bounding rectangle intersection area
 */
export function calculateRectOverlapArea(a: NormalizedRect, b: NormalizedRect): number {
  const xOverlap = Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x));
  const yOverlap = Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
  return xOverlap * yOverlap;
}

/**
 * Checks if a candidate rect safely avoids the protected subject/head region
 */
export function isRectClearOfProtectedZone(
  candidate: NormalizedRect,
  protectedZone: NormalizedRect,
  toleranceArea: number = 0
): boolean {
  const overlap = calculateRectOverlapArea(candidate, protectedZone);
  return overlap <= toleranceArea;
}

function shrinkRectByPadding(rect: NormalizedRect, padding: number): NormalizedRect {
  return {
    x: Math.max(0, rect.x + padding),
    y: Math.max(0, rect.y + padding),
    width: Math.max(0, rect.width - padding * 2),
    height: Math.max(0, rect.height - padding * 2),
  };
}

/**
 * Computes conservative normalized 0..100 caption reservation bounds when captions are active.
 * Respects adaptive placement (LOWER / CENTER-LOW / UPPER-LOW), line count, font size, and breathing clearance.
 */
export function buildReservedCaptionRegion(
  scene?: Partial<SceneEditPlan> | any,
  hasUpperHeadline: boolean = false,
  hasVisualEvidence: boolean = false,
  hasBroll: boolean = false
): NormalizedRect | undefined {
  const cleanCaption = String(scene?.caption || '').replace(/\s+/g, ' ').trim();
  if (!cleanCaption) return undefined;

  const position =
    scene?.caption_adaptive_position ||
    resolveCaptionAdaptivePosition(scene, hasUpperHeadline, hasVisualEvidence, hasBroll);

  const lines = calculateCaptionLineWrapping(cleanCaption, 3, false);
  const lineCount = Math.max(1, Math.min(3, lines.length || (cleanCaption.split(/\s+/).length > 3 ? 2 : 1)));
  const fontPt = Number(scene?.caption_font_size_pt || 42);
  const fontScaleFactor = fontPt > 44 ? 1.1 : fontPt < 36 ? 0.9 : 1.0;

  // Height includes 2-3% padding box + vertical clearance above caption text
  const rawHeight = (lineCount === 1 ? 13 : lineCount === 2 ? 18 : 22) * fontScaleFactor;
  const height = Math.round(Math.min(26, Math.max(12, rawHeight)) * 10) / 10;

  let y = 74;
  if (position === 'UPPER-LOW' || position === 'UPPER_LOW') {
    y = Math.max(46, Math.round((62 - height) * 10) / 10);
  } else if (position === 'CENTER-LOW' || position === 'CENTER_LOW') {
    y = Math.max(54, Math.round((76 - height) * 10) / 10);
  } else {
    // LOWER spans both Preview (~bottom-12..16 + padding) and ASS (~y:72..92)
    y = Math.max(66, Math.round((91 - height) * 10) / 10);
  }

  return {
    x: 6,
    y,
    width: 88,
    height,
  };
}

function pushValidatedNegativeSpace(
  regions: NegativeSpaceRegion[],
  candidate: NegativeSpaceRegion,
  headProtectedRegion: NormalizedRect,
  clearancePadding: number,
  isTalkingHead: boolean,
  reservedCaptionRegion?: NormalizedRect
): void {
  if (reservedCaptionRegion && reservedCaptionRegion.width > 0 && reservedCaptionRegion.height > 0) {
    const captionWithClearance: NormalizedRect = {
      x: Math.max(0, reservedCaptionRegion.x - 1),
      y: Math.max(0, reservedCaptionRegion.y - 2),
      width: Math.min(100, reservedCaptionRegion.width + 2),
      height: Math.min(100, reservedCaptionRegion.height + 3),
    };
    if (calculateRectOverlapArea(candidate.bounds, captionWithClearance) > 0) {
      return;
    }
  }

  if (!isTalkingHead || headProtectedRegion.width <= 0 || headProtectedRegion.height <= 0) {
    regions.push(candidate);
    return;
  }

  const protectedWithClearance: NormalizedRect = {
    x: Math.max(0, headProtectedRegion.x - clearancePadding),
    y: Math.max(0, headProtectedRegion.y - clearancePadding),
    width: Math.min(100, headProtectedRegion.width + clearancePadding * 2),
    height: Math.min(100, headProtectedRegion.height + clearancePadding * 2),
  };
  const overlapArea = calculateRectOverlapArea(candidate.bounds, protectedWithClearance);
  if (overlapArea > 0) {
    return;
  }

  regions.push({
    ...candidate,
    bounds: shrinkRectByPadding(candidate.bounds, Math.min(2, clearancePadding / 2)),
    score: Math.round(candidate.score * 100) / 100,
    description: `${candidate.description} Heuristic subject-protected rectangle verified clear of estimated head region and active caption zone.`,
  });
}

/**
 * Evaluates candidate negative space regions based on talent spatial occupancy
 */
export function computeNegativeSpaceRegions(
  subjectBounds: NormalizedRect,
  headProtectedRegion: NormalizedRect,
  occupancyRatio: number,
  cropX: number,
  reservedCaptionRegion?: NormalizedRect
): NegativeSpaceRegion[] {
  const regions: NegativeSpaceRegion[] = [];
  const isTalkingHead = headProtectedRegion.width > 0 && headProtectedRegion.height > 0;
  const clearancePadding = isTalkingHead ? 4 : 0;

  // 1. Upper Center Negative Space (Y: 5% - 22%, X: 15% - 85%)
  const upperHeadroom = headProtectedRegion.y;
  const upperScore = upperHeadroom >= 16
    ? Math.min(0.95, 0.70 + (upperHeadroom / 40))
    : upperHeadroom >= 10
    ? 0.75
    : 0.40;

  pushValidatedNegativeSpace(regions, {
    region: 'upper',
    bounds: { x: 15, y: 5, width: 70, height: Math.min(18, Math.max(10, upperHeadroom - 2)) },
    areaRatio: 0.12,
    score: Math.round(upperScore * 100) / 100,
    suitableFor: ['headline', 'badge', 'card'],
    description: 'Top center negative space above speaker head with headroom clearance.',
  }, headProtectedRegion, clearancePadding, isTalkingHead, reservedCaptionRegion);

  // 2. Upper-Left Negative Space (Y: 6% - 30%, X: 4% - 44%)
  const leftClearance = headProtectedRegion.x;
  const upperLeftScore = cropX > 0 || leftClearance >= 32
    ? 0.92
    : leftClearance >= 24
    ? 0.82
    : 0.55;

  pushValidatedNegativeSpace(regions, {
    region: 'upper_left',
    bounds: { x: 4, y: 6, width: 40, height: 24 },
    areaRatio: 0.10,
    score: Math.round(upperLeftScore * 100) / 100,
    suitableFor: ['headline', 'badge', 'card'],
    description: 'Upper-left negative space corridor with strong horizontal clearance from speaker.',
  }, headProtectedRegion, clearancePadding, isTalkingHead, reservedCaptionRegion);

  // 3. Upper-Right Negative Space (Y: 6% - 30%, X: 56% - 96%)
  const rightClearance = 100 - (headProtectedRegion.x + headProtectedRegion.width);
  const upperRightScore = cropX < 0 || rightClearance >= 32
    ? 0.92
    : rightClearance >= 24
    ? 0.82
    : 0.55;

  pushValidatedNegativeSpace(regions, {
    region: 'upper_right',
    bounds: { x: 56, y: 6, width: 40, height: 24 },
    areaRatio: 0.10,
    score: Math.round(upperRightScore * 100) / 100,
    suitableFor: ['headline', 'badge', 'card'],
    description: 'Upper-right negative space corridor with strong horizontal clearance from speaker.',
  }, headProtectedRegion, clearancePadding, isTalkingHead, reservedCaptionRegion);

  // 4. Side-Left Negative Space (Y: 24% - 56%, X: 4% - 38%)
  const sideLeftScore = subjectBounds.x >= 32
    ? 0.88
    : subjectBounds.x >= 22
    ? 0.72
    : 0.35;

  pushValidatedNegativeSpace(regions, {
    region: 'side_left',
    bounds: { x: 4, y: 24, width: 34, height: 32 },
    areaRatio: 0.11,
    score: Math.round(sideLeftScore * 100) / 100,
    suitableFor: ['card', 'badge'],
    description: 'Mid-height flank on the left side of talent.',
  }, headProtectedRegion, clearancePadding, isTalkingHead, reservedCaptionRegion);

  // 5. Side-Right Negative Space (Y: 24% - 56%, X: 62% - 96%)
  const sideRightEdge = subjectBounds.x + subjectBounds.width;
  const sideRightScore = sideRightEdge <= 68
    ? 0.88
    : sideRightEdge <= 78
    ? 0.72
    : 0.35;

  pushValidatedNegativeSpace(regions, {
    region: 'side_right',
    bounds: { x: 62, y: 24, width: 34, height: 32 },
    areaRatio: 0.11,
    score: Math.round(sideRightScore * 100) / 100,
    suitableFor: ['card', 'badge'],
    description: 'Mid-height flank on the right side of talent.',
  }, headProtectedRegion, clearancePadding, isTalkingHead, reservedCaptionRegion);

  // 6. Lower Safe Zone (never overlaps active reservedCaptionRegion or protected head)
  const lowerSafeScore = occupancyRatio < 0.60 ? 0.90 : 0.75;
  const lowerSafeBounds: NormalizedRect = reservedCaptionRegion
    ? {
        x: 8,
        y: Math.max(54, Math.round((reservedCaptionRegion.y - 14) * 10) / 10),
        width: 84,
        height: 11,
      }
    : { x: 8, y: 70, width: 84, height: 14 };

  if (!reservedCaptionRegion || lowerSafeBounds.y + lowerSafeBounds.height <= reservedCaptionRegion.y - 2) {
    pushValidatedNegativeSpace(regions, {
      region: 'lower_safe',
      bounds: lowerSafeBounds,
      areaRatio: 0.10,
      score: Math.round(lowerSafeScore * 100) / 100,
      suitableFor: ['card', 'badge', 'headline'],
      description: 'Lower safe band strictly above reserved caption corridor with head clearance.',
    }, headProtectedRegion, clearancePadding, isTalkingHead, reservedCaptionRegion);
  }

  // 7. Center Negative Space (Only valid for non-dominant talent / b-roll)
  const centerScore = occupancyRatio < 0.25 ? 0.95 : 0.10;
  pushValidatedNegativeSpace(regions, {
    region: 'center',
    bounds: { x: 12, y: 28, width: 76, height: 36 },
    areaRatio: 0.27,
    score: Math.round(centerScore * 100) / 100,
    suitableFor: ['card', 'headline'],
    description: 'Central viewport area, reserved for low-occupancy or B-roll frames.',
  }, headProtectedRegion, clearancePadding, isTalkingHead, reservedCaptionRegion);

  return regions;
}

/**
 * Analyzes scene spatial layout and produces SubjectSpatialAnalysis
 */
export function analyzeSubjectSpatialLayout(
  scene: Partial<SceneEditPlan>,
  framing?: TalkingHeadFraming,
  broll?: BRollItem | null,
  visualEvidence?: VisualEvidenceCard | null
): SubjectSpatialAnalysis {
  const isFullBroll = broll?.overlay_style === 'full' || Boolean(scene.broll?.sourceUrl && scene.broll?.overlay_style === 'full');
  const isScreenProof = visualEvidence?.type === 'SCREEN_DEMO' || visualEvidence?.type === 'SCREEN_PROOF';
  const isTalkingHead = Boolean(framing?.is_talking_head && framing?.protection_status !== 'SAFE_FALLBACK' && !isFullBroll && !isScreenProof);
  const reservedCaptionRegion = buildReservedCaptionRegion(scene, false, Boolean(visualEvidence), Boolean(broll));

  // 1. Fallback for non-talking head scenes (Full B-roll or Screen Recordings)
  if (!isTalkingHead) {
    const fullBounds: NormalizedRect = { x: 0, y: 0, width: 100, height: 100 };
    const emptyProtected: NormalizedRect = { x: 0, y: 0, width: 0, height: 0 };
    const negativeSpaces = computeNegativeSpaceRegions(fullBounds, emptyProtected, 0, 0, reservedCaptionRegion);

    return {
      is_talking_head: false,
      confidence: 0.95,
      subjectBounds: fullBounds,
      headProtectedRegion: emptyProtected,
      reservedCaptionRegion,
      subjectProtectionMethod: 'none',
      isFaceDetection: false,
      safeClearancePadding: 0,
      occupancyRatio: 0,
      isCloseUpOrDominant: false,
      availableNegativeSpaces: negativeSpaces,
      recommendedPlacement: 'upper',
      alternativePlacements: ['center', 'lower_safe'].filter((r) => negativeSpaces.some((n) => n.region === r)) as SpatialRegionId[],
      overlayCapacity: 'FULL',
      crowdingPenalty: 0,
      note: 'Non-talking head frame: Full canvas available with hard caption reservation enforced.',
    };
  }

  // 2. Extract calibrated framing parameters
  const scale = framing?.smart_reframe_scale || 1.14;
  let cropX = framing?.crop_shift_offset?.x || (framing as any)?.crop_offset_x || 0;
  const cropY = framing?.crop_shift_offset?.y || (framing as any)?.crop_offset_y || 0;
  const eyelineY = framing?.eyeline_y_percent || 33;
  const headroom = framing?.headroom_percent || 14;
  const framingMode = framing?.framing_mode || 'medium_talking_head';

  if (cropX === 0 && framing?.head_safe_zone) {
    const centerNorm = (framing.head_safe_zone.left + framing.head_safe_zone.right) / 2;
    if (centerNorm < 0.42) {
      cropX = (centerNorm - 0.5) * 40; // Negative offset (talent on left)
    } else if (centerNorm > 0.58) {
      cropX = (centerNorm - 0.5) * 40; // Positive offset (talent on right)
    }
  }

  // 3. Compute Head & Face Protected Region with Safe Clearance Padding
  // Base head dimensions in 9:16 vertical frame
  const baseHeadW = 32 * scale; // ~35% - 41% width
  const baseHeadH = 26 * scale; // ~28% - 33% height
  const faceCenterX = Math.max(15, Math.min(85, 50 + cropX));
  const faceCenterY = Math.max(12, Math.min(50, eyelineY + 2 + cropY));

  const headLeft = Math.max(0, faceCenterX - baseHeadW / 2);
  const headTop = Math.max(0, faceCenterY - baseHeadH * 0.45);
  const clearancePadding = 5.0; // 5% minimum clearance buffer around face

  const headProtectedRegion: NormalizedRect = {
    x: Math.max(0, Math.round((headLeft - clearancePadding) * 10) / 10),
    y: Math.max(0, Math.round((headTop - clearancePadding) * 10) / 10),
    width: Math.min(100, Math.round((baseHeadW + clearancePadding * 2) * 10) / 10),
    height: Math.min(100, Math.round((baseHeadH + clearancePadding * 2) * 10) / 10),
  };

  // 4. Compute Upper Body Region
  const bodyTop = headTop + baseHeadH;
  const bodyWidth = Math.min(100, 48 * scale);
  const upperBodyRegion: NormalizedRect = {
    x: Math.max(0, Math.round((faceCenterX - bodyWidth / 2) * 10) / 10),
    y: Math.round(bodyTop * 10) / 10,
    width: Math.round(bodyWidth * 10) / 10,
    height: Math.round(Math.max(0, 100 - bodyTop) * 10) / 10,
  };

  // 5. Subject Overall Bounds
  const subjectBounds: NormalizedRect = {
    x: Math.min(headProtectedRegion.x, upperBodyRegion.x),
    y: headProtectedRegion.y,
    width: Math.max(headProtectedRegion.x + headProtectedRegion.width, upperBodyRegion.x + upperBodyRegion.width) - Math.min(headProtectedRegion.x, upperBodyRegion.x),
    height: 100 - headProtectedRegion.y,
  };

  // 6. Frame Occupancy & Dominance Analysis
  const estimatedHeadArea = (headProtectedRegion.width * headProtectedRegion.height) / 10000;
  const estimatedBodyArea = (upperBodyRegion.width * upperBodyRegion.height) / 10000;
  const occupancyRatio = Math.min(1.0, Math.round((estimatedHeadArea + estimatedBodyArea * 0.6) * 100) / 100);

  const isCloseUp = framingMode === 'close_up_impact' || scale >= 1.22 || occupancyRatio >= 0.46;

  // 7. Calculate Available Negative Spaces respecting hard caption reservation
  const negativeSpaces = computeNegativeSpaceRegions(
    subjectBounds,
    headProtectedRegion,
    occupancyRatio,
    cropX,
    reservedCaptionRegion
  );

  // 8. Resolve Recommended Placement and Overlay Capacity
  let overlayCapacity: SubjectSpatialAnalysis['overlayCapacity'] = 'FULL';
  let crowdingPenalty = 0;

  if (isCloseUp) {
    overlayCapacity = 'MINIMAL_OR_SUPPRESS';
    crowdingPenalty = 0.35;
  } else if (occupancyRatio >= 0.38) {
    overlayCapacity = 'COMPACT_ONLY';
    crowdingPenalty = 0.15;
  }

  // Sort negative spaces by score descending
  const sortedSpaces = [...negativeSpaces].sort((a, b) => b.score - a.score);
  let recommendedPlacement: SpatialRegionId = 'suppressed';
  const alternativePlacements: SpatialRegionId[] = [];
  const hasPlacement = (region: SpatialRegionId) => negativeSpaces.some((space) => space.region === region);
  const chooseFirstAvailable = (preferred: SpatialRegionId[], fallback: SpatialRegionId = 'suppressed'): SpatialRegionId =>
    preferred.find(hasPlacement) || sortedSpaces[0]?.region || fallback;

  if (isCloseUp) {
    if (headProtectedRegion.y >= 14 && hasPlacement('upper')) {
      recommendedPlacement = 'upper';
      alternativePlacements.push('lower_safe');
    } else {
      recommendedPlacement = chooseFirstAvailable(['upper_left', 'upper_right', 'lower_safe', 'upper'], 'suppressed');
      alternativePlacements.push('upper', 'lower_safe');
    }
  } else if (cropX > 1.0 || headProtectedRegion.x >= 32) {
    recommendedPlacement = chooseFirstAvailable(['upper_left', 'side_left', 'upper', 'lower_safe'], 'suppressed');
    alternativePlacements.push('side_left', 'upper', 'lower_safe');
  } else if (cropX < -1.0 || (headProtectedRegion.x + headProtectedRegion.width) <= 68) {
    recommendedPlacement = chooseFirstAvailable(['upper_right', 'side_right', 'upper', 'lower_safe'], 'suppressed');
    alternativePlacements.push('side_right', 'upper', 'lower_safe');
  } else {
    recommendedPlacement = sortedSpaces[0]?.region || 'suppressed';
    sortedSpaces.slice(1, 4).forEach((s) => alternativePlacements.push(s.region));
  }

  const filteredAlternatives = alternativePlacements.filter((region, idx, arr) =>
    region !== recommendedPlacement && hasPlacement(region) && arr.indexOf(region) === idx
  );

  const confidence = framing?.confidence || 0.92;

  return {
    is_talking_head: true,
    confidence,
    subjectBounds,
    headProtectedRegion,
    upperBodyRegion,
    reservedCaptionRegion,
    subjectProtectionMethod: 'heuristic_subject_estimate',
    isFaceDetection: false,
    safeClearancePadding: clearancePadding,
    occupancyRatio,
    isCloseUpOrDominant: isCloseUp,
    availableNegativeSpaces: negativeSpaces,
    recommendedPlacement,
    alternativePlacements: filteredAlternatives,
    overlayCapacity,
    crowdingPenalty,
    note: isCloseUp
      ? `Subject-Aware Heuristic Estimate: Dominant close-up talent (${Math.round(occupancyRatio * 100)}% occupancy). Protected head region + caption reservation enforced; clean talking-head delivery prioritized.`
      : `Subject-Aware Heuristic Estimate: Active speaker region estimated (not pixel face detection). Recommended negative space [${recommendedPlacement.toUpperCase()}] clear of head X:${headProtectedRegion.x}%-${Math.round(headProtectedRegion.x + headProtectedRegion.width)}%, Y:${headProtectedRegion.y}%-${Math.round(headProtectedRegion.y + headProtectedRegion.height)}% and caption zone.`,
  };
}

/**
 * Maps SpatialRegionId to CSS / Tailwind alignment classes for UI Preview
 */
export function getSpatialPlacementClasses(region: SpatialRegionId): {
  containerClass: string;
  alignClass: string;
  placementType: 'UPPER_THIRD' | 'UPPER_LEFT' | 'UPPER_RIGHT' | 'SIDE_LEFT' | 'SIDE_RIGHT' | 'LOWER_THIRD' | 'CENTER';
} {
  switch (region) {
    case 'upper_left':
      return {
        containerClass: 'top-8 sm:top-10 left-3 sm:left-4 max-w-[56%] sm:max-w-[48%]',
        alignClass: 'items-start text-left',
        placementType: 'UPPER_LEFT',
      };
    case 'upper_right':
      return {
        containerClass: 'top-8 sm:top-10 right-3 sm:right-4 max-w-[56%] sm:max-w-[48%] ml-auto',
        alignClass: 'items-end text-right',
        placementType: 'UPPER_RIGHT',
      };
    case 'side_left':
      return {
        containerClass: 'top-24 sm:top-28 left-3 sm:left-4 max-w-[50%] sm:max-w-[44%]',
        alignClass: 'items-start text-left',
        placementType: 'SIDE_LEFT',
      };
    case 'side_right':
      return {
        containerClass: 'top-24 sm:top-28 right-3 sm:right-4 max-w-[50%] sm:max-w-[44%] ml-auto',
        alignClass: 'items-end text-right',
        placementType: 'SIDE_RIGHT',
      };
    case 'lower_safe':
      return {
        containerClass: 'bottom-20 inset-x-3 sm:inset-x-4 max-w-[88%] mx-auto',
        alignClass: 'items-center text-center',
        placementType: 'LOWER_THIRD',
      };
    case 'center':
      return {
        containerClass: 'top-24 sm:top-28 inset-x-3 sm:inset-x-4 max-w-[90%] mx-auto',
        alignClass: 'items-center text-center',
        placementType: 'CENTER',
      };
    case 'upper':
    default:
      return {
        containerClass: 'top-6 sm:top-8 inset-x-3 sm:inset-x-4 max-w-[94%] mx-auto',
        alignClass: 'items-center text-center',
        placementType: 'UPPER_THIRD',
      };
  }
}
