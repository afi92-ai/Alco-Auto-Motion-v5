import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { access, mkdtemp, mkdir, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { bundle } from '@remotion/bundler';
import { renderMedia, selectComposition } from '@remotion/renderer';
import { adaptSnapshot, duration, makeTestFixture, video } from './contract';

const directory = dirname(fileURLToPath(import.meta.url));
const repo = resolve(directory, '../..');
const exec = promisify(execFile);
const ffprobe = process.env.FFPROBE_PATH || (process.platform === 'win32'
  ? join(repo, 'resources', 'ffmpeg', 'ffprobe.exe') : 'ffprobe');
const browserExecutable = process.env.REMOTION_BROWSER_EXECUTABLE
  ? resolve(process.env.REMOTION_BROWSER_EXECUTABLE) : undefined;

type ProbeStream = { codec_type: string; codec_name?: string; width?: number; height?: number;
  duration?: string; start_time?: string; avg_frame_rate?: string; nb_frames?: string; nb_read_frames?: string };
type Probe = { streams?: ProbeStream[]; format?: { duration?: string } };

async function probe(file: string, countFrames = false): Promise<Probe> {
  const { stdout } = await exec(ffprobe, [
    '-v', 'error', ...(countFrames ? ['-count_frames', '-select_streams', 'v:0'] : []),
    '-show_entries', 'format=duration:stream=codec_type,codec_name,width,height,duration,start_time,avg_frame_rate,nb_frames,nb_read_frames',
    '-of', 'json', file,
  ], { timeout: 120_000, windowsHide: true });
  return JSON.parse(stdout);
}

async function validateOutput(file: string) {
  await access(file, constants.R_OK);
  const metadata = await stat(file);
  if (!metadata.isFile() || metadata.size <= 0) throw new Error('Output is empty or is not a file.');
  const result = await probe(file);
  const image = result.streams?.find((stream) => stream.codec_type === 'video');
  const audio = result.streams?.find((stream) => stream.codec_type === 'audio');
  if (!image || image.codec_name !== 'h264') throw new Error('Valid H.264 video stream is missing.');
  const [numerator, denominator] = (image.avg_frame_rate ?? '').split('/').map(Number);
  const fps = numerator / denominator;
  if (image.width !== video.width || image.height !== video.height || fps !== video.fps) {
    throw new Error('Unexpected video format: ' + image.width + 'x' + image.height + ' at ' + fps + ' FPS.');
  }
  let frameCount = Number(image.nb_frames);
  if (!Number.isSafeInteger(frameCount) || frameCount <= 0) {
    frameCount = Number((await probe(file, true)).streams?.[0]?.nb_read_frames);
  }
  if (frameCount !== video.durationInFrames) throw new Error('Expected 576 measured frames, found ' + frameCount + '.');
  const videoDuration = Number(image.duration);
  const fileDuration = Number(result.format?.duration);
  if (![videoDuration, fileDuration].every((value) => Number.isFinite(value) &&
      Math.abs(value - duration) <= 1 / video.fps)) throw new Error('Video or container duration is outside one frame of 24 seconds.');
  const audioDuration = Number(audio?.duration);
  const startDeltaMs = Math.abs(Number(image.start_time) - Number(audio?.start_time)) * 1000;
  const durationDeltaMs = Math.abs(videoDuration - audioDuration) * 1000;
  if (!audio?.codec_name || !Number.isFinite(startDeltaMs) || !Number.isFinite(durationDeltaMs) ||
      audioDuration <= 0 || Math.max(startDeltaMs, durationDeltaMs) > 80) {
    throw new Error('Narration audio stream or A/V sync evidence is invalid. Start delta=' + startDeltaMs +
      'ms, duration delta=' + durationDeltaMs + 'ms.');
  }
  return { renderCompleted: true, outputFileExists: true, outputFileReadable: true, outputFileSizeBytes: metadata.size,
    ffprobeSucceeded: true, videoCodec: image.codec_name, width: image.width, height: image.height, fps,
    frameCount, videoDuration, fileDuration, audioCodec: audio.codec_name, audioDuration, startDeltaMs, durationDeltaMs };
}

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
