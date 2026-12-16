import { hasRenderableTreatmentData, TREATMENT_REGISTRY } from './registry';
import {
  RouteTreatmentContext,
  VisualTreatmentPlan,
} from './types';
import {
  extractMetricContent,
  extractListItems,
  extractBeforeAfterContent,
  extractProcessSteps,
  extractTimelineContent,
  extractCtaContent,
  extractProductContent,
  extractClaimContent,
  extractNetworkContent,
} from './contentExtractor';
import { buildNumberCounterParams } from './metrics/counter';
import { buildPercentageGrowthParams } from './metrics/growth';
import { buildSimpleBarChartParams } from './metrics/chart';
import { buildKeywordPopParams } from './typography/keywordPop';
import { buildClaimCardParams } from './typography/claimCard';
import { buildArrowFlowParams } from './diagrams/arrowFlow';
import { buildProcessStepsParams } from './diagrams/processSteps';
import { buildTimelineParams } from './diagrams/timeline';
import { buildAnimatedListParams } from './callouts/animatedList';
import { buildCtaActionParams } from './callouts/ctaAction';
import { buildBeforeAfterParams } from './comparisons/beforeAfter';
import { buildProductCardParams } from './product/productCard';
import { buildScreenshotZoomParams } from './screenshot/screenshotZoom';
import { buildHighlightBoxParams } from './screenshot/highlightBox';
import { buildIconNetworkParams } from './illustration/iconNetwork';

/**
 * Visual Treatment Router (Hardened)
 * Central decision router selecting optimal programmatic or asset-backed treatment
 * based on Scene Intelligence, Visual Evidence Director, and Visual Evidence Resolution.
 * 
 * Strict safety rules:
 * 1. No fabricated factual content or fake metrics.
 * 2. Metric visual treatments require verified transcript numbers or authentic metadata.
 * 3. Before/After requires genuine contrast data.
 * 4. Animated List requires structurally extractable items.
 * 5. Strict fallback hierarchy: Authentic Evidence -> Structured Motion -> Text Emphasis -> Talking Head.
 */
function* eligibleVisualTreatments(ctx: RouteTreatmentContext, exploreAlternatives = false): Generator<VisualTreatmentPlan> {
  const {
    role,
    adRole,
    visualPurpose,
    preferredVisual,
    directive,
    resolution,
    transcript,
    duration,
  } = ctx;

  const textUpper = transcript.toUpperCase();

  // 1. EXTRACT STRUCTURED CONTENT FROM TRANSCRIPT & CONTEXT
  const metricContent = extractMetricContent(transcript);
  const listContent = extractListItems(transcript);
  const beforeAfterContent = extractBeforeAfterContent(transcript);
  const processContent = extractProcessSteps(transcript);
  const timelineContent = extractTimelineContent(transcript);
  const ctaContent = extractCtaContent(transcript, ctx.emphasisTarget, ctx.aiCreativeIntent);
  const productContent = extractProductContent(transcript, ctx.emphasisTarget);
  const claimContent = extractClaimContent(transcript, ctx.emphasisTarget);
  const networkContent = extractNetworkContent(transcript, ctx.emphasisTarget);
  const aiIntent = ctx.aiCreativeIntent;
  const representation = aiIntent?.visualRepresentation;
  const aiFamily = aiIntent?.treatmentFamilySuggestion;
  const keyword = textUpper.match(/\b(?:DISKON|PENAWARAN|HARGA|PRODUK|PROMO|PROMOSI|OFFER|BELI|INVESTASI)\b/)?.[0];
  const branch = aiFamily === 'PRODUCT' ? 'AI_PRODUCT' : adRole === 'offer' || visualPurpose === 'OFFER' ? 'EXPLICIT_OFFER'
    : keyword && role === 'solution' ? 'KEYWORD' : 'NONE';
  const verifiedAsset = resolution.status === 'EXACT_EVIDENCE' && resolution.resolvedAsset?.type === 'product' &&
    resolution.resolvedAsset.url ? resolution.resolvedAsset : undefined;
  const verifiedName = verifiedAsset?.label?.trim() || verifiedAsset?.name?.trim();
  const productName = productContent.productName || verifiedName;
  const diagramOrDemo = aiFamily === 'DIAGRAM' || visualPurpose === 'DEMO' ||
    ['PROCESS_ANIMATION', 'RELATIONSHIP_DIAGRAM', 'CONCEPTUAL_ILLUSTRATION'].includes(representation ?? '');
  const concreteOffer = Boolean(verifiedName || productContent.offerPrice || productContent.badge?.startsWith('DISKON '));
  const productReason = branch === 'NONE' ? 'NO_COMMERCIAL_SIGNAL'
    : branch === 'KEYWORD' && (diagramOrDemo || !concreteOffer) ? 'WEAK_COMMERCIAL_KEYWORD'
    : !productName ? 'UNSUPPORTED_PRODUCT_NAME' : undefined;
  const reportProduct = (result: 'GENERATED' | 'REJECTED' | 'NOT_EVALUATED', reason?: string) => ctx.onProductRouting?.({
    role, adRole, visualPurpose, treatmentFamilySuggestion: aiFamily, branch, keyword,
    provenance: productContent.productName ? 'TRANSCRIPT' : verifiedName ? 'VERIFIED_ASSET' : 'NONE',
    validProductContent: Boolean(productName),
    confidence: { process: processContent.confidence, network: networkContent.confidence, timeline: timelineContent.confidence },
    result, reason,
  });
  reportProduct(productReason ? 'REJECTED' : 'NOT_EVALUATED', productReason);
  const productParams = () => buildProductCardParams(ctx, { ...productContent, productName: productName ?? null },
    { assetUrl: verifiedAsset?.url });
  const aiVisualNeed = aiIntent?.visualNeed;
  const aiWantsCleanTalkingHead =
    representation === 'CLEAN_TALKING_HEAD' ||
    aiIntent?.restraintRecommended === true ||
    aiVisualNeed === 'NONE' ||
    aiFamily === 'TALKING_HEAD' ||
    aiFamily === 'NONE' ||
    aiIntent?.coexistenceGuidance?.includes('PRESERVE_TALKING_HEAD') ||
    aiIntent?.coexistenceGuidance?.includes('KEEP_VISUALLY_CLEAN');

  const structuredIntent = representation === 'PROGRAMMATIC_BROLL' || representation === 'RELATIONSHIP_DIAGRAM' ||
    representation === 'CONCEPTUAL_ILLUSTRATION' || representation === 'PROCESS_ANIMATION' || representation === 'DATA_VISUALIZATION';
  const allowRestrainedAlternative = exploreAlternatives && structuredIntent && aiVisualNeed !== 'NONE' &&
    aiFamily !== 'NONE' && aiFamily !== 'TALKING_HEAD';
  if (aiWantsCleanTalkingHead && !allowRestrainedAlternative && role !== 'cta' && adRole !== 'cta') {
    yield {
      family: 'TALKING_HEAD',
      template: 'TALKING_HEAD_FOCUS',
      duration: Math.min(duration, 2.5),
      params: {
        type: 'TALKING_HEAD_FOCUS',
        duration: Math.min(duration, 2.5),
        framing: 'PRESENTER_CENTERED',
        subtleZoom: true,
      },
      rationale: `AI Creative Intent accepted: ${aiIntent?.rationale || 'clean talking-head focus is stronger than an additional overlay.'}`,
      sourceDirective: directive,
      evidenceResolved: false,
      requiresHold: false,
      placement: 'FULL_SCREEN',
    };
    return;
  }

  const animatedList: VisualTreatmentPlan = {
    family: 'CALLOUT',
    template: 'ANIMATED_LIST',
    duration: Math.min(duration, 3.0),
    params: buildAnimatedListParams(ctx, listContent),
    rationale: 'Multiple distinct points extracted: deploying Animated List checklist.',
    sourceDirective: directive,
    evidenceResolved: false,
    requiresHold: false,
    placement: 'CENTER',
  };
  const prioritizeList = !aiWantsCleanTalkingHead && resolution.status !== 'EXACT_EVIDENCE' &&
    listContent.confidence >= 0.7 && processContent.confidence < 0.7 &&
    role !== 'cta' && adRole !== 'cta' && visualPurpose !== 'CTA' && aiFamily !== 'CTA' && aiVisualNeed !== 'CTA_FOCUS' &&
    (visualPurpose === 'DEMO' || visualPurpose === 'EXPLANATION' ||
      role === 'solution' || role === 'explanation' || adRole === 'demo' ||
      adRole === 'solution' || adRole === 'insight');
  if (prioritizeList) yield animatedList;

  if ((aiFamily === 'METRIC' || representation === 'DATA_VISUALIZATION') && metricContent.confidence >= 0.7) {
    if (metricContent.isPercentageGrowth && metricContent.fromValue && metricContent.toValue) {
      yield {
        family: 'METRIC_ANIMATION',
        template: 'PERCENTAGE_GROWTH',
        duration: Math.max(2.2, Math.min(duration, 3.0)),
        params: buildPercentageGrowthParams(ctx, metricContent),
        rationale: `AI Creative Intent accepted as validated metric treatment: ${aiIntent?.rationale || 'verified transcript metric supports visual emphasis.'}`,
        sourceDirective: directive,
        evidenceResolved: false,
        requiresHold: true,
        placement: 'CENTER',
      };
    }

    if (metricContent.isComparison && metricContent.fromValue && metricContent.toValue) {
      yield {
        family: 'METRIC_ANIMATION',
        template: 'SIMPLE_BAR_CHART',
        duration: Math.max(2.2, Math.min(duration, 3.0)),
        params: buildSimpleBarChartParams(ctx, metricContent),
        rationale: `AI Creative Intent accepted as validated comparison metric: ${aiIntent?.rationale || 'real comparative metric supports chart treatment.'}`,
        sourceDirective: directive,
        evidenceResolved: false,
        requiresHold: true,
        placement: 'CENTER',
      };
    }

    yield {
      family: 'METRIC_ANIMATION',
      template: 'NUMBER_COUNTER',
      duration: Math.max(2.2, Math.min(duration, 3.0)),
      params: buildNumberCounterParams(ctx, metricContent),
      rationale: `AI Creative Intent accepted as validated number counter: ${aiIntent?.rationale || 'real numeric claim supports metric treatment.'}`,
      sourceDirective: directive,
      evidenceResolved: false,
      requiresHold: true,
      placement: 'CENTER',
    };
  }

  if (aiFamily === 'SCREENSHOT' && resolution.status === 'EXACT_EVIDENCE' && resolution.resolvedAsset) {
    yield {
      family: 'SCREENSHOT_HIGHLIGHT',
      template: directive?.motionIntent === 'HOLD_AND_HIGHLIGHT' ? 'HIGHLIGHT_BOX' : 'SCREENSHOT_ZOOM',
      duration: Math.max(2.4, Math.min(duration, 3.2)),
      params: directive?.motionIntent === 'HOLD_AND_HIGHLIGHT' ? buildHighlightBoxParams(ctx) : buildScreenshotZoomParams(ctx),
      rationale: `AI Creative Intent accepted with authentic evidence: ${aiIntent?.rationale || 'verified user asset supports screenshot treatment.'}`,
      sourceDirective: directive,
      evidenceResolved: true,
      requiresHold: true,
      placement: 'CENTER',
    };
  }

  if (aiFamily === 'DIAGRAM' || representation === 'PROCESS_ANIMATION' || representation === 'RELATIONSHIP_DIAGRAM' ||
      representation === 'CONCEPTUAL_ILLUSTRATION' || representation === 'PROGRAMMATIC_BROLL') {
    if (processContent.confidence >= 0.7) {
      yield {
        family: 'DIAGRAM_FLOW',
        template: 'ARROW_FLOW',
        duration: Math.min(duration, 3.0),
        params: buildArrowFlowParams(ctx, processContent),
        rationale: `AI Creative Intent accepted as validated diagram flow: ${aiIntent?.rationale || 'extractable process supports diagram treatment.'}`,
        sourceDirective: directive,
        evidenceResolved: false,
        requiresHold: false,
        placement: 'CENTER',
      };
    }
    if (networkContent.confidence >= 0.7 && networkContent.nodes.length >= 3) {
      yield {
        family: 'ANIMATED_ILLUSTRATION',
        template: 'ICON_NETWORK',
        duration: Math.min(duration, 3.2),
        params: buildIconNetworkParams(ctx, networkContent),
        rationale: `AI Creative Intent accepted as validated system diagram: ${aiIntent?.rationale || 'extractable network nodes support diagram treatment.'}`,
        sourceDirective: directive,
        evidenceResolved: false,
        requiresHold: false,
        placement: 'CENTER',
      };
    }
  }

  if ((aiFamily === 'KINETIC_TYPOGRAPHY' || representation === 'EDITORIAL_TYPOGRAPHY') && ctx.emphasisTarget) {
    yield {
      family: 'KINETIC_TYPOGRAPHY',
      template: 'KEYWORD_POP',
      duration: Math.min(duration, 2.0),
      params: buildKeywordPopParams(ctx, { mainWord: ctx.emphasisTarget.toUpperCase() }),
      rationale: `AI Creative Intent accepted as concise text emphasis: ${aiIntent?.rationale || 'AI requested lightweight text emphasis.'}`,
      sourceDirective: directive,
      evidenceResolved: false,
      requiresHold: false,
      placement: 'UPPER_THIRD',
    };
  }

  if (ctaContent.confidence >= 0.7 && ctaContent.actionButtonText && (aiFamily === 'CTA' || aiVisualNeed === 'CTA_FOCUS')) {
    yield {
      family: 'CTA',
      template: 'CTA_ACTION',
      duration: Math.min(duration, 2.8),
      params: buildCtaActionParams(ctx, ctaContent),
      rationale: `AI Creative Intent accepted as CTA focus: ${aiIntent?.rationale || 'AI requested decisive action focus.'}`,
      sourceDirective: directive,
      evidenceResolved: false,
      requiresHold: true,
      placement: 'UPPER_THIRD',
    };
  }

  if (branch === 'AI_PRODUCT' && !productReason) {
    reportProduct('GENERATED');
    yield {
      family: 'PRODUCT_SHOWCASE',
      template: 'PRODUCT_CARD',
      duration: Math.min(duration, 3.2),
      params: productParams(),
      rationale: `AI Creative Intent accepted as product focus: ${aiIntent?.rationale || 'AI requested product/showcase focus.'}`,
      sourceDirective: directive,
      evidenceResolved: Boolean(verifiedAsset),
      requiresHold: true,
      placement: 'UPPER_THIRD',
    };
  }

  // 2. HOOK MOMENT (0-3s)
  if (role === 'hook' || adRole === 'hook') {
    yield {
      family: 'KINETIC_TYPOGRAPHY',
      template: 'KEYWORD_POP',
      duration: Math.min(duration, 2.0),
      params: buildKeywordPopParams(ctx),
      rationale: '0-3s Hook pattern interrupt: deploying high-energy Keyword Pop punch.',
      sourceDirective: directive,
      evidenceResolved: false,
      requiresHold: false,
      placement: 'UPPER_THIRD',
    };
  }

  // 2. CTA MOMENT
  if (ctaContent.confidence >= 0.7 && ctaContent.actionButtonText && (role === 'cta' || adRole === 'cta' || visualPurpose === 'CTA')) {
    yield {
      family: 'CTA',
      template: 'CTA_ACTION',
      duration: Math.min(duration, 2.8),
      params: buildCtaActionParams(ctx, ctaContent),
      rationale: 'CTA intent detected: deploying high-visibility action card with directional prompt.',
      sourceDirective: directive,
      evidenceResolved: false,
      requiresHold: true,
      placement: 'UPPER_THIRD',
    };
  }

  // 3. COMMERCIAL OFFER / PRODUCT
  if ((branch === 'EXPLICIT_OFFER' || branch === 'KEYWORD') && !productReason) {
    reportProduct('GENERATED');
    yield {
      family: 'PRODUCT_SHOWCASE',
      template: 'PRODUCT_CARD',
      duration: Math.min(duration, 3.2),
      params: productParams(),
      rationale: 'Commercial offer moment detected: deploying structured product showcase card.',
      sourceDirective: directive,
      evidenceResolved: Boolean(verifiedAsset),
      requiresHold: true,
      placement: 'UPPER_THIRD',
    };
  }

  // 4. COMPARISON (BEFORE / AFTER)
  // Only route to BEFORE_AFTER if genuine contrast could be extracted
  if (
    textUpper.includes('BEFORE AFTER') ||
    textUpper.includes('DULU') ||
    textUpper.includes('SEKARANG') ||
    textUpper.includes('CARA LAMA') ||
    textUpper.includes('BEDANYA') ||
    (role === 'curiosity' && /BEDANYA|BANDINGKAN|VS|DARIPADA/i.test(textUpper))
  ) {
    if (beforeAfterContent.confidence >= 0.7) {
      yield {
        family: 'COMPARISON',
        template: 'BEFORE_AFTER',
        duration: Math.min(duration, 3.0),
        params: buildBeforeAfterParams(ctx, beforeAfterContent),
        rationale: 'Contrast/comparison detected with extractable states: deploying Before/After split card.',
        sourceDirective: directive,
        evidenceResolved: resolution.status === 'EXACT_EVIDENCE',
        requiresHold: true,
        placement: 'UPPER_THIRD',
      };
    }
    // Contrast failed to extract -> fallback to Text Emphasis (Claim Card or Keyword Pop)
    yield {
      family: 'KINETIC_TYPOGRAPHY',
      template: 'CLAIM_CARD',
      duration: Math.min(duration, 2.8),
      params: buildClaimCardParams(ctx, claimContent),
      rationale: 'Comparative intent detected without two distinct states: falling back to Claim Card.',
      sourceDirective: directive,
      evidenceResolved: false,
      requiresHold: false,
      placement: 'UPPER_THIRD',
    };
  }

  // 5. METRIC / PROOF MOMENTS (STRICT HARDENING)
  if (
    visualPurpose === 'PROOF' ||
    preferredVisual === 'METRIC' ||
    role === 'proof' ||
    resolution.metricData !== undefined
  ) {
    // 5A. Exact authentic screenshot evidence exists (Tier 1 Fallback)
    if (resolution.status === 'EXACT_EVIDENCE' && resolution.resolvedAsset) {
      if (directive?.motionIntent === 'HOLD_AND_HIGHLIGHT') {
        yield {
          family: 'SCREENSHOT_HIGHLIGHT',
          template: 'HIGHLIGHT_BOX',
          duration: Math.max(2.4, Math.min(duration, 3.2)),
          params: buildHighlightBoxParams(ctx),
          rationale: 'Exact user screenshot matched with focal highlight intent: deploying Highlight Box on authentic asset.',
          sourceDirective: directive,
          evidenceResolved: true,
          requiresHold: true,
          placement: 'CENTER',
        };
      }

      yield {
        family: 'SCREENSHOT_HIGHLIGHT',
        template: 'SCREENSHOT_ZOOM',
        duration: Math.max(2.4, Math.min(duration, 3.2)),
        params: buildScreenshotZoomParams(ctx),
        rationale: 'Exact user screenshot matched: deploying Screenshot Zoom with focal border glow.',
        sourceDirective: directive,
        evidenceResolved: true,
        requiresHold: true,
        placement: 'CENTER',
      };
    }

    // 5B. Evidence unavailable -> Check for real numeric data in transcript or resolution
    const hasRealNumeric =
      metricContent.confidence >= 0.7 ||
      Boolean(
        resolution.metricData &&
          (resolution.metricData.fromValue ||
            resolution.metricData.toValue ||
            resolution.metricData.primaryNumber !== undefined)
      );

    if (hasRealNumeric) {
      // 5B.1. Percentage Growth: e.g. "naik dari 1% menjadi 3%"
      if (metricContent.isPercentageGrowth && metricContent.fromValue && metricContent.toValue) {
        yield {
          family: 'METRIC_ANIMATION',
          template: 'PERCENTAGE_GROWTH',
          duration: Math.max(2.2, Math.min(duration, 3.0)),
          params: buildPercentageGrowthParams(ctx, metricContent),
          rationale: 'Deploying native Percentage Growth animation from verified transcript numbers.',
          sourceDirective: directive,
          evidenceResolved: false,
          requiresHold: true,
          placement: 'CENTER',
        };
      }

      // 5B.2. Comparative Bar Chart: e.g. comparative multiplier
      if (metricContent.isComparison && metricContent.fromValue && metricContent.toValue) {
        yield {
          family: 'METRIC_ANIMATION',
          template: 'SIMPLE_BAR_CHART',
          duration: Math.max(2.2, Math.min(duration, 3.0)),
          params: buildSimpleBarChartParams(ctx, metricContent),
          rationale: 'Deploying programmatic Simple Bar Chart for comparative metric.',
          sourceDirective: directive,
          evidenceResolved: false,
          requiresHold: true,
          placement: 'CENTER',
        };
      }

      // 5B.3. Single Achievement Number Counter
      yield {
        family: 'METRIC_ANIMATION',
        template: 'NUMBER_COUNTER',
        duration: Math.max(2.2, Math.min(duration, 3.0)),
        params: buildNumberCounterParams(ctx, metricContent),
        rationale: 'Deploying programmatic Number Counter for empirical milestone.',
        sourceDirective: directive,
        evidenceResolved: false,
        requiresHold: true,
        placement: 'CENTER',
      };
    }

    // 5C. Proof moment WITHOUT numbers and WITHOUT authentic evidence:
    // Strictly forbid fake counters or fabricated metrics!
    // Fallback Tier 3: Text Emphasis (Claim Card or Keyword Pop)
    if (ctx.emphasisTarget) {
      yield {
        family: 'KINETIC_TYPOGRAPHY',
        template: 'KEYWORD_POP',
        duration: Math.min(duration, 2.0),
        params: buildKeywordPopParams(ctx, { mainWord: ctx.emphasisTarget.toUpperCase() }),
        rationale: 'Proof moment without numeric data: falling back to Keyword Pop on emphasis target.',
        sourceDirective: directive,
        evidenceResolved: false,
        requiresHold: false,
        placement: 'UPPER_THIRD',
      };
    }

    yield {
      family: 'KINETIC_TYPOGRAPHY',
      template: 'CLAIM_CARD',
      duration: Math.min(duration, 2.8),
      params: buildClaimCardParams(ctx, claimContent),
      rationale: 'Proof moment without numeric data: falling back to Claim Card with transcript quote.',
      sourceDirective: directive,
      evidenceResolved: false,
      requiresHold: false,
      placement: 'UPPER_THIRD',
    };
  }

  // 6. UI DEMO MOMENTS
  if (visualPurpose === 'DEMO' || preferredVisual === 'UI_DEMO' || adRole === 'demo') {
    if (resolution.status === 'EXACT_EVIDENCE' && resolution.resolvedAsset) {
      yield {
        family: 'SCREENSHOT_HIGHLIGHT',
        template: 'SCREENSHOT_ZOOM',
        duration: Math.min(duration, 3.0),
        params: buildScreenshotZoomParams(ctx),
        rationale: 'UI Demo directive with authentic screenshot matched: deploying Screenshot Zoom.',
        sourceDirective: directive,
        evidenceResolved: true,
        requiresHold: true,
        placement: 'CENTER',
      };
    }

    if (processContent.confidence >= 0.7) {
      yield {
        family: 'DIAGRAM_FLOW',
        template: 'PROCESS_STEPS',
        duration: Math.min(duration, 3.2),
        params: buildProcessStepsParams(ctx, processContent),
        rationale: 'UI Demo directive without user screenshot: deploying extracted Process Steps workflow.',
        sourceDirective: directive,
        evidenceResolved: false,
        requiresHold: false,
        placement: 'CENTER',
      };
    }

    yield {
      family: 'KINETIC_TYPOGRAPHY',
      template: 'CLAIM_CARD',
      duration: Math.min(duration, 2.8),
      params: buildClaimCardParams(ctx, claimContent),
      rationale: 'UI Demo directive without asset or steps: deploying Claim Card.',
      sourceDirective: directive,
      evidenceResolved: false,
      requiresHold: false,
      placement: 'UPPER_THIRD',
    };
  }

  // 7. PROCESS / FLOW / TIMELINE EXPLANATION
  if (
    visualPurpose === 'EXPLANATION' || representation === 'PROGRAMMATIC_BROLL' ||
    role === 'explanation' ||
    adRole === 'insight' ||
    adRole === 'solution'
  ) {
    // 7A. Chronological / Timeline (requires valid milestones)
    if (timelineContent.confidence >= 0.7) {
      yield {
        family: 'TIMELINE',
        template: 'TIMELINE',
        duration: Math.min(duration, 3.0),
        params: buildTimelineParams(ctx, timelineContent),
        rationale: 'Extracted timeline milestones: deploying Timeline visual.',
        sourceDirective: directive,
        evidenceResolved: false,
        requiresHold: false,
        placement: 'CENTER',
      };
    }

    // 7B. Sequential Process (steps / workflow)
    if (processContent.confidence >= 0.7) {
      yield {
        family: 'DIAGRAM_FLOW',
        template: 'ARROW_FLOW',
        duration: Math.min(duration, 3.0),
        params: buildArrowFlowParams(ctx, processContent),
        rationale: 'System process/flow extracted: deploying connected Arrow Flow diagram.',
        sourceDirective: directive,
        evidenceResolved: false,
        requiresHold: false,
        placement: 'CENTER',
      };
    }

    // 7C. Ecosystem / Multi-feature Icon Network (>= 3 distinct components)
    if (networkContent.confidence >= 0.7 && networkContent.nodes.length >= 3) {
      yield {
        family: 'ANIMATED_ILLUSTRATION',
        template: 'ICON_NETWORK',
        duration: Math.min(duration, 3.2),
        params: buildIconNetworkParams(ctx, networkContent),
        rationale: 'Connected system/ecosystem nodes extracted from transcript: deploying dynamic Icon Network.',
        sourceDirective: directive,
        evidenceResolved: false,
        requiresHold: false,
        placement: 'CENTER',
      };
    }

    // 7D. Multiple points / Checklist / Errors (requires valid list extraction)
    if (!prioritizeList && listContent.confidence >= 0.7) {
      yield animatedList;
    }

    // 7E. Fallback for explanation with repetition & rhythm control
    const lastTreatment = ctx.recentTreatments && ctx.recentTreatments.length > 0
      ? ctx.recentTreatments[ctx.recentTreatments.length - 1]
      : null;

    if (lastTreatment === 'CLAIM_CARD') {
      if (ctx.emphasisTarget) {
        yield {
          family: 'KINETIC_TYPOGRAPHY',
          template: 'KEYWORD_POP',
          duration: Math.min(duration, 2.0),
          params: buildKeywordPopParams(ctx, { mainWord: ctx.emphasisTarget.toUpperCase() }),
          rationale: 'Balancing visual rhythm: switching from consecutive Claim Card to concise Keyword Pop.',
          sourceDirective: directive,
          evidenceResolved: false,
          requiresHold: false,
          placement: 'UPPER_THIRD',
        };
      }

      yield {
        family: 'TALKING_HEAD',
        template: 'TALKING_HEAD_FOCUS',
        duration: Math.min(duration, 2.5),
        params: {
          type: 'TALKING_HEAD_FOCUS',
          duration: Math.min(duration, 2.5),
          framing: 'PRESENTER_CENTERED',
          subtleZoom: true,
        },
        rationale: 'Balancing rhythm after Claim Card: clean presenter focus without graphic fatigue.',
        sourceDirective: directive,
        evidenceResolved: false,
        requiresHold: false,
        placement: 'FULL_SCREEN',
      };
      return;
    }

    yield {
      family: 'KINETIC_TYPOGRAPHY',
      template: 'CLAIM_CARD',
      duration: Math.min(duration, 2.8),
      params: buildClaimCardParams(ctx, claimContent),
      rationale: 'Conceptual insight detected: deploying Claim Card.',
      sourceDirective: directive,
      evidenceResolved: false,
      requiresHold: false,
      placement: 'UPPER_THIRD',
    };
  }

  // 9. DEFAULT / NARRATIVE / EMOTION -> TALKING HEAD FOCUS (Tier 4 Fallback)
  yield {
    family: 'TALKING_HEAD',
    template: 'TALKING_HEAD_FOCUS',
    duration: Math.min(duration, 2.5),
    params: {
      type: 'TALKING_HEAD_FOCUS',
      duration: Math.min(duration, 2.5),
      framing: 'PRESENTER_CENTERED',
      subtleZoom: true,
    },
    rationale: 'Narrative emotional moment: maintaining presenter focus without cluttering overlays.',
    sourceDirective: directive,
    evidenceResolved: false,
    requiresHold: false,
    placement: 'FULL_SCREEN',
  };
}

export function routeVisualTreatment(ctx: RouteTreatmentContext): VisualTreatmentPlan {
  const primary = eligibleVisualTreatments(ctx).next();
  if (primary.done) throw new Error('Missing talking-head fallback');
  return primary.value;
}

/** Ranked alternatives from the same rules and validated content extractors as the legacy route. */
export function routeVisualTreatmentCandidates(ctx: RouteTreatmentContext): VisualTreatmentPlan[] {
  const plans = [...eligibleVisualTreatments(ctx, true)];
  const fallback = plans.find((plan) => plan.family === 'TALKING_HEAD') ?? routeVisualTreatment(ctx);
  const representation = ctx.aiCreativeIntent?.visualRepresentation;
  const focalWords = new Set(String(ctx.aiCreativeIntent?.focalMessage ?? '').toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) ?? []);
  const ranked = plans.flatMap((plan, index) => {
    const meta = TREATMENT_REGISTRY[plan.template];
    if (!meta || plan.family === 'TALKING_HEAD' || plan.duration < 0.6 || !hasRenderableTreatmentData(plan)) return [];
    const words = new Set(JSON.stringify(plan.params).toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) ?? []);
    const focalMatch = [...focalWords].filter((word) => words.has(word)).length;
    const representationMatch =
      (representation === 'PROCESS_ANIMATION' && ['ARROW_FLOW', 'PROCESS_STEPS', 'TIMELINE'].includes(plan.template)) ||
      (['CONCEPTUAL_ILLUSTRATION', 'RELATIONSHIP_DIAGRAM'].includes(representation ?? '') && plan.template === 'ICON_NETWORK') ||
      (representation === 'DATA_VISUALIZATION' && plan.family === 'METRIC_ANIMATION') ||
      (representation === 'PROGRAMMATIC_BROLL' && meta.isProgrammaticGraphic) ||
      ((representation === 'EVIDENCE' || representation === 'AUTHENTIC_BROLL') && plan.evidenceResolved);
    const compact = plan.template === 'KEYWORD_POP' || plan.template === 'CLAIM_CARD';
    const prioritizePresenter = ctx.aiCreativeIntent?.talkingHeadPriority === 'HIGH' || ctx.duration < 1.6;
    const score = -index + Math.min(4, focalMatch) + (representationMatch ? 8 : 0) +
      (plan.evidenceResolved ? 2 : 0) + (prioritizePresenter && compact ? 3 : 0);
    const safePlan = plan.params.type === 'CLAIM_CARD' && plan.params.verifiedBadge === 'VERIFIED EVIDENCE'
      ? { ...plan, params: { ...plan.params, verifiedBadge: 'INSIGHT', authorOrSource: undefined } }
      : plan;
    // Generic typography should stay behind the list when the routing rules lead with it.
    const rankedScore = compact && !plan.evidenceResolved && plans[0]?.template === 'ANIMATED_LIST'
      ? Math.min(score, -1)
      : score;
    return [{ plan: safePlan, score: rankedScore }];
  }).sort((a, b) => b.score - a.score);
  const unique = new Map<VisualTreatmentPlan['template'], VisualTreatmentPlan>();
  for (const { plan } of ranked) if (!unique.has(plan.template)) unique.set(plan.template, plan);
  if (fallback.family === 'TALKING_HEAD') unique.set(fallback.template, fallback);
  return [...unique.values()];
}
