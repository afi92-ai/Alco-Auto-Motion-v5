import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Player } from '@remotion/player';
import type { PlayerRef } from '@remotion/player';
import { adaptSnapshot, video } from './contract';
import type { PrototypeProps } from './contract';
import { AlcoPrototype } from './Composition';

function App() {
  const player = useRef<PlayerRef>(null);
  const seekTime = useRef(0);
  const [props, setProps] = useState<PrototypeProps>();
  const [error, setError] = useState('');

  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (event.origin !== location.origin || event.source !== parent || !Number.isFinite(event.data?.time)) return;
      seekTime.current = event.data.time;
      if (event.data.type !== 'alco-remotion-project' || !Array.isArray(event.data.scenes)) return;
      try {
        const url = new URL(event.data.sourceUrl, location.href);
        if (!['http:', 'https:', 'blob:'].includes(url.protocol)) throw new Error('Unsupported preview video URL.');
        const next = adaptSnapshot(event.data.scenes, url.href, 'ALCO internal', true, event.data.assets);
        next.sfxBase = location.origin + '/api/internal-remotion/sfx/';
        setProps(next);
        setError('');
      } catch (err) {
        setProps(undefined);
        setError(err instanceof Error ? err.message : String(err));
      }
    };
    window.addEventListener('message', receive);
    parent.postMessage({ type: 'alco-remotion-ready' }, location.origin);
    return () => window.removeEventListener('message', receive);
  }, []);

  useEffect(() => {
    if (!props) return;
    const instance = player.current;
    if (!instance) return;
    const seek = (time: number) => {
      const sourceFrame = Math.floor(time * video.fps + 1e-7);
      const span = props.spans?.find(({ from, to, sourceFrom }) => sourceFrame < sourceFrom + to - from);
      const frame = span ? span.from + Math.max(0, sourceFrame - span.sourceFrom) : props.durationInFrames! - 1;
      if (instance.getCurrentFrame() !== frame) instance.seekTo(frame);
    };
    seek(seekTime.current);
    const receive = (event: MessageEvent) => {
      if (event.origin === location.origin && event.source === parent && event.data?.type === 'alco-remotion-seek' &&
          Number.isFinite(event.data.time)) seek(event.data.time);
    };
    const notify = ({ detail }: { detail: { frame: number } }) => {
      const frame = detail.frame;
      const span = props.spans?.find(({ from, to }) => frame >= from && frame < to);
      if (span) parent.postMessage({ type: 'alco-remotion-time', time: (span.sourceFrom + frame - span.from) / video.fps }, location.origin);
    };
    window.addEventListener('message', receive);
    instance.addEventListener('frameupdate', notify);
    return () => {
      window.removeEventListener('message', receive);
      instance.removeEventListener('frameupdate', notify);
    };
  }, [props]);

  if (!props) return <p role="status">{error || 'Menunggu project aktif…'}</p>;
  return <>
    <Player ref={player} component={AlcoPrototype} inputProps={props} controls fps={video.fps}
      compositionWidth={video.width} compositionHeight={video.height} durationInFrames={props.durationInFrames!}
      style={{ width: '100%', aspectRatio: '9 / 16' }} />
    {!!props.diagnostics?.length && <details style={{ padding: 8 }}>
      <summary>{props.diagnostics.some((item) => item.states.includes('APPROVED') && !item.states.includes('SCHEDULED'))
        ? 'Visual INCOMPLETE' : 'Visual terjadwal, runtime belum diverifikasi'}</summary>
      <ul>{props.diagnostics.map((item, i) => <li key={i}>Scene {item.sceneId} · {item.layer} · {item.states.join(' / ')}
        {item.reason && ' · ' + item.reason}</li>)}</ul>
    </details>}
    {!!props.warnings?.length && <details style={{ padding: 8 }}>
      <summary>{props.warnings.length} catatan paritas visual</summary>
      <ul>{props.warnings.map((warning, index) => <li key={index}>{warning}</li>)}</ul>
    </details>}
  </>;
}

createRoot(document.getElementById('root')!).render(<App />);
