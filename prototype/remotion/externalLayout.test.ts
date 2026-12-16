import { prepareRenderProject } from '../../src/components/export/prepareRenderProject';
import { assetCutawayPlayback, programmaticPlayback, programmaticAtFrame } from '../../src/utils/externalLayerPlayback';
import { generateAssSubtitles, resolveMp4VisualContracts } from '../../src/server/mp4Renderer';
import { buildMp4SplitPresenterSegment, buildMp4VideoSegmentSource } from '../../src/server/mp4Renderer';
import { externalEvidenceLabels, externalLayerCapability, externalLayerWindow, externalOverlayEnable, externalPixels, externalSplitAtFrame } from '../../src/utils/externalLayerPlayback';
import assert from 'node:assert/strict';
import type { AlcoEditingProject, ExternalVisualLayerDecision, ProgrammaticVisualLayout, SceneEditPlan } from '../../src/types';
import { adaptExternalSpatialLayers, attachFinalSceneRenderContract, hasValidFinalSceneRenderContract, resolveProgrammaticRendererContracts, buildFinalSceneRenderContract, resolveProjectVisualContracts, validateApprovedSpatialBounds } from '../../src/engine/renderContract';
import { runRenderCertification } from '../../src/engine/renderCertification';
import { resolveExternalVisualLayers } from '../../src/engine/sceneCompositionEngine';
import { adaptSnapshot } from './contract';
import type { AssetMap } from './visualTypes';

const scene = (visualDecision: SceneEditPlan['visualDecision'], broll: Partial<SceneEditPlan['broll'] & object> = {}) => ({
  id: 1, start: 0, end: 2, role: 'explanation', motion: 'normal', motion_scale: 1,
  caption: 'Caption fixture.', caption_mode: 'verbatim', typographyMode: 'NONE', visualDecision,
  broll: { sourceUrl: 'fixture.mp4', mediaType: 'video', startOffset: 0.5, duration: 1, ...broll },
} as SceneEditPlan);
const resolve = (value: SceneEditPlan) => resolveExternalVisualLayers(value, undefined, 2, false)[0];
assert.equal(resolve(scene('SPLIT_SCREEN', { overlay_style: 'pip', overlay_style_source: 'explicit' })).placement, 'pip');
assert.equal(resolve(scene('BROLL', { overlay_style: 'split', overlay_style_source: 'explicit' })).placement, 'split');
assert.equal(resolve(scene('SPLIT_SCREEN', { overlay_style: 'pip', overlay_style_source: 'director_default' })).placement, 'split');
assert.equal(resolve(scene('BROLL')).placement, 'pip');
assert.equal(resolve(scene('SPLIT_SCREEN', { overlay_style: 'pip' })).placement, 'pip');
assert.equal(resolve(scene('BROLL', { overlay_style: 'split' })).placement, 'split');
assert.equal(resolve(scene('BROLL', { overlay_style: 'split' })).splitLayout, undefined);
assert.deepEqual(resolve(scene('BROLL', { overlay_style: 'full', overlay_style_source: 'explicit' })).spatialAnchor,
  { x: 0, y: 0, width: 100, height: 100 });
const broken = scene('SPLIT_SCREEN', { overlay_style: 'pip', overlay_style_source: 'director_default' });
broken.spatial_analysis = { reservedCaptionRegion: { x: 0, y: 0, width: 100, height: 30 } } as SceneEditPlan['spatial_analysis'];
assert.equal(resolve(broken).render, false);
assert.equal(resolve(broken).suppressionReason, 'EXTERNAL_SPLIT_NO_SAFE_BOUNDS');

const protectedSplit = scene('SPLIT_SCREEN', { overlay_style_source: 'director_default' });
protectedSplit.spatial_analysis = {
  reservedCaptionRegion: { x: 0, y: 30, width: 100, height: 20 },
  headProtectedRegion: { x: 25, y: 10, width: 50, height: 40 },
} as SceneEditPlan['spatial_analysis'];
assert.equal(resolve(protectedSplit).suppressionReason, 'EXTERNAL_SPLIT_PRESENTER_CLEARANCE');

// Incoming evidence stays on the absolute source clock across the scene cut.
const next = { ...scene('BROLL', { overlay_style: 'pip', overlay_style_source: 'explicit' }), id: 2, start: 2, end: 4 };
const evidence: ExternalVisualLayerDecision = {
  source: 'evidence', placement: 'evidence', render: true, priority: 1, assetRefs: ['evidence.mp4'],
  spatialAnchor: { x: 65, y: 11, width: 20, height: 9 }, startTimeSec: 1, endTimeSec: 3,
};
const spatial = (layer: ExternalVisualLayerDecision, target = next) =>
  buildFinalSceneRenderContract(target, 1, 'approved_scene_plan', undefined, undefined, false, [layer]).spatialValidation!;
assert.equal(spatial(evidence).layerOverlapFree, false);
assert.equal(spatial({ ...evidence, spatialAnchor: { x: 7, y: 9, width: 25, height: 12 } }).layerOverlapFree, true);
assert.equal(spatial({ ...evidence, endTimeSec: 2.49 }).layerOverlapFree, true); // Both edges quantize to frame 60.
assert.equal(spatial({ ...evidence, endTimeSec: 2.51 }).layerOverlapFree, false);
assert.equal(spatial({ ...evidence, spatialAnchor: { x: 12, y: 78, width: 60, height: 10 } }).captionClearancePassed, false);
const split = { ...next, visualDecision: 'SPLIT_SCREEN' as const, broll: { ...next.broll!, overlay_style_source: 'director_default' as const } };
assert.equal(spatial(evidence, split).layerOverlapFree, false);
assert.equal(spatial({ ...evidence, spatialAnchor: { x: 7, y: 9, width: 25, height: 12 } }, split).layerOverlapFree, true);
const full = attachFinalSceneRenderContract(scene('BROLL', { overlay_style: 'full', overlay_style_source: 'explicit' }), 0);
assert.equal(full.finalRenderContract?.spatialValidation?.captionClearancePassed, true);

const origin = { ...scene('BROLL'), broll: undefined,
  visual_evidence: { type: 'SCREEN_PROOF', title: 'Fixture proof', userAssetUrl: 'evidence.mp4' },
  editing_rhythm_plan: { requiresVisualHold: true, minimumReadableDurationMs: 3000 },
} as SceneEditPlan;
const project = resolveProjectVisualContracts([origin, next]);
const carried = project[0].finalRenderContract?.evidence?.externalLayers?.find((layer) => layer.source === 'evidence');
assert.ok(carried?.render && carried.endTimeSec > next.start);
assert.equal(project[1].finalRenderContract?.spatialValidation?.layerOverlapFree, false);
const certification = runRenderCertification({ scenes: project, total_duration: 4 } as Parameters<typeof runRenderCertification>[0]);
assert.ok(certification.issues.some((issue) =>
  issue.sceneId === next.id && issue.code === 'SPATIAL_COMPOSITION_COLLISION' && issue.severity === 'BLOCKING'));
assert.equal(resolveProjectVisualContracts(project)[1], project[1]);
const shortened = resolveProjectVisualContracts([{ ...project[0], editing_rhythm_plan: {
  ...project[0].editing_rhythm_plan!, requiresVisualHold: false,
} }, project[1]]);
assert.equal(shortened[1].finalRenderContract?.spatialValidation?.layerOverlapFree, true);

// Exercise approved geometry directly; composition arbitration remains unchanged.
const left = { x: 0, y: 15, width: 50, height: 60 };
const right = { x: 55, y: 18, width: 35, height: 52 };
const leftOverlay = { x: 8, y: 24, width: 20, height: 12 };
const rightOverlay = { ...leftOverlay, x: 62 };
const splitLayout: ProgrammaticVisualLayout = {
  mode: 'split', presenterBounds: left, visualBounds: right,
  metrics: { fontSize: 24, lineHeight: 30, padding: 8, minDurationSec: 0.8 },
};
const validateLayout = (external: ExternalVisualLayerDecision[], layout?: ProgrammaticVisualLayout,
  headline?: typeof leftOverlay, caption = { x: 8, y: 79, width: 84, height: 10 },
  internal?: typeof leftOverlay) =>
  validateApprovedSpatialBounds(scene('BROLL'), 0, 2, true, Boolean(headline), headline, 1, false,
    Boolean(layout), layout?.visualBounds, 1, 0.5, 1, false,
    Boolean(internal), internal, 1, 0.5, 1, false, caption, layout, external);
const modernSplit: ExternalVisualLayerDecision = {
  ...evidence, source: 'broll', placement: 'split', spatialAnchor: right,
  splitLayout: { presenterBounds: left, mediaBounds: right }, startTimeSec: 0.5, endTimeSec: 1.5,
};
assert.equal(validateLayout([modernSplit], undefined, leftOverlay).subjectSafeZonePassed, false);
assert.equal(validateLayout([modernSplit], undefined, undefined, undefined, leftOverlay).subjectSafeZonePassed, false);
assert.equal(validateLayout([modernSplit], undefined, undefined, { ...leftOverlay }).captionClearancePassed, false);
assert.equal(validateLayout([modernSplit], undefined, { ...rightOverlay, y: 5 }).passed, true);
assert.equal(validateLayout([], splitLayout, leftOverlay).subjectSafeZonePassed, false);
assert.equal(validateLayout([], splitLayout).passed, true);
const pip = { ...modernSplit, placement: 'pip' as const, splitLayout: undefined, spatialAnchor: leftOverlay };
assert.equal(validateLayout([pip], splitLayout).subjectSafeZonePassed, false);
assert.equal(validateLayout([{ ...pip, endTimeSec: 0.5, startTimeSec: 0 }], splitLayout).passed, true);
const cutaway = { ...splitLayout, mode: 'cutaway' as const, presenterBounds: null };
assert.equal(validateLayout([], cutaway).passed, true);
assert.equal(validateLayout([{ ...pip, spatialAnchor: rightOverlay }], cutaway).layerOverlapFree, false);
assert.equal(validateLayout([pip], cutaway).passed, true);
assert.equal(validateLayout([modernSplit], cutaway).layerOverlapFree, false);
assert.equal(validateLayout([modernSplit], splitLayout).layerOverlapFree, false);
const legacySplit = { ...modernSplit, splitLayout: undefined, layoutSource: 'legacy' as const };
assert.equal(validateLayout([legacySplit], undefined, leftOverlay).passed, true);
assert.equal(validateLayout([legacySplit], cutaway).layerOverlapFree, false);

const fitScene = scene('BROLL');
const fit = (layer: ExternalVisualLayerDecision, headline?: typeof leftOverlay) =>
  adaptExternalSpatialLayers([layer], fitScene, [], (layers) => validateLayout(layers, undefined, headline))[0];
const movable = { ...pip, layoutSource: 'director_default' as const };
assert.deepEqual(fit(movable), movable);
const movedPip = fit(movable, leftOverlay);
assert.equal(movedPip.spatialAdaptation?.strategy, 'ALTERNATE_POSITION');
assert.equal(movedPip.placement, 'pip');
assert.equal(movedPip.spatialAnchor.width, movable.spatialAnchor.width);
assert.equal(validateLayout([movedPip], undefined, leftOverlay).passed, true);
assert.deepEqual(fit(movedPip, leftOverlay), movedPip);
assert.deepEqual(fit(movable, leftOverlay), movedPip);
const movedEvidence = fit({ ...movable, source: 'evidence', placement: 'evidence' }, leftOverlay);
assert.equal(movedEvidence.spatialAdaptation?.strategy, 'ALTERNATE_POSITION');
assert.equal(movedEvidence.endTimeSec, movable.endTimeSec);
const pinned = fit({ ...movable, layoutSource: 'explicit' }, leftOverlay);
assert.equal(pinned.spatialAdaptation?.strategy, 'UNRESOLVED');
assert.deepEqual(pinned.spatialAnchor, movable.spatialAnchor);
assert.equal(pinned.render, true);
assert.equal(validateLayout([pinned], undefined, leftOverlay).passed, false);

const timed = adaptExternalSpatialLayers([movable], { ...fitScene, end: 3 }, [
  { label: 'Timed foreground', bounds: leftOverlay, startSec: 0, endSec: 1.5 },
], (layers) => {
  // A fixture conflict spanning the whole screen leaves timing as the only option.
  const result = validateLayout([]);
  return layers.some((layer) => layer.startTimeSec < 1.5)
    ? { ...result, passed: false, layerOverlapFree: false, reasons: ['Timed foreground'] } : result;
})[0];
assert.equal(timed.spatialAdaptation?.strategy, 'TEMPORAL_SEPARATION');
assert.equal(timed.startTimeSec, 1.5);
assert.equal(timed.endTimeSec, 2.5);
const compact = adaptExternalSpatialLayers([{ ...movable, spatialAnchor: { ...leftOverlay, width: 34 } }], fitScene, [], (layers) => {
  const result = validateLayout([]);
  return layers.some((layer) => layer.spatialAnchor.width > 32)
    ? { ...result, passed: false, layerOverlapFree: false, reasons: ['Width fixture'] } : result;
})[0];
assert.equal(compact.spatialAdaptation?.strategy, 'COMPACT');
assert.ok(compact.spatialAnchor.width >= 26 && compact.spatialAnchor.height >= 7.5);

export function layoutFixture(mode: 'pip' | 'split' | 'full' | 'cutaway', sourceUrl: string, assetUrl: string) {
  const raw = scene(mode === 'split' ? 'SPLIT_SCREEN' : 'BROLL', {
    overlay_style: mode === 'full' ? 'full' : 'pip',
    overlay_style_source: mode === 'pip' || mode === 'full' ? 'explicit' : 'director_default',
  });
  if (mode === 'cutaway') raw.broll = null;
  const [attached] = resolveProjectVisualContracts([raw]);
  const contract = attached.finalRenderContract!;
  const assets: AssetMap = { 'fixture.mp4': { url: assetUrl, identity: 'fixture', kind: 'video', width: 200, height: 200, duration: 2 } };
  const props = adaptSnapshot([attached], sourceUrl, 'Layout fixture', true, assets);
  if (mode === 'cutaway') {
    props.treatments.push({
      start: 0.5, end: 1.5, anchor: { x: 25, y: 20, width: 50, height: 40 }, placement: 'center',
      params: { type: 'KEYWORD_POP', duration: 1, mainWord: 'CUTAWAY' },
      layout: { mode: 'cutaway', presenterBounds: null, visualBounds: { x: 25, y: 20, width: 50, height: 40 },
        metrics: { fontSize: 24, lineHeight: 30, padding: 8, minDurationSec: 0.8 } },
    });
  }
  return { attached, contract, props, assets };
}
const { attached, contract, props, assets } = layoutFixture('split', 'source.mp4', 'asset.mp4');
const paired = contract.evidence!.externalLayers![0];
assert.equal(paired.layoutSource, 'composition');
assert.ok(paired.splitLayout);
assert.equal(paired.splitLayout.presenterBounds.x, 0);
assert.equal(paired.splitLayout.presenterBounds.width, 50);
assert.equal(paired.splitLayout.mediaBounds.x, 50);
assert.equal(paired.splitLayout.mediaBounds.width, 50);
assert.ok(paired.splitLayout.mediaBounds.y + paired.splitLayout.mediaBounds.height <= contract.captions!.reservedRegion!.y);
assert.deepEqual(props.external?.[0]?.splitLayout, paired.splitLayout);
assert.deepEqual(props.diagnostics?.find((entry) => entry.layer === 'B-roll')?.outputFrames, [{ from: 12, to: 36 }]);

const legacy = attachFinalSceneRenderContract(scene('SPLIT_SCREEN', { overlay_style: 'pip' }), 0);
const [loaded] = resolveProjectVisualContracts([legacy]);
assert.equal(loaded.finalRenderContract?.evidence?.externalLayers?.[0]?.placement, 'pip');
assert.equal(resolveProjectVisualContracts([loaded])[0], loaded);
assert.equal(adaptSnapshot([loaded], 'source.mp4', 'legacy', true, assets).external?.[0]?.placement, 'pip');
paired.splitLayout.presenterBounds.x = 20;
const rejected = adaptSnapshot([attached], 'source.mp4', 'rejected', true, assets);
assert.equal(rejected.external?.length, 0);
const reason = rejected.diagnostics?.find((entry) => entry.layer === 'B-roll');
assert.equal(reason?.reason, 'EXTERNAL_SPLIT_INVALID_BOUNDS');
assert.ok(!reason?.states.includes('SCHEDULED'));
console.log('External layout precedence, legacy loading, paired bounds and frame scheduling passed.');

const carriedWindow = { ...evidence, startTimeSec: 1.99, endTimeSec: 2.51 };
assert.deepEqual(externalLayerWindow(carriedWindow), { from: 48, to: 61 });
assert.equal(externalOverlayEnable(48, 61), 'gte(n,48)*lt(n,61)');
assert.equal(externalLayerCapability(carriedWindow), undefined);
assert.equal(externalLayerCapability({ ...carriedWindow, placement: 'split' }), 'EXTERNAL_SPLIT_UNSUPPORTED');
assert.equal(externalLayerCapability({ ...carriedWindow, endTimeSec: 2 }), 'EXTERNAL_FRAME_WINDOW_INVALID');
assert.equal(externalLayerCapability({ ...carriedWindow, assetRefs: [] }), 'EXTERNAL_ASSET_MISSING');
assert.deepEqual(externalPixels({ x: 12.5, y: 25, width: 25, height: 12.5 }, 720, 1280),
  { x: 90, y: 320, width: 180, height: 160 });
console.log('Legacy preview and production external frame/bounds mapping passed.');

const [stamped] = resolveProjectVisualContracts([scene('BROLL')]);
const stale = { ...stamped, broll: { ...stamped.broll!, duration: 0.75 } };
assert.ok(stale.finalRenderContract?.evidence?.externalLayers?.length);
const [refreshed] = resolveProjectVisualContracts([stale]);
assert.notEqual(refreshed, stale);
assert.equal(refreshed.finalRenderContract?.evidence?.externalLayers?.[0].endTimeSec, 1.25);
assert.deepEqual(externalEvidenceLabels({
  type: 'CTA_CARD', title: 'Buka katalog', badgeTag: 'Penawaran', metricValue: '3 paket',
  comparisonLabels: { before: 'Sebelum', after: 'Sesudah' }, subtitle: 'Syarat berlaku', calloutPoint: 'Varian A',
}).map(({ kind, text }) => [kind, text]), [
  ['badge', 'Penawaran'], ['cta', 'Buka katalog'], ['metric', '3 paket'],
  ['before', 'Sebelum'], ['after', 'Sesudah'], ['subtitle', 'Syarat berlaku'], ['callout', 'Varian A'],
]);
assert.deepEqual(externalEvidenceLabels({ type: 'SCREEN_PROOF', title: '' }), []);

const modernLayer = layoutFixture('split', 'source.mp4', 'asset.mp4').contract.evidence!.externalLayers![0];
assert.equal(externalLayerCapability(modernLayer), undefined);
const modernWindow = externalLayerWindow(modernLayer);
const splitPair = modernLayer.splitLayout!;
assert.equal(externalSplitAtFrame(modernLayer, modernWindow.from - 1, true), undefined);
assert.deepEqual(externalSplitAtFrame(modernLayer, modernWindow.from, true), splitPair);
assert.deepEqual(externalSplitAtFrame(modernLayer, modernWindow.to - 1, true), splitPair);
assert.equal(externalSplitAtFrame(modernLayer, modernWindow.to, true), undefined);
assert.equal(externalSplitAtFrame(modernLayer, modernWindow.from, false), undefined);
assert.equal(externalSplitAtFrame({ ...modernLayer, render: false }, modernWindow.from, true), undefined);
assert.equal(externalLayerCapability({ ...modernLayer, assetRefs: [] }), 'EXTERNAL_ASSET_MISSING');
assert.equal(externalLayerCapability({ ...modernLayer, splitLayout: undefined }), 'EXTERNAL_SPLIT_INVALID_BOUNDS');
assert.equal(externalLayerCapability({ ...modernLayer, splitLayout: undefined, layoutSource: 'legacy' }), 'EXTERNAL_SPLIT_UNSUPPORTED');
assert.equal(externalLayerCapability({ ...modernLayer, splitLayout: {
  ...splitPair, presenterBounds: { ...splitPair.presenterBounds, width: 55 },
} }), 'EXTERNAL_SPLIT_INVALID_BOUNDS');
const presenterPixels = externalPixels(splitPair.presenterBounds, 720, 1280);
const mediaPixels = externalPixels(splitPair.mediaBounds, 720, 1280);
assert.equal(presenterPixels.x + presenterPixels.width, mediaPixels.x);
assert.equal(presenterPixels.y, mediaPixels.y);
assert.equal(presenterPixels.height, mediaPixels.height);
console.log('P2.1 modern split geometry, capability and restoration passed.');

const gapSegments = [{ start: 0, end: 2, correction: ',eq=brightness=0.100:contrast=1.000:saturation=1.000' },
  { start: 4, end: 6, correction: ',eq=brightness=-0.100:contrast=1.100:saturation=0.800' }];
assert.deepEqual(gapSegments.map(({ start, end, correction }, index) =>
  buildMp4SplitPresenterSegment(buildMp4VideoSegmentSource(start, end), 24, correction, index)), [
  '[0:v]trim=start=0.00:end=2.00,setpts=PTS-STARTPTS,fps=24,eq=brightness=0.100:contrast=1.000:saturation=1.000[split_seg_0]',
  '[0:v]trim=start=4.00:end=6.00,setpts=PTS-STARTPTS,fps=24,eq=brightness=-0.100:contrast=1.100:saturation=0.800[split_seg_1]',
]);
console.log('FFmpeg split presenter scene-gap and correction fixtures passed.');

const approvedLayoutScene = (mode: 'split' | 'cutaway', start: number) => {
  const raw = { ...scene('BROLL'), broll: null, start, end: start + 2 };
  const [resolved] = resolveProjectVisualContracts([raw]);
  const contract = resolved.finalRenderContract!;
  contract.spatialValidation = { ...contract.spatialValidation!, passed: true };
  contract.visualTreatment = {
    render: true, spatialPlacement: 'center', startAfterSec: 0.5, reason: 'Fixture',
    layout: { ...splitLayout, mode, presenterBounds: mode === 'split' ? left : null,
      captionBounds: { x: 8, y: 79, width: 84, height: 10 } },
    plan: { template: 'KEYWORD_POP', family: 'KINETIC_TYPOGRAPHY', placement: 'CENTER',
      duration: 1, rationale: 'Fixture', evidenceResolved: false, requiresHold: false, params: { type: 'KEYWORD_POP', duration: 1, mainWord: 'PARITY' } },
  } as typeof contract.visualTreatment;
  return resolved;
};
const programmaticScenes = [approvedLayoutScene('split', 0), approvedLayoutScene('cutaway', 4)];
const approvedPlayback = programmaticScenes.map((scene) => programmaticPlayback(scene, true));
assert.deepEqual(approvedPlayback.map(({ window }) => [window?.from, window?.to]), [[12, 36], [108, 132]]);
for (const { window } of approvedPlayback) {
  assert.ok(window?.layout.captionBounds);
  assert.equal(programmaticAtFrame(window, window.from - 1, false), undefined);
  assert.equal(programmaticAtFrame(window, window.from, false), window);
  assert.equal(programmaticAtFrame(window, window.to - 1, false), window);
  assert.equal(programmaticAtFrame(window, window.to, false), undefined);
  assert.equal(programmaticAtFrame(window, window.from, true), undefined);
}
const approvedAss = generateAssSubtitles(programmaticScenes, 720, 1280, approvedPlayback);
assert.match(approvedAss.ass, /Dialogue: 2,0:00:00.50,0:00:01.50/);
assert.match(approvedAss.ass, /Dialogue: 2,0:00:04.50,0:00:05.50/);
assert.match(approvedAss.ass, /Dialogue: 0,/);
assert.equal(programmaticPlayback(programmaticScenes[0], false).issue, 'PROGRAMMATIC_CONTRACT_INVALID');
assert.equal(programmaticPlayback({ ...programmaticScenes[0], finalRenderContract: undefined }, false).window, undefined);
const programmaticTreatment = programmaticScenes[0].finalRenderContract!.visualTreatment!;
programmaticTreatment.layout!.presenterBounds = { ...left, width: 101 };
assert.equal(programmaticPlayback(programmaticScenes[0], true).issue, 'PROGRAMMATIC_BOUNDS_INVALID');
programmaticTreatment.render = false;
assert.equal(programmaticPlayback(programmaticScenes[0], true).window, undefined);
console.log('P2.2 programmatic split/cutaway mapping and ASS fixtures passed.');

const captionScene = approvedLayoutScene('split', 0);
const captionContract = captionScene.finalRenderContract!;
captionContract.captions!.reservedRegion = { x: 10, y: 80, width: 80, height: 10 };
captionContract.visualTreatment!.startAfterSec = 0.25;
captionContract.visualTreatment!.plan!.duration = 0.5;
captionContract.visualTreatment!.layout!.captionBounds = { x: 10, y: 65, width: 80, height: 10 };
const shiftedCaption = generateAssSubtitles([captionScene], 720, 1280, [programmaticPlayback(captionScene, true)]);
const captionLines = shiftedCaption.ass.split('\n').filter((line) => line.startsWith('Dialogue: 0,'));
assert.ok(captionLines.some((line) => line.includes(',0:00:00.25,') && line.includes('pos(360,1088)')));
assert.ok(captionLines.some((line) => line.includes('0:00:00.25,0:00:00.75') && line.includes('pos(360,896)')));
assert.ok(captionLines.some((line) => line.startsWith('Dialogue: 0,0:00:00.75,') && line.includes('pos(360,1088)')));
const [legacyApproved] = resolveProjectVisualContracts([scene('SPLIT_SCREEN', { overlay_style_source: 'director_default' })]);
assert.equal(resolveMp4VisualContracts([legacyApproved], [])[0], legacyApproved);
const invalidLegacy = { ...legacyApproved, finalRenderContract: undefined };
const [rebuiltLegacy] = resolveMp4VisualContracts([invalidLegacy], []);
const [expectedModern] = resolveProjectVisualContracts([invalidLegacy], [], true);
assert.deepEqual(rebuiltLegacy.finalRenderContract, expectedModern.finalRenderContract);

for (const mode of ['split', 'cutaway'] as const) {
  for (const suppressed of [false, true]) {
    const saved = approvedLayoutScene(mode, 0);
    const approved = saved.finalRenderContract!.visualTreatment!;
    approved.render = !suppressed;
    approved.startAfterSec = 0.25;
    assert.ok(hasValidFinalSceneRenderContract(saved));
    const [previewScene] = resolveProgrammaticRendererContracts([saved]);
    const [ffmpegScene] = resolveMp4VisualContracts([saved], []);
    assert.deepEqual(previewScene.finalRenderContract?.visualTreatment, approved);
    assert.deepEqual(ffmpegScene.finalRenderContract?.visualTreatment, approved);
    const expected = programmaticPlayback(saved, true);
    const project = { scenes: [saved], total_duration: saved.end } as AlcoEditingProject;
    const preflight = prepareRenderProject(project, saved.end);
    assert.equal(preflight.finalRenderContracts?.[0], preflight.scenes[0].finalRenderContract);
    assert.deepEqual(preflight.scenes[0].finalRenderContract?.visualTreatment, approved);
    const [exportScene] = resolveMp4VisualContracts(preflight.scenes, []);
    assert.deepEqual(exportScene.finalRenderContract?.visualTreatment, approved);
    assert.deepEqual(programmaticPlayback(exportScene, true), expected);
    assert.deepEqual(programmaticPlayback(previewScene, true), expected);
    assert.deepEqual(programmaticPlayback(ffmpegScene, true), expected);
    assert.equal(expected.window?.from, suppressed ? undefined : 6);
    assert.equal(expected.window?.to, suppressed ? undefined : 30);
  }
}

for (const assetUrl of ['fixture.png', 'fixture.mp4', '']) {
  const saved = approvedLayoutScene('cutaway', 0);
  const contract = saved.finalRenderContract!;
  const treatment = contract.visualTreatment!;
  treatment.startAfterSec = 0.25;
  treatment.plan = { ...treatment.plan!, template: 'BROLL_CUTAWAY',
    params: { type: 'BROLL_CUTAWAY', duration: 1, assetUrl, query: '' } };
  contract.spatialValidation = { ...contract.spatialValidation!, passed: true };
  const mapped = assetCutawayPlayback(saved, true)!;
  assert.equal(mapped.issue, undefined);
  assert.equal(mapped.hidePresenter, true);
  assert.deepEqual(externalLayerWindow(mapped.layer), { from: 6, to: 30 });
  assert.equal(externalOverlayEnable(6, 30), 'gte(n,6)*lt(n,30)');
  assert.equal(externalLayerCapability(mapped.layer), assetUrl ? undefined : 'EXTERNAL_ASSET_MISSING');
  assert.equal(assetCutawayPlayback(saved, false)?.issue, 'ASSET_CUTAWAY_CONTRACT_INVALID');
  treatment.render = false;
  assert.equal(assetCutawayPlayback(saved, true)?.layer.render, false);
}
