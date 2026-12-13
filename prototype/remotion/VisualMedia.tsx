import React from 'react';
import { Img, Loop, OffthreadVideo, Sequence, useVideoConfig } from 'remotion';
import type { Asset, InternalLayer } from './visualTypes';

export function AssetMedia({ asset, frames, fit, trim = 0 }: { asset: Asset; frames: number; fit: 'cover' | 'contain'; trim?: number }) {
  const { fps } = useVideoConfig();
  const style: React.CSSProperties = { width: '100%', height: '100%', objectFit: fit, position: 'absolute', inset: 0 };
  if (asset.kind === 'image') return <Img src={asset.url} style={style} />;
  const length = Math.max(1, Math.floor((asset.duration ?? 1 / fps) * fps));
  const start = ((trim % length) + length) % length;
  const usable = Math.max(1, length - start);
  const media = <OffthreadVideo muted src={asset.url} trimBefore={start} trimAfter={length} style={style}/>;
  if (frames <= usable) return media;
  return <>
    <Sequence from={0} durationInFrames={usable} layout="none">{media}</Sequence>
    <Sequence from={usable} durationInFrames={frames - usable} layout="none">
      <Loop durationInFrames={length} layout="none">
        <OffthreadVideo muted src={asset.url} trimAfter={length} style={style}/>
      </Loop>
    </Sequence>
  </>;
}

export function InternalGraphic({ layer, elapsed }: { layer: InternalLayer; elapsed: number }) {
  const progress = Math.min(1, elapsed / 0.18);
  const maxScale = Math.min(1.15, layer.maxAnimationScale ?? 1.15);
  return <div style={{ width: '92%', opacity: Math.min(1, elapsed / 0.08 + 0.06),
    transform: 'scale(' + (1 + (maxScale - 1) * (1 - progress)) + ')',
    fontWeight: 800, padding: 12, boxSizing: 'border-box',
    borderLeft: layer.format === 'data_card' ? '4px solid #34d399' : undefined,
    background: layer.format === 'typography' ? undefined : '#101828ee',
    textShadow: '0 2px 7px #000', borderRadius: 12 }}>
    {layer.format === 'motion_graphic' && <svg viewBox="0 0 100 8" width="70%" height="9">
      <path d="M0 4 H100" stroke="#63ddd5" strokeWidth="6" pathLength="1" strokeDasharray={progress + ' 1'}/>
    </svg>}
    <div>{layer.text}</div>
  </div>;
}
