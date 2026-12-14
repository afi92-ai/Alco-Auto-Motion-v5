import React, { useEffect, useRef, useState } from 'react';
import type { AlcoEditingProject, SceneEditPlan } from '../types';

import { projectRenderContractInputKey, resolveProjectVisualContracts } from '../engine/renderContract';
import { runRenderCertification } from '../engine/renderCertification';
import { prepareRemotionAssets } from '../utils/remotionAssets';
import type { AssetMap, LayerDiagnostic } from '../../prototype/remotion/visualTypes';

const route = '/api/internal-remotion';
const snapshots = new WeakMap<AlcoEditingProject, {
  input: string;
  files: Array<File | undefined>;
  project: AlcoEditingProject;
}>();

function renderSnapshot(project: AlcoEditingProject): AlcoEditingProject {
  const assets = project.user_proof_assets;
  const input = projectRenderContractInputKey(project.scenes, assets);
  const files = assets?.map(({ file }) => file) ?? [];
  const cached = snapshots.get(project);
  if (cached?.input === input && cached.files.length === files.length && cached.files.every((file, index) => file === files[index])) return cached.project;

  const snapshot = {
    ...project,
    scenes: structuredClone(resolveProjectVisualContracts(project.scenes, assets, true)),
    user_proof_assets: assets?.map((asset) => ({ ...asset })),
  };
  snapshots.set(project, { input, files, project: snapshot });
  return snapshot;
}
function scenesForRemotion(scenes: SceneEditPlan[]) {
  return scenes.map(({ id, start, end, role, caption, finalRenderContract, word_timings, word_timings_source, word_timing_origin, speech_timing_source, adRole, composition_profile, editing_rhythm_plan, talking_head_framing, camera_dynamics, visual_correction, transition, editing_intensity }) =>
    ({ id, start, end, role, caption, finalRenderContract, word_timings, word_timings_source, word_timing_origin, speech_timing_source, adRole, composition_profile, editing_rhythm_plan, talking_head_framing, camera_dynamics, visual_correction, transition, editing_intensity }));
}

export function useInternalRemotionAvailable() {
  const [available, setAvailable] = useState(false);
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const abort = new AbortController();
    fetch(route + '/available', { signal: abort.signal }).then(async (res) => {
      if (res.ok && res.headers.get('content-type')?.includes('application/json')) {
        const result = await res.json();
        if (!abort.signal.aborted) setAvailable(result.available === true);
      }
    }).catch(() => {});
    return () => abort.abort();
  }, []);
  return available;
}

export function InternalRemotionPreview({ project, videoUrl, currentTime, onTime }: {
  project: AlcoEditingProject; videoUrl: string; currentTime: number; onTime: (time: number) => void;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const snapshot = renderSnapshot(project);
  const latest = useRef({ snapshot, videoUrl, currentTime, onTime });
  const emitted = useRef<number | undefined>(undefined);
  latest.current = { snapshot, videoUrl, currentTime, onTime };
  const previewAssets = useRef<{ project: AlcoEditingProject; map: AssetMap; urls: string[] } | undefined>(undefined);
  const pending = useRef(0);
  function sendProject() {
    const current = latest.current;
    const call = ++pending.current;
    const { snapshot } = current;
    void prepareRemotionAssets(snapshot).then((prepared) => {
      if (pending.current !== call || !frame.current || latest.current.snapshot !== snapshot) return;
      if (previewAssets.current?.project !== snapshot) {
        previewAssets.current?.urls.forEach((url) => URL.revokeObjectURL(url));
        const urls: string[] = [];
        const map: AssetMap = Object.fromEntries(prepared.map(({ ref, data, kind, duration, identity, width, height }) => {
          const url = URL.createObjectURL(data);
          urls.push(url);
          return [ref, { url, kind, duration, identity, width, height }];
        }));
        previewAssets.current = { project: snapshot, map, urls };
      }
      frame.current.contentWindow?.postMessage({ type: 'alco-remotion-project', sourceUrl: current.videoUrl,
        time: latest.current.currentTime, assets: previewAssets.current.map,
        scenes: scenesForRemotion(snapshot.scenes) }, location.origin);
    });
  }
  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (event.origin !== location.origin || event.source !== frame.current?.contentWindow) return;
      if (event.data?.type === 'alco-remotion-ready') sendProject();
      if (event.data?.type === 'alco-remotion-time' && Number.isFinite(event.data.time)) {
        emitted.current = event.data.time;
        latest.current.onTime(event.data.time);
      }
    };
    window.addEventListener('message', receive);
    return () => {
      window.removeEventListener('message', receive);
      pending.current++;
      previewAssets.current?.urls.forEach((url) => URL.revokeObjectURL(url));
      previewAssets.current = undefined;
    };
  }, []);
  useEffect(sendProject, [snapshot, videoUrl]);
  useEffect(() => {
    if (emitted.current === currentTime) return;
    frame.current?.contentWindow?.postMessage({ type: 'alco-remotion-seek', time: currentTime }, location.origin);
  }, [currentTime]);
  return <iframe ref={frame} title="Pratinjau video" src="/prototype/remotion/internal.html"
    onLoad={sendProject} className="block mx-auto w-full max-w-[375px] aspect-[9/16] rounded-lg border-0"
    allow="autoplay; fullscreen" />;
}

type RenderJob = {
  id: string; state: 'running' | 'ready' | 'failed' | 'cancelled'; phase: string;
  execution: string; validation: string; error?: string; bundleReused?: boolean;
  renderedFrames: number; encodedFrames: number; totalFrames: number;
  sourceDuration: number; plannedDuration: number; buildIdentity?: string;
  scheduledSfx: { name: string; frame: number; frames: number; volume: number; sceneId?: number; sourceFrame?: number }[];
  timingsMs: Record<string, number>; warnings: string[]; diagnostics: LayerDiagnostic[];
  visualCompleteness: 'INCOMPLETE' | 'SCHEDULED_NOT_VERIFIED';
  evidence?: { ffprobeSucceeded: boolean; outputFileExists: boolean; outputFileReadable: boolean;
    outputFileSizeBytes: number; frameCount: number; width: number; height: number; fps: number;
    videoDuration: number; fileDuration: number; audioDuration: number; audioCodec: string };
};
const writeHeaders = { 'X-ALCO-Internal': 'remotion' };
async function jsonResponse<T>(response: Response): Promise<T> {
  if (!response.headers.get('content-type')?.includes('application/json')) throw new Error('Internal Remotion HTTP ' + response.status);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error ?? 'Internal Remotion HTTP ' + response.status);
  return data;
}

function formatDiagnostics(report: unknown): string {
  return JSON.stringify(report, (key, value) => {
    if (/api.?key|token|secret|authorization|credential|cookie|password/i.test(key)) return undefined;
    if (typeof value !== 'string') return value;
    return value
      .replace(/\b(?:https?:\/\/|blob:|file:\/\/)[^\s"'<>]+/gi, '[URL OMITTED]')
      .replace(/\b(?:Bearer\s+|(?:api.?key|access.?token|password|secret)\s*[:=]\s*)[^\s,;"']+/gi, '[REDACTED]')
      .replace(/\b(?:AIza[\w-]{30,}|sk-[\w-]{16,}|gh[pousr]_[\w-]{16,}|eyJ[\w-]+\.[\w-]+\.[\w-]+)\b/g, '[REDACTED]');
  }, 2);
}

function captureAttempt(snapshot: AlcoEditingProject) {
  const certification = runRenderCertification({ ...snapshot, output_audit: undefined }, { mp4RuntimeVerification: 'NOT_VERIFIED' });
  return {
    attemptId: crypto.randomUUID(),
    sceneCount: snapshot.scenes.length,
    certification: certification.contractCertification,
    projectCreativeQualityAtPreparation: snapshot.creative_quality_report,
    scenes: snapshot.scenes.map((scene) => {
      const contract = scene.finalRenderContract;
      return {
        id: scene.id, sourceWindow: { start: scene.start, end: scene.end }, creativeIntent: scene.aiCreativeIntent,
        candidates: scene.visual_treatment_candidates ?? (scene.visual_treatment ? [scene.visual_treatment] : []),
        evaluatedAlternatives: contract?.visualLayers,
        selectedCandidate: contract?.visualTreatment,
        approvedExternalLayers: contract?.evidence?.externalLayers,
        headline: contract?.headline,
        caption: contract?.captions,
        audio: contract?.timing,
        sfx: contract?.sfx,
      };
    }),
  };
}

export function InternalRemotionExport({ project, videoFile, videoUrl }: {
  project: AlcoEditingProject; videoFile?: File | null; videoUrl?: string | null;
}) {
  type Attempt = { controller: AbortController; id?: string; poll?: ReturnType<typeof setTimeout>;
    snapshot: AlcoEditingProject; videoFile?: File | null; videoUrl?: string | null };
  const snapshot = renderSnapshot(project);
  const attempt = useRef<Attempt | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [job, setJob] = useState<RenderJob>();
  const [error, setError] = useState('');
  const [cancelled, setCancelled] = useState(false);
  const [diagnosticAttempt, setDiagnosticAttempt] = useState<{
    snapshot: AlcoEditingProject;
    report: ReturnType<typeof captureAttempt>;
  }>();
  const attemptDetails = diagnosticAttempt?.snapshot === snapshot ? diagnosticAttempt.report : undefined;
  const [clipboardStatus, setClipboardStatus] = useState('');
  const clipboardGeneration = useRef(0);
  function cancel() {
    const old = attempt.current;
    attempt.current = undefined;
    old?.controller.abort();
    clearTimeout(old?.poll);
    if (old?.id) void fetch(route + '/job/' + old.id, { method: 'DELETE', headers: writeHeaders, keepalive: true }).catch(() => {});
  }
  useEffect(() => {
    setJob(undefined);
    setError('');
    setBusy(false);
    setCancelled(false);
    setDiagnosticAttempt(undefined);
    clipboardGeneration.current++;
    setClipboardStatus('');
    return cancel;
  }, [snapshot, videoFile, videoUrl]);

  async function start() {
    cancel();
    const run: Attempt = { controller: new AbortController(), snapshot, videoFile, videoUrl };
    attempt.current = run;
    const signal = run.controller.signal;
    setBusy(true);
    setJob(undefined);
    setError('');
    setCancelled(false);
    setDiagnosticAttempt(undefined);
    clipboardGeneration.current++;
    setClipboardStatus('');
    function fail(err: unknown) {
      if (attempt.current !== run || signal.aborted) return;
      setError(err instanceof Error ? err.message : String(err));
      setBusy(false);
      cancel();
    }
    try {
      setDiagnosticAttempt({ snapshot: run.snapshot, report: captureAttempt(run.snapshot) });
      let media: Blob | undefined = videoFile ?? undefined;
      if (!media && videoUrl) {
        const mediaResponse = await fetch(videoUrl, { signal });
        if (!mediaResponse.ok) throw new Error('Video source unavailable.');
        media = await mediaResponse.blob();
      }
      if (!media?.size) throw new Error('Video source unavailable.');
      const upload = new FormData();
      upload.set('video', media, 'source.mp4');
      upload.set('scenes', JSON.stringify(scenesForRemotion(run.snapshot.scenes)));
      const prepared = await prepareRemotionAssets(run.snapshot);
      if (signal.aborted) return;
      const assets = prepared.map(({ ref, data, kind, identity, duration, width, height }, index) => {
        const field = 'asset_' + index;
        upload.set(field, data, field);
        return { field, ref, kind, identity, duration, width, height };
      });
      upload.set('assets', JSON.stringify(assets));
      const accepted = await jsonResponse<{ id: string }>(await fetch(route + '/jobs',
        { method: 'POST', headers: writeHeaders, body: upload, signal }));
      run.id = accepted.id;
      if (attempt.current !== run) {
        void fetch(route + '/job/' + accepted.id, { method: 'DELETE', headers: writeHeaders, keepalive: true }).catch(() => {});
        return;
      }
      const poll = async () => {
        try {
          const next = await jsonResponse<RenderJob>(await fetch(route + '/job/' + accepted.id, { signal }));
          if (attempt.current !== run || signal.aborted) return;
          if (next.id !== accepted.id) throw new Error('Internal render attempt mismatch.');
          setJob(next);
          if (next.state === 'running') run.poll = setTimeout(poll, 700);
          else setBusy(false);
        } catch (err) { fail(err); }
      };
      void poll();
    } catch (err) { fail(err); }
  }

  const evidence = job?.evidence;
  const current = attempt.current;
  const download = current?.snapshot === snapshot && current.videoFile === videoFile && current.videoUrl === videoUrl &&
    current.id === job?.id && job?.state === 'ready' && job.execution === 'completed' && job.validation === 'passed' &&
    evidence?.ffprobeSucceeded && evidence.outputFileExists && evidence.outputFileReadable &&
    evidence.outputFileSizeBytes > 0 && evidence.frameCount === job.totalFrames;
  const resultUrl = download && job ? route + '/job/' + job.id : undefined;
  const phases = { bundle: 'Menyiapkan render', browser: 'Menyiapkan render', frames: 'Merender video',
    encoding: 'Menyandi MP4', validation: 'Memvalidasi MP4' };
  const status = cancelled || job?.state === 'cancelled' ? 'Render dibatalkan'
    : error || job?.state === 'failed' ? 'Render gagal'
    : resultUrl ? 'Render selesai'
    : job?.phase ? phases[job.phase as keyof typeof phases] ?? 'Memproses video'
    : busy ? 'Menyiapkan video' : 'Siap merender video';
  const progress = job?.totalFrames && (job.phase === 'frames' || job.phase === 'encoding')
    ? (job.phase === 'frames' ? job.renderedFrames : job.encodedFrames) / job.totalFrames
    : undefined;

  async function copyDiagnostics() {
    const generation = ++clipboardGeneration.current;
    setClipboardStatus('');
    try {
      await navigator.clipboard.writeText(formatDiagnostics({
        repository: 'Alco-Auto-Motion-v5',
        renderer: 'REMOTION',
        ...attemptDetails,
        state: status,
        jobId: job?.id,
        buildIdentity: job?.buildIdentity,
        duration: { source: job?.sourceDuration ?? 'NOT_VERIFIED', planned: job?.plannedDuration ?? 'NOT_VERIFIED',
          actual: evidence?.videoDuration ?? 'NOT_VERIFIED' },
        job,
        error: error || job?.error,
        verification: {
          pixelExecution: 'NOT_VERIFIED', technicalOutput: download ? 'VERIFIED' : 'NOT_VERIFIED',
          sfx: !job ? 'NOT_VERIFIED' : job.scheduledSfx?.length ? 'SCHEDULED' : 'NOT_REQUIRED',
          audioStream: evidence?.audioCodec ? 'VERIFIED' : 'NOT_VERIFIED',
        },
      }));
      if (generation === clipboardGeneration.current) setClipboardStatus('Diagnostics disalin');
    } catch {
      if (generation === clipboardGeneration.current) setClipboardStatus('Diagnostics gagal disalin');
    }
  }

  return <section className="alco-panel space-y-3" aria-label="Render video Remotion">
    <h3 className="font-semibold">Render video</h3>
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" className="alco-btn alco-btn-secondary" onClick={start} disabled={busy}>Render Video</button>
      {busy && <button type="button" className="alco-btn alco-btn-secondary"
        onClick={() => { cancel(); setBusy(false); setCancelled(true); }}>Batalkan</button>}
      {resultUrl && <a className="alco-btn alco-btn-secondary" href={resultUrl + '/download'}>Unduh MP4</a>}
    </div>
    <p role="status">{status}</p>
    {busy && <progress className="w-full" aria-label={status} max={1} value={progress} />}
    {(error || job?.error) && <p role="alert" className="text-[var(--error)]">{error || job?.error}</p>}
    {resultUrl && evidence && <>
      <p>{evidence.width} × {evidence.height} · {evidence.fps} FPS · {evidence.videoDuration.toFixed(2)} detik</p>
      <video className="mx-auto max-h-[65vh] max-w-full rounded-lg" src={resultUrl + '/output.mp4'}
        controls playsInline preload="metadata" aria-label="Pratinjau hasil MP4" />
    </>}
    <details className="border-t border-[var(--border)] pt-2">
      <summary className="cursor-pointer font-medium">Advanced Diagnostics</summary>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button type="button" className="alco-btn alco-btn-secondary" disabled={!attemptDetails && !error}
          onClick={copyDiagnostics}>Salin Semua Diagnostics</button>
        <span role="status">{clipboardStatus}</span>
      </div>
      {attemptDetails && <p className="mt-2 text-sm">{attemptDetails.sceneCount} scene
        {attemptDetails.certification && ' · Sertifikasi ' + attemptDetails.certification.score + '/100'}
        {job && ' · ' + job.visualCompleteness}</p>}
    </details>
  </section>;
}
