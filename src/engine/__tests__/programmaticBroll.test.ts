import assert from 'node:assert/strict';
import type { SceneEditPlan } from '../../types';
import { determineBrollDecision } from '../brollDirector';
import { determineBrollFormat, determineBrollRelevanceAndType } from '../decisionEngine';
import { attachFinalSceneRenderContract } from '../renderContract';
import { evaluateSceneComposition, resolveUnifiedVisualLayersDecision } from '../sceneCompositionEngine';
import { shouldRenderInternalLayer } from '../../utils/headlineSanitizer';
import { adaptSnapshot } from '../../../prototype/remotion/contract';

function fixture(adRole: SceneEditPlan['adRole'], role: SceneEditPlan['role'], caption: string): SceneEditPlan {
  const brollFormat = determineBrollFormat({ adRole: adRole!, brollType: 'context', visualDecision: 'KEEP_AROLL', hasUserAsset: false, index: 1 });
  return {
    id: 1, role, adRole, start: 0, end: 4, caption, caption_mode: 'verbatim', broll: null,
    visual_intent: 'none', visualDecision: 'KEEP_AROLL', brollFormat, motion: 'normal', motion_scale: 1,
    ...determineBrollRelevanceAndType({ adRole: adRole!, brollFormat, hasUserAsset: false }),
  } as SceneEditPlan;
}
for (const [adRole, role, caption, format] of [
  ['problem', 'problem', 'Proses terlalu lambat.', 'motion_graphic'],
  ['solution', 'solution', 'Gunakan satu alur kerja.', 'motion_graphic'],
  ['insight', 'explanation', 'Pisahkan data dan tampilan.', 'typography'],
  ['proof', 'proof', 'Waktu turun 25%.', 'data_card'],
] as const) {
  const scene = fixture(adRole, role, caption);
  assert.equal(scene.brollFormat, format);
  const result = resolveUnifiedVisualLayersDecision(scene);
  assert.equal(result.internalVisualLayer.render, true, result.internalVisualLayer.reason);
  assert.equal(result.internalVisualLayer.content, caption);
  const attached = attachFinalSceneRenderContract(scene, 0);
  const contract = attached.finalRenderContract!;
  contract.visualContextFingerprint = 'fixture';
  assert.ok(shouldRenderInternalLayer(format, false, attached));
  const props = adaptSnapshot([attached], 'source.mp4', 'test', true);
  assert.equal(props.internal?.[0]?.text, caption);
  const graphic = props.diagnostics?.find(layer => layer.layer === 'internal:' + format);
  assert.ok(graphic?.states.includes('SCHEDULED'));
  assert.deepEqual(graphic?.outputFrames, [{ from: 0, to: 96 }]);
  assert.equal(props.external?.length, 0);
}
const problem = fixture('problem', 'problem', 'Proses terlalu lambat.');
problem.composition_profile = evaluateSceneComposition(problem, { index: 1, totalScenes: 4 });
assert.ok(problem.composition_profile.suppressedElements.includes('DECORATIVE_MOTION_GRAPHICS'));
assert.equal(resolveUnifiedVisualLayersDecision(problem).internalVisualLayer.render, true);
const decorative = { ...problem, headline: 'Proses lain', brollSource: undefined };
assert.equal(resolveUnifiedVisualLayersDecision(decorative).internalVisualLayer.render, false);
assert.equal(shouldRenderInternalLayer('motion_graphic', false, decorative), false);
const hook = { ...problem, composition_profile: { ...problem.composition_profile, hookFocalLockActive: true, hookFocalLockDurationSec: 1.2 } };
assert.ok((resolveUnifiedVisualLayersDecision(hook).internalVisualLayer.startAfterSec ?? 0) >= 1.2);
const invalidSpatial = { ...problem, composition_profile: {
  ...problem.composition_profile,
  spatialAnalysis: {
    recommendedPlacement: 'upper',
    availableNegativeSpaces: [{ region: 'upper', bounds: { x: 0, y: 0, width: 10, height: 8 } }],
  },
} };
assert.equal(resolveUnifiedVisualLayersDecision(invalidSpatial).internalVisualLayer.render, false);
const cta = fixture('cta', 'cta', 'Buka menu bantuan.');
cta.composition_profile = evaluateSceneComposition(cta, { index: 3, totalScenes: 4 });
assert.equal(resolveUnifiedVisualLayersDecision(cta).internalVisualLayer.suppressionReason, 'CTA_PROTECTION_ACTIVE');
const duplicate = resolveUnifiedVisualLayersDecision(problem, {
  headlineDecision: { text: problem.caption, render: true, reason: 'Fixture' },
});
assert.equal(duplicate.internalVisualLayer.suppressionReason, 'DUPLICATE_UPPER_TEXT_WITH_HEADLINE');
assert.equal(resolveUnifiedVisualLayersDecision({ ...problem, end: 0.5 }).internalVisualLayer.suppressionReason, 'READABLE_WINDOW_TOO_SHORT');
assert.equal(resolveUnifiedVisualLayersDecision({ ...problem, caption: 'Saya sangat marah.' }).internalVisualLayer.suppressionReason, 'STRONG_EMOTIONAL_AROLL');
assert.equal(resolveUnifiedVisualLayersDecision(fixture('proof', 'proof', 'Hasil membaik.')).internalVisualLayer.render, false);
assert.equal(determineBrollDecision('problem', problem.caption, problem.scores, 1, 2, 'meta_ads', []).broll, null);
for (const asset of [{ type: 'product', mediaType: 'video' }, { type: 'screenshot', mediaType: 'image' }] as const) {
  const format = determineBrollFormat({ adRole: 'proof', brollType: 'proof', visualDecision: 'SCREENSHOT', hasUserAsset: true, userAsset: asset });
  assert.equal(determineBrollRelevanceAndType({ adRole: 'proof', brollFormat: format, hasUserAsset: true, userAsset: asset }).brollSource, 'user_asset');
}
console.log('Programmatic B-roll contract, scheduling, safety and asset classification passed.');
