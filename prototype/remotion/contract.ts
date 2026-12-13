import { buildCaptionChunks, resolveSceneCaptionTiming, validateSceneCaptionTiming } from '../../src/engine/captionEngine';
import { SFX_CONFIGS } from '../../src/utils/sharedMediaMapping';
import type { FinalSceneRenderContract, NormalizedRect, SceneEditPlan, SoundEffectType } from '../../src/types';
import type { IconNetworkParams, ProcessStepsParams } from '../../src/visualTreatments/types';

export const video = { id: 'AlcoR11', width: 720, height: 1280, fps: 24, durationInFrames: 576 };
export const duration = video.durationInFrames / video.fps;
export type SnapshotScene = Pick<SceneEditPlan, 'id' | 'start' | 'end' | 'role' | 'finalRenderContract'> & Partial<Pick<SceneEditPlan, 'word_timings' | 'word_timings_source' | 'word_timing_origin' | 'speech_timing_source' | 'caption'>>;
type Layer = { start: number; end: number; anchor: NormalizedRect; placement: string };
type Caption = Layer & { lines: { word: string; globalIndex: number }[][]; words: { index: number; start: number; end: number }[] };
type Headline = Layer & { text: string };
type Treatment = Layer & { params: IconNetworkParams | ProcessStepsParams };
type MediaSpan = { from: number; to: number; sourceFrom: number };
type Shot = MediaSpan & { scale: number };
type Cue = { name: SoundEffectType; frame: number; frames: number; volume: number };
export type PrototypeProps = { [key: string]: unknown; sourceUrl: string; label: string; captions: Caption[]; headlines: Headline[]; treatments: Treatment[]; durationInFrames?: number; spans?: MediaSpan[]; shots?: Shot[]; cues?: Cue[]; sfxBase?: string; warnings?: string[] };

function requireAnchor(anchor: NormalizedRect | undefined, label: string): NormalizedRect {
  if (!anchor || ![anchor.x, anchor.y, anchor.width, anchor.height].every(Number.isFinite) ||
      anchor.x < 0 || anchor.y < 0 || anchor.width <= 0 || anchor.height <= 0 ||
      anchor.x + anchor.width > 100.000001 || anchor.y + anchor.height > 100.000001) {
    throw new Error(label + ' has no valid approved anchor.');
  }
  return anchor;
}

export function adaptSnapshot(scenes: SnapshotScene[], sourceUrl: string, label: string, activeProject = false): PrototypeProps {
  const props: PrototypeProps = { sourceUrl, label, captions: [], headlines: [], treatments: [] };
  const spans: MediaSpan[] = [];
  const shots: Shot[] = [];
  const cues: Cue[] = [];
  const warnings: string[] = [];
  const sourceFrame = (time: number) => Math.ceil(time * video.fps - 1e-7);
  let previousEnd = 0;
  let outputFrame = 0;
  for (const [index, scene] of scenes.entries()) {
    const contract = scene.finalRenderContract;
    const timing = contract?.timing;
    if (!contract || contract.contractVersion !== 'final-scene-render-contract/v1' ||
        contract.sceneId !== scene.id || contract.renderSafety?.status === 'REJECTED_FOR_RENDER_SAFETY' ||
        (!activeProject && contract.spatialValidation?.passed === false) ||
        !timing || !Number.isFinite(timing.start) || !Number.isFinite(timing.end) ||
        timing.start !== scene.start || timing.end !== scene.end ||
        timing.start < 0 || timing.end <= timing.start ||
        (activeProject ? timing.start < previousEnd - 0.000001
          : Math.abs(timing.start - previousEnd) > 0.000001 || timing.end > duration)) {
      throw new Error('Invalid or stale render contract at scene ' + scene.id + '.');
    }
    const { start, end } = timing;
    previousEnd = end;
    if (activeProject) {
      const sourceFrom = sourceFrame(start);
      const sourceTo = sourceFrame(end);
      if (sourceTo <= sourceFrom) throw new Error('Scene ' + scene.id + ' has no output frame at 24 FPS.');
      const from = outputFrame;
      outputFrame += sourceTo - sourceFrom;
      const scale = contract.motion?.scale;
      if (contract.spatialValidation?.passed === false) warnings.push('Scene ' + scene.id + ': existing spatial QA warning.');
      if (contract.motion?.preset !== 'normal') warnings.push('Scene ' + scene.id + ': only approved static scale is implemented for this camera motion.');
      shots.push({ from, to: outputFrame, sourceFrom, scale: Number.isFinite(scale) && scale > 0 ? scale : 1 });
      const last = spans[spans.length - 1];
      if (last && last.sourceFrom + last.to - last.from === sourceFrom) last.to = outputFrame;
      else spans.push({ from, to: outputFrame, sourceFrom });

      const sfx = contract.sfx;
      if (sfx?.approved) {
        const approvedLayers = sfx.layers?.length
          ? sfx.layers.map((layer) => ({ name: layer.name, at: start + layer.offsetMs / 1000, intensity: layer.intensity }))
          : [{ name: sfx.name, at: sfx.absoluteTimeSec, intensity: sfx.intensity }];
        for (const cue of approvedLayers) {
          const config = Object.hasOwn(SFX_CONFIGS, cue.name) ? SFX_CONFIGS[cue.name] : undefined;
          if (!config || cue.name === 'none' || !Number.isFinite(cue.at) || cue.at < start || cue.at >= end) {
            throw new Error('Invalid approved SFX cue in scene ' + scene.id + '.');
          }
          const cueFrame = from + sourceFrame(cue.at) - sourceFrom;
          const frames = Math.ceil(config.durationMs * video.fps / 1000);
          if (frames > 0) cues.push({ name: cue.name, frame: cueFrame, frames,
            volume: Math.min(1, Math.max(0.35, ((cue.intensity || config.defaultIntensity || 0.45) / 0.75))) });
          else warnings.push('Scene ' + scene.id + ': SFX cue has no playable duration.');
        }
      }

      const report = (layer: string) => warnings.push('Scene ' + scene.id + ': ' + layer + ' uses the legacy renderer.');
      if (contract.internalVisualLayer?.render && !contract.internalVisualLayer.suppressionReason &&
          contract.internalVisualLayer.spatialPlacement !== 'suppressed') report(contract.internalVisualLayer.brollFormat ?? 'internal layer');
      if (contract.evidence?.broll || contract.evidence?.visualEvidence) report('external B-roll / evidence');
    }
    const caption = contract.captions;
    const captionText = activeProject ? scene.caption ?? caption?.caption : caption?.caption;
    if (scene.role !== 'continuation' && caption && caption.render !== false && captionText?.trim()) {
      const hasActualWords = scene.word_timings_source === 'actual_word' || scene.speech_timing_source === 'actual_word';
      const input = {
        ...scene, caption: captionText, speech_start: timing.speechStart, speech_end: timing.speechEnd,
        speech_timing_source: timing.timingSource, caption_display_mode: caption.displayMode,
        word_timings: hasActualWords ? scene.word_timings ?? caption.wordTimings : caption.wordTimings,
        word_timings_source: hasActualWords ? 'actual_word' as const : undefined,
        word_timing_origin: hasActualWords ? scene.word_timing_origin ?? caption.wordTimingOrigin : caption.wordTimingOrigin,
      };
      const resolved = resolveSceneCaptionTiming(input, index);
      const chunks = buildCaptionChunks(resolved.text, resolved.wordTimings, resolved.speechDuration,
        resolved.displayMode, resolved.timingSource);
      const checked = validateSceneCaptionTiming(input, chunks, undefined, index);
      if ((captionText === caption.caption && caption.timingValidation?.passed === false) || !checked.passed || resolved.conflict ||
          timing.speechStart !== resolved.speechStart || timing.speechEnd !== resolved.speechEnd ||
          timing.speechDuration !== resolved.speechDuration) {
        throw new Error('Invalid caption timing in scene ' + scene.id + ': ' +
          (resolved.conflict?.reason ?? (checked.recommendations.join(' ') || 'stale speech timing')));
      }
      const anchor = requireAnchor(caption.reservedRegion, 'Caption in scene ' + scene.id);
      props.captions.push(...chunks.map((chunk) => ({
        start: resolved.speechStart + chunk.startOffset,
        end: resolved.speechStart + chunk.endOffset,
        lines: chunk.wrappedLines.map((line) => line.words.map(({ word, globalIndex }) => ({ word, globalIndex }))), anchor,
        words: resolved.wordTimings.slice(chunk.words[0]?.globalIndex ?? 0, (chunk.words.at(-1)?.globalIndex ?? -1) + 1)
          .map((word, offset) => ({ index: (chunk.words[0]?.globalIndex ?? 0) + offset,
            start: resolved.speechStart + word.startOffset, end: resolved.speechStart + word.endOffset })),
        placement: caption.adaptivePosition ?? 'LOWER',
      })));
    }

    const headline = contract.headline;
    if (headline?.render && !headline.suppressionReason && headline.spatialPlacement !== 'suppressed' &&
        headline.duplicationGuard !== 'SUPPRESSED' && headline.duplicationGuard !== 'DOWNGRADED_TO_CAPTION_ONLY' &&
        headline.mode !== 'CAPTION_ONLY' && headline.mode !== 'NONE' && headline.text?.trim()) {
      // The current contract has no separate headline end. Use the existing MP4 display window.
      props.headlines.push({ start, end: Math.min(end, start + 2.8), text: headline.text,
        anchor: requireAnchor(headline.spatialAnchor, 'Headline in scene ' + scene.id),
        placement: headline.spatialPlacement ?? 'upper' });
    }

    const treatment = contract.visualTreatment;
    const plan = treatment?.plan;
    if (activeProject && treatment?.render && !treatment.suppressionReason &&
        treatment.spatialPlacement !== 'suppressed' && plan &&
        plan.template !== 'ICON_NETWORK' && plan.template !== 'PROCESS_STEPS' && plan.template !== 'TALKING_HEAD_FOCUS') {
      warnings.push('Scene ' + scene.id + ': ' + plan.template + ' uses the legacy renderer.');
    }
    if (treatment?.render && !treatment.suppressionReason && treatment.spatialPlacement !== 'suppressed' &&
        plan && (plan.template === 'ICON_NETWORK' || plan.template === 'PROCESS_STEPS')) {
      const params = plan.params;
      if ((params.type !== 'ICON_NETWORK' && params.type !== 'PROCESS_STEPS') || params.type !== plan.template) {
        throw new Error('Treatment payload does not match the approved template in scene ' + scene.id + '.');
      }
      const layerStart = start + treatment.startAfterSec;
      const layerEnd = Math.min(end, layerStart + plan.duration);
      if (!Number.isFinite(layerStart) || !Number.isFinite(layerEnd) || layerStart < start || layerEnd <= layerStart) {
        throw new Error('Invalid treatment timing in scene ' + scene.id + '.');
      }
      props.treatments.push({ start: layerStart, end: layerEnd, params,
        anchor: requireAnchor(treatment.spatialAnchor, 'Treatment in scene ' + scene.id),
        placement: treatment.spatialPlacement ?? treatment.placement ?? plan.placement });
    }
  }
  if (activeProject) {
    if (!outputFrame) throw new Error('Project has no renderable scenes.');
    const clippedCues = cues.filter((cue) => cue.frame < outputFrame)
      .map((cue) => ({ ...cue, frames: Math.min(cue.frames, outputFrame - cue.frame) }));
    return { ...props, spans, shots, cues: clippedCues, warnings, durationInFrames: outputFrame };
  }
  if (previousEnd !== duration || !props.captions.length || !props.headlines.length ||
      !props.treatments.some(({ params }) => params.type === 'ICON_NETWORK') ||
      !props.treatments.some(({ params }) => params.type === 'PROCESS_STEPS')) {
    throw new Error('Fixture needs 24 seconds of scenes and active caption, headline, ICON_NETWORK, and PROCESS_STEPS.');
  }
  return props;
}

export function makeTestFixture(): SnapshotScene[] {
  const testPlans = [
    { family: 'ANIMATED_ILLUSTRATION', template: 'ICON_NETWORK', duration: 4, params: {
      type: 'ICON_NETWORK', duration: 4, centerNode: { label: 'Sistem', icon: 'layers' },
      orbitNodes: [{ label: 'Riset', icon: 'search' }, { label: 'Konten', icon: 'file' }, { label: 'Distribusi', icon: 'globe' }],
    } },
    { family: 'DIAGRAM_FLOW', template: 'PROCESS_STEPS', duration: 4, params: {
      type: 'PROCESS_STEPS', duration: 4, title: 'Alur kerja', activeStep: 2,
      steps: [{ stepNumber: 1, title: 'Siapkan' }, { stepNumber: 2, title: 'Periksa' }, { stepNumber: 3, title: 'Terbitkan' }],
    } },
  ] as const;
  return [0, 8, 16].map((start, index) => {
    const end = start + 8;
    const caption = ['Contoh caption untuk pengujian', 'Ilustrasi ini memakai data pengujian', 'Gerakan mengikuti batas frame'][index];
    const contract: FinalSceneRenderContract = {
      contractVersion: 'final-scene-render-contract/v1', source: 'approved_scene_plan',
      sceneId: index + 1, sceneIndex: index,
      timing: { start, end, speechStart: start, speechEnd: end, speechDuration: end - start, timingSource: 'estimated' },
      motion: { preset: 'normal', scale: 1 },
      captions: { caption, captionStyle: 'normal', captionGrammar: 'CAPTION_STANDARD', captionMode: 'verbatim',
        displayMode: 'clean_floating', timingSource: 'estimated', highlightWords: [], adaptivePosition: 'LOWER',
        reservedRegion: { x: 8, y: 78, width: 84, height: 12 } },
    };
    if (index === 0) {
      contract.headline = { render: true, text: 'ATUR ALUR KERJA', mode: 'SHORT_HEADLINE',
        semanticPurpose: 'Test fixture only', spatialPlacement: 'upper',
        spatialAnchor: { x: 8, y: 7, width: 84, height: 12 } };
    } else {
      const plan = testPlans[index - 1];
      const params = plan.params.type === 'ICON_NETWORK'
        ? { ...plan.params, orbitNodes: [...plan.params.orbitNodes] }
        : { ...plan.params, steps: [...plan.params.steps] };
      contract.visualTreatment = { render: true, startAfterSec: 1, spatialPlacement: 'upper',
        spatialAnchor: { x: 12, y: 9, width: 76, height: 26 }, reason: 'Test fixture only',
        plan: { ...plan, params, rationale: 'Test fixture only', evidenceResolved: false,
          requiresHold: false, placement: 'UPPER_THIRD' } };
    }
    return { id: index + 1, start, end, role: 'explanation', finalRenderContract: contract };
  });
}
