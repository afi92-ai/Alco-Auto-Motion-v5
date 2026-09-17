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

/**
 * Evaluates candidate negative space regions based on talent spatial occupancy
 */
export function computeNegativeSpaceRegions(
  subjectBounds: NormalizedRect,
  headProtectedRegion: NormalizedRect,
  occupancyRatio: number,
  cropX: number
): NegativeSpaceRegion[] {
  const regions: NegativeSpaceRegion[] = [];

  // 1. Upper Center Negative Space (Y: 5% - 22%, X: 15% - 85%)
  const upperHeadroom = headProtectedRegion.y;
  const upperScore = upperHeadroom >= 16
    ? Math.min(0.95, 0.70 + (upperHeadroom / 40))
    : upperHeadroom >= 10
    ? 0.75
    : 0.40;

  regions.push({
    region: 'upper',
    bounds: { x: 15, y: 5, width: 70, height: Math.min(18, Math.max(10, upperHeadroom - 2)) },
    areaRatio: 0.12,
    score: Math.round(upperScore * 100) / 100,
    suitableFor: ['headline', 'badge', 'card'],
    description: 'Top center negative space above speaker head with headroom clearance.',
  });

  // 2. Upper-Left Negative Space (Y: 6% - 30%, X: 4% - 44%)
  const leftClearance = headProtectedRegion.x;
  const upperLeftScore = cropX > 0 || leftClearance >= 32
    ? 0.92
    : leftClearance >= 24
    ? 0.82
    : 0.55;

  regions.push({
    region: 'upper_left',
    bounds: { x: 4, y: 6, width: 40, height: 24 },
    areaRatio: 0.10,
    score: Math.round(upperLeftScore * 100) / 100,
    suitableFor: ['headline', 'badge', 'card'],
    description: 'Upper-left negative space corridor with strong horizontal clearance from speaker.',
  });

  // 3. Upper-Right Negative Space (Y: 6% - 30%, X: 56% - 96%)
  const rightClearance = 100 - (headProtectedRegion.x + headProtectedRegion.width);
  const upperRightScore = cropX < 0 || rightClearance >= 32
    ? 0.92
    : rightClearance >= 24
    ? 0.82
    : 0.55;

  regions.push({
    region: 'upper_right',
    bounds: { x: 56, y: 6, width: 40, height: 24 },
    areaRatio: 0.10,
    score: Math.round(upperRightScore * 100) / 100,
    suitableFor: ['headline', 'badge', 'card'],
    description: 'Upper-right negative space corridor with strong horizontal clearance from speaker.',
  });

  // 4. Side-Left Negative Space (Y: 24% - 56%, X: 4% - 38%)
  const sideLeftScore = subjectBounds.x >= 32
    ? 0.88
    : subjectBounds.x >= 22
    ? 0.72
    : 0.35;

  regions.push({
    region: 'side_left',
    bounds: { x: 4, y: 24, width: 34, height: 32 },
    areaRatio: 0.11,
    score: Math.round(sideLeftScore * 100) / 100,
    suitableFor: ['card', 'badge'],
    description: 'Mid-height flank on the left side of talent.',
  });

  // 5. Side-Right Negative Space (Y: 24% - 56%, X: 62% - 96%)
  const sideRightEdge = subjectBounds.x + subjectBounds.width;
  const sideRightScore = sideRightEdge <= 68
    ? 0.88
    : sideRightEdge <= 78
    ? 0.72
    : 0.35;

  regions.push({
    region: 'side_right',
    bounds: { x: 62, y: 24, width: 34, height: 32 },
    areaRatio: 0.11,
    score: Math.round(sideRightScore * 100) / 100,
    suitableFor: ['card', 'badge'],
    description: 'Mid-height flank on the right side of talent.',
  });

  // 6. Lower Safe Zone (Y: 70% - 84%, X: 8% - 92%)
  const lowerSafeScore = occupancyRatio < 0.60 ? 0.90 : 0.75;
  regions.push({
    region: 'lower_safe',
    bounds: { x: 8, y: 70, width: 84, height: 14 },
    areaRatio: 0.12,
    score: Math.round(lowerSafeScore * 100) / 100,
    suitableFor: ['caption', 'card', 'badge'],
    description: 'Lower third buffer above caption reservation with minimum face intrusion risk.',
  });

  // 7. Center Negative Space (Only valid for non-dominant talent / b-roll)
  const centerScore = occupancyRatio < 0.25 ? 0.95 : 0.10;
  regions.push({
    region: 'center',
    bounds: { x: 12, y: 28, width: 76, height: 36 },
    areaRatio: 0.27,
    score: Math.round(centerScore * 100) / 100,
    suitableFor: ['card', 'headline'],
    description: 'Central viewport area, reserved for low-occupancy or B-roll frames.',
  });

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

  // 1. Fallback for non-talking head scenes (Full B-roll or Screen Recordings)
  if (!isTalkingHead) {
    const fullBounds: NormalizedRect = { x: 0, y: 0, width: 100, height: 100 };
    const emptyProtected: NormalizedRect = { x: 0, y: 0, width: 0, height: 0 };
    const negativeSpaces = computeNegativeSpaceRegions(fullBounds, emptyProtected, 0, 0);

    return {
      is_talking_head: false,
      confidence: 0.95,
      subjectBounds: fullBounds,
      headProtectedRegion: emptyProtected,
      safeClearancePadding: 0,
      occupancyRatio: 0,
      isCloseUpOrDominant: false,
      availableNegativeSpaces: negativeSpaces,
      recommendedPlacement: 'upper',
      alternativePlacements: ['center', 'lower_safe'],
      overlayCapacity: 'FULL',
      crowdingPenalty: 0,
      note: 'Non-talking head frame: Full canvas available for flexible layout and visual treatments.',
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

  // 7. Calculate Available Negative Spaces
  const negativeSpaces = computeNegativeSpaceRegions(subjectBounds, headProtectedRegion, occupancyRatio, cropX);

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
  let recommendedPlacement: SpatialRegionId = 'upper';
  const alternativePlacements: SpatialRegionId[] = [];

  if (isCloseUp) {
    // When talent is close up / dominant, prioritize upper with face protection or lower safe
    if (headProtectedRegion.y >= 14) {
      recommendedPlacement = 'upper';
      alternativePlacements.push('lower_safe');
    } else {
      recommendedPlacement = 'lower_safe';
      alternativePlacements.push('upper');
    }
  } else if (cropX > 1.0 || headProtectedRegion.x >= 32) {
    // Talent shifted right -> negative space opens on the left
    recommendedPlacement = 'upper_left';
    alternativePlacements.push('side_left', 'upper', 'lower_safe');
  } else if (cropX < -1.0 || (headProtectedRegion.x + headProtectedRegion.width) <= 68) {
    // Talent shifted left -> negative space opens on the right
    recommendedPlacement = 'upper_right';
    alternativePlacements.push('side_right', 'upper', 'lower_safe');
  } else {
    // Talent centered -> choose highest scoring region
    recommendedPlacement = sortedSpaces[0]?.region || 'upper';
    sortedSpaces.slice(1, 4).forEach((s) => alternativePlacements.push(s.region));
  }

  const confidence = framing?.confidence || 0.92;

  return {
    is_talking_head: true,
    confidence,
    subjectBounds,
    headProtectedRegion,
    upperBodyRegion,
    safeClearancePadding: clearancePadding,
    occupancyRatio,
    isCloseUpOrDominant: isCloseUp,
    availableNegativeSpaces: negativeSpaces,
    recommendedPlacement,
    alternativePlacements,
    overlayCapacity,
    crowdingPenalty,
    note: isCloseUp
      ? `Subject-Aware Analysis: Dominant close-up talent (${Math.round(occupancyRatio * 100)}% occupancy). Prioritizing clean talking-head delivery with face-clearance safeguards.`
      : `Subject-Aware Analysis: Active speaker detected. Negative space available at [${recommendedPlacement.toUpperCase()}]. Head protected within X:${headProtectedRegion.x}%-${Math.round(headProtectedRegion.x + headProtectedRegion.width)}%, Y:${headProtectedRegion.y}%-${Math.round(headProtectedRegion.y + headProtectedRegion.height)}%.`,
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
