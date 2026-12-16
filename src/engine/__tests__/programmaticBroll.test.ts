import assert from 'node:assert/strict';
import { extractListItems } from '../../visualTreatments/contentExtractor';
import { routeVisualTreatmentCandidates } from '../../visualTreatments/router';
import type { RouteTreatmentContext } from '../../visualTreatments/types';
import type { SceneEditPlan } from '../../types';
import { directVisualEvidence } from '../visualEvidenceDirector';
import { determineBrollDecision } from '../brollDirector';
import { calculateBrollNeed, determineBrollFormat, determineBrollRelevanceAndType } from '../decisionEngine';
import { attachFinalSceneRenderContract } from '../renderContract';
import { evaluateSceneComposition, getVisualTreatmentCompositionDecision, resolveUnifiedVisualLayersDecision } from '../sceneCompositionEngine';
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
  const provenance = result.visualLayers.find(layer => layer.source === 'internal_broll_format')?.diagnostics?.content;
  assert.equal(provenance?.source, format === 'data_card' ? 'STRUCTURED_TRANSCRIPT_DATA' : 'VERBATIM_CAPTION');
  assert.equal(provenance?.status, 'RESOLVED');
  assert.equal(provenance?.sourceRef, 'caption');
  const attached = attachFinalSceneRenderContract(scene, 0);
  const contract = attached.finalRenderContract!;
  contract.visualContextFingerprint = 'fixture';
  assert.ok(shouldRenderInternalLayer(format, false, attached));
  const props = adaptSnapshot([attached], 'source.mp4', 'test', true);
  assert.equal(props.internal?.[0]?.text, caption);
  const graphic = props.diagnostics?.find(layer => layer.layer === 'internal:' + format);
  assert.ok(graphic?.states.includes('SCHEDULED'));
  assert.equal(graphic.pipeline?.mapping, 'MAPPED_TO_RENDERER');
  assert.equal(graphic.pipeline?.execution, 'NOT_VERIFIED');
  assert.equal(graphic.pipeline?.pixels, 'NOT_VERIFIED');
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

const trace = (scene: SceneEditPlan) => resolveUnifiedVisualLayersDecision(scene).visualLayers
  .find(layer => layer.source === 'internal_broll_format')?.diagnostics;
const tooLong = { ...problem, caption: 'Tiap coba kok ujung-ujungnya malah buang waktu dan uang doang ya sampai prosesnya berulang terus.',
  aiCreativeIntent: { restraintRecommended: true } };
const empty = trace(tooLong);
assert.equal(empty?.content.failure, 'VERBATIM_PHRASE_TOO_LONG');
assert.equal(empty?.suppression?.code, 'NO_INTERNAL_LAYER_CONTENT');
assert.equal(empty?.guardrails.find(check => check.code === 'CREATIVE_RESTRAINT')?.outcome, 'WOULD_APPLY');
assert.equal(empty?.guardrails.find(check => check.code === 'UNIFIED_WITH_APPROVED_VISUAL_TREATMENT')?.outcome, 'NOT_EVALUATED');
assert.equal(trace(fixture('proof', 'proof', 'Hasil membaik.'))?.content.failure, 'DATA_CARD_NO_NUMERIC_SOURCE');
assert.equal(trace({ ...problem, caption: 'Saya sangat marah.' })?.suppression?.code, 'STRONG_EMOTIONAL_AROLL');
assert.equal(trace({ ...problem, aiCreativeIntent: { restraintRecommended: true } })?.suppression?.code, 'CREATIVE_RESTRAINT');
assert.equal(duplicate.visualLayers.find(layer => layer.source === 'internal_broll_format')?.diagnostics?.suppression?.code,
  'DUPLICATE_UPPER_TEXT_WITH_HEADLINE');
assert.equal(trace(invalidSpatial)?.suppression?.stage, 'SPATIAL');
assert.equal(trace({ ...problem, headline: 'Editorial headline' })?.content.source, 'EDITORIAL_HEADLINE');
const sceneTwoCaption = 'Tiap coba kok ujung-ujungnya malah buang waktu dan uang doang ya, frustrasi banget.';
const sceneTwo = { ...tooLong, caption: sceneTwoCaption };
const extracted = resolveUnifiedVisualLayersDecision(sceneTwo);
assert.equal(extracted.internalVisualLayer.content, 'Tiap coba kok ujung-ujungnya malah buang waktu dan uang doang ya');
assert.ok(sceneTwoCaption.includes(extracted.internalVisualLayer.content!));
assert.equal(trace(sceneTwo)?.content.source, 'VERBATIM_CAPTION');
assert.equal(trace(sceneTwo)?.content.sourceRef, 'caption');
assert.equal(trace(sceneTwo)?.content.status, 'RESOLVED');
assert.equal(extracted.internalVisualLayer.render, false);
assert.equal(extracted.internalVisualLayer.suppressionReason, 'CREATIVE_RESTRAINT');

const shorter = 'Periksa hasilnya';
const longer = 'Gunakan catatan untuk memeriksa alur kerja tim';
for (const separator of [',', ';', '—', '–']) {
  const caption = shorter + separator + ' ' + longer + separator + ' Ulangi proses dengan data lain.';
  const result = resolveUnifiedVisualLayersDecision({ ...problem, caption });
  assert.equal(result.internalVisualLayer.content, longer);
  assert.equal(result.internalVisualLayer.render, true, result.internalVisualLayer.reason);
}
const nonVerbatim = { ...sceneTwo, caption_mode: 'punchy' as const };
assert.equal(trace(nonVerbatim)?.content.status, 'EMPTY');
const numericLong = fixture('proof', 'proof', 'Waktu turun 25%, dan catatan penggunaan sebelumnya masih perlu ditinjau oleh tim yang bertugas.');
assert.equal(trace(numericLong)?.content.failure, 'VERBATIM_PHRASE_TOO_LONG');
assert.equal(trace(fixture('proof', 'proof', 'Waktu turun 25%.'))?.content.status, 'RESOLVED');
console.log('Verbatim clause fallback and guardrail regression passed.');

const suppressed = attachFinalSceneRenderContract(sceneTwo, 0);
suppressed.finalRenderContract!.visualContextFingerprint = 'fixture';
const suppressedProps = adaptSnapshot([suppressed], 'source.mp4', 'test', true);
const suppressedDiagnostic = suppressedProps.diagnostics?.find(layer => layer.layer === 'internal:motion_graphic');
assert.equal(suppressedProps.internal?.length, 0);
assert.equal(suppressedDiagnostic?.pipeline?.decision, 'SUPPRESSED');
assert.equal(suppressedDiagnostic?.pipeline?.scheduling, 'NOT_SCHEDULED');
assert.equal(suppressedDiagnostic?.pipeline?.mapping, 'NOT_MAPPED');
console.log('Structured internal visual diagnostics passed.');


const competing = fixture('solution', 'solution', 'Proses terlalu lambat.');
competing.composition_profile = evaluateSceneComposition(competing, { index: 1, totalScenes: 4 });
competing.composition_profile.sharedComposition = undefined;
competing.composition_profile.maxVisualLayers = 2;
competing.visual_treatment = {
  family: 'KINETIC_TYPOGRAPHY', template: 'KEYWORD_POP', duration: 2,
  params: { type: 'KEYWORD_POP', duration: 2, mainWord: 'Performa' },
  placement: 'UPPER_THIRD', rationale: 'Fixture', evidenceResolved: false, requiresHold: false,
};
const arbitration = trace(competing)?.arbitration;
assert.equal(arbitration?.outcome, 'LAYER_LIMIT');
assert.equal(arbitration?.winnerId, 'scene_1_vt_keyword_pop');
assert.equal(arbitration?.loserId, 'scene_1_internal_motion_graphic');
assert.equal(arbitration?.competitors.length, 2);
console.log('Arbitration winner, loser and actual decision branch passed.');

const emotionalSolution = { ...fixture('agitate', 'solution', 'Ide sampai promosi!'),
  brollFormat: 'motion_graphic' as const, scores: { emotional_intensity: 9 } as SceneEditPlan['scores'] };
assert.equal(resolveUnifiedVisualLayersDecision(emotionalSolution).internalVisualLayer.render, true);
const emotionalHook = { ...emotionalSolution, role: 'hook' as const, adRole: 'hook' as const };
assert.equal(resolveUnifiedVisualLayersDecision(emotionalHook).internalVisualLayer.suppressionReason, 'STRONG_EMOTIONAL_AROLL');
const action = {
  template: 'CTA_ACTION', family: 'CTA', placement: 'LOWER_THIRD', duration: 2,
  rationale: 'CTA fixture', evidenceResolved: false, requiresHold: false,
  params: { type: 'CTA_ACTION', duration: 2, headline: 'Bantuan', actionButtonText: 'Buka menu bantuan' },
} as const;
const actionResult = getVisualTreatmentCompositionDecision(cta, action);
assert.equal(actionResult.render, true, JSON.stringify(actionResult));
const competingGraphic = { ...action, template: 'KEYWORD_POP', family: 'KINETIC_TYPOGRAPHY',
  params: { type: 'KEYWORD_POP', duration: 2, mainWord: 'Bantuan' } } as const;
assert.equal(getVisualTreatmentCompositionDecision(cta, competingGraphic).suppressionReason, 'CTA_PROTECTION_ACTIVE');
assert.equal(getVisualTreatmentCompositionDecision(cta, { ...action,
  params: { ...action.params, headline: '', actionButtonText: '' } }).suppressionReason, 'INVALID_TREATMENT_DATA');

assert.notEqual(directVisualEvidence({
  transcript: emotionalSolution.caption, role: emotionalSolution.role, adRole: emotionalSolution.adRole,
  scores: emotionalSolution.scores, index: 1, totalScenes: 4,
}).visualPurpose, 'EMOTION');
assert.equal(getVisualTreatmentCompositionDecision(cta, {
  ...action, template: 'SCREENSHOT_ZOOM', family: 'SCREENSHOT_HIGHLIGHT',
  params: { type: 'SCREENSHOT_ZOOM', duration: 2, assetUrl: '', caption: '', zoomLevel: 1.2 },
}).suppressionReason, 'INVALID_TREATMENT_DATA');

const revealCaption = 'Aku nemu solusinya nih, namanya ALCO Ecosystem!';
const reveal = { ...fixture('problem', 'problem', revealCaption),
  scores: { emotional_intensity: 10 } as SceneEditPlan['scores'] };
assert.equal(resolveUnifiedVisualLayersDecision(reveal).internalVisualLayer.render, true);
assert.equal(reveal.role, 'problem');
assert.equal(reveal.adRole, 'problem');
assert.equal(directVisualEvidence({ transcript: revealCaption, role: 'problem', adRole: 'problem',
  scores: reveal.scores, index: 1, totalScenes: 4 }).visualPurpose, 'DEMO');
const need = { role: 'problem', adRole: 'problem', duration: 4, emotional_intensity: 10 } as const;
assert.ok(!calculateBrollNeed({ ...need, text: revealCaption }).reasons.some((reason) => reason.includes('protect A-roll')));
assert.ok(calculateBrollNeed({ ...need, role: 'hook', text: revealCaption }).reasons.some((reason) => reason.includes('protect A-roll')));
assert.equal(resolveUnifiedVisualLayersDecision({ ...reveal, aiCreativeIntent: { restraintRecommended: true } })
  .internalVisualLayer.suppressionReason, 'CREATIVE_RESTRAINT');
assert.equal(getVisualTreatmentCompositionDecision(cta, { ...action,
  params: { ...action.params, actionButtonText: 'Ambil sekarang' } }).suppressionReason, 'CTA_ACTION_UNGROUNDED');
assert.equal(getVisualTreatmentCompositionDecision({ ...cta, caption: 'Bantuan tersedia.',
  aiCreativeIntent: { visualPurpose: 'CTA', focalMessage: 'Buka menu bantuan' } }, action).render, true);

const mockRouting: RouteTreatmentContext = {
  role: 'explanation', duration: 4, transcript: '', visualPurpose: 'EXPLANATION', preferredVisual: 'NONE',
  motionIntent: 'HOLD', emphasisTarget: null, availableUserAssets: [], sceneIndex: 3, totalScenes: 5,
  resolution: { status: 'NO_EVIDENCE', resolvedAsset: null, confidence: 0, reason: 'Fixture without assets' },
};

const enumeration = 'Dari ide produk, strategi, sampai materi promosi, semua udah siap di sana.';
const sceneFour = { ...fixture('solution', 'solution', enumeration), id: 4, end: 4.8 };
const sceneFourPlans = routeVisualTreatmentCandidates({ ...mockRouting, role: 'solution', adRole: 'solution',
  visualPurpose: 'DEMO', duration: 4.8, transcript: enumeration });
assert.equal(sceneFourPlans[0].template, 'ANIMATED_LIST');
assert.ok(!sceneFourPlans.some(plan => ['PRODUCT_CARD', 'ARROW_FLOW', 'PROCESS_STEPS'].includes(plan.template)));
const list = extractListItems(enumeration);
assert.deepEqual(list.items, ['ide produk', 'strategi', 'materi promosi']);
assert.ok(list.confidence >= 0.7);
for (const transcript of ['Dari ide sampai promosi', 'Saya bekerja 3 tahun', 'Kami siapkan semuanya untuk Anda.']) {
  assert.equal(extractListItems(transcript).confidence, 0);
}
sceneFour.composition_profile = evaluateSceneComposition(sceneFour, { index: 3, totalScenes: 5 });
const listContract = attachFinalSceneRenderContract({ ...sceneFour, visual_treatment_candidates: sceneFourPlans }, 3)
  .finalRenderContract?.visualTreatment;
assert.equal(listContract?.plan?.template, 'ANIMATED_LIST', JSON.stringify(listContract));
assert.equal(listContract?.render, true);

for (const context of [{ role: 'cta', visualPurpose: 'CTA' },
  { aiCreativeIntent: { visualNeed: 'CTA_FOCUS' } }] as const) {
  const valid = routeVisualTreatmentCandidates({ ...mockRouting, ...context, transcript: 'Buka menu bantuan 👉' });
  assert.equal(valid[0].params.type, 'CTA_ACTION');
  if (valid[0].params.type === 'CTA_ACTION') {
    assert.equal(valid[0].params.actionButtonText, 'Buka menu bantuan');
    assert.equal(valid[0].params.directionArrow, true);
  }
  const contract = attachFinalSceneRenderContract({ ...cta, visual_treatment_candidates: valid }, 0)
    .finalRenderContract?.visualTreatment;
  assert.equal(contract?.plan?.template, 'CTA_ACTION');
  assert.equal(contract?.render, true);
  const invalid = routeVisualTreatmentCandidates({ ...mockRouting, ...context,
    transcript: 'Gak perlu bingung lagi, tinggal ikutin aja!' });
  assert.ok(!invalid.some(plan => plan.template === 'CTA_ACTION'));
}
console.log('D1–D3 CTA and Scene 4 regressions passed.');
