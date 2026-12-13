import type { Express, Request } from 'express';
import multer from 'multer';
import { createServer as createViteServer } from 'vite';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, readdir, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bundle } from '@remotion/bundler';
import { makeCancelSignal, openBrowser, renderMedia, selectComposition } from '@remotion/renderer';
import { getSfxSynthesisSource } from '../../src/server/sfxSynthesis';
import { SFX_CONFIGS } from '../../src/utils/sharedMediaMapping';
import { adaptSnapshot, video } from './contract';
import { exec, probe, validateOutput } from './media';

const directory = dirname(fileURLToPath(import.meta.url));
const repo = resolve(directory, '../..');
const route = '/api/internal-remotion';
const ffmpeg = process.env.FFMPEG_PATH || (process.platform === 'win32' ? join(repo, 'resources', 'ffmpeg', 'ffmpeg.exe') : 'ffmpeg');
const browserExecutable = process.env.REMOTION_BROWSER_EXECUTABLE || undefined;
type Phase = 'bundle' | 'browser' | 'frames' | 'encoding' | 'validation';
type Job = {
  id: string; state: 'running' | 'ready' | 'failed' | 'cancelled'; phase: Phase;
  execution: 'running' | 'completed' | 'failed' | 'cancelled';
  validation: 'pending' | 'passed' | 'failed';
  renderedFrames: number; encodedFrames: number; totalFrames: number;
  timingsMs: Partial<Record<Phase, number>>; bundleReused?: boolean;
  warnings: string[]; evidence?: Awaited<ReturnType<typeof validateOutput>>; error?: string;
};
type Attempt = { job: Job; input: string; output: string; signal: ReturnType<typeof makeCancelSignal>; cancelled: boolean };

async function hashSources(root: string, hash: ReturnType<typeof createHash>) {
  for (const entry of (await readdir(root, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
    const file = join(root, entry.name);
    if (entry.isDirectory()) await hashSources(file, hash);
    else if (/\.(tsx?|jsx?|css|json)$/.test(entry.name)) hash.update(file).update(await readFile(file));
  }
}

function localRequest(req: Request) {
  return ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress ?? '') &&
    ['127.0.0.1', 'localhost', '[::1]'].includes(req.hostname);
}
function sameOriginWrite(req: Request) {
  return req.get('X-ALCO-Internal') === 'remotion' && req.get('Origin') === req.protocol + '://' + req.get('Host');
}

export async function registerInternalRemotion(app: Express) {
  const workspace = await mkdtemp(join(tmpdir(), 'alco-r12-'));
  const publicDir = join(workspace, 'public');
  await mkdir(publicDir);
  const previewBase = '/prototype/remotion/';
  const previewVite = await createViteServer({
    root: directory, base: previewBase, configFile: false, publicDir: false, appType: 'mpa',
    cacheDir: join(workspace, 'vite-cache'), optimizeDeps: { entries: ['internal.html'] },
    esbuild: { jsx: 'automatic' }, resolve: { dedupe: ['react', 'react-dom'] },
    server: { middlewareMode: true, hmr: false,
      fs: { allow: [directory, join(repo, 'src'), join(repo, 'node_modules')] } },
  });
  app.use((req, res, next) => {
    if (!req.path.startsWith(previewBase)) { next(); return; }
    if (!localRequest(req)) { res.sendStatus(403); return; }
    previewVite.middlewares(req, res, next);
  });
  const upload = multer({ dest: workspace, limits: { files: 1, fields: 1, fileSize: 512 * 1024 * 1024, fieldSize: 8 * 1024 * 1024 } }).single('video');
  const attempts = new Map<string, Attempt>();
  const samples = new Map<string, Promise<string>>();
  let reservation: symbol | undefined;
  let cached: { fingerprint: string; serveUrl: string; outDir: string } | undefined;

  app.use(route, (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (!localRequest(req) || (req.method !== 'GET' && req.method !== 'HEAD' && !sameOriginWrite(req))) {
      res.sendStatus(403);
      return;
    }
    next();
  });
  app.get(route + '/available', (_req, res) => { res.json({ available: true }); });
  app.get(route + '/sfx/:file', async (req, res) => {
    const name = req.params.file.replace(/\.wav$/, '');
    if (req.params.file !== name + '.wav' || name === 'none' || !Object.hasOwn(SFX_CONFIGS, name)) { res.sendStatus(404); return; }
    try {
      let sample = samples.get(name);
      if (!sample) {
        const file = join(workspace, 'sfx-' + name + '.wav');
        sample = exec(ffmpeg, ['-y', '-v', 'error', '-f', 'lavfi', '-i', getSfxSynthesisSource(name),
          '-c:a', 'pcm_s16le', file], { timeout: 10_000, windowsHide: true })
          .then(() => file).catch((error) => { samples.delete(name); throw error; });
        samples.set(name, sample);
      }
      res.set('Access-Control-Allow-Origin', '*').type('audio/wav').sendFile(await sample);
    } catch {
      res.status(503).json({ error: 'Approved SFX sample could not be generated: ' + name });
    }
  });
  app.get(route + '/job/:id', (req, res) => {
    const attempt = attempts.get(req.params.id);
    if (!attempt) { res.sendStatus(404); return; }
    res.json(attempt.job);
  });
  app.get(route + '/job/:id/source.mp4', (req, res) => {
    const attempt = attempts.get(req.params.id);
    if (!attempt || attempt.job.state !== 'running') { res.sendStatus(404); return; }
    res.set('Access-Control-Allow-Origin', '*').type('video/mp4').sendFile(attempt.input);
  });
  app.get(route + '/job/:id/download', (req, res) => {
    const attempt = attempts.get(req.params.id);
    if (!attempt || attempt.job.state !== 'ready' || attempt.job.validation !== 'passed' || !attempt.job.evidence) {
      res.sendStatus(404);
      return;
    }
    res.download(attempt.output, 'alco-remotion-internal.mp4');
  });
  app.delete(route + '/job/:id', (req, res) => {
    const attempt = attempts.get(req.params.id);
    if (attempt?.job.state === 'running') {
      attempt.cancelled = true;
      attempt.signal.cancel();
    }
    res.sendStatus(204);
  });
  app.post(route + '/jobs', (req, res) => {
    if (reservation) { res.status(409).json({ error: 'Another internal render is active.' }); return; }
    const owner = Symbol();
    reservation = owner;
    let uploaded = false;
    const release = () => { if (reservation === owner) reservation = undefined; };
    const releaseUpload = () => { if (!uploaded) release(); };
    res.once('close', releaseUpload);
    upload(req, res, async (uploadError) => {
      if (uploadError || !req.file || res.destroyed || reservation !== owner) {
        if (req.file) await rm(req.file.path, { force: true }).catch(() => {});
        release();
        if (!res.destroyed) res.status(400).json({ error: uploadError?.message || 'Source MP4 is required.' });
        return;
      }
      uploaded = true;
      let props: ReturnType<typeof adaptSnapshot>;
      const id = randomUUID();
      const base = 'http://127.0.0.1:' + req.socket.localPort + route;
      try {
        const scenes = JSON.parse(req.body.scenes);
        if (!Array.isArray(scenes)) throw new Error('Missing scene contracts.');
        props = adaptSnapshot(scenes, base + '/job/' + id + '/source.mp4', 'ALCO internal', true);
        props.sfxBase = base + '/sfx/';
        const input = await probe(req.file.path);
        const sourceDuration = Number(input.format?.duration);
        const lastFrame = Math.max(...(props.spans ?? []).map((span) => span.sourceFrom + span.to - span.from));
        if (!Number.isFinite(sourceDuration) || lastFrame - 1 >= sourceDuration * video.fps ||
            !input.streams?.some((stream) => stream.codec_type === 'audio') ||
            !input.streams.some((stream) => stream.codec_type === 'video' && stream.codec_name === 'h264')) {
          throw new Error('Scene map exceeds the source duration, or source lacks H.264 video / narration audio.');
        }
        if (res.destroyed) throw new Error('Upload attempt disconnected.');
      } catch (error) {
        await rm(req.file.path, { force: true }).catch(() => {});
        release();
        if (!res.destroyed) res.status(422).json({ error: error instanceof Error ? error.message : String(error) });
        return;
      }
      const totalFrames = props.durationInFrames!;
      const job: Job = { id, state: 'running', phase: 'bundle', execution: 'running', validation: 'pending',
        renderedFrames: 0, encodedFrames: 0, totalFrames, timingsMs: {}, warnings: props.warnings ?? [] };
      const attempt: Attempt = { job, input: req.file.path, output: join(workspace, id + '.mp4'),
        signal: makeCancelSignal(), cancelled: false };
      attempts.set(id, attempt);
      res.status(202).json({ id });
      void run();

      async function run() {
        let browser: Awaited<ReturnType<typeof openBrowser>> | undefined;
        let phaseStart = performance.now();
        function phase(next: Phase) {
          job.timingsMs[job.phase] = Math.round(performance.now() - phaseStart);
          job.phase = next;
          phaseStart = performance.now();
        }
        function checkCancelled() { if (attempt.cancelled) throw new Error('Render cancelled.'); }
        let pendingBundle: string | undefined;
        try {
          const fingerprint = createHash('sha256');
          await hashSources(directory, fingerprint);
          await hashSources(join(repo, 'src'), fingerprint);
          const key = fingerprint.digest('hex');
          const current = cached;
          const reusable = current?.fingerprint === key && await stat(join(current.serveUrl, 'index.html')).then(() => true, () => false);
          job.bundleReused = Boolean(reusable);
          if (!reusable) {
            const outDir = await mkdtemp(join(workspace, 'bundle-'));
            pendingBundle = outDir;
            const serveUrl = await bundle({ entryPoint: join(directory, 'entry.tsx'), publicDir, outDir });
            cached = { fingerprint: key, serveUrl, outDir };
            pendingBundle = undefined;
            if (current) await rm(current.outDir, { recursive: true, force: true }).catch(() => {});
          }
          checkCancelled();
          const serveUrl = cached!.serveUrl;
          phase('browser');
          browser = await openBrowser('chrome', { browserExecutable });
          checkCancelled();
          const composition = await selectComposition({ serveUrl, id: video.id, inputProps: props,
            puppeteerInstance: browser });
          checkCancelled();
          if (composition.durationInFrames !== totalFrames || composition.fps !== video.fps ||
              composition.width !== video.width || composition.height !== video.height) {
            throw new Error('Resolved composition does not match the active project.');
          }
          phase('frames');
          await renderMedia({ composition, serveUrl, inputProps: props, codec: 'h264', outputLocation: attempt.output,
            puppeteerInstance: browser, concurrency: 1, disallowParallelEncoding: true,
            cancelSignal: attempt.signal.cancelSignal,
            onProgress: ({ renderedFrames, encodedFrames }) => {
              job.renderedFrames = renderedFrames;
              job.encodedFrames = encodedFrames;
              if (job.phase === 'frames' && renderedFrames >= totalFrames) phase('encoding');
            } });
          job.execution = 'completed';
          if (job.phase !== 'encoding') phase('encoding');
          phase('validation');
          checkCancelled();
          job.evidence = await validateOutput(attempt.output, { ...video, durationInFrames: totalFrames });
          checkCancelled();
          job.validation = 'passed';
          job.state = 'ready';
        } catch (error) {
          if (attempt.cancelled) {
            job.state = 'cancelled';
            if (job.execution !== 'completed') job.execution = 'cancelled';
          } else {
            job.state = 'failed';
            if (job.phase === 'validation') job.validation = 'failed';
            else job.execution = 'failed';
            job.error = error instanceof Error ? error.message : String(error);
          }
          await rm(attempt.output, { force: true }).catch(() => {});
          if (pendingBundle) await rm(pendingBundle, { recursive: true, force: true }).catch(() => {});
        } finally {
          job.timingsMs[job.phase] = Math.round(performance.now() - phaseStart);
          await browser?.close({ silent: true }).catch(() => {});
          await rm(attempt.input, { force: true }).catch(() => {});
          release();
          setTimeout(() => {
            attempts.delete(id);
            void rm(attempt.output, { force: true }).catch(() => {});
          }, 30 * 60_000).unref();
        }
      }
    });
  });
}
