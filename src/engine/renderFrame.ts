import { AlcoEditingProject, SceneEditPlan } from '../types';
import {
  getActiveCaptionChunk,
  determineCaptionDisplayMode,
  resolveSceneSpeechTiming,
  resolveCaptionAdaptivePosition,
  getCaptionPositionMetrics,
} from './captionEngine';
import {
  sanitizeCaptionText,
  getPublicHeadline,
  resolveHookStyle,
  resolveHookLayout,
  getHookFontConfig,
  shouldRenderUpperHeadline,
  shouldRenderInternalLayer,
} from '../utils/headlineSanitizer';
import {
  shouldRenderBrollLayer,
  shouldRenderEvidenceLayer,
  getVisualTreatmentCompositionDecision,
  getEffectiveCaptionTreatment,
  isElementSuppressed,
} from './sceneCompositionEngine';
import {
  getRuntimeRhythmDirective,
  getRhythmAdjustedTransition,
  isEvidenceHoldActive,
  resolveEvidenceSceneForTime,
} from './editingRhythmRuntime';
import { drawVisualTreatmentOnCanvas } from '../visualTreatments/render/canvasRenderer';
import { drawCoverVideo } from './renderUtils';
export { drawCoverVideo };

export interface PreloadedAssets {
  brollImages?: Record<string, HTMLImageElement>;
  evidenceImages?: Record<string, HTMLImageElement>;
}

export function drawStudioVisualizerOnCanvas(ctx: CanvasRenderingContext2D, t: number, isSpeaking: boolean) {
  const grad = ctx.createLinearGradient(0, 0, 0, 1280);
  grad.addColorStop(0, '#090d16');
  grad.addColorStop(0.35, '#1e1b4b');
  grad.addColorStop(0.7, '#0f172a');
  grad.addColorStop(1, '#020617');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 720, 1280);

  // Presenter circle
  ctx.save();
  ctx.translate(360, 520);
  ctx.beginPath();
  ctx.arc(0, 0, 80, 0, Math.PI * 2);
  ctx.fillStyle = '#0f172a';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#6366f1';
  ctx.stroke();

  // Talking Head Icon
  ctx.fillStyle = '#cbd5e1';
  ctx.font = 'bold 16px "Montserrat", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('TALKING HEAD', 0, 10);
  ctx.restore();

  // Audio spectrum lines
  ctx.save();
  ctx.translate(360, 680);
  const waveCount = 12;
  const spacing = 16;
  const startX = -((waveCount * spacing) / 2);
  for (let i = 0; i < waveCount; i++) {
    const waveH = isSpeaking ? 16 + Math.sin(t * 10 + i * 0.6) * 24 : 6;
    ctx.fillStyle = i % 2 === 0 ? '#818cf8' : '#38bdf8';
    ctx.beginPath();
    ctx.roundRect(startX + i * spacing, -waveH / 2, 8, waveH, [4]);
    ctx.fill();
  }
  ctx.restore();
}

export function getCameraTransform(scene: SceneEditPlan, currentTime: number) {
  const sceneStart = scene.start;
  const sceneEnd = scene.end;
  const sceneDur = Math.max(0.1, sceneEnd - sceneStart);
  const sceneElapsed = Math.max(0, currentTime - sceneStart);
  const progress = Math.min(1, Math.max(0, sceneElapsed / sceneDur));

  const role = scene.role;
  const motion = scene.motion;
  const thFraming = scene.talking_head_framing;

  const isTH = thFraming?.is_talking_head && thFraming.protection_status !== 'SAFE_FALLBACK';
  const baseScale = isTH ? Math.max(1.14, thFraming.smart_reframe_scale) : Math.max(1.16, scene.motion_scale || 1.18);
  const crop = isTH ? thFraming.crop_shift_offset : (scene.editing_rhythm?.crop_offset || { x: 0, y: 0 });

  // Step 9.5B.2 Central Runtime Rhythm Directive Integration
  const directive = getRuntimeRhythmDirective(scene, currentTime, sceneElapsed);
  const motionMult = directive.motionMultiplier;

  const cutImpactDuration = 0.18;
  const cutImpactIntensity = directive.suppressAggressiveMotion ? 0.015 : 0.07 * motionMult;
  let cutPop = 0;
  if (sceneElapsed < cutImpactDuration) {
    const popProgress = sceneElapsed / cutImpactDuration;
    cutPop = cutImpactIntensity * (1 - Math.pow(popProgress, 2));
  }

  if (role === 'hook' || scene.editing_rhythm?.rhythm_preset === 'SPECIAL_HOOK_0_3S') {
    const isStage1 = sceneElapsed < 1.2;
    const baseHook = isStage1 ? (isTH ? 1.26 : 1.32) : (isTH ? 1.16 : 1.22);
    const hookScale = 1.16 + (baseHook - 1.16) * motionMult + cutPop + directive.effectiveMotionScale;
    const cropX = (isStage1 ? (isTH ? 1.5 : 3.5) : (isTH ? -1.0 : -2.0)) * motionMult + directive.effectiveCropXOffset;
    const cropY = (isStage1 ? (isTH ? -2.8 : -3.0) : (isTH ? -1.8 : 1.5)) + directive.effectiveCropYOffset;
    return { scale: hookScale, x: cropX, y: cropY };
  }

  let resScale = baseScale;
  let resX = crop.x;
  let resY = crop.y;

  // Damp motion delta by motionMult (or 0.25 if suppressAggressiveMotion)
  const motionDamp = directive.suppressAggressiveMotion ? 0.25 : motionMult;

  switch (motion) {
    case 'punch_zoom': {
      const targetScale = Math.max(1.20, baseScale);
      const punchDelta = (targetScale - baseScale) * motionDamp;
      resScale = baseScale + punchDelta + cutPop;
      break;
    }
    case 'slow_zoom_in': {
      const targetScale = Math.max(1.20, baseScale);
      const zoomDelta = (targetScale - 1.04) * motionDamp;
      resScale = 1.04 + zoomDelta * progress + cutPop;
      break;
    }
    case 'slow_zoom_out': {
      const targetScale = Math.max(1.20, baseScale);
      const zoomDelta = (targetScale - 1.04) * motionDamp;
      resScale = targetScale - zoomDelta * progress + cutPop;
      break;
    }
    case 'pan_left': {
      resScale = Math.max(1.14, baseScale) + cutPop;
      const panRange = isTH ? (1.5 - 3 * progress) : (3 - 6 * progress);
      resX = panRange * motionDamp + crop.x;
      break;
    }
    case 'pan_right': {
      resScale = Math.max(1.14, baseScale) + cutPop;
      const panRange = isTH ? (-1.5 + 3 * progress) : (-3 + 6 * progress);
      resX = panRange * motionDamp + crop.x;
      break;
    }
    default: {
      const waveDelta = Math.sin(progress * Math.PI) * 0.06 * motionDamp;
      resScale = (isTH ? baseScale : 1.06 + waveDelta) + cutPop;
      break;
    }
  }

  // Apply mid-scene refresh offsets from runtime rhythm directive
  resScale += directive.effectiveMotionScale;
  resX += directive.effectiveCropXOffset;
  resY += directive.effectiveCropYOffset;

  return { scale: resScale, x: resX, y: resY };
}

export function drawUpperHeadlineOnCanvas(
  ctx: CanvasRenderingContext2D,
  scene: SceneEditPlan,
  sceneElapsed: number,
  isSafeMode: boolean = false
) {
  const contractHeadline = scene.finalRenderContract?.headline;
  if (contractHeadline && (!contractHeadline.render || contractHeadline.spatialPlacement === 'suppressed')) return;
  if (!contractHeadline && !shouldRenderUpperHeadline(scene)) return;

  const sceneDur = Math.max(0.1, (scene.end || 0) - (scene.start || 0));
  if (sceneElapsed < 0 || sceneElapsed > Math.min(2.8, sceneDur)) return;

  const headline = (contractHeadline ? contractHeadline.text : getPublicHeadline(scene)).trim();
  if (!headline) return;

  const words = headline.split(/\s+/).filter(Boolean);
  if (words.length === 0) return;

  const style = contractHeadline?.style || resolveHookStyle(scene);
  const layout = contractHeadline?.layout || resolveHookLayout(scene);
  const fontConfig = getHookFontConfig(style);

  const animDuration = (fontConfig.animDurationMs || 200) / 1000;
  const animProgress = Math.min(1, Math.max(0, sceneElapsed / Math.max(0.05, animDuration)));
  const exitStart = Math.min(2.6, Math.max(0.2, sceneDur - 0.3));
  let alpha = 1;
  if (sceneElapsed < animDuration) {
    alpha = animProgress;
  } else if (sceneElapsed > exitStart) {
    alpha = Math.max(0, 1 - (sceneElapsed - exitStart) / 0.3);
  }
  if (alpha <= 0) return;

  const anchor = contractHeadline?.spatialAnchor || { x: 8, y: 11, width: 84, height: 14 };
  const boxX = (Math.max(0, Math.min(100, anchor.x)) / 100) * 720;
  const boxY = (Math.max(0, Math.min(100, anchor.y)) / 100) * 1280;
  const boxW = Math.max(80, (Math.max(5, Math.min(100, anchor.width)) / 100) * 720);
  const boxH = Math.max(40, (Math.max(4, Math.min(100, anchor.height)) / 100) * 1280);

  const isCloseUpFace =
    scene.talking_head_framing?.framing_mode === 'close_up_impact' ||
    (scene.talking_head_framing?.eyeline_y_percent !== undefined && scene.talking_head_framing.eyeline_y_percent < 28);
  let fontSize = isCloseUpFace ? fontConfig.fontSize.assPtFaceProtected : fontConfig.fontSize.assPt;

  let lines: string[] = [headline.toUpperCase()];
  if ((layout === 'stacked_punch' || layout === 'split_emphasis' || anchor.width < 58) && words.length > 2) {
    const mid = Math.ceil(words.length / 2);
    lines = [
      words.slice(0, mid).join(' ').toUpperCase(),
      words.slice(mid).join(' ').toUpperCase(),
    ];
  }

  ctx.save();
  ctx.globalAlpha = alpha;
  const fontFamily = `"${fontConfig.assFontName}", "Montserrat", sans-serif`;

  // Auto-fit font size so rendered text never exceeds approved spatialAnchor bounds
  while (fontSize > 20) {
    ctx.font = `900 ${fontSize}px ${fontFamily}`;
    const widest = Math.max(...lines.map((ln) => ctx.measureText(ln).width));
    const totalHeight = lines.length * fontSize * 1.18;
    if (widest <= boxW * 0.92 && totalHeight <= boxH * 0.92) break;
    fontSize -= 2;
  }

  ctx.font = `900 ${fontSize}px ${fontFamily}`;
  ctx.textBaseline = 'middle';

  const sp = contractHeadline?.spatialPlacement;
  let drawX = boxX + boxW / 2;
  ctx.textAlign = 'center';
  if (sp === 'upper_left' || sp === 'side_left' || (!contractHeadline?.spatialAnchor && layout === 'left_editorial')) {
    ctx.textAlign = 'left';
    drawX = boxX + 8;
  } else if (sp === 'upper_right' || sp === 'side_right') {
    ctx.textAlign = 'right';
    drawX = boxX + boxW - 8;
  }

  const lineStep = fontSize * 1.16;
  const startY = boxY + boxH / 2 - ((lines.length - 1) * lineStep) / 2;
  const popScale = sceneElapsed < animDuration ? 0.92 + 0.08 * Math.sin((animProgress * Math.PI) / 2) : 1;

  ctx.translate(boxX + boxW / 2, boxY + boxH / 2);
  ctx.scale(popScale, popScale);
  ctx.translate(-(boxX + boxW / 2), -(boxY + boxH / 2));

  if (!isSafeMode) {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.9)';
    ctx.shadowBlur = 12;
  }
  ctx.strokeStyle = '#020617';
  ctx.lineWidth = Math.max(4, Math.round(fontSize * 0.14));
  ctx.lineJoin = 'round';
  ctx.fillStyle = style === 'fast_tiktok' ? '#facc15' : '#ffffff';

  lines.forEach((lineText, idx) => {
    const y = startY + idx * lineStep;
    ctx.strokeText(lineText, drawX, y);
    ctx.fillText(lineText, drawX, y);
  });

  ctx.restore();
}

/**
 * Renders dynamic short video captions with active karaoke word highlight in approved safe band
 * Parameters: max 2 lines, 2-3 words per line, strictly bound to valid speech intervals
 */
export function drawCaptionsOnCanvas(
  ctx: CanvasRenderingContext2D,
  scene: SceneEditPlan,
  currentTime: number,
  project: AlcoEditingProject,
  sceneIndex: number,
  isSafeMode: boolean = false
) {
  if (!scene.caption || scene.role === 'continuation') return;
  if (scene.finalRenderContract?.captions?.render === false) return;

  const contractTiming = scene.finalRenderContract?.timing;
  const contractCaptions = scene.finalRenderContract?.captions;
  const resolvedTiming = resolveSceneSpeechTiming(scene);

  const speechStart = contractTiming?.speechStart ?? resolvedTiming.speechStart;
  const speechDur = contractTiming?.speechDuration ?? resolvedTiming.speechDuration;
  const timingSource = contractTiming?.timingSource ?? contractCaptions?.timingSource ?? resolvedTiming.timingSource;
  const wordTimings = contractCaptions?.wordTimings || scene.word_timings;
  const speechElapsed = currentTime - speechStart;

  if (speechElapsed < 0 || speechElapsed > speechDur) return;

  const cleanCap = sanitizeCaptionText(contractCaptions?.text || scene.caption || '');
  const text = cleanCap.toUpperCase();
  const grammar = scene.caption_grammar || 'KEYWORD_EMPHASIS';
  const role = scene.role || 'explanation';
  const displayMode = contractCaptions?.displayMode || scene.caption_display_mode || determineCaptionDisplayMode(role, grammar, scene.visual_evidence?.type, sceneIndex);

  const { activeChunk, activeWordIdx, isWithinSpeechWindow } = getActiveCaptionChunk(
    text,
    wordTimings,
    speechElapsed,
    speechDur,
    displayMode,
    timingSource
  );

  if (!isWithinSpeechWindow || !activeChunk.text) return;

  const wrappedLines = activeChunk.wrappedLines;
  if (!wrappedLines || wrappedLines.length === 0) return;

  ctx.save();

  let fontName = '"Montserrat", "Plus Jakarta Sans", sans-serif';
  if (project.video_type === 'fast_tiktok' || project.video_type === 'reels_tiktok') {
    fontName = '"Bebas Neue", "Montserrat", sans-serif';
  } else if (project.video_type === 'clean_creator') {
    fontName = '"Plus Jakarta Sans", sans-serif';
  } else if (project.video_type === 'educational' || project.video_type === 'education') {
    fontName = '"Outfit", "Montserrat", sans-serif';
  }

  const hasUpperHead = scene.finalRenderContract?.headline
    ? Boolean(scene.finalRenderContract.headline.render && scene.finalRenderContract.headline.spatialPlacement !== 'suppressed')
    : shouldRenderUpperHeadline(scene);
  const adaptivePosition =
    contractCaptions?.adaptivePosition ||
    scene.caption_adaptive_position ||
    resolveCaptionAdaptivePosition(scene, hasUpperHead, Boolean(scene.visual_evidence), Boolean(scene.broll));

  const customPosY = (scene as any).captionPositionY ?? (scene as any).caption_position_y;
  const reservedRegion = contractCaptions?.reservedRegion || scene.spatial_analysis?.reservedCaptionRegion;

  let fontSize = 34;
  let baseY = typeof customPosY === 'number' && customPosY > 0
    ? Math.round((customPosY / 100) * 1280)
    : reservedRegion && reservedRegion.height > 0
    ? Math.round(((reservedRegion.y + reservedRegion.height / 2) / 100) * 1280)
    : getCaptionPositionMetrics(adaptivePosition, 720, 1280).assPosY;
  let lineHeight = 48;

  if (displayMode === 'hook_headline') {
    fontName = '"Bebas Neue", "Montserrat", sans-serif';
    fontSize = 42;
    lineHeight = 52;
  } else if (displayMode === 'proof_badge') {
    fontSize = 30;
    lineHeight = 44;
  } else if (displayMode === 'cta_emphasis') {
    fontName = '"Syne", "Montserrat", sans-serif';
    fontSize = 34;
    lineHeight = 48;
  }

  const totalBlockHeight = wrappedLines.length * lineHeight;
  const startBlockY = baseY - totalBlockHeight / 2;

  // Step 9.4B.2: Composition Profile Caption Treatment
  const captionTreatment = contractCaptions?.treatment || getEffectiveCaptionTreatment(scene);
  const suppressExcessiveHighlights = isElementSuppressed('EXCESSIVE_CAPTION_HIGHLIGHTS', scene.composition_profile);

  let effectiveFontSize = fontSize;
  let effectiveLineHeight = lineHeight;
  if (captionTreatment === 'SUBDUED') {
    effectiveFontSize = Math.round(fontSize * 0.88);
    effectiveLineHeight = Math.round(lineHeight * 0.88);
  } else if (captionTreatment === 'COMPACT') {
    effectiveFontSize = Math.round(fontSize * 0.82);
    effectiveLineHeight = Math.round(lineHeight * 0.82);
  } else if (captionTreatment === 'MINIMAL') {
    effectiveFontSize = Math.round(fontSize * 0.75);
    effectiveLineHeight = Math.round(lineHeight * 0.78);
  } else if (captionTreatment === 'EMPHASIZED') {
    effectiveFontSize = Math.round(fontSize * 1.08);
    effectiveLineHeight = Math.round(lineHeight * 1.06);
  }

  ctx.font = `900 ${effectiveFontSize}px ${fontName}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  wrappedLines.forEach((lineObj) => {
    const lineY = startBlockY + lineObj.lineIndex * effectiveLineHeight;
    const spaceW = ctx.measureText(' ').width;

    let totalLineW = 0;
    const wordWidths = lineObj.words.map((w) => {
      const wW = ctx.measureText(w.word).width;
      totalLineW += wW + spaceW;
      return wW;
    });
    if (wordWidths.length > 0) totalLineW -= spaceW;

    let wordX = 360 - totalLineW / 2;

    lineObj.words.forEach((wObj, wIdx) => {
      const wWidth = wordWidths[wIdx];
      const isCurrentlySpoken = wObj.globalIndex === activeWordIdx;
      const wt = wordTimings?.[wObj.globalIndex];
      const isHighlight = Boolean(wt?.isHighlight) && !suppressExcessiveHighlights;

      if (isCurrentlySpoken) {
        let pillColor = displayMode === 'proof_badge' ? '#22d3ee' : '#fbbf24';
        if (captionTreatment === 'SUBDUED') {
          pillColor = 'rgba(148, 163, 184, 0.9)'; // Calmer slate tone to not overpower proof
        } else if (captionTreatment === 'MINIMAL') {
          pillColor = 'rgba(203, 213, 225, 0.85)';
        }

        ctx.fillStyle = pillColor;
        if (!isSafeMode && captionTreatment !== 'SUBDUED' && captionTreatment !== 'MINIMAL') {
          ctx.shadowColor = displayMode === 'proof_badge' ? 'rgba(34, 211, 238, 0.9)' : 'rgba(251, 191, 36, 0.9)';
          ctx.shadowBlur = 14;
        } else {
          ctx.shadowBlur = 0;
        }
        ctx.beginPath();
        ctx.roundRect(wordX - 6, lineY - effectiveFontSize * 0.65, wWidth + 12, effectiveFontSize * 1.25, [8]);
        ctx.fill();

        ctx.shadowBlur = 0;
        ctx.fillStyle = '#020617';
        ctx.fillText(wObj.word, wordX, lineY);
      } else {
        if (!isSafeMode && captionTreatment !== 'SUBDUED' && captionTreatment !== 'MINIMAL') {
          ctx.shadowColor = 'rgba(0, 0, 0, 0.95)';
          ctx.shadowBlur = 8;
        } else {
          ctx.shadowBlur = 0;
        }
        ctx.strokeStyle = '#020617';
        ctx.lineWidth = isSafeMode ? 4 : (captionTreatment === 'SUBDUED' ? 4 : 6);
        ctx.lineJoin = 'round';

        let textColor = captionTreatment === 'SUBDUED' ? '#e2e8f0' : '#ffffff';
        if (isHighlight) {
          const cat = wt?.marketingCategory || 'general';
          const isMetricNumber = /\d+|%|X|RP|USD|JUTA|OMSET|ROAS/i.test(wObj.word);
          if (cat === 'problem') textColor = '#f43f5e';
          else if (cat === 'benefit_result' || isMetricNumber) textColor = '#fbbf24';
          else if (cat === 'urgency_cta') textColor = '#67e8f9';
          else if (cat === 'offer_mechanism') textColor = '#34d399';
          else textColor = '#fbbf24';
        }

        ctx.fillStyle = textColor;
        ctx.strokeText(wObj.word, wordX, lineY);
        ctx.fillText(wObj.word, wordX, lineY);
      }

      wordX += wWidth + spaceW;
    });
  });

  ctx.restore();
}

/**
 * Renders B-Roll overlay sticker (top right, non-obstructive PIP)
 */
export function drawBrollOverlay(
  ctx: CanvasRenderingContext2D,
  scene: SceneEditPlan,
  preloadedImages?: Record<string, HTMLImageElement>,
  isSafeMode: boolean = false,
  currentTime?: number
) {
  if (!scene.broll || isSafeMode) return; // In safe mode, skip heavy B-Roll image to prevent lag
  if (!shouldRenderBrollLayer(scene, currentTime)) return; // Step 9.4B.2: Suppression & Hook focal lock

  const brollImg = preloadedImages?.[scene.id];
  if (!brollImg || !brollImg.complete || !brollImg.naturalWidth) return;

  const pipW = 210;
  const pipH = 120;
  const pipX = 475;
  const pipY = 65;

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
  ctx.shadowBlur = 16;
  ctx.fillStyle = '#0f172a';
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(pipX, pipY, pipW, pipH, [14]);
  ctx.fill();
  ctx.stroke();

  ctx.clip();
  drawCoverVideo(ctx, brollImg, brollImg.naturalWidth, brollImg.naturalHeight, pipW, pipH);
  ctx.restore();

  // B-Roll Label tag
  ctx.save();
  ctx.fillStyle = '#fbbf24';
  ctx.beginPath();
  ctx.roundRect(pipX, pipY, 80, 20, [14, 0, 10, 0]);
  ctx.fill();
  ctx.fillStyle = '#020617';
  ctx.font = '900 9px "Montserrat", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const rawIntent = (scene.broll.visual_intent || '').toLowerCase();
  const safeLabel = (rawIntent.includes('broll') || rawIntent.includes('b-roll') || !rawIntent) ? 'VISUAL DETIL' : scene.broll.visual_intent.toUpperCase();
  ctx.fillText(safeLabel, pipX + 40, pipY + 10);
  ctx.restore();
}

/**
 * Renders Visual Evidence cards (proof badge, demo card, comparison, offer, CTA)
 */
export function drawVisualEvidenceOverlay(
  ctx: CanvasRenderingContext2D,
  scene: SceneEditPlan,
  preloadedImages?: Record<string, HTMLImageElement>,
  isSafeMode: boolean = false,
  currentTime?: number,
  isCarriedOver: boolean = false
) {
  if (!scene.visual_evidence) return;
  if (!isCarriedOver) {
    if (!shouldRenderEvidenceLayer(scene, currentTime) && !isEvidenceHoldActive(scene, currentTime || 0)) return; // Step 9.4B.2 & 9.5B.2: Hook focal lock delay & evidence hold
  }
  const ev = scene.visual_evidence;
  const evImg = preloadedImages?.[scene.id];

  ctx.save();

  if (ev.type === 'SCREEN_PROOF') {
    const cardW = 340;
    const cardH = 88;
    const cardX = 35;
    const cardY = 65;

    if (!isSafeMode) {
      ctx.shadowColor = 'rgba(0, 0, 0, 0.7)';
      ctx.shadowBlur = 14;
    } else {
      ctx.shadowBlur = 0;
    }
    ctx.fillStyle = 'rgba(2, 6, 23, 0.88)';
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(cardX, cardY, cardW, cardH, [16]);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#34d399';
    ctx.font = '900 10px "Montserrat", sans-serif';
    ctx.fillText(ev.badgeTag || 'VERIFIED PROOF', cardX + 16, cardY + 24);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'bold 11px "Montserrat", sans-serif';
    ctx.fillText(ev.title ? (ev.title.length > 24 ? ev.title.slice(0, 24) + '...' : ev.title) : '', cardX + 16, cardY + 44);

    ctx.fillStyle = '#34d399';
    ctx.font = '900 20px "Montserrat", sans-serif';
    ctx.fillText(ev.metricValue || '5.4x ROAS', cardX + 16, cardY + 70);

    if (!isSafeMode && evImg && evImg.complete && evImg.naturalWidth > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(cardX + cardW - 76, cardY + 10, 64, 68, [10]);
      ctx.clip();
      drawCoverVideo(ctx, evImg, evImg.naturalWidth, evImg.naturalHeight, 64, 68);
      ctx.restore();
    }
  } else if (ev.type === 'SCREEN_DEMO') {
    const cardW = 340;
    const cardH = 88;
    const cardX = 35;
    const cardY = 65;

    if (!isSafeMode) {
      ctx.shadowColor = 'rgba(0, 0, 0, 0.7)';
      ctx.shadowBlur = 14;
    } else {
      ctx.shadowBlur = 0;
    }
    ctx.fillStyle = 'rgba(2, 6, 23, 0.88)';
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(cardX, cardY, cardW, cardH, [16]);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#22d3ee';
    ctx.font = '900 10px "Montserrat", sans-serif';
    ctx.fillText(ev.badgeTag || 'LIVE DEMO', cardX + 16, cardY + 24);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 12px "Montserrat", sans-serif';
    ctx.fillText(ev.title ? (ev.title.length > 22 ? ev.title.slice(0, 22) + '...' : ev.title) : 'SYSTEM DEMO', cardX + 16, cardY + 46);

    if (ev.calloutPoint) {
      ctx.fillStyle = '#67e8f9';
      ctx.font = 'bold 11px "Montserrat", sans-serif';
      ctx.fillText(`⚡ ${ev.calloutPoint}`, cardX + 16, cardY + 68);
    }

    if (!isSafeMode && evImg && evImg.complete && evImg.naturalWidth > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(cardX + cardW - 76, cardY + 10, 64, 68, [10]);
      ctx.clip();
      drawCoverVideo(ctx, evImg, evImg.naturalWidth, evImg.naturalHeight, 64, 68);
      ctx.restore();
    }
  } else if (ev.type === 'SPLIT_COMPARE' && ev.comparisonLabels) {
    const cardW = 440;
    const cardH = 85;
    const cardX = 140;
    const cardY = 65;

    if (!isSafeMode) {
      ctx.shadowColor = 'rgba(0, 0, 0, 0.7)';
      ctx.shadowBlur = 14;
    } else {
      ctx.shadowBlur = 0;
    }
    ctx.fillStyle = 'rgba(2, 6, 23, 0.90)';
    ctx.strokeStyle = '#a855f7';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(cardX, cardY, cardW, cardH, [16]);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fda4af';
    ctx.font = '900 9px "Montserrat", sans-serif';
    ctx.fillText('SEBELUM', cardX + 16, cardY + 24);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px "Montserrat", sans-serif';
    ctx.fillText(ev.comparisonLabels.before.slice(0, 18), cardX + 16, cardY + 48);

    ctx.strokeStyle = 'rgba(255,255,255,0.15)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cardX + 210, cardY + 12);
    ctx.lineTo(cardX + 210, cardY + 73);
    ctx.stroke();

    ctx.fillStyle = '#a7f3d0';
    ctx.font = '900 9px "Montserrat", sans-serif';
    ctx.fillText('SESUDAH ALCO', cardX + 225, cardY + 24);
    ctx.fillStyle = '#34d399';
    ctx.font = '900 12px "Montserrat", sans-serif';
    ctx.fillText(ev.comparisonLabels.after.slice(0, 18), cardX + 225, cardY + 48);
  } else if (ev.type === 'OFFER_CARD') {
    const cardW = 360;
    const cardH = 85;
    const cardX = 180;
    const cardY = 65;

    if (!isSafeMode) {
      ctx.shadowColor = 'rgba(251, 191, 36, 0.5)';
      ctx.shadowBlur = 16;
    } else {
      ctx.shadowBlur = 0;
    }
    ctx.fillStyle = '#fbbf24';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(cardX, cardY, cardW, cardH, [16]);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#020617';
    ctx.textAlign = 'center';
    ctx.font = '900 12px "Montserrat", sans-serif';
    ctx.fillText(ev.title || 'LIMITED OFFER', cardX + cardW / 2, cardY + 26);

    ctx.font = '900 22px "Montserrat", sans-serif';
    ctx.fillText(ev.metricValue || 'SAVE 40% TODAY', cardX + cardW / 2, cardY + 54);

    ctx.font = 'bold 9px "Montserrat", sans-serif';
    ctx.fillText(ev.subtitle || 'Direct Creative Performance Access', cardX + cardW / 2, cardY + 73);
  } else if (ev.type === 'CTA_CARD') {
    const cardW = 380;
    const cardH = 85;
    const cardX = 170;
    const cardY = 65;

    if (!isSafeMode) {
      ctx.shadowColor = 'rgba(79, 70, 229, 0.6)';
      ctx.shadowBlur = 16;
    } else {
      ctx.shadowBlur = 0;
    }
    ctx.fillStyle = 'rgba(79, 70, 229, 0.95)';
    ctx.strokeStyle = '#c7d2fe';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(cardX, cardY, cardW, cardH, [16]);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.font = '900 12px "Montserrat", sans-serif';
    ctx.fillText(ev.title || 'KLIK LINK DI BIO', cardX + cardW / 2, cardY + 28);

    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.roundRect(cardX + cardW / 2 - 110, cardY + 42, 220, 30, [15]);
    ctx.fill();

    ctx.fillStyle = '#020617';
    ctx.font = '900 10px "Montserrat", sans-serif';
    ctx.fillText('AMBIL SEKARANG 👉', cardX + cardW / 2, cardY + 61);
  }

  ctx.restore();
}

export function drawInternalVisualLayerOnCanvas(
  ctx: CanvasRenderingContext2D,
  scene: SceneEditPlan,
  sceneElapsed: number,
  isSafeMode: boolean = false
) {
  const format = scene?.finalRenderContract?.internalVisualLayer?.brollFormat || scene?.brollFormat;
  if (!format || !['typography', 'motion_graphic', 'data_card'].includes(format)) return;

  const contractHeadline = scene.finalRenderContract?.headline;
  const hasUpperHeadline = contractHeadline
    ? Boolean(contractHeadline.render && contractHeadline.spatialPlacement !== 'suppressed')
    : shouldRenderUpperHeadline(scene);

  if (!shouldRenderInternalLayer(format, hasUpperHeadline, scene)) return;

  const contractInternal = scene.finalRenderContract?.internalVisualLayer;
  const sceneDur = Math.max(0.1, (scene.end || 0) - (scene.start || 0));
  const startAfter = contractInternal?.startAfterSec ?? 0;
  const durLimit = contractInternal?.durationSec && contractInternal.durationSec > 0
    ? startAfter + contractInternal.durationSec
    : sceneDur;
  if (sceneElapsed < startAfter || sceneElapsed > durLimit) return;

  const text = (contractInternal?.content || getPublicHeadline(scene) || '').trim().toUpperCase();
  if (!text) return;

  const anchor = contractInternal?.spatialAnchor || { x: 10, y: 8, width: 80, height: 9 };
  const boxX = (Math.max(0, Math.min(100, anchor.x)) / 100) * 720;
  const boxY = (Math.max(0, Math.min(100, anchor.y)) / 100) * 1280;
  const boxW = Math.max(80, (Math.max(5, Math.min(100, anchor.width)) / 100) * 720);
  const boxH = Math.max(38, (Math.max(4, Math.min(100, anchor.height)) / 100) * 1280);

  const isCompact = contractInternal?.variant === 'COMPACT';
  const borderColor = format === 'typography' ? '#fbbf24' : format === 'motion_graphic' ? '#22d3ee' : '#34d399';
  const textColor = format === 'typography' ? '#fcd34d' : format === 'motion_graphic' ? '#a5f3fc' : '#a7f3d0';
  const prefix = format === 'motion_graphic' ? '⚡ ' : format === 'data_card' ? '✦ ' : '● ';
  const displayLabel = `${prefix}${text}`;

  ctx.save();
  let fontSize = isCompact ? 18 : 22;
  const fontFamily = format === 'typography' ? '"Bricolage Grotesque", sans-serif' : '"Sora", sans-serif';
  while (fontSize > 12) {
    ctx.font = `900 ${fontSize}px ${fontFamily}`;
    if (ctx.measureText(displayLabel).width <= boxW * 0.84) break;
    fontSize -= 1;
  }

  const textW = ctx.measureText(displayLabel).width;
  const pillW = Math.min(boxW, Math.max(120, textW + (isCompact ? 32 : 44)));
  const pillH = Math.min(boxH, fontSize + (isCompact ? 20 : 28));
  const sp = contractInternal?.spatialPlacement;
  const pillX =
    sp === 'upper_left' || sp === 'side_left'
      ? boxX
      : sp === 'upper_right' || sp === 'side_right'
      ? boxX + boxW - pillW
      : boxX + (boxW - pillW) / 2;
  const pillY = boxY + (boxH - pillH) / 2;

  if (!isSafeMode) {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.7)';
    ctx.shadowBlur = 10;
  } else {
    ctx.shadowBlur = 0;
  }
  ctx.fillStyle = 'rgba(2, 6, 23, 0.92)';
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = format === 'typography' ? 2.5 : 1.8;
  ctx.beginPath();
  ctx.roundRect(pillX, pillY, pillW, pillH, [14]);
  ctx.fill();
  ctx.stroke();

  ctx.shadowBlur = 0;
  ctx.fillStyle = textColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 ${fontSize}px ${fontFamily}`;
  ctx.fillText(displayLabel, pillX + pillW / 2, pillY + pillH / 2, pillW - 18);
  ctx.restore();
}

/**
 * Main render function for deterministic frame rendering equivalent to the live preview
 */
export function renderFrameToCanvas(
  ctx: CanvasRenderingContext2D,
  project: AlcoEditingProject,
  video: HTMLVideoElement | null,
  currentTime: number,
  preloadedAssets?: PreloadedAssets,
  targetW: number = 720,
  targetH: number = 1280,
  isSafeMode: boolean = false
) {
  const sceneIdx = project.scenes.findIndex((s) => currentTime >= s.start && currentTime < s.end);
  const activeIdx = sceneIdx !== -1 ? sceneIdx : 0;
  const scene = project.scenes[activeIdx] || project.scenes[0];

  const scaleRatio = targetW / 720;

  // 1. Clear background
  ctx.fillStyle = '#020617';
  ctx.fillRect(0, 0, targetW, targetH);

  ctx.save();
  ctx.scale(scaleRatio, scaleRatio);

  // 2. Apply Camera Transform
  const transform = getCameraTransform(scene, currentTime);

  ctx.save();
  ctx.translate(360, 640);
  ctx.scale(transform.scale, transform.scale);
  ctx.translate(transform.x * 7.2, transform.y * 12.8);
  ctx.translate(-360, -640);

  // Apply visual correction filter
  if (scene?.visual_correction?.css_filter && !isSafeMode) {
    ctx.filter = scene.visual_correction.css_filter;
  }

  // Draw Content (Video or Visualizer fallback)
  if (video && video.videoWidth > 0 && !video.error) {
    drawCoverVideo(ctx, video, video.videoWidth, video.videoHeight, 720, 1280);
  } else {
    drawStudioVisualizerOnCanvas(ctx, currentTime, true);
  }

  ctx.filter = 'none';
  ctx.restore();

  // 3. Scene Transition Flash if applicable
  const sceneElapsed = currentTime - (scene?.start || 0);
  const { transition: effTrans, durationMs: transDur } = getRhythmAdjustedTransition(scene);
  const flashWindowSec = (transDur || 180) / 1000;
  if (effTrans === 'flash' && sceneElapsed < flashWindowSec) {
    const flashAlpha = (1 - sceneElapsed / flashWindowSec) * 0.45;
    ctx.fillStyle = `rgba(255, 255, 255, ${flashAlpha})`;
    ctx.fillRect(0, 0, 720, 1280);
  }

  // 4. Draw B-Roll Overlay (skipped in Safe Mode)
  drawBrollOverlay(ctx, scene, preloadedAssets?.brollImages, isSafeMode, currentTime);

  // 5. Draw Visual Evidence Overlay Cards (zero shadowBlur in Safe Mode)
  const evidenceRes = resolveEvidenceSceneForTime(project.scenes, activeIdx, currentTime);
  if (evidenceRes.scene) {
    drawVisualEvidenceOverlay(
      ctx,
      evidenceRes.scene,
      preloadedAssets?.evidenceImages,
      isSafeMode,
      currentTime,
      evidenceRes.isCarriedOver
    );
  }

  // 5.2 Draw Upper Editorial Headline & Internal Visual Layer strictly from FinalSceneRenderContract
  drawUpperHeadlineOnCanvas(ctx, scene, sceneElapsed, isSafeMode);
  drawInternalVisualLayerOnCanvas(ctx, scene, sceneElapsed, isSafeMode);

  // 5.5 Draw Visual Treatment Overlay (ALCO Auto Motion V5 Visual Treatment Library)
  const visualTreatmentPlan = scene?.finalRenderContract?.visualTreatment?.plan || scene?.visual_treatment;
  const visualTreatmentDecision = scene?.finalRenderContract?.visualTreatment
    ? scene.finalRenderContract.visualTreatment
    : visualTreatmentPlan
    ? getVisualTreatmentCompositionDecision(scene, visualTreatmentPlan, currentTime)
    : null;
  if (
    visualTreatmentPlan &&
    visualTreatmentDecision?.render &&
    visualTreatmentDecision.spatialPlacement !== 'suppressed' &&
    sceneElapsed >= (visualTreatmentDecision.startAfterSec || 0)
  ) {
    const effectiveVisualTreatmentPlan = {
      ...visualTreatmentPlan,
      ...(visualTreatmentDecision.placement ? { placement: visualTreatmentDecision.placement } : {}),
      ...(visualTreatmentDecision.variant ? { variant: visualTreatmentDecision.variant } : {}),
    };
    drawVisualTreatmentOnCanvas(
      ctx,
      effectiveVisualTreatmentPlan,
      sceneElapsed - (visualTreatmentDecision.startAfterSec || 0),
      preloadedAssets?.evidenceImages,
      isSafeMode,
      720,
      1280,
      visualTreatmentDecision.spatialAnchor
    );
  }

  // 6. Draw Dynamic Captions with Active Highlight (zero shadowBlur in Safe Mode)
  drawCaptionsOnCanvas(ctx, scene, currentTime, project, activeIdx, isSafeMode);

  ctx.restore();
}
