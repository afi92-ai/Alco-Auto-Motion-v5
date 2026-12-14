import { canonicalTimeline, sourceFrame } from './timeline';
import { VISUAL_OUTPUT } from '../../src/visualTreatments/layoutMetrics';
import { buildCaptionChunks, resolveSceneCaptionTiming, validateSceneCaptionTiming } from '../../src/engine/captionEngine';
import { SFX_CONFIGS } from '../../src/utils/sharedMediaMapping';
import type { FinalSceneRenderContract, NormalizedRect, SceneEditPlan, SoundEffectType } from '../../src/types';
import { mapVisuals, validAnchor } from './visualAdapter';
import type { VisualScene } from './visualAdapter';
import { cameraPresets } from './camera';
import type { AssetMap, ExternalLayer, InternalLayer, LayerDiagnostic, Treatment } from './visualTypes';

export const video = { id: 'AlcoR11', ...VISUAL_OUTPUT, durationInFrames: 576 };
export const duration = video.durationInFrames / video.fps;
export type SnapshotScene = VisualScene & Partial<Pick<SceneEditPlan, 'word_timings' | 'word_timings_source' | 'word_timing_origin' | 'speech_timing_source' | 'caption'>>;
type Layer = { start: number; end: number; anchor: NormalizedRect; placement: string };
type Caption = Layer & { lines: { word: string; globalIndex: number }[][]; words: { index: number; start: number; end: number }[] };
type Headline = Layer & { text: string; style?: SceneEditPlan['hook_style']; layout?: SceneEditPlan['hook_layout']; maxAnimationScale?: number };
type MediaSpan = { from: number; to: number; sourceFrom: number };
type Shot = MediaSpan & { scene: VisualScene };
type Cue = { name: SoundEffectType; frame: number; frames: number; volume: number; sceneId?: number; sourceFrame?: number };
export type PrototypeProps = { [key: string]: unknown; sourceUrl: string; label: string; captions: Caption[]; headlines: Headline[]; treatments: Treatment[]; internal?: InternalLayer[]; external?: ExternalLayer[]; diagnostics?: LayerDiagnostic[]; durationInFrames?: number; spans?: MediaSpan[]; shots?: Shot[]; cues?: Cue[]; sfxBase?: string; warnings?: string[] };

export function adaptSnapshot(scenes: SnapshotScene[], sourceUrl: string, label: string, activeProject = false, assets: AssetMap = {}, timeline = activeProject ? canonicalTimeline(scenes) : undefined): PrototypeProps {
  const props: PrototypeProps = { sourceUrl, label, captions: [], headlines: [], treatments: [] };
  const spans: MediaSpan[] = [];
  const shots: Shot[] = [];
  const cues: Cue[] = [];
  const warnings: string[] = [];
  const coreDiagnostics: LayerDiagnostic[] = [];
  if (timeline) scenes = timeline.entries.map((entry) => entry.scene);
  let previousEnd = 0;
  let outputFrame = 0;
  for (const [index, scene] of scenes.entries()) {
    const contract = scene.finalRenderContract;
    const timing = contract?.timing;
    if (!contract || contract.contractVersion !== 'final-scene-render-contract/v1' ||
        contract.sceneId !== scene.id || (activeProject && (!contract.visualContextFingerprint || !Array.isArray(contract.evidence?.externalLayers))) ||
        contract.renderSafety?.status === 'REJECTED_FOR_RENDER_SAFETY' ||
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
      const { sourceFrom, sourceTo } = timeline!.entries[index];
      if (sourceTo <= sourceFrom) throw new Error('Scene ' + scene.id + ' has no output frame at 24 FPS.');
      const { outputFrom: from, outputTo } = timeline!.entries[index];
      outputFrame = outputTo;
      if (contract.spatialValidation?.passed === false) warnings.push('Scene ' + scene.id + ': existing spatial QA warning.');
      const motion = contract.motion;
      const supported = !!motion?.cameraProfile && cameraPresets.has(motion.preset) && Number.isFinite(motion.scale) && motion.scale > 0;
      coreDiagnostics.push({ sceneId: scene.id, layer: 'Camera:' + (motion?.preset ?? 'unknown'),
        runtime: 'NOT_VERIFIED', states: supported ? ['APPROVED', 'MAPPED', 'SUPPORTED', 'SCHEDULED'] : ['APPROVED', 'UNSUPPORTED'],
        reason: supported ? undefined : 'Approved camera settings are invalid.', sourceFrames: { from: sourceFrom, to: sourceTo } });
      const transition = motion?.transition;
      if (transition === 'whip_pan' || transition === 'zoom_cut') {
        coreDiagnostics.push({ sceneId: scene.id, layer: 'Transition:' + transition, runtime: 'NOT_VERIFIED',
          states: ['APPROVED', 'UNSUPPORTED'], reason: 'Transition has no shared frame execution in this path.' });
      }
      shots.push({ from, to: outputFrame, sourceFrom, scene: {
        id: scene.id, role: scene.role, adRole: scene.adRole, start, end,
        finalRenderContract: { ...contract, captions: undefined, evidence: undefined, visualTreatment: undefined },
        camera_dynamics: scene.camera_dynamics, talking_head_framing: scene.talking_head_framing,
        transition: scene.transition, visual_correction: scene.visual_correction,
        editing_rhythm_plan: scene.editing_rhythm_plan, composition_profile: scene.composition_profile, editing_intensity: scene.editing_intensity,
      } });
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
          if (frames > 0) cues.push({ name: cue.name, frame: cueFrame, frames, sceneId: scene.id, sourceFrame: sourceFrame(cue.at),
            volume: Math.min(1, Math.max(0.35, ((cue.intensity || config.defaultIntensity || 0.45) / 0.75))) });
          else warnings.push('Scene ' + scene.id + ': SFX cue has no playable duration.');
        }
      }

    }
    const trace = (layer: string, state: LayerDiagnostic['states'], reason?: string, frames?: LayerDiagnostic['sourceFrames']) =>
      coreDiagnostics.push({ sceneId: scene.id, layer, states: state, reason, sourceFrames: frames, runtime: 'NOT_VERIFIED' });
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
      const anchor = caption.reservedRegion;
      if (!validAnchor(anchor)) trace('Caption', ['APPROVED', 'SUPPORTED'], 'Missing approved caption anchor.');
      else if (!chunks.length || !chunks.some(chunk => sourceFrame(resolved.speechStart + chunk.endOffset) >
          sourceFrame(resolved.speechStart + chunk.startOffset))) {
        trace('Caption', ['APPROVED', 'SUPPORTED'], 'Caption has no output frame.');
      } else {
        chunks.forEach((chunk, index) => {
          const from = sourceFrame(resolved.speechStart + chunk.startOffset);
          const to = sourceFrame(resolved.speechStart + chunk.endOffset);
          trace('Caption:' + (index + 1), to > from ? ['APPROVED', 'MAPPED', 'SUPPORTED', 'SCHEDULED'] : ['APPROVED', 'MAPPED'],
            to > from ? undefined : 'Caption chunk does not occupy an output frame.', { from, to });
        });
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
    } else if (caption && (caption.render === false || scene.role === 'continuation')) trace('Caption', ['SUPPRESSED']);
    else trace('Caption', ['NOT_REQUIRED']);

    const headline = contract.headline;
    if (headline?.render) {
      const headlineStart = headline.startTimeSec;
      const headlineEnd = headline.endTimeSec;
      if (!headline.text?.trim() || !validAnchor(headline.spatialAnchor) ||
          headlineStart === undefined || headlineEnd === undefined ||
          !Number.isFinite(headlineStart) || !Number.isFinite(headlineEnd) ||
          headlineStart < start || headlineEnd > end || sourceFrame(headlineEnd) <= sourceFrame(headlineStart)) {
        trace('Headline', ['APPROVED', 'SUPPORTED'], 'Approved headline text, anchor or frame is unavailable.');
      } else {
        props.headlines.push({ start: headlineStart, end: headlineEnd, text: headline.text, anchor: headline.spatialAnchor,
          placement: headline.spatialPlacement ?? 'upper', style: headline.style, layout: headline.layout,
          maxAnimationScale: headline.maxAnimationScale });
        trace('Headline', ['APPROVED', 'MAPPED', 'SUPPORTED', 'SCHEDULED'], undefined, { from: sourceFrame(headlineStart), to: sourceFrame(headlineEnd) });
      }
    } else if (headline) trace('Headline', ['SUPPRESSED'], headline.suppressionReason);
  }
  const visual = mapVisuals(scenes, assets);
  const diagnostics = [...coreDiagnostics, ...visual.diagnostics].map((layer) => {
    const frames = layer.sourceFrames;
    if (!frames) return layer;
    const timeline = activeProject ? spans : [{ from: 0, to: video.durationInFrames, sourceFrom: 0 }];
    return { ...layer, outputFrames: timeline.flatMap((span) => {
      const first = Math.max(frames.from, span.sourceFrom);
      const last = Math.min(frames.to, span.sourceFrom + span.to - span.from);
      return first < last ? [{ from: span.from + first - span.sourceFrom, to: span.from + last - span.sourceFrom }] : [];
    }) };
  });
  Object.assign(props, visual, { diagnostics });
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
      contract.headline = { render: true, startTimeSec: start, endTimeSec: start + 2.8, text: 'ATUR ALUR KERJA', mode: 'SHORT_HEADLINE',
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
