import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Player } from '@remotion/player';
import { AlcoPrototype } from './Composition';
import { video } from './contract';
import type { PrototypeProps } from './contract';

function Preview({ props, token }: { props: PrototypeProps; token: string }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [download, setDownload] = useState<string>();

  async function exportVideo() {
    setBusy(true);
    setDownload(undefined);
    setMessage('Rendering prototype…');
    try {
      const response = await fetch('/api/export', { method: 'POST', headers: { 'X-Prototype-Token': token } });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setMessage(JSON.stringify(result.evidence, null, 2));
      setDownload(result.downloadUrl);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  }

  return <main>
    <h1>ALCO R1.1 · Remotion Prototype</h1>
    <p>{props.label}</p>
    <Player component={AlcoPrototype} inputProps={props} durationInFrames={video.durationInFrames}
      compositionWidth={video.width} compositionHeight={video.height} fps={video.fps} controls
      style={{ width: 'min(100%, 340px)', aspectRatio: '9 / 16', background: '#141824' }} />
    <p><button disabled={busy} onClick={exportVideo}>Export prototype MP4</button>
      {download && <> · <a href={download}>Download MP4 terverifikasi</a></>}
    </p>
    <pre role="status" style={{ whiteSpace: 'pre-wrap' }}>{message}</pre>
  </main>;
}

const root = createRoot(document.getElementById('root')!);
fetch('/api/snapshot').then(async (response) => {
  if (!response.ok) throw new Error('Snapshot prototype tidak tersedia.');
  const { props, token } = await response.json();
  root.render(<Preview props={props} token={token} />);
}).catch((error) => root.render(<p role="alert">{String(error)}</p>));
