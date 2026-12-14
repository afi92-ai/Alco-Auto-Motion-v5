import type { SnapshotScene } from './contract';
import { VISUAL_OUTPUT } from '../../src/visualTreatments/layoutMetrics';

export const sourceFrame = (seconds: number) => Math.ceil(seconds * VISUAL_OUTPUT.fps - 1e-7) + 0;
export type PreflightCode = 'SOURCE_PROBE_FAILED' | 'SOURCE_VIDEO_MISSING' | 'UNSUPPORTED_VIDEO_CODEC' |
  'SOURCE_AUDIO_MISSING' | 'INVALID_MEDIA_DURATION' | 'SCENE_TIMELINE_OVERFLOW' | 'SCENE_TIMELINE_INVALID' |
  'AUDIO_TIMELINE_OVERFLOW' | 'ASSET_MISSING' | 'INTERNAL_PREFLIGHT_ERROR';

export class PreflightIssue extends Error {
  constructor(readonly code: PreflightCode, message: string, readonly sceneIds: number[] = [],
    readonly comparison?: { stage: string; target: string; expected: string | number; actual: string | number; action: string }) {
    super(message);
  }
}

export function describeScene(scene: SnapshotScene) {
  return { id: scene.id, start: scene.start, end: scene.end,
    sourceFrom: sourceFrame(scene.start), sourceTo: sourceFrame(scene.end),
    speech: scene.finalRenderContract?.timing, provenance: scene.finalRenderContract?.timing.timingSource };
}

export function canonicalTimeline(scenes: SnapshotScene[], limit?: number) {
  if (!scenes.length) throw new PreflightIssue('SCENE_TIMELINE_INVALID', 'Rencana tidak memiliki scene.');
  let previousEnd = 0;
  let output = 0;
  const decisions: { sceneId: number; originalEnd: number; adjustedEnd: number; overflow: number; reason: string }[] = [];
  const entries = scenes.map((original, index) => {
    let scene = original;
    const contract = original.finalRenderContract;
    const timing = contract?.timing;
    if (!Number.isFinite(scene.start) || !Number.isFinite(scene.end) || scene.start < previousEnd - 1e-7 ||
        scene.start < 0 || scene.end <= scene.start || !timing || timing.start !== scene.start || timing.end !== scene.end) {
      throw new PreflightIssue('SCENE_TIMELINE_INVALID', 'Batas scene tidak valid atau tumpang tindih.', [scene.id]);
    }
    const sourceGapFrames = Math.max(0, sourceFrame(scene.start) - sourceFrame(previousEnd));
    previousEnd = scene.end;
    if (limit !== undefined && scene.end > limit + 1e-7) {
      const captionRequired = !!(contract.captions?.caption || scene.caption)?.trim() && contract.captions?.render !== false;
      const verified = timing.timingSource === 'actual_word' || timing.timingSource === 'actual_speech' ||
        scene.word_timings_source === 'actual_word';
      const protectedVisual = contract.visualLayers?.some((layer) => layer.render && layer.endTimeSec > limit) ||
        contract.evidence?.externalLayers?.some((layer) => layer.render && layer.endTimeSec > limit) ||
        (contract.headline?.render && !(Number(contract.headline.endTimeSec) <= limit)) ||
        (contract.visualTreatment?.render && !contract.visualLayers?.some((layer) => layer.render && layer.source === 'visual_treatment')) ||
        (contract.internalVisualLayer?.render && !contract.visualLayers?.some((layer) => layer.render && layer.source === 'internal_broll_format'));
      const carriedEvidence = scenes.slice(0, index).some((prior) =>
        prior.finalRenderContract?.evidence?.externalLayers?.some((layer) => layer.render && layer.endTimeSec > limit));
      const protectedSfx = contract.sfx?.approved;
      const speechInside = Number.isFinite(timing.speechEnd) && Number(timing.speechEnd) <= limit + 1e-7 &&
        Number(timing.speechStart) < limit;
      const wordOrigin = contract.captions?.wordTimingOrigin ?? scene.word_timing_origin ?? scene.start;
      const verifiedWords = scene.word_timings_source === 'actual_word' || timing.timingSource === 'actual_word';
      const wordsPastLimit = verifiedWords && (scene.word_timings ?? contract.captions?.wordTimings ?? [])
        .some((word) => !Number.isFinite(word.endOffset) || wordOrigin + word.endOffset > limit + 1e-7);
      if (wordsPastLimit || index !== scenes.length - 1 || scene.start >= limit || protectedVisual || carriedEvidence || protectedSfx ||
          ((verified || captionRequired || !timing.timingSource) && !speechInside)) {
        throw new PreflightIssue('SCENE_TIMELINE_OVERFLOW', 'Ujung scene melampaui media dan konten yang dilindungi tidak dapat dipotong.', [scene.id], {
          stage: 'timeline', target: 'scene ' + scene.id, expected: limit, actual: scene.end,
          action: 'Periksa batas scene dan timing konten yang dilindungi terhadap sumber.' });
      }
      const nextTiming = { ...timing, end: limit };
      if (!speechInside) {
        const speechStart = Math.min(timing.speechStart ?? scene.start, limit);
        nextTiming.speechStart = speechStart;
        nextTiming.speechEnd = limit;
        nextTiming.speechDuration = limit - speechStart;
      }
      decisions.push({ sceneId: scene.id, originalEnd: scene.end, adjustedEnd: limit, overflow: scene.end - limit,
        reason: 'TRAILING_TAIL_WITHOUT_PROTECTED_CONTENT' });
      scene = { ...scene, end: limit, finalRenderContract: { ...contract, timing: nextTiming } };
    }
    const bounds = describeScene(scene);
    const frames = bounds.sourceTo - bounds.sourceFrom;
    if (frames <= 0) throw new PreflightIssue('SCENE_TIMELINE_INVALID', 'Scene tidak memiliki frame pada grid 24 FPS.', [scene.id]);
    const entry = { scene, ...bounds, sourceGapFrames, outputFrom: output, outputTo: output + frames };
    output += frames;
    return entry;
  });
  return { entries, decisions, outputFrames: output, plannedDuration: output / VISUAL_OUTPUT.fps };
}
