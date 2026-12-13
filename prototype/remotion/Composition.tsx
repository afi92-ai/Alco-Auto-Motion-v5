import React from 'react';
import { AbsoluteFill, Audio, OffthreadVideo, Sequence, useCurrentFrame, useVideoConfig } from 'remotion';
import type { NormalizedRect } from '../../src/types';
import type { PrototypeProps } from './contract';

function box(anchor: NormalizedRect): React.CSSProperties {
  return { position: 'absolute', left: anchor.x + '%', top: anchor.y + '%',
    width: anchor.width + '%', height: anchor.height + '%', display: 'grid', placeItems: 'center',
    textAlign: 'center', overflow: 'hidden', boxSizing: 'border-box' };
}

export function AlcoPrototype({ sourceUrl, label, captions, headlines, treatments, spans, shots, cues, sfxBase }: PrototypeProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const shot = shots?.find(({ from, to }) => frame >= from && frame < to);
  const time = (shot ? shot.sourceFrom + frame - shot.from : frame) / fps;
  const videoStyle: React.CSSProperties = { width: '100%', height: '100%', objectFit: 'cover',
    transform: shot ? 'scale(' + shot.scale + ')' : undefined };
  const active = ({ start, end }: { start: number; end: number }) => time >= start && time < end;
  const caption = captions.find(active);
  const headline = headlines.find(active);
  const treatment = treatments.find(active);
  const reveal = treatment ? Math.min(1, (time - treatment.start) * 5 + 0.15) : 0;

  const activeWord = caption?.words.find(active)?.index;

  return <AbsoluteFill style={{ background: '#141824', color: 'white', fontFamily: 'Arial, sans-serif' }}>
    {spans ? spans.map((span) => <Sequence key={span.from} from={span.from} durationInFrames={span.to - span.from}>
      <OffthreadVideo src={sourceUrl} trimBefore={span.sourceFrom}
        trimAfter={span.sourceFrom + span.to - span.from} style={videoStyle} />
    </Sequence>) : <OffthreadVideo src={sourceUrl} style={videoStyle} />}
    {sfxBase && cues?.map((cue, index) => <Sequence key={index} from={cue.frame} durationInFrames={cue.frames} layout="none">
      <Audio src={sfxBase + cue.name + '.wav'} volume={cue.volume} />
    </Sequence>)}
    {label.startsWith('TEST FIXTURE') && <div style={{ position: 'absolute', bottom: 16, left: 16,
      background: '#111827', padding: '6px 10px', fontSize: 19 }}>TEST FIXTURE · R1.1</div>}
    {headline && <div data-layer="headline" data-placement={headline.placement} style={{ ...box(headline.anchor),
      fontWeight: 900, fontSize: 52, textShadow: '0 3px 15px #000' }}>{headline.text}</div>}
    {treatment && <div data-layer={treatment.params.type} data-placement={treatment.placement} style={{
      ...box(treatment.anchor), background: '#101828ed', border: '2px solid #63ddd5', borderRadius: 22, opacity: reveal,
    }}>
      {treatment.params.type === 'ICON_NETWORK' ? <svg viewBox="0 0 540 285" width="100%" height="100%">
        {treatment.params.orbitNodes.map((node, index, nodes) => {
          const angle = index * Math.PI * 2 / nodes.length - Math.PI / 2;
          const x = 270 + 185 * Math.cos(angle);
          const y = 143 + 97 * Math.sin(angle);
          return <g key={index}>
            <line x1="270" y1="143" x2={x} y2={y} stroke="#63ddd5" strokeWidth="3" />
            <rect x={x - 65} y={y - 18} width="130" height="36" rx="14" fill={node.highlight ? '#16877f' : '#274254'} />
            <text x={x} y={y + 6} textAnchor="middle" fill="white" fontSize="17">{node.label}</text>
          </g>;
        })}
        <circle cx="270" cy="143" r="47" fill="#147e78" />
        <text x="270" y="149" textAnchor="middle" fill="white" fontSize="19">{treatment.params.centerNode.label}</text>
      </svg> : <div style={{ width: '90%', fontSize: 25 }}>
        <strong>{treatment.params.title}</strong>
        {treatment.params.steps.map((step, index) => {
          const offset = Math.max(0, time - treatment.start - index * 0.15);
          return <div key={step.stepNumber} style={{ margin: '9px 0', padding: '8px 12px',
            transform: 'translateX(' + Math.max(0, 34 - offset * 130) + 'px)',
            opacity: Math.min(1, offset * 4), borderRadius: 10, textAlign: 'left',
            background: step.status === 'ACTIVE' ? '#147e78' : '#274254',
          }}>{step.stepNumber}. {step.title}{step.desc && <small> · {step.desc}</small>}</div>;
        })}
      </div>}
    </div>}
    {caption && <div data-layer="caption" data-placement={caption.placement} style={{ ...box(caption.anchor),
      fontWeight: 800, fontSize: 39, textShadow: '0 2px 6px #000, 0 3px 12px #000' }}>
      <div>{caption.lines.map((line, index) => <div key={index}>{line.map(({ word, globalIndex }, i) =>
        <React.Fragment key={i}>{i > 0 && ' '}<span style={{ color: globalIndex === activeWord ? '#63ddd5' : undefined }}>{word}</span></React.Fragment>
      )}</div>)}</div>
    </div>}
  </AbsoluteFill>;
}
