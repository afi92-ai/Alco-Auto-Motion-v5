import React from 'react';
import type { AnyTreatmentParams } from '../../src/visualTreatments/types';
import { AssetMedia } from './VisualMedia';
import type { Treatment } from './visualTypes';
import { treatmentLayoutMetrics, VISUAL_OUTPUT } from '../../src/visualTreatments/layoutMetrics';

type MetricParams = Extract<AnyTreatmentParams, { type: 'NUMBER_COUNTER' | 'PERCENTAGE_GROWTH' | 'SIMPLE_BAR_CHART' }>;
type FlowParams = Extract<AnyTreatmentParams, { type: 'ICON_NETWORK' | 'PROCESS_STEPS' | 'ANIMATED_LIST' | 'ARROW_FLOW' | 'TIMELINE' }>;
type CopyParams = Extract<AnyTreatmentParams, { type: 'KEYWORD_POP' | 'CLAIM_CARD' | 'BEFORE_AFTER' | 'CTA_ACTION' }>;

const unit = (value: number) => Math.max(0, Math.min(1, value));
const panel: React.CSSProperties = { width: '92%', maxHeight: '96%', overflow: 'hidden', padding: treatmentLayoutMetrics().padding, boxSizing: 'border-box' };

function Metrics({ params: p, progress, accent }: { params: MetricParams; progress: number; accent: string }) {
  if (p.type === 'NUMBER_COUNTER') {
    const value = p.fromValue + (p.toValue - p.fromValue) * progress;
    const decimals = Math.max(...[p.fromValue, p.toValue].map((n) => String(n).split('.')[1]?.length ?? 0));
    return <div style={panel}><strong>{p.label}</strong>
      <div style={{ fontSize: '1.65em', color: accent }}>{progress === 1 ? p.formattedTarget :
        (p.prefix ?? '') + value.toLocaleString('id-ID', { maximumFractionDigits: Math.min(6, decimals) }) + (p.suffix ?? '')}</div>
      <span>{p.emphasis}</span>{p.badgeText && <small> · {p.badgeText}</small>}</div>;
  }
  if (p.type === 'PERCENTAGE_GROWTH') return <div style={panel}>
    <strong>{p.primaryText}</strong><div style={{ color: accent }}>{p.fromValue} {p.direction === 'DOWN' ? '↘' : '→'} {p.toValue}</div>
    {p.growthMultiplier && <div>{p.growthMultiplier}</div>}<div>{p.emphasis}</div>{p.subtext && <small>{p.subtext}</small>}
  </div>;
  const min = Math.min(0, ...p.bars.map((bar) => bar.value));
  const max = Math.max(0, ...p.bars.map((bar) => bar.value));
  return <div style={panel}><strong>{p.title}</strong>
    {p.bars.map((bar, i) => <div key={i} style={{ display: 'grid', gridTemplateColumns: '1fr 1.5fr auto', gap: 8, margin: '5px 0' }}>
      <span>{bar.label}</span><svg viewBox="0 0 100 10" preserveAspectRatio="none" width="100%" height="12">
        <rect width="100" height="10" fill="#394056" />
        <rect x={100 * (Math.min(0, bar.value * progress) - min) / (max - min || 1)} height="10"
          width={100 * Math.abs(bar.value) * progress / (max - min || 1)} fill={bar.color ?? (bar.highlight || i === p.highlightIndex ? accent : '#9aa8c4')} />
      </svg><span>{bar.displayValue}</span>
    </div>)}{p.comparisonNote && <small>{p.comparisonNote}</small>}</div>;
}

const iconMarks: Record<string, string> = { layers: '▱', search: '⌕', file: '▤', database: '▥', globe: '◎',
  check: '✓', target: '◎', shield: '⬟', star: '★', users: '♙', chart: '▥', arrow: '→' };

function ProcessGraphics({ params: p, elapsed, accent }: { params: FlowParams; elapsed: number; accent: string }) {
  if (p.type === 'ICON_NETWORK') return <svg viewBox="0 0 550 290" width="100%" height="100%">
    {p.orbitNodes.map((node, i) => {
      const angle = i * Math.PI * 2 / p.orbitNodes.length - Math.PI / 2;
      const x = 275 + 180 * Math.cos(angle), y = 144 + 99 * Math.sin(angle);
      return <g key={i} opacity={unit((elapsed - i * 0.08) * 6 + 0.1)}>
        <line x1="275" y1="144" x2={x} y2={y} stroke={accent} strokeWidth="3"/>
        <rect x={x - 72} y={y - 17} width="144" height="34" rx="14" fill={node.highlight ? '#147e78' : '#274254'}/>
        <text x={x} y={y + 6} textAnchor="middle" fill="white" fontSize="16">{iconMarks[node.icon.toLowerCase()]} {node.label}</text>
      </g>;
    })}
    <circle cx="275" cy="144" r="46" fill="#147e78"/>
    <text x="275" y="150" textAnchor="middle" fill="white" fontSize="17">{iconMarks[p.centerNode.icon.toLowerCase()]} {p.centerNode.label}</text>
  </svg>;

  const rows = p.type === 'PROCESS_STEPS' ? p.steps.map((step, i) => ({
    text: step.stepNumber + '. ' + step.title, detail: step.desc, active: step.status === 'ACTIVE' || i + 1 === p.activeStep,
  })) : p.type === 'ARROW_FLOW' ? p.nodes.map((node, i) => ({
    text: node.label, detail: node.sublabel, active: !!node.highlight || i === p.activeStepIndex,
  })) : p.type === 'TIMELINE' ? p.milestones.map((item, i) => ({
    text: item.timeLabel + ' · ' + item.title, detail: item.desc, active: !!item.active || i === p.currentMilestoneIndex,
  })) : p.items.map((item, i) => ({
    text: (p.listType === 'NUMBERED' ? i + 1 + '. ' : p.listType === 'CHECKLIST' ? '✓ ' : '• ') +
      (item.icon ? (iconMarks[item.icon.toLowerCase()] ?? '') + ' ' : '') + item.text, detail: undefined,
    active: !!item.highlight || i === p.activeItemIndex,
  }));
  const horizontal = p.type === 'ARROW_FLOW' && p.flowDirection !== 'DOWN';
  return <div style={panel}><strong>{p.type === 'ANIMATED_LIST' ? p.headline : p.title}</strong>
    <div style={{ display: 'flex', flexDirection: horizontal ? 'row' : 'column', gap: 6 }}>
      {rows.map((row, i) => <React.Fragment key={i}>
        {p.type === 'ARROW_FLOW' && i > 0 && <span style={{ alignSelf: 'center', color: accent }}>{horizontal ? '→' : '↓'}</span>}
        <div style={{ flex: 1, opacity: unit((elapsed - i * 0.12) * 5 + 0.1),
          padding: '4px 7px', borderLeft: '3px solid ' + (row.active ? accent : '#536383'), background: '#27344a' }}>
          {row.text}{row.detail && <small style={{ display: 'block' }}>{row.detail}</small>}
        </div>
      </React.Fragment>)}
    </div></div>;
}

function CopyGraphic({ params: p, accent }: { params: CopyParams; accent: string }) {
  if (p.type === 'KEYWORD_POP') return <div style={panel}>
    <strong style={{ color: accent, fontSize: '1.48em', textShadow: ['GLOW', 'NEON'].includes(p.style ?? '') ? '0 0 14px ' + accent : undefined,
      border: p.style === 'BADGE' ? '1px solid ' + accent : undefined }}>{p.mainWord}</strong>{p.supportingText && <div>{p.supportingText}</div>}
  </div>;
  if (p.type === 'CLAIM_CARD') return <div style={panel}><strong>{p.iconType && iconMarks[p.iconType.toLowerCase()]} {p.title}</strong>
    <div>{p.claim}</div>{p.verifiedBadge && <div style={{ color: accent }}>{p.verifiedBadge}</div>}
    {p.authorOrSource && <small>{p.authorOrSource}</small>}</div>;
  if (p.type === 'CTA_ACTION') return <div style={panel}><strong>{p.headline}</strong>
    <div style={{ color: accent, border: p.style === 'MINIMAL_BANNER' ? undefined : '1px solid ' + accent, borderRadius: p.style === 'PILL' ? 25 : 6 }}>
      {p.actionButtonText}{p.directionArrow && ' →'}</div>{p.urgencyNote && <small>{p.urgencyNote}</small>}</div>;
  return <div style={panel}><strong>{p.title}</strong><div style={{ display: 'flex', gap: 12 }}>
    <div style={{ flex: 1 }}><strong>{p.beforeLabel}</strong><div>{p.beforeText}</div></div>
    <div style={{ flex: 1, color: accent }}><strong>{p.afterLabel}</strong><div>{p.afterText}</div></div>
  </div>{p.improvementMetric && <div>{p.improvementMetric}</div>}</div>;
}

export function TreatmentGraphic({ layer, elapsed, frames, trim }: { layer: Treatment; elapsed: number; frames: number; trim: number }) {
  const p = layer.params;
  const accent = ('accentColor' in p ? p.accentColor : undefined) ?? '#63ddd5';
  const progress = unit(elapsed / Math.min(0.85, (layer.end - layer.start) * 0.7));
  const boundsW = layer.anchor.width * VISUAL_OUTPUT.width / 100;
  const boundsH = layer.anchor.height * VISUAL_OUTPUT.height / 100;
  const mediaFit = layer.asset ? Math.min(boundsW / layer.asset.width, boundsH / layer.asset.height) : 1;
  const mediaW = layer.asset ? 100 * layer.asset.width * mediaFit / boundsW : 100;
  const mediaH = layer.asset ? 100 * layer.asset.height * mediaFit / boundsH : 100;
  const atX = (p: number) => (100 - mediaW) / 2 + p * mediaW / 100;
  const atY = (p: number) => (100 - mediaH) / 2 + p * mediaH / 100;
  const media = layer.asset && <AssetMedia asset={layer.asset} frames={frames} trim={trim} fit="contain" />;
  if (p.type === 'BROLL_CUTAWAY') return layer.asset ? <AssetMedia asset={layer.asset} frames={frames} trim={trim} fit="cover" /> : null;
  if (p.type === 'TALKING_HEAD_FOCUS') return null;
  if (p.type === 'SCREENSHOT_ZOOM') return <>
    <div style={{ position: 'absolute', inset: 0, transform: 'scale(' + (1 + (p.zoomLevel - 1) * progress) + ')',
      transformOrigin: atX(p.focalPoint?.xPercent ?? 50) + '% ' + atY(p.focalPoint?.yPercent ?? 50) + '%' }}>{media}</div>
    {(p.badge || p.caption) && <div style={{ position: 'absolute', bottom: 0, padding: 6, background: '#101828dd', boxShadow: p.borderGlow ? '0 0 14px ' + p.borderGlow : undefined }}>{[p.badge, p.caption].filter(Boolean).join(' · ')}</div>}
  </>;
  if (p.type === 'HIGHLIGHT_BOX') return <>
    {media}<div style={{ position: 'absolute', boxSizing: 'border-box', border: '3px solid ' + (p.highlightColor ?? accent),
      left: atX(p.highlightArea.xPercent) + '%', top: atY(p.highlightArea.yPercent) + '%',
      width: p.highlightArea.widthPercent * mediaW / 100 + '%', height: p.highlightArea.heightPercent * mediaH / 100 + '%' }} />
    <strong style={{ position: 'absolute', bottom: 0, background: '#101828dd' }}>{p.targetLabel} {p.calloutText}</strong>
  </>;
  if (p.type === 'PRODUCT_CARD') return <div style={{ ...panel, display: 'grid', gridTemplateColumns: media ? '1fr 1.5fr' : '1fr', gap: 8 }}>
    {media && <div style={{ minHeight: 60, position: 'relative' }}>{media}</div>}
    <div><strong>{p.productName}</strong>{p.badge && <div>{p.badge}</div>}
      {p.offerPrice && <strong style={{ color: accent }}>{p.offerPrice} </strong>}{p.originalPrice && <s>{p.originalPrice}</s>}
      {p.features.map((feature, i) => <div key={i}>{feature}</div>)}{p.urgencyText && <small>{p.urgencyText}</small>}</div>
  </div>;
  if (p.type === 'NUMBER_COUNTER' || p.type === 'PERCENTAGE_GROWTH' || p.type === 'SIMPLE_BAR_CHART') {
    return <Metrics params={p} progress={progress} accent={accent}/>;
  }
  if (p.type === 'ICON_NETWORK' || p.type === 'PROCESS_STEPS' || p.type === 'ANIMATED_LIST' ||
      p.type === 'ARROW_FLOW' || p.type === 'TIMELINE') return <ProcessGraphics params={p} elapsed={elapsed} accent={accent}/>;
  return <>{p.type === 'BEFORE_AFTER' && media && <div style={{ position: 'absolute', inset: 0, opacity: 0.25 }}>{media}</div>}
    <div style={{ position: 'relative', width: '100%', display: 'grid', placeItems: 'center' }}><CopyGraphic params={p} accent={accent}/></div></>;
}
