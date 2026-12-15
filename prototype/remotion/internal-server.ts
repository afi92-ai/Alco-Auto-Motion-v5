import { inspectSourceMedia } from './sourcePreflight';
import { canonicalTimeline, describeScene, PreflightIssue, sourceFrame } from './timeline';
import type { Express, Request } from 'express';
import multer from 'multer';
import { createServer as createViteServer } from 'vite';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, open, readdir, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bundle } from '@remotion/bundler';
import { makeCancelSignal, openBrowser, renderMedia, selectComposition } from '@remotion/renderer';
import { getSfxSynthesisSource } from '../../src/server/sfxSynthesis';
import { SFX_CONFIGS } from '../../src/utils/sharedMediaMapping';
import { adaptSnapshot, video } from './contract';
import { exec, probe, validateOutput } from './media';
import { remotionAssetRefs } from '../../src/utils/remotionAssetRefs';
import type { AssetMap, LayerDiagnostic } from './visualTypes';

export function preflightFailureResponse(issue: PreflightIssue, preflight: Record<string, unknown>, validation: Record<string, string>) {
  preflight.status = 'FAILED';
  preflight.invalidSceneIds = issue.sceneIds;
  validation.failure = issue.code;
  if (issue.comparison) preflight.comparison = issue.comparison;
  return { error: issue.message, code: issue.code, preflight };
}

const directory = dirname(fileURLToPath(import.meta.url));
const repo = resolve(directory, '../..');
const route = '/api/internal-remotion';
const ffmpeg = process.env.FFMPEG_PATH || (process.platform === 'win32' ? join(repo, 'resources', 'ffmpeg', 'ffmpeg.exe') : 'ffmpeg');
const browserExecutable = process.env.REMOTION_BROWSER_EXECUTABLE || undefined;
type Phase = 'bundle' | 'browser' | 'frames' | 'encoding' | 'validation';
type Job = {
  preflight: Record<string, unknown>;
  id: string; state: 'running' | 'ready' | 'failed' | 'cancelled'; phase: Phase;
  execution: 'running' | 'completed' | 'failed' | 'cancelled';
  validation: 'pending' | 'passed' | 'failed';
  renderedFrames: number; encodedFrames: number; totalFrames: number;
  sourceDuration: number; plannedDuration: number;
  scheduledSfx: NonNullable<ReturnType<typeof adaptSnapshot>['cues']>;
  buildIdentity?: string;
  timingsMs: Partial<Record<Phase, number>>; bundleReused?: boolean;
  warnings: string[]; diagnostics: LayerDiagnostic[]; visualCompleteness: 'INCOMPLETE' | 'SCHEDULED_NOT_VERIFIED'; evidence?: Awaited<ReturnType<typeof validateOutput>>; error?: string;
};
type Attempt = { job: Job; input: string; output: string; assets: Map<string, Express.Multer.File>; signal: ReturnType<typeof makeCancelSignal>; cancelled: boolean };

type AssetUpload = { field: string; ref: string; kind: 'image' | 'video'; identity: string; duration?: number; width: number; height: number };

async function recognizedAsset(file: Express.Multer.File, kind: AssetUpload['kind']) {
  const handle = await open(file.path);
  const header = Buffer.alloc(16);
  try { await handle.read(header, 0, header.length, 0); }
  finally { await handle.close(); }
  const isMp4 = header.toString('ascii', 4, 8) === 'ftyp';
  const isWebm = header.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]));
  if (kind === 'video') return (isMp4 && /^(video\/mp4|video\/quicktime)$/.test(file.mimetype)) ||
    (isWebm && file.mimetype === 'video/webm');
  return (file.mimetype === 'image/png' && header.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) ||
    (file.mimetype === 'image/jpeg' && header[0] === 255 && header[1] === 216 && header[2] === 255) ||
    (file.mimetype === 'image/gif' && /^GIF8[79]a$/.test(header.toString('ascii', 0, 6))) ||
    (file.mimetype === 'image/webp' && header.toString('ascii', 0, 4) === 'RIFF' && header.toString('ascii', 8, 12) === 'WEBP');
}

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
    server: { middlewareMode: true, hmr: false, ws: false,
      fs: { allow: [directory, join(repo, 'src'), join(repo, 'node_modules')] } },
  });
  app.use((req, res, next) => {
    if (!req.path.startsWith(previewBase)) { next(); return; }
    if (!localRequest(req)) { res.sendStatus(403); return; }
    previewVite.middlewares(req, res, next);
  });
  const upload = multer({ dest: workspace, limits: { files: 65, fields: 2, fileSize: 512 * 1024 * 1024, fieldSize: 8 * 1024 * 1024 },
    fileFilter: (_req, file, callback) => callback(null, file.fieldname === 'video' || /^asset_\d+$/.test(file.fieldname)),
  }).any();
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
  app.get(route + '/job/:id/asset/:slot', (req, res) => {
    const attempt = attempts.get(req.params.id);
    const file = attempt?.assets.get(req.params.slot);
    if (!file || attempt?.job.state !== 'running') { res.sendStatus(404); return; }
    res.set('Access-Control-Allow-Origin', '*').set('X-Content-Type-Options', 'nosniff').type(file.mimetype).sendFile(file.path);
  });
  app.get([route + '/job/:id/download', route + '/job/:id/output.mp4'], (req, res) => {
    const attempt = attempts.get(req.params.id);
    if (!attempt || attempt.job.state !== 'ready' || attempt.job.validation !== 'passed' || !attempt.job.evidence) {
      res.sendStatus(404);
      return;
    }
    if (req.path.endsWith('/download')) res.download(attempt.output, 'alco-remotion-internal.mp4');
    else res.set('X-Content-Type-Options', 'nosniff').type('video/mp4').sendFile(attempt.output);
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
    const id = randomUUID();
    if (reservation) {
      res.status(409).json({ code: 'INTERNAL_PREFLIGHT_ERROR', error: 'Render lain sedang berjalan.',
        preflight: { attemptId: id, status: 'FAILED', validation: { reservation: 'BUSY' } } });
      return;
    }
    const owner = Symbol();
    reservation = owner;
    let uploaded = false;
    const release = () => { if (reservation === owner) reservation = undefined; };
    const releaseUpload = () => { if (!uploaded) release(); };
    res.once('close', releaseUpload);
    upload(req, res, async (uploadError) => {
      const preflight: Record<string, unknown> = { attemptId: id, status: 'FAILED', validation: {} };
      const validation = preflight.validation as Record<string, string>;
      const files = Array.isArray(req.files) ? req.files : [];
      const source = files.find((file) => file.fieldname === 'video');
      const cleanupFiles = () => Promise.all(files.map((file) => rm(file.path, { force: true }).catch(() => {})));
      if (uploadError || !source || files.filter((file) => file.fieldname === 'video').length !== 1 ||
          new Set(files.map((file) => file.fieldname)).size !== files.length || res.destroyed || reservation !== owner) {
        await cleanupFiles();
        release();
        if (!res.destroyed) res.status(400).json({ code: 'INTERNAL_PREFLIGHT_ERROR', error: 'Unggahan sumber tidak valid.', preflight });
        return;
      }
      uploaded = true;
      let props: ReturnType<typeof adaptSnapshot>;
      let sourceDuration: number;
      const staged = new Map<string, Express.Multer.File>();
      const base = 'http://127.0.0.1:' + req.socket.localPort + route;
      try {
        let scenes: Parameters<typeof adaptSnapshot>[0];
        try { scenes = JSON.parse(req.body.scenes); }
        catch { throw new PreflightIssue('SCENE_TIMELINE_INVALID', 'Data scene tidak dapat dibaca.'); }
        if (!Array.isArray(scenes) || scenes.some((scene) => !scene || typeof scene !== 'object')) {
          throw new PreflightIssue('SCENE_TIMELINE_INVALID', 'Data scene tidak valid.');
        }
        const boundaries = scenes.map(describeScene);
        preflight.sceneCount = scenes.length;
        preflight.scenes = boundaries;
        preflight.plannedDuration = boundaries.reduce((sum, scene) =>
          sum + Math.max(0, scene.sourceTo - scene.sourceFrom) / video.fps, 0);
        let input: Awaited<ReturnType<typeof probe>>;
        try { input = await probe(source.path); }
        catch { throw new PreflightIssue('SOURCE_PROBE_FAILED', 'Metadata media sumber tidak dapat dibaca.'); }
        validation.probe = 'PASS';
        const { audio, audioDuration, sourceDuration: durationLimit } = inspectSourceMedia(input, preflight, validation);
        sourceDuration = durationLimit;
        preflight.sourceDuration = sourceDuration;
        preflight.overflow = Math.max(0, ...boundaries.map((scene) => scene.end - sourceDuration));
        const timeline = canonicalTimeline(scenes, sourceDuration);
        preflight.normalization = timeline.decisions;
        preflight.plannedDuration = timeline.plannedDuration;
        preflight.normalizedScenes = timeline.entries.map(({ scene: _scene, ...bounds }) => bounds);
        validation.timeline = 'PASS';
        const audioStart = Number(audio.start_time ?? 0);
        if (audioDuration && Number.isFinite(audioStart) && timeline.entries.some(({ sourceTo }) =>
          sourceTo - 1 >= sourceFrame(audioStart + audioDuration))) {
          throw new PreflightIssue('AUDIO_TIMELINE_OVERFLOW', 'Timeline melampaui trek audio sumber.',
            timeline.entries.filter(({ sourceTo }) => sourceTo - 1 >= sourceFrame(audioStart + audioDuration)).map(({ id }) => id));
        }
        validation.audioTimeline = audioDuration ? 'PASS' : 'NOT_VERIFIED';
        const manifest: AssetUpload[] = JSON.parse(req.body.assets ?? '[]');
        if (!Array.isArray(manifest)) throw new Error('Invalid asset manifest.');
        const refs = new Set(remotionAssetRefs(scenes));
        const mapped: AssetMap = Object.create(null);
        for (const item of manifest) {
          if (!item || !refs.has(item.ref) || (item.kind !== 'video' && item.kind !== 'image') ||
              typeof item.identity !== 'string' || !/^asset_\d+$/.test(item.field) ||
              Object.hasOwn(mapped, item.ref) || staged.has(item.field)) continue;
          const file = files.find((entry) => entry.fieldname === item.field);
          if (!file) continue;
          try {
            if (!await recognizedAsset(file, item.kind)) continue;
            const metadata = await probe(file.path);
            const stream = metadata.streams?.find((stream) => stream.codec_type === 'video');
            if (!stream?.codec_name || !stream.width || !stream.height ||
                !((stream.width === item.width && stream.height === item.height) ||
                  (stream.width === item.height && stream.height === item.width))) continue;
            const measured = Number(metadata.format?.duration ?? stream.duration);
            const duration = item.kind === 'video' ? item.duration : undefined;
            if (item.kind === 'video' && (typeof duration !== 'number' || !Number.isFinite(duration) ||
                duration <= 0 || !Number.isFinite(measured) || Math.abs(measured - duration) > 0.25)) continue;
            staged.set(item.field, file);
            mapped[item.ref] = { url: base + '/job/' + id + '/asset/' + item.field,
              identity: item.identity, kind: item.kind, duration, width: item.width, height: item.height };
          } catch {
            // Failed assets remain unavailable. The shared adapter reports affected layers.
          }
        }
        try {
          props = adaptSnapshot(scenes, base + '/job/' + id + '/source.mp4', 'ALCO internal', true, mapped, timeline);
        } catch {
          throw new PreflightIssue('SCENE_TIMELINE_INVALID', 'Kontrak scene atau timing caption tidak dapat dijadwalkan.');
        }
        props.sfxBase = base + '/sfx/';
        const missing = props.diagnostics?.filter((layer) => layer.states.includes('MISSING_ASSET')) ?? [];
        if (missing.length) {
          preflight.assetIssues = missing.map(({ sceneId, layer }) => ({ sceneId, layer }));
          throw new PreflightIssue('ASSET_MISSING', 'Aset visual yang disetujui tidak tersedia atau gagal divalidasi.', [...new Set(missing.map(({ sceneId }) => sceneId))]);
        }
        validation.assets = 'PASS';
        preflight.status = 'PASS';
        if (res.destroyed) throw new Error('Upload attempt disconnected.');
      } catch (error) {
        await cleanupFiles();
        release();
        const issue = error instanceof PreflightIssue ? error : new PreflightIssue('INTERNAL_PREFLIGHT_ERROR', 'Preflight tidak dapat diselesaikan.');
        const response = preflightFailureResponse(issue, preflight, validation);
        if (!res.destroyed) res.status(422).json(response);
        return;
      }
      if (req.query.preflight === '1') {
        await cleanupFiles();
        release();
        res.json({ preflight });
        return;
      }
      const totalFrames = props.durationInFrames!;
      const diagnostics = props.diagnostics ?? [];
      const incomplete = diagnostics.some((layer) => layer.states.includes('APPROVED') && !layer.states.includes('SCHEDULED'));
      const job: Job = { id, preflight, state: 'running', phase: 'bundle', execution: 'running', validation: 'pending',
        sourceDuration, plannedDuration: totalFrames / video.fps, scheduledSfx: props.cues ?? [],
        buildIdentity: process.env.GIT_COMMIT_SHA?.match(/^[a-f0-9]{7,40}$/i)?.[0],
        renderedFrames: 0, encodedFrames: 0, totalFrames, timingsMs: {}, warnings: props.warnings ?? [], diagnostics,
        visualCompleteness: incomplete ? 'INCOMPLETE' : 'SCHEDULED_NOT_VERIFIED' };
      const attempt: Attempt = { job, input: source.path, assets: staged, output: join(workspace, id + '.mp4'),
        signal: makeCancelSignal(), cancelled: false };
      attempts.set(id, attempt);
      res.status(202).json({ id, preflight });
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
          await cleanupFiles();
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
