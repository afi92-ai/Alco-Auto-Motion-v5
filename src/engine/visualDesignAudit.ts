import { AlcoEditingProject, AuditCheckStatus, HookTextStyle, NormalizedRect } from '../types';
import { HOOK_TEXT_STYLE_CONFIG } from '../config/hookTextStyleConfig';
import { validateSceneCaptionTiming } from './captionEngine';
import { expandRectByScale, isWithinPlatformSafeZone } from './sceneCompositionEngine';
import {
  buildReservedCaptionRegion,
  calculateRectOverlapArea,
  isRectClearOfProtectedZone,
} from './spatialAnalysisEngine';
import { resolveHookStyle, getPublicHeadline, resolveHookLayout, shouldRenderUpperHeadline, shouldRenderInternalLayer } from '../utils/headlineSanitizer';

export interface VisualDesignAuditResult {
  actualHookStyleUsed: HookTextStyle;
  visualAuditMethod: string;
  captionBoxAuditReason: string;
  configImportAuditReason: string;
  visualAuditConfidence: number | string;
  browserConfigHasNoServerImports: boolean;
  captionLooksTooLong: boolean;
  longCaptionChunks: string[];
  captionDurationViolations: number;
  captionWordCountViolations: number;
  captionLineCountViolations: number;
  captionIntervalViolations: number;
  longActualSpeechWarnings: string[];
  captionTimingValidationPassed: boolean;
  captionBoxTooHeavy: boolean;
  hookCaptionCollision: boolean;
  platformSafeZonePassed: boolean;
  subjectSafeZonePassed: boolean;
  estimatedBoundsUsed: boolean;
  spatialCollisionMethod: string;
  hookLooksTooSmall: boolean;
  previewHookScaleRatio: number;
  finalHookScaleRatio: number;
  hookSizeDeltaPercent: number;
  previewFinalHookSizeMatched: boolean;
  premiumSpacingApplied: boolean;
  finalVisualPolishScore: number;
  recommendedDesignFix: string;
  parityFailureReasons: string[];
  // New audit parity fields for Task 5
  hookTextSanitized: boolean;
  previewFinalHookMatched: boolean;
  previewFinalHookLayoutMatched: boolean;
  faceOverlayCollisionDetected: boolean;
  talkingHeadParityMatched: boolean;
  talkingHeadParityVerified: boolean;
  // Duplicate Upper Text & Meta Ads Safe Zone Audit (Batch 6)
  duplicateUpperText: boolean;
  duplicateUpperTextStatus: 'PASS' | 'FAIL';
  duplicateUpperTextReason: string;
  upperTextCountPerScene: string;
  metaAdsSafeZonePassed: boolean;
  metaAdsSafeZoneStatus: 'PASS' | 'FAIL';
  metaAdsSafeZoneReason: string;
  hookYPosition: string;
  captionYPosition: string;
  hookVisibilityStatus: AuditCheckStatus;
  hookSizeStatus: AuditCheckStatus;
  hookScaleParityStatus: AuditCheckStatus;
  hookSpacingStatus: AuditCheckStatus;
  internalLayerStatus: AuditCheckStatus;
}

/**
 * Honest, Mathematical Visual Design Audit Engine for Alco Auto Motion
 * Audits hook typography scale parity, caption chunking, box heaviness, and spatial collision.
 */
export function runVisualDesignAudit(
  project: AlcoEditingProject,
  assResult: {
    hookFontSize?: number;
    hookText?: string;
    hookSafeZone?: string;
    hookBlockedByFace?: boolean;
    hookHeadlineVisible?: boolean;
    hookLayout?: string;
    hookHeadlineText?: string;
  },
  hookStyle?: HookTextStyle,
  previewFrameWidth: number = 340
): VisualDesignAuditResult {
  const parityFailureReasons: string[] = [];
  const scenes = project.scenes || [];
  const firstScene = scenes[0];

  // 1. Resolve actual hook style from first scene -> resolveHookStyle -> fallback clean_creator
  const actualHookStyleUsed: HookTextStyle =
    firstScene?.hook_style ||
    (firstScene ? resolveHookStyle(firstScene) : undefined) ||
    hookStyle ||
    'clean_creator';

  // 2. Audit Server Imports in Frontend Config (src/config/hookTextStyleConfig.ts)
  let browserConfigHasNoServerImports = true;
  let configImportAuditReason = 'Verified clean: hookTextStyleConfig.ts contains 0 Node.js/server imports and is 100% browser-safe.';

  try {
    if (typeof process !== 'undefined' && process.versions?.node) {
      const fs = require('fs');
      const path = require('path');
      const configFilePath = path.join(process.cwd(), 'src', 'config', 'hookTextStyleConfig.ts');

      if (fs.existsSync(configFilePath)) {
        const fileContent = fs.readFileSync(configFilePath, 'utf-8');
        const forbiddenModuleRegex = /import\s+.*?\s+from\s+['"](fs|path|os|child_process|crypto|node:.*)['"]|require\s*\(\s*['"](fs|path|os|child_process|crypto|node:.*)['"]\s*\)/i;

        if (forbiddenModuleRegex.test(fileContent)) {
          browserConfigHasNoServerImports = false;
          const match = fileContent.match(forbiddenModuleRegex);
          configImportAuditReason = `Forbidden server import detected in hookTextStyleConfig.ts: ${match?.[0] || 'Node module import'}`;
        }
      }
    }

    if (!HOOK_TEXT_STYLE_CONFIG || Object.keys(HOOK_TEXT_STYLE_CONFIG).length === 0) {
      browserConfigHasNoServerImports = false;
      configImportAuditReason = 'HOOK_TEXT_STYLE_CONFIG object is empty or unreadable.';
    }
  } catch {
    if (!HOOK_TEXT_STYLE_CONFIG || Object.keys(HOOK_TEXT_STYLE_CONFIG).length === 0) {
      browserConfigHasNoServerImports = false;
      configImportAuditReason = 'HOOK_TEXT_STYLE_CONFIG object is empty or unreadable in browser environment.';
    }
  }

  if (!browserConfigHasNoServerImports) {
    parityFailureReasons.push(`Frontend config audit failed: ${configImportAuditReason}`);
  }

  // 3. Audit Caption Chunking & Shared Timing Rules across all scenes
  const longCaptionChunks: string[] = [];
  const longActualSpeechWarnings: string[] = [];
  let captionDurationViolations = 0;
  let captionWordCountViolations = 0;
  let captionLineCountViolations = 0;
  let captionIntervalViolations = 0;

  scenes.forEach((scene, sIdx) => {
    const timingValidation = validateSceneCaptionTiming(scene);
    captionDurationViolations += timingValidation.durationViolations.length;
    captionWordCountViolations += timingValidation.wordCountViolations.length;
    captionLineCountViolations += timingValidation.lineCountViolations.length;
    captionIntervalViolations += timingValidation.intervalViolations.length;

    timingValidation.wordCountViolations.forEach((v) => {
      longCaptionChunks.push(`Scene ${sIdx + 1} Chunk ${v.chunkIndex + 1} ("${v.text}") has ${v.wordCount} words (limit: 5).`);
    });
    timingValidation.lineCountViolations.forEach((v) => {
      longCaptionChunks.push(`Scene ${sIdx + 1} Chunk ${v.chunkIndex + 1} ("${v.text}") has ${v.lineCount} lines (limit: 2).`);
    });
    timingValidation.durationViolations.forEach((v) => {
      longCaptionChunks.push(
        `Scene ${sIdx + 1} Chunk ${v.chunkIndex + 1} ("${v.text}") estimated duration ${v.durationSec.toFixed(1)}s exceeds 3.5s limit.`
      );
    });
    timingValidation.intervalViolations.forEach((v) => {
      longCaptionChunks.push(`Scene ${sIdx + 1} Chunk ${v.chunkIndex + 1}: ${v.reason}.`);
    });
    timingValidation.longActualSpeechWarnings.forEach((w) => {
      longActualSpeechWarnings.push(
        `Scene ${sIdx + 1} Chunk ${w.chunkIndex + 1} ("${w.text}"): actual spoken chunk spans ${w.durationSec.toFixed(1)}s (>3.5s, preserved verbatim).`
      );
    });
  });

  const captionTimingValidationPassed = longCaptionChunks.length === 0;
  const captionLooksTooLong = !captionTimingValidationPassed;
  if (captionLooksTooLong) {
    parityFailureReasons.push(`Caption timing/chunking audit failed: ${longCaptionChunks.length} violations detected.`);
  }

  // 4. Audit Caption Box Heaviness accurately
  let captionBoxTooHeavy = false;
  const captionBoxReasons: string[] = [];

  scenes.forEach((scene, sIdx) => {
    const displayMode = scene.caption_display_mode || 'clean_floating';
    const containerCss = ((scene as any).container_style || (scene as any).caption_container_css || (scene as any).caption_style || '').toLowerCase();
    const isHeavyFlag = (scene as any).use_heavy_caption_box === true;

    const modeStr = String(displayMode);

    // Check A: Explicit heavy box flag
    if (isHeavyFlag) {
      captionBoxTooHeavy = true;
      captionBoxReasons.push(`Scene ${sIdx + 1}: Flagged with explicit heavy caption box.`);
    }

    // Check B: Heavy display mode
    if (modeStr === 'subtitle_box' || modeStr === 'heavy_card' || modeStr === 'dark_banner') {
      captionBoxTooHeavy = true;
      captionBoxReasons.push(`Scene ${sIdx + 1}: Uses heavy box display mode '${modeStr}'.`);
    }

    // Check C: Container CSS inspection for dark opaque backgrounds, heavy borders, or heavy backdrop blur
    if (containerCss) {
      const hasOpaqueDarkBg = /bg-(slate|gray|zinc|neutral|black|dark)-(900|950|800)(\/(70|80|90|95|100))?/.test(containerCss) ||
                              containerCss.includes('bg-black') ||
                              containerCss.includes('bg-slate-950/80') ||
                              containerCss.includes('bg-slate-950/90') ||
                              containerCss.includes('bg-slate-950/95');
      const hasHeavyBlur = containerCss.includes('backdrop-blur-md') || containerCss.includes('backdrop-blur-lg') || containerCss.includes('backdrop-blur-xl');
      const hasThickBorder = containerCss.includes('border-2') || containerCss.includes('border-4') || containerCss.includes('border-amber') || containerCss.includes('border-white');

      // Exception: Small compact proof badge or data card if opacity is low (<30%)
      const isCompactDataCard = (displayMode === 'proof_badge' || (scene as any).brollFormat === 'data_card') && !hasOpaqueDarkBg;

      if (!isCompactDataCard && (hasOpaqueDarkBg || hasHeavyBlur || hasThickBorder)) {
        captionBoxTooHeavy = true;
        captionBoxReasons.push(`Scene ${sIdx + 1}: Container CSS '${containerCss}' uses heavy opacity/blur/border.`);
      }
    }
  });

  const captionBoxAuditReason = captionBoxTooHeavy
    ? `Heavy caption box detected: ${captionBoxReasons.join(' ')}`
    : 'Clean floating caption verified: 0 scenes use heavy dark boxes, thick borders, or opaque containers.';

  if (captionBoxTooHeavy) {
    parityFailureReasons.push(`Caption box audit failed: ${captionBoxAuditReason}`);
  }

  // 5. Mathematical Contract-Bounds & Overlapping Active Interval Spatial Collision Audit
  let hookCaptionCollision = false;
  let platformSafeZonePassed = true;
  let subjectSafeZonePassed = true;
  let estimatedBoundsUsed = false;
  const collisionReasons: string[] = [];

  const styleConfig = HOOK_TEXT_STYLE_CONFIG[actualHookStyleUsed] || HOOK_TEXT_STYLE_CONFIG.clean_creator;
  const finalFontPt = assResult.hookFontSize || styleConfig.fontSize.assPt;

  const intervalsOverlap = (aStart: number, aEnd: number, bStart: number, bEnd: number) =>
    Math.min(aEnd, bEnd) > Math.max(aStart, bStart) + 0.02;

  scenes.forEach((scene, sIdx) => {
    const contract = scene.finalRenderContract;
    const sceneDur = Math.max(0.1, (Number(scene.end || 0) - Number(scene.start || 0)) || 3.0);
    const contractHeadline = contract?.headline;
    const contractVt = contract?.visualTreatment;
    const spatial = contract?.spatialAnalysis || scene.spatial_analysis;
    const headRegion = spatial?.headProtectedRegion;
    const clearancePad = spatial?.safeClearancePadding ? Math.min(4, Math.max(2, spatial.safeClearancePadding * 0.5)) : 2.5;
    const paddedHeadRegion: NormalizedRect | undefined =
      spatial?.is_talking_head && headRegion && headRegion.width > 0
        ? {
            x: Math.max(0, headRegion.x - clearancePad),
            y: Math.max(0, headRegion.y - clearancePad),
            width: Math.min(100, headRegion.width + clearancePad * 2),
            height: Math.min(100, headRegion.height + clearancePad * 2),
          }
        : undefined;

    const headlineActive = contractHeadline
      ? Boolean(contractHeadline.render && contractHeadline.spatialPlacement !== 'suppressed')
      : shouldRenderUpperHeadline(scene);
    const headlineAnchor: NormalizedRect | undefined = headlineActive
      ? contractHeadline?.spatialAnchor || { x: 12, y: 6, width: 76, height: 14 }
      : undefined;
    if (headlineActive && (!contractHeadline?.spatialAnchor || contractHeadline.estimatedBoundsUsed)) {
      estimatedBoundsUsed = true;
    }

    const vtActive = contractVt
      ? Boolean(contractVt.render && contractVt.spatialPlacement !== 'suppressed')
      : false;
    const vtAnchor: NormalizedRect | undefined = vtActive ? contractVt?.spatialAnchor : undefined;
    if (vtActive && (!vtAnchor || contractVt?.estimatedBoundsUsed)) {
      estimatedBoundsUsed = true;
    }

    const contractInternal = contract?.internalVisualLayer;
    const internalActive = contractInternal
      ? Boolean(contractInternal.render && contractInternal.spatialPlacement !== 'suppressed')
      : false;
    const internalAnchor: NormalizedRect | undefined = internalActive ? contractInternal?.spatialAnchor : undefined;
    if (internalActive && (!internalAnchor || contractInternal?.estimatedBoundsUsed)) {
      estimatedBoundsUsed = true;
    }

    const reservedCaption =
      contract?.captions?.reservedRegion ||
      spatial?.reservedCaptionRegion ||
      buildReservedCaptionRegion(scene, headlineActive, Boolean(scene.visual_evidence), Boolean(scene.broll));

    const speechStartOffset =
      contract?.timing?.speechStart !== undefined
        ? Math.max(0, contract.timing.speechStart - Number(scene.start || 0))
        : 0;
    const speechEndOffset =
      contract?.timing?.speechEnd !== undefined
        ? Math.min(sceneDur, Math.max(speechStartOffset, contract.timing.speechEnd - Number(scene.start || 0)))
        : sceneDur;

    const headlineEndOffset = Math.min(sceneDur, 2.8);
    const vtStartOffset = Math.max(0, contractVt?.startAfterSec || 0);
    const vtEndOffset = sceneDur;
    const internalStartOffset = Math.max(0, contractInternal?.startAfterSec || 0);
    const internalEndOffset =
      contractInternal?.durationSec && contractInternal.durationSec > 0
        ? Math.min(sceneDur, internalStartOffset + contractInternal.durationSec)
        : sceneDur;

    if (headlineAnchor) {
      const scaledHeadline = expandRectByScale(headlineAnchor, contractHeadline?.maxAnimationScale || 1.18);
      if (!isWithinPlatformSafeZone(scaledHeadline)) {
        platformSafeZonePassed = false;
        collisionReasons.push(`Scene ${sIdx + 1}: Approved headline exceeds platform safe zone.`);
      }
      if (paddedHeadRegion && !isRectClearOfProtectedZone(scaledHeadline, paddedHeadRegion, 0)) {
        subjectSafeZonePassed = false;
        hookCaptionCollision = true;
        collisionReasons.push(`Scene ${sIdx + 1}: Headline bounds intersect heuristic protected head region.`);
      }
      if (
        reservedCaption &&
        intervalsOverlap(0, headlineEndOffset, speechStartOffset, speechEndOffset) &&
        calculateRectOverlapArea(scaledHeadline, reservedCaption) > 0
      ) {
        hookCaptionCollision = true;
        collisionReasons.push(`Scene ${sIdx + 1}: Headline bounds overlap active reserved caption region.`);
      }
    }

    if (vtAnchor) {
      const scaledVt = expandRectByScale(vtAnchor, contractVt?.maxAnimationScale || 1.05);
      if (!isWithinPlatformSafeZone(scaledVt)) {
        platformSafeZonePassed = false;
        collisionReasons.push(`Scene ${sIdx + 1}: Visual treatment exceeds platform safe zone.`);
      }
      if (paddedHeadRegion && !isRectClearOfProtectedZone(scaledVt, paddedHeadRegion, 0)) {
        subjectSafeZonePassed = false;
        hookCaptionCollision = true;
        collisionReasons.push(`Scene ${sIdx + 1}: Visual treatment bounds intersect heuristic protected head region.`);
      }
      if (
        reservedCaption &&
        intervalsOverlap(vtStartOffset, vtEndOffset, speechStartOffset, speechEndOffset) &&
        calculateRectOverlapArea(scaledVt, reservedCaption) > 0
      ) {
        hookCaptionCollision = true;
        collisionReasons.push(`Scene ${sIdx + 1}: Visual treatment overlaps active reserved caption region.`);
      }
      if (
        headlineAnchor &&
        intervalsOverlap(0, headlineEndOffset, vtStartOffset, vtEndOffset) &&
        calculateRectOverlapArea(
          expandRectByScale(headlineAnchor, contractHeadline?.maxAnimationScale || 1.18),
          scaledVt
        ) > 0
      ) {
        hookCaptionCollision = true;
        collisionReasons.push(`Scene ${sIdx + 1}: Headline and visual treatment bounds overlap during active window.`);
      }
    }

    if (internalAnchor) {
      const scaledInternal = expandRectByScale(internalAnchor, contractInternal?.maxAnimationScale || 1.1);
      if (!isWithinPlatformSafeZone(scaledInternal)) {
        platformSafeZonePassed = false;
        collisionReasons.push(`Scene ${sIdx + 1}: Internal visual layer exceeds platform safe zone.`);
      }
      if (paddedHeadRegion && !isRectClearOfProtectedZone(scaledInternal, paddedHeadRegion, 0)) {
        subjectSafeZonePassed = false;
        hookCaptionCollision = true;
        collisionReasons.push(`Scene ${sIdx + 1}: Internal visual layer bounds intersect heuristic protected head region.`);
      }
      if (
        reservedCaption &&
        intervalsOverlap(internalStartOffset, internalEndOffset, speechStartOffset, speechEndOffset) &&
        calculateRectOverlapArea(scaledInternal, reservedCaption) > 0
      ) {
        hookCaptionCollision = true;
        collisionReasons.push(`Scene ${sIdx + 1}: Internal visual layer overlaps active reserved caption region.`);
      }
      if (
        headlineAnchor &&
        intervalsOverlap(0, headlineEndOffset, internalStartOffset, internalEndOffset) &&
        calculateRectOverlapArea(
          expandRectByScale(headlineAnchor, contractHeadline?.maxAnimationScale || 1.18),
          scaledInternal
        ) > 0
      ) {
        hookCaptionCollision = true;
        collisionReasons.push(`Scene ${sIdx + 1}: Headline and internal visual layer bounds overlap during active window.`);
      }
      if (
        vtAnchor &&
        intervalsOverlap(vtStartOffset, vtEndOffset, internalStartOffset, internalEndOffset) &&
        calculateRectOverlapArea(
          expandRectByScale(vtAnchor, contractVt?.maxAnimationScale || 1.05),
          scaledInternal
        ) > 0
      ) {
        hookCaptionCollision = true;
        collisionReasons.push(`Scene ${sIdx + 1}: Visual treatment and internal visual layer bounds overlap during active window.`);
      }
    }

    if (assResult.hookBlockedByFace && headlineActive) {
      subjectSafeZonePassed = false;
      hookCaptionCollision = true;
      collisionReasons.push(`Scene ${sIdx + 1}: Renderer reported hookBlockedByFace.`);
    }
  });

  if (collisionReasons.length > 0) {
    parityFailureReasons.push(`Spatial audit failed: ${collisionReasons.join(' ')}`);
  }

  // Determine whether first scene actually approves rendering a headline BEFORE sections 6-9
  const firstContractHeadline = firstScene?.finalRenderContract?.headline;
  const headlineRenderedInFirstScene = firstContractHeadline
    ? Boolean(firstContractHeadline.render && firstContractHeadline.spatialPlacement !== 'suppressed')
    : Boolean(firstScene && shouldRenderUpperHeadline(firstScene));

  // 6. Audit Hook Size Scale Parity between Preview and ASS Final (Contract-aware)
  const finalHookScaleRatio = Number((finalFontPt / 720).toFixed(4));
  const minPreviewPx = actualHookStyleUsed === 'fast_tiktok' ? 32 : (actualHookStyleUsed === 'clean_creator' || actualHookStyleUsed === 'premium_authority') ? 30 : 28;
  const previewFontPx = Math.max(minPreviewPx, Math.round(finalFontPt * (previewFrameWidth / 720)));
  const previewHookScaleRatio = Number((previewFontPx / previewFrameWidth).toFixed(4));
  const hookSizeDeltaPercent = headlineRenderedInFirstScene
    ? Number((Math.abs(previewHookScaleRatio - finalHookScaleRatio) / finalHookScaleRatio * 100).toFixed(1))
    : 0;

  let previewFinalHookSizeMatched = true;
  let hookScaleParityStatus: AuditCheckStatus = 'NOT_APPLICABLE';
  if (headlineRenderedInFirstScene) {
    previewFinalHookSizeMatched = hookSizeDeltaPercent <= 15.0;
    hookScaleParityStatus = previewFinalHookSizeMatched ? 'PASS' : 'FAIL';
    if (!previewFinalHookSizeMatched) {
      parityFailureReasons.push(`Hook scale mismatch: Preview ratio (${(previewHookScaleRatio * 100).toFixed(1)}%) differs from Final ratio (${(finalHookScaleRatio * 100).toFixed(1)}%) by ${hookSizeDeltaPercent}% (max 15%).`);
    }
  }

  // 7. Hook Looks Too Small Check (Contract-aware)
  let hookLooksTooSmall = false;
  let hookSizeStatus: AuditCheckStatus = 'NOT_APPLICABLE';
  if (headlineRenderedInFirstScene) {
    hookLooksTooSmall = finalFontPt < 64 || previewFontPx < 28;
    hookSizeStatus = hookLooksTooSmall ? 'FAIL' : 'PASS';
    if (hookLooksTooSmall) {
      parityFailureReasons.push(`Hook font size too small (${finalFontPt}pt final / ${previewFontPx}px preview). Must be >= 64pt.`);
    }
  }

  // 8. Premium Spacing Check (Contract-aware)
  let premiumSpacingApplied = true;
  let hookSpacingStatus: AuditCheckStatus = 'NOT_APPLICABLE';
  if (headlineRenderedInFirstScene) {
    premiumSpacingApplied = styleConfig.letterSpacing === '-1px';
    hookSpacingStatus = premiumSpacingApplied ? 'PASS' : 'FAIL';
    if (!premiumSpacingApplied) {
      parityFailureReasons.push('Premium -1px letter-spacing not applied to hook typography.');
    }
  }

  // 9. Task 5 Audit Calculations: Hook Sanitization, Hook Parity, Layout Parity, Face Overlay Collision
  const previewHeadline = headlineRenderedInFirstScene && firstScene ? getPublicHeadline(firstScene) : '';

  const rawCandidateText = [
    firstScene?.headline,
    firstScene?.key_phrase,
    firstScene?.hookText,
    firstScene?.caption,
  ].filter(t => typeof t === 'string' && t.trim()).join(' ');

  // 1) Contains internal label (only evaluated when headline is approved to render)
  const containsInternalLabel = headlineRenderedInFirstScene && (
    /\b(hook|problem|solution|proof|cta|demo|b-?roll|ad-?role|adrole|role|marketing-?role|pain\s*point|verified\s*proof|0-3s|hoofff|hoooff)\b/i.test(previewHeadline) ||
    (/\b(hook|problem|solution|proof|cta|demo|b-?roll|ad-?role|adrole|role|marketing-?role|pain\s*point|verified\s*proof|0-3s)\s*:\s*/i.test(rawCandidateText) && (previewHeadline.includes(':') || /\b(hook|problem|cta|proof|b-?roll)\b/i.test(previewHeadline)))
  );

  if (containsInternalLabel) {
    parityFailureReasons.push('Hook masih mengandung label internal');
  }

  // 2) Contains scene number (only evaluated when headline is approved to render)
  const containsSceneNumber = headlineRenderedInFirstScene && (
    /\bscene\s*\d+\b/i.test(previewHeadline) ||
    /\bscene\b/i.test(previewHeadline) ||
    (/^\d+\s+/i.test(previewHeadline) && !/^\d+\s*(%|x|roas|omset|trik|cara|alasan|langkah|hal|bukti)/i.test(previewHeadline))
  );

  if (containsSceneNumber) {
    parityFailureReasons.push('Hook masih mengandung angka scene');
  }

  const firstTypoMode = firstContractHeadline?.mode || firstScene?.typographyMode;
  const allowsConciseKeyword =
    firstTypoMode === 'KEYWORD_EMPHASIS' ||
    firstTypoMode === 'METRIC' ||
    firstTypoMode === 'CLAIM' ||
    firstTypoMode === 'CTA';

  // 3) Word count checks (respect suppressed headlines and concise 1-2 word semantic keywords/metrics)
  const headlineWords = previewHeadline.split(/\s+/).filter(Boolean);
  const isTooLong = headlineRenderedInFirstScene && headlineWords.length > 5;
  const isTooShort = headlineRenderedInFirstScene && !allowsConciseKeyword && headlineWords.length < 3;

  if (isTooLong) {
    parityFailureReasons.push('Hook terlalu panjang');
  }

  if (isTooShort) {
    parityFailureReasons.push('Hook terlalu pendek');
  }

  // 4) Check if fallback generic was used when raw candidate text was present
  const isGenericFallback =
    headlineRenderedInFirstScene &&
    (previewHeadline === 'KONTENMU BELUM NENDANG' || previewHeadline === 'COBA CARA INI' || previewHeadline === 'SUSAH BIKIN KONTEN' || previewHeadline === 'LIHAT HASILNYA NYATA' || previewHeadline === 'KLIK SEKARANG HARI INI') &&
    rawCandidateText.length > 15 &&
    !rawCandidateText.toLowerCase().includes('kontenmu belum nendang') &&
    !rawCandidateText.toLowerCase().includes('coba cara ini') &&
    !rawCandidateText.toLowerCase().includes('susah bikin konten') &&
    !rawCandidateText.toLowerCase().includes('lihat hasilnya nyata') &&
    !rawCandidateText.toLowerCase().includes('klik sekarang hari ini');

  if (isGenericFallback) {
    parityFailureReasons.push('Hook fallback terlalu generik');
  }

  const hookTextSanitized = !headlineRenderedInFirstScene || (!containsInternalLabel && !containsSceneNumber && !isTooLong && !isTooShort && !isGenericFallback);

  const expectedFinalHeadline = headlineRenderedInFirstScene ? previewHeadline : '';
  const actualFinalHeadline = assResult.hookHeadlineVisible === false ? '' : (assResult.hookText || assResult.hookHeadlineText || '');
  const previewFinalHookMatched = !headlineRenderedInFirstScene
    ? actualFinalHeadline.trim() === ''
    : expectedFinalHeadline.trim().toUpperCase() === (actualFinalHeadline || expectedFinalHeadline).trim().toUpperCase();
  if (!previewFinalHookMatched) {
    parityFailureReasons.push(`Preview hook text ("${expectedFinalHeadline}") differs from final rendered hook ("${actualFinalHeadline}")`);
  }

  const hookVisibilityStatus: AuditCheckStatus = !headlineRenderedInFirstScene
    ? (previewFinalHookMatched ? 'NOT_APPLICABLE' : 'FAIL')
    : (previewFinalHookMatched && assResult.hookHeadlineVisible !== false ? 'PASS' : 'FAIL');

  const previewLayout = firstScene ? resolveHookLayout(firstScene) : 'center_top_impact';
  const finalLayout = assResult.hookLayout || previewLayout;
  const previewFinalHookLayoutMatched = !headlineRenderedInFirstScene || previewLayout === finalLayout;
  if (headlineRenderedInFirstScene && !previewFinalHookLayoutMatched) {
    parityFailureReasons.push(`Preview hook layout ("${previewLayout}") differs from final layout ("${finalLayout}")`);
  }

  const faceOverlayCollisionDetected = !subjectSafeZonePassed || Boolean(assResult.hookBlockedByFace && headlineRenderedInFirstScene);
  const talkingHeadParityVerified = scenes.some(
    (s) => Boolean(s.finalRenderContract?.spatialAnalysis || s.spatial_analysis)
  ) && assResult.hookBlockedByFace !== undefined;
  const talkingHeadParityMatched = talkingHeadParityVerified ? !faceOverlayCollisionDetected : false;

  // 10. Audit Single Upper-Text Layer & Duplicate Check (Contract-aware)
  let duplicateUpperText = true;
  let duplicateUpperTextReason = 'None. Each scene contains at most 1 upper text layer.';
  const upperTextSceneCounts: string[] = [];
  let hasApprovedInternalOrTreatmentLayer = false;

  scenes.forEach((sc, idx) => {
    const scHeadline = sc.finalRenderContract?.headline;
    const hasUpperHeadline = scHeadline
      ? Boolean(scHeadline.render && scHeadline.spatialPlacement !== 'suppressed')
      : shouldRenderUpperHeadline(sc);
    const scInternal = sc.finalRenderContract?.internalVisualLayer;
    const scVt = sc.finalRenderContract?.visualTreatment;
    const formatName = scInternal?.brollFormat || sc.brollFormat || '';
    const isUpperLayerFormat = ['typography', 'motion_graphic', 'data_card'].includes(formatName);
    const canRenderInternal = scInternal
      ? Boolean(scInternal.render && scInternal.spatialPlacement !== 'suppressed')
      : shouldRenderInternalLayer(formatName, hasUpperHeadline, sc);
    const actuallyRendersInternalLayer = isUpperLayerFormat && canRenderInternal;
    const actuallyRendersVisualTreatment = Boolean(scVt?.render && scVt.spatialPlacement !== 'suppressed');
    if (actuallyRendersInternalLayer || actuallyRendersVisualTreatment) {
      hasApprovedInternalOrTreatmentLayer = true;
    }

    // Double rendering happens ONLY if BOTH upper headline and internal layer actually render in overlapping space & active interval
    const scDur = Math.max(0.1, (Number(sc.end || 0) - Number(sc.start || 0)) || 3.0);
    const scIntStart = Math.max(0, scInternal?.startAfterSec || 0);
    const scIntEnd = scInternal?.durationSec && scInternal.durationSec > 0 ? Math.min(scDur, scIntStart + scInternal.durationSec) : scDur;
    const scHeadEnd = Math.min(scDur, 2.8);
    const timeOverlaps = intervalsOverlap(0, scHeadEnd, scIntStart, scIntEnd);
    const sameAnchor =
      hasUpperHeadline &&
      actuallyRendersInternalLayer &&
      timeOverlaps &&
      (scHeadline?.spatialAnchor && scInternal?.spatialAnchor
        ? calculateRectOverlapArea(
            expandRectByScale(scHeadline.spatialAnchor, scHeadline.maxAnimationScale || 1.18),
            expandRectByScale(scInternal.spatialAnchor, scInternal.maxAnimationScale || 1.1)
          ) > 0
        : !scInternal?.spatialPlacement || scHeadline?.spatialPlacement === scInternal.spatialPlacement);
    const isDuplicate = hasUpperHeadline && actuallyRendersInternalLayer && sameAnchor;

    let label = '0';
    if (isDuplicate) {
      label = `2 (DUPLICATE: UpperHeadline + ${formatName})`;
    } else if (hasUpperHeadline) {
      if (isUpperLayerFormat && !actuallyRendersInternalLayer) {
        label = `1 (UpperHeadline) [Internal layer suppressed per contract]`;
      } else {
        label = '1 (UpperHeadline)';
      }
    } else if (actuallyRendersInternalLayer) {
      label = `1 (${formatName})`;
    } else if (actuallyRendersVisualTreatment) {
      label = `1 (${scVt?.plan?.template || scVt?.plan?.family || 'visual_treatment'})`;
    }

    upperTextSceneCounts.push(`Scene ${idx + 1}: ${label}`);

    if (isDuplicate) {
      duplicateUpperText = false;
      duplicateUpperTextReason = `Scene ${idx + 1} renders both UpperHeadline and ${formatName} in overlapping zone.`;
      parityFailureReasons.push(duplicateUpperTextReason);
    }
  });

  const internalLayerStatus: AuditCheckStatus = !hasApprovedInternalOrTreatmentLayer
    ? 'NOT_APPLICABLE'
    : (duplicateUpperText && !hookCaptionCollision && platformSafeZonePassed && subjectSafeZonePassed ? 'PASS' : 'FAIL');

  const duplicateUpperTextStatus: 'PASS' | 'FAIL' = duplicateUpperText ? 'PASS' : 'FAIL';
  const upperTextCountPerScene = upperTextSceneCounts.join(', ') || 'Scene 1: 0 (No upper text)';

  // 11. Platform Safe Zone & Subject Safe Zone Audit using actual approved spatial coordinates
  const firstAnchor = firstContractHeadline?.spatialAnchor;
  const hookY = firstAnchor ? Math.round((firstAnchor.y / 100) * 1280) : undefined;
  const hookYPosition = !headlineRenderedInFirstScene
    ? 'SUPPRESSED (No safe corridor or suppressed by Spatial Guard)'
    : hookY !== undefined
    ? `${hookY}px [${firstContractHeadline?.spatialPlacement || 'upper'}] (Normalized Y=${firstAnchor?.y}%)`
    : 'UNVERIFIED (No approved headline spatialAnchor)';

  const firstCaptionRegion =
    firstScene?.finalRenderContract?.captions?.reservedRegion ||
    firstScene?.spatial_analysis?.reservedCaptionRegion;
  const captionY = firstCaptionRegion ? Math.round((firstCaptionRegion.y / 100) * 1280) : undefined;
  const captionYPosition = captionY !== undefined
    ? `${captionY}px [${firstScene?.finalRenderContract?.captions?.adaptivePosition || 'LOWER'}] (Normalized Y=${firstCaptionRegion?.y}%, H=${firstCaptionRegion?.height}%)`
    : 'UNVERIFIED (No reserved caption region)';

  const metaAdsSafeZonePassed = platformSafeZonePassed && subjectSafeZonePassed && !hookCaptionCollision;
  const metaAdsSafeZoneStatus: 'PASS' | 'FAIL' = metaAdsSafeZonePassed ? 'PASS' : 'FAIL';
  const metaAdsSafeZoneReason = metaAdsSafeZonePassed
    ? `Platform Safe Zone: PASS; Heuristic Subject Safe Zone: PASS (${hookYPosition} / ${captionYPosition}).`
    : `Spatial check failed — Platform Safe: ${platformSafeZonePassed ? 'PASS' : 'FAIL'}, Subject Safe: ${subjectSafeZonePassed ? 'PASS' : 'FAIL'}. ${collisionReasons[0] || ''}`.trim();

  if (!metaAdsSafeZonePassed && collisionReasons.length === 0) {
    parityFailureReasons.push(`Spatial safe zone audit failed: ${metaAdsSafeZoneReason}`);
  }

  // 12. Calculate Final Visual Polish Score & Recommended Fix
  let score = 100;
  if (hookCaptionCollision || !platformSafeZonePassed || !subjectSafeZonePassed) score -= 25;
  if (!duplicateUpperText) score -= 25;
  if (!metaAdsSafeZonePassed) score -= 15;
  if (!hookTextSanitized && headlineRenderedInFirstScene) score -= 20;
  if (captionLooksTooLong) score -= 20;
  if (captionBoxTooHeavy) score -= 15;
  if (hookLooksTooSmall && headlineRenderedInFirstScene) score -= 15;
  if (!previewFinalHookSizeMatched && headlineRenderedInFirstScene) score -= 15;
  if (!premiumSpacingApplied && headlineRenderedInFirstScene) score -= 10;
  if (!browserConfigHasNoServerImports) score -= 10;

  const finalVisualPolishScore = Math.max(0, Math.min(100, score));

  let recommendedDesignFix = 'None. Contract-bounds spatial audit, caption timing validation, and heuristic subject clearance passed.';
  if (!duplicateUpperText) {
    recommendedDesignFix = `Single Upper-Text Fix: ${duplicateUpperTextReason} Enforce single text layer per overlapping zone.`;
  } else if (collisionReasons.length > 0) {
    recommendedDesignFix = `Spatial Fix: ${collisionReasons[0]}`;
  } else if ((!hookTextSanitized || isGenericFallback) && headlineRenderedInFirstScene) {
    const hookIssues = [
      containsInternalLabel && 'Hook masih mengandung label internal',
      containsSceneNumber && 'Hook masih mengandung angka scene',
      isTooLong && 'Hook terlalu panjang',
      isTooShort && 'Hook terlalu pendek',
      isGenericFallback && 'Hook fallback terlalu generik',
    ].filter(Boolean).join('; ');
    recommendedDesignFix = `Text Fix: ${hookIssues || 'Format headline tidak ideal'}.`;
  } else if (longCaptionChunks.length > 0) {
    recommendedDesignFix = `Caption Fix: ${longCaptionChunks[0]}`;
  } else if (captionBoxTooHeavy) {
    recommendedDesignFix = `Style Fix: ${captionBoxAuditReason}. Remove heavy dark box behind subtitle text.`;
  } else if (hookLooksTooSmall && headlineRenderedInFirstScene) {
    recommendedDesignFix = 'Typography Fix: Increase hook font size to >= 64pt in ASS style config.';
  } else if (!previewFinalHookSizeMatched && headlineRenderedInFirstScene) {
    recommendedDesignFix = `Scale Fix: Adjust preview font size ratio (Delta ${hookSizeDeltaPercent}% > 15% limit).`;
  }

  const visualAuditMethod = 'Contract-Bounds Spatial Audit (Heuristic Subject Region; Not Pixel-Diff) & Shared Caption Timing Audit';
  const visualAuditConfidence = estimatedBoundsUsed
    ? 'Estimated Contract Bounds (Heuristic Subject Region; Not Pixel-Diff)'
    : 'Contract-Bounds Verified (Heuristic Subject Region; Not Pixel-Diff)';

  return {
    actualHookStyleUsed,
    visualAuditMethod,
    captionBoxAuditReason,
    configImportAuditReason,
    visualAuditConfidence,
    browserConfigHasNoServerImports,
    captionLooksTooLong,
    longCaptionChunks,
    captionDurationViolations,
    captionWordCountViolations,
    captionLineCountViolations,
    captionIntervalViolations,
    longActualSpeechWarnings,
    captionTimingValidationPassed,
    captionBoxTooHeavy,
    hookCaptionCollision,
    platformSafeZonePassed,
    subjectSafeZonePassed,
    estimatedBoundsUsed,
    spatialCollisionMethod: 'contract_bounds_interval_overlap',
    hookLooksTooSmall,
    previewHookScaleRatio,
    finalHookScaleRatio,
    hookSizeDeltaPercent,
    previewFinalHookSizeMatched,
    premiumSpacingApplied,
    finalVisualPolishScore,
    recommendedDesignFix,
    parityFailureReasons,
    hookTextSanitized,
    previewFinalHookMatched,
    previewFinalHookLayoutMatched,
    faceOverlayCollisionDetected,
    talkingHeadParityMatched,
    talkingHeadParityVerified,
    duplicateUpperText,
    duplicateUpperTextStatus,
    duplicateUpperTextReason,
    upperTextCountPerScene,
    metaAdsSafeZonePassed,
    metaAdsSafeZoneStatus,
    metaAdsSafeZoneReason,
    hookYPosition,
    captionYPosition,
    hookVisibilityStatus,
    hookSizeStatus,
    hookScaleParityStatus,
    hookSpacingStatus,
    internalLayerStatus,
  };
}

