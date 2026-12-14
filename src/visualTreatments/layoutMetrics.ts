import type { AnyTreatmentParams, VisualVariant } from './types';

export const VISUAL_OUTPUT = { width: 720, height: 1280, fps: 24 };
export const READABLE_CARD_HEIGHT_PERCENT = 7.5;

export interface TreatmentLayoutMetrics {
  fontSize: number;
  lineHeight: number;
  padding: number;
  minDurationSec: number;
}

export function treatmentLayoutMetrics(variant?: VisualVariant): TreatmentLayoutMetrics {
  const fontSize = variant === 'COMPACT' ? 19 : variant === 'BOLD' ? 27 : 23;
  return { fontSize, lineHeight: Math.ceil(fontSize * 1.25), padding: 12, minDurationSec: 0.8 };
}

export function estimateTreatmentHeight(params: AnyTreatmentParams, widthPx: number, metrics: TreatmentLayoutMetrics): number {
  const capacity = Math.max(1, Math.floor((widthPx * 0.92 - 2 * metrics.padding) / (metrics.fontSize * 0.66)));
  const lines = (text?: string, chars = capacity) => text ? Math.max(1, Math.ceil(text.length / chars)) : 0;
  const { lineHeight, padding } = metrics;
  let rows = 1;
  switch (params.type) {
    case 'ICON_NETWORK': {
      const labelsFit = params.centerNode.label.length <= 8 &&
        params.orbitNodes.every((node) => node.label.length <= 14);
      const labelFontAtWidth = 16 * widthPx / 550;
      return labelsFit && labelFontAtWidth >= 14 ? widthPx * (290 / 550) : Infinity;
    }
    case 'PROCESS_STEPS':
      return 2 * padding + lines(params.title) * lineHeight +
        params.steps.reduce((height, step) => height + (lines(step.title) + lines(step.desc)) * lineHeight + 20, 0);
    case 'TIMELINE':
      return 2 * padding + lines(params.title) * lineHeight +
        params.milestones.reduce((height, item) => height + (lines(item.timeLabel + ' ' + item.title) + lines(item.desc)) * lineHeight + 20, 0);
    case 'ARROW_FLOW': {
      const horizontal = params.flowDirection !== 'DOWN';
      const perNode = horizontal ? Math.max(1, Math.floor(capacity / Math.max(1, params.nodes.length)) - 2) : capacity;
      const heights = params.nodes.map((node) => (lines(node.label, perNode) + lines(node.sublabel, perNode)) * lineHeight + 20);
      return 2 * padding + lines(params.title) * lineHeight +
        (horizontal ? Math.max(0, ...heights) : heights.reduce((total, height) => total + height, 0));
    }
    case 'ANIMATED_LIST':
      return 2 * padding + lines(params.headline) * lineHeight +
        params.items.reduce((height, item) => height + lines(item.text) * lineHeight + 20, 0);
    case 'KEYWORD_POP': rows = 1.6 * lines(params.mainWord, Math.max(1, Math.floor(capacity / 1.48))) + lines(params.supportingText); break;
    case 'CLAIM_CARD': rows = lines(params.title) + lines(params.claim) + lines(params.verifiedBadge) + lines(params.authorOrSource); break;
    case 'SIMPLE_BAR_CHART': rows = lines(params.title) + params.bars.length * 1.5 + lines(params.comparisonNote); break;
    case 'NUMBER_COUNTER': rows = lines(params.label) + 1.65 + lines(params.emphasis) + lines(params.badgeText); break;
    case 'PERCENTAGE_GROWTH': rows = lines(params.primaryText) + 1 + lines(params.growthMultiplier) + lines(params.emphasis) + lines(params.subtext); break;
    case 'BEFORE_AFTER': {
      const half = Math.max(1, Math.floor(capacity / 2) - 2);
      rows = lines(params.title) + Math.max(lines(params.beforeLabel, half) + lines(params.beforeText, half),
        lines(params.afterLabel, half) + lines(params.afterText, half)) + lines(params.improvementMetric);
      break;
    }
    case 'PRODUCT_CARD': rows = lines(params.productName) + lines(params.badge) + lines(params.offerPrice) + lines(params.originalPrice) +
      params.features.reduce((count, feature) => count + lines(feature), 0) + lines(params.urgencyText); break;
    case 'CTA_ACTION': rows = lines(params.headline) + lines(params.actionButtonText) + lines(params.urgencyNote); break;
  }
  return rows * lineHeight + 2 * padding;
}
