import { probe, validateOutput } from './media';
import { randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { access, mkdtemp, mkdir, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { bundle } from '@remotion/bundler';
import { renderMedia, selectComposition } from '@remotion/renderer';
import { adaptSnapshot, duration, makeTestFixture, video } from './contract';

const directory = dirname(fileURLToPath(import.meta.url));
const repo = resolve(directory, '../..');
const browserExecutable = process.env.REMOTION_BROWSER_EXECUTABLE
  ? resolve(process.env.REMOTION_BROWSER_EXECUTABLE) : undefined;

async function main() {
  const [source, snapshotFile, ...extra] = process.argv.slice(2);
  if (!source || extra.length) throw new Error('Usage: node --import tsx prototype/remotion/server.ts <local-video.mp4> [snapshot.json]');
  const sourceFile = resolve(source);
  await access(sourceFile, constants.R_OK);
  if (!(await stat(sourceFile)).isFile()) throw new Error('Source video must be a local file.');
  if (browserExecutable) await access(browserExecutable, constants.R_OK);
  const input = await probe(sourceFile);
  if (Number(input.format?.duration) < duration || !Number.isFinite(Number(input.format?.duration)) ||
      !input.streams?.some((stream) => stream.codec_type === 'video' && stream.codec_name === 'h264') ||
      !input.streams.some((stream) => stream.codec_type === 'audio' && stream.codec_name === 'aac')) {
    throw new Error('Use a local talking-head MP4 with H.264 picture, AAC narration and at least 24 seconds of media.');
  }
  const snapshot = snapshotFile ? JSON.parse(await readFile(resolve(snapshotFile), 'utf8')) : makeTestFixture();
  const scenes = Array.isArray(snapshot) ? snapshot : snapshot?.scenes;
  if (!Array.isArray(scenes)) throw new Error('Snapshot must contain an array of scenes with FinalSceneRenderContract.');
  const label = snapshotFile ? 'Project snapshot · R1.1' : 'TEST FIXTURE · caption contoh, audio asli dari video sumber';
  const token = randomUUID();
  const props = adaptSnapshot(scenes, '', label);
  const workspace = await mkdtemp(join(tmpdir(), 'alco-r11-'));
  const publicDir = join(workspace, 'public');
  await mkdir(publicDir);

  const vite = await createViteServer({
    root: directory, configFile: false, publicDir: false,
    esbuild: { jsx: 'automatic' }, resolve: { dedupe: ['react', 'react-dom'] },
    server: { middlewareMode: true, hmr: false, fs: { allow: [directory, join(repo, 'src'), join(repo, 'node_modules')] } },
  });
  const app = express();
  let renderId: string | undefined;
  let approvedFile: string | undefined;
  let inProgress = false;
  let bundlePath: string | undefined;
  let host = '';
  let origin = '';

  app.use((req, res, next) => {
    if (req.get('host') !== host) { res.sendStatus(403); return; }
    next();
  });
  app.get('/media/' + token + '/source.mp4', (_req, res) => {
    res.set('Access-Control-Allow-Origin', '*');
    res.type('video/mp4').sendFile(sourceFile);
  });
  app.get('/api/snapshot', (_req, res) => {
    res.set('Cache-Control', 'no-store').json({ props, token });
  });
  app.post('/api/export', async (req, res) => {
    if (req.get('origin') !== origin || req.get('X-Prototype-Token') !== token) {
      res.sendStatus(403);
      return;
    }
    if (inProgress) { res.status(409).json({ error: 'A prototype render is already running.' }); return; }
    inProgress = true;
    const previousFile = approvedFile;
    approvedFile = undefined;
    renderId = undefined;
    const attempt = randomUUID();
    const output = join(workspace, attempt + '.mp4');
    try {
      if (previousFile) await rm(previousFile, { force: true });
      const started = performance.now();
      bundlePath ??= await bundle({ entryPoint: join(directory, 'entry.tsx'), publicDir,
        outDir: join(workspace, 'bundle') });
      const composition = await selectComposition({ serveUrl: bundlePath, id: video.id, inputProps: props, browserExecutable });
      if (composition.width !== video.width || composition.height !== video.height ||
          composition.fps !== video.fps || composition.durationInFrames !== video.durationInFrames) {
        throw new Error('Resolved Remotion composition does not match the R1.1 target.');
      }
      await renderMedia({ composition, serveUrl: bundlePath, inputProps: props, codec: 'h264',
        outputLocation: output, concurrency: 1, browserExecutable });
      const evidence = await validateOutput(output);
      approvedFile = output;
      renderId = attempt;
      res.json({ downloadUrl: '/api/download/' + attempt,
        evidence: { ...evidence, elapsedMs: Math.round(performance.now() - started) } });
    } catch (error) {
      await rm(output, { force: true }).catch(() => {});
      res.status(422).json({ error: error instanceof Error ? error.message : String(error) });
    } finally {
      inProgress = false;
    }
  });
  app.get('/api/download/:id', (req, res) => {
    if (!approvedFile || req.params.id !== renderId) { res.sendStatus(404); return; }
    res.download(approvedFile, 'alco-r11-prototype.mp4');
  });
  app.use(vite.middlewares);
  const server = app.listen(0, '127.0.0.1', () => {
    const address = server.address();
    if (!address || typeof address === 'string') return;
    host = '127.0.0.1:' + address.port;
    origin = 'http://' + host;
    props.sourceUrl = origin + '/media/' + token + '/source.mp4';
    console.log('Open prototype: ' + origin);
  });
  process.on('SIGINT', () => {
    if (inProgress) { console.error('Wait for the prototype render to finish before closing.'); return; }
    server.closeAllConnections();
    server.close(() => {
      void vite.close().then(() => rm(workspace, { recursive: true, force: true }))
        .catch(console.error);
    });
  });
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
