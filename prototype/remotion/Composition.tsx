import React from 'react';
import { AbsoluteFill, Audio, OffthreadVideo, Sequence, useCurrentFrame, useVideoConfig } from 'remotion';
import type { NormalizedRect } from '../../src/types';
import type { PrototypeProps } from './contract';
import type { ExternalLayer, VisualLayer } from './visualTypes';
import { TreatmentGraphic } from './TreatmentGraphics';
import { AssetMedia, InternalGraphic } from './VisualMedia';
import { cameraStyle } from './camera';
import { treatmentLayoutMetrics } from '../../src/visualTreatments/layoutMetrics';

function box(anchor: NormalizedRect): React.CSSProperties {
  return { position: 'absolute', left: anchor.x + '%', top: anchor.y + '%',
    width: anchor.width + '%', height: anchor.height + '%', display: 'grid', placeItems: 'center',
    textAlign: 'center', overflow: 'hidden', boxSizing: 'border-box' };
}
const sourceFrame = (time: number, fps: number) => Math.ceil(time * fps - 1e-7);
const unit = (n: number) => Math.min(1, Math.max(0, n));

function ExternalGraphic({ layer, frames, elapsed, trim }: { layer: ExternalLayer; frames: number; elapsed: number; trim: number }) {
  const intro = unit(elapsed / 0.2);
  return <div style={{ ...box(layer.anchor), zIndex: 2 + (layer.priority ?? 0),
    opacity: layer.opacity * (layer.transition === 'fade' ? intro : 1),
    transform: layer.transition === 'zoom_in' ? 'scale(' + (0.94 + intro * 0.06) + ')' :
      layer.transition === 'slide_left' ? 'translateX(' + ((1 - intro) * 12) + '%)' : undefined,
    borderRadius: layer.placement === 'full' ? 0 : 12, border: layer.placement === 'pip' ? '3px solid #fbbf24' : undefined }}>
    <AssetMedia asset={layer.asset} fit={layer.fit} frames={frames} trim={trim}/>
    {(layer.title || layer.subtitle || layer.metric || layer.badge) &&
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: 8, fontSize: 22, background: '#111827dc' }}>
        <strong>{layer.badge} {layer.title}</strong>{layer.metric && <div>{layer.metric}</div>}
        {layer.subtitle && <small>{layer.subtitle}</small>}
      </div>}
  </div>;
}

function TimedGraphics({ props, sourceTime }: { props: PrototypeProps; sourceTime: number }) {
  const { fps, durationInFrames } = useVideoConfig();
  const spans = props.spans ?? [{ from: 0, to: durationInFrames, sourceFrom: 0 }];
  const clips = <T extends VisualLayer>(
    layers: T[], prefix: string,
    draw: (layer: T, elapsed: number, frames: number, trim: number) => React.ReactNode,
  ) => layers.flatMap((layer, index) => spans.map((span) => {
    const layerStart = sourceFrame(layer.start, fps);
    const first = Math.max(layerStart, span.sourceFrom);
    const last = Math.min(sourceFrame(layer.end, fps), span.sourceFrom + span.to - span.from);
    if (last <= first) return null;
    const from = span.from + first - span.sourceFrom;
    return <Sequence key={prefix + '-' + index + '-' + span.from} from={from} durationInFrames={last - first} layout="none" name={prefix}>
      {draw(layer, Math.max(0, sourceTime - layer.start), last - first, first - layerStart)}
    </Sequence>;
  }));
  return <>
    {clips(props.external ?? [], 'external', (layer, elapsed, frames, trim) =>
      <ExternalGraphic layer={layer} elapsed={elapsed} frames={frames} trim={trim}/>)}
    {clips(props.internal ?? [], 'internal', (layer, elapsed) =>
      <div data-layer={layer.format} style={{ ...box(layer.anchor), zIndex: 100 + (layer.priority ?? 0), fontSize: 30 }}>
        <InternalGraphic layer={layer} elapsed={elapsed}/>
      </div>)}
    {clips(props.treatments.filter((layer) => layer.params.type !== 'TALKING_HEAD_FOCUS'), 'treatment', (layer, elapsed, frames, trim) => {
      const assetFull = layer.params.type === 'BROLL_CUTAWAY';
      const reveal = unit(elapsed / 0.18 + 0.15);
      const metrics = layer.layout?.metrics ?? treatmentLayoutMetrics(layer.variant);
      const cap = Math.max(1, layer.maxAnimationScale ?? 1.06);
      const animatedKeyword = layer.params.type === 'KEYWORD_POP';
      return <div data-layer={layer.params.type} data-placement={layer.placement} style={{
        ...box(layer.anchor), zIndex: (assetFull ? 3 : 100) + (layer.priority ?? 0),
        background: assetFull ? undefined : '#101828ed', border: assetFull ? undefined : '2px solid #63ddd5',
        borderRadius: assetFull ? 0 : layer.layout?.mode === 'pip' ? 10 : 15, opacity: assetFull ? 1 : reveal,
        fontSize: metrics.fontSize, lineHeight: metrics.lineHeight + 'px', overflowWrap: 'anywhere',
      }}><div style={{ position: 'absolute', inset: animatedKeyword && layer.layout ? (50 * (1 - 1 / cap)) + '%' : 0, display: 'grid', placeItems: 'center',
        transform: animatedKeyword ? 'scale(' + (1 + (cap - 1) * (1 - reveal)) + ')' : undefined }}>
        <TreatmentGraphic layer={layer} elapsed={elapsed} frames={frames} trim={trim}/>
      </div></div>;
    })}
  </>;
}

export function AlcoPrototype(props: PrototypeProps) {
  const { sourceUrl, label, captions, headlines, spans, shots, cues, sfxBase } = props;
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const shot = shots?.find(({ from, to }) => frame >= from && frame < to);
  const sourceIndex = shot ? shot.sourceFrom + frame - shot.from : frame;
  const time = sourceIndex / fps;
  const focus = props.treatments.find((layer) => layer.params.type === 'TALKING_HEAD_FOCUS' &&
    layer.params.subtleZoom && time >= layer.start && time < layer.end);
  const activeLayout = props.treatments.find((layer) => layer.layout &&
    (layer.layout.mode === 'split' || layer.layout.mode === 'cutaway') && time >= layer.start && time < layer.end)?.layout;
  const externalSplit = props.external?.find((layer) => layer.splitLayout &&
    sourceIndex >= sourceFrame(layer.start, fps) && sourceIndex < sourceFrame(layer.end, fps))?.splitLayout;
  const presenter = activeLayout ? activeLayout.presenterBounds : externalSplit?.presenterBounds;
  const videoStyle: React.CSSProperties = { width: '100%', height: '100%', objectFit: 'cover',
    ...(shot ? cameraStyle(shot.scene, time, focus) : {}) };
  const sourceStyle: React.CSSProperties = presenter && (activeLayout?.mode === 'split' || !activeLayout && externalSplit)
    ? { ...box(presenter), objectFit: 'contain', ...(externalSplit && !activeLayout ? { filter: videoStyle.filter } : {}) }
    : activeLayout?.mode === 'cutaway' ? { ...videoStyle, opacity: 0 } : videoStyle;
  const active = ({ start, end }: { start: number; end: number }) => time >= start && time < end;
  const caption = captions.find(active);
  const headline = headlines.find(active);
  const activeWord = caption?.words.find(active)?.index;

  return <AbsoluteFill style={{ overflow: 'hidden', background: '#141824', color: 'white', fontFamily: 'Arial, sans-serif' }}>
    {spans ? spans.map((span) => <Sequence key={span.from} from={span.from} durationInFrames={span.to - span.from}>
      <OffthreadVideo src={sourceUrl} trimBefore={span.sourceFrom}
        trimAfter={span.sourceFrom + span.to - span.from} style={sourceStyle} />
    </Sequence>) : <OffthreadVideo src={sourceUrl} style={sourceStyle} />}
    {sfxBase && cues?.map((cue, index) => <Sequence key={index} from={cue.frame} durationInFrames={cue.frames} layout="none">
      <Audio src={sfxBase + cue.name + '.wav'} volume={cue.volume} />
    </Sequence>)}
    <TimedGraphics props={props} sourceTime={time}/>
    {label.startsWith('TEST FIXTURE') && <div style={{ position: 'absolute', zIndex: 400, bottom: 16, left: 16,
      background: '#111827', padding: '6px 10px', fontSize: 19 }}>TEST FIXTURE · R1.1</div>}
    {headline && <div data-layer="headline" data-placement={headline.placement} style={{ ...box(headline.anchor), zIndex: 500,
      placeItems: headline.layout === 'left_editorial' ? 'center start' : 'center',
      textAlign: headline.layout === 'left_editorial' ? 'left' : 'center',
      fontWeight: 900, fontSize: headline.style === 'fast_tiktok' ? 58 : 52, textShadow: '0 3px 15px #000' }}>{headline.text}</div>}
    {caption && <div data-layer="caption" data-placement={caption.placement} style={{ ...box(caption.anchor), zIndex: 600,
      fontWeight: 800, fontSize: 39, textShadow: '0 2px 6px #000, 0 3px 12px #000' }}>
      <div>{caption.lines.map((line, index) => <div key={index}>{line.map(({ word, globalIndex }, i) =>
        <React.Fragment key={i}>{i > 0 && ' '}<span style={{ color: globalIndex === activeWord ? '#63ddd5' : undefined }}>{word}</span></React.Fragment>
      )}</div>)}</div>
    </div>}
  </AbsoluteFill>;
}
