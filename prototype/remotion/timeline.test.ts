import assert from 'node:assert/strict';
import { canonicalTimeline, PreflightIssue } from './timeline';
import type { SnapshotScene } from './contract';

function scene(id: number, start: number, end: number, speechEnd = end, source = 'estimated'): SnapshotScene {
  return { id, start, end, role: 'explanation', finalRenderContract: {
    timing: { start, end, speechStart: start, speechEnd, speechDuration: speechEnd - start, timingSource: source },
  } } as SnapshotScene;
}
const fixture = Array.from({ length: 8 }, (_, i) => scene(i + 1, i * 3, (i + 1) * 3));
assert.equal(canonicalTimeline(fixture, 24).outputFrames, 576);
const safeTail = [...fixture.slice(0, -1), scene(8, 21, 24.3, 24)];
const normalized = canonicalTimeline(safeTail, 24);
assert.equal(normalized.outputFrames, 576);
assert.equal(normalized.decisions[0].sceneId, 8);
assert.equal(safeTail[7].end, 24.3);
assert.deepEqual(canonicalTimeline(safeTail, 24), normalized);
const code = (expected: string) => (error: unknown) => error instanceof PreflightIssue && error.code === expected;
assert.throws(() => canonicalTimeline([...fixture.slice(0, -1), scene(8, 21, 24.3, 24.2, 'actual_speech')], 24), code('SCENE_TIMELINE_OVERFLOW'));
assert.equal(canonicalTimeline([scene(1, 0, 24 + 1 / 24, 24)], 24).outputFrames, 576);
assert.equal(canonicalTimeline([scene(1, 0, 24 - 1 / 24)], 24).outputFrames, 575);
assert.throws(() => canonicalTimeline([scene(1, 0, 3), scene(2, 2, 4)], 24), code('SCENE_TIMELINE_INVALID'));
assert.throws(() => canonicalTimeline([scene(1, -1, 3)], 24), code('SCENE_TIMELINE_INVALID'));
assert.throws(() => canonicalTimeline([scene(1, 1, 1)], 24), code('SCENE_TIMELINE_INVALID'));
const unknown = scene(1, 0, 24.3);
delete unknown.finalRenderContract!.timing.timingSource;
assert.throws(() => canonicalTimeline([unknown], 24), code('SCENE_TIMELINE_OVERFLOW'));
const cut = canonicalTimeline([scene(1, 0, 3), scene(2, 4, 6)], 24);
assert.deepEqual(cut.entries.map(({ sourceFrom, sourceTo, outputFrom, outputTo }) => [sourceFrom, sourceTo, outputFrom, outputTo]),
  [[0, 72, 0, 72], [96, 144, 72, 120]]);
assert.equal(normalized.entries[7].outputFrom, 504);
assert.equal(normalized.entries[7].outputTo - 1, 575);
console.log('Canonical timeline fixtures passed.');

import { formatDiagnostics } from '../../src/utils/remotionDiagnostics';
const report = formatDiagnostics({ apiKey: 'raw-key', url: 'https://example.test/?token=raw-token',
  error: 'Cannot read C:/Users/private/video.mp4', bearer: 'Bearer private-credential' });
for (const sensitive of ['raw-key', 'raw-token', 'private/video.mp4', 'private-credential']) assert.ok(!report.includes(sensitive));
console.log('Clipboard redaction fixtures passed.');

import { inspectSourceMedia } from './sourcePreflight';
const image = { codec_type: 'video', codec_name: 'h264', width: 720, height: 1280, duration: '24', avg_frame_rate: '30000/1001' };
const audio = { codec_type: 'audio', codec_name: 'aac', duration: '24' };
const format = { duration: '24' };
assert.equal(inspectSourceMedia({ streams: [image, audio], format }, {}, {}).sourceDuration, 24);
assert.throws(() => inspectSourceMedia({ streams: [image], format }, {}, {}), code('SOURCE_AUDIO_MISSING'));
assert.throws(() => inspectSourceMedia({ streams: [audio], format }, {}, {}), code('SOURCE_VIDEO_MISSING'));
assert.throws(() => inspectSourceMedia({ streams: [{ ...image, codec_name: 'vp9' }, audio], format }, {}, {}), code('UNSUPPORTED_VIDEO_CODEC'));
const failedAttempt: Record<string, unknown> = {};
assert.throws(() => inspectSourceMedia({ streams: [image, audio], format: { duration: 'N/A' } }, failedAttempt, {}), code('INVALID_MEDIA_DURATION'));
assert.ok(failedAttempt.source);
console.log('Source media preflight fixtures passed.');

import { preflightFailureResponse } from './internal-server';
function checkFailure(run: () => unknown, expectedCode: string, comparison?: PreflightIssue['comparison'], sceneIds: number[] = []) {
  assert.throws(run, (error: unknown) => {
    assert.ok(error instanceof PreflightIssue);
    assert.equal(error.code, expectedCode);
    const validation = {};
    const report = { attemptId: 'fixture-attempt', validation };
    const body = JSON.parse(JSON.stringify(preflightFailureResponse(error, report, validation)));
    assert.deepEqual(body, { error: error.message, code: expectedCode, preflight: {
      attemptId: 'fixture-attempt', validation: { failure: expectedCode }, status: 'FAILED',
      invalidSceneIds: sceneIds, ...(comparison ? { comparison } : {}),
    } });
    return true;
  });
}
checkFailure(() => canonicalTimeline([scene(7, 20.8, 24.1, 24.1, 'actual_speech')], 24), 'SCENE_TIMELINE_OVERFLOW', {
  stage: 'timeline', target: 'scene 7', expected: 24, actual: 24.1,
  action: 'Periksa batas scene dan timing konten yang dilindungi terhadap sumber.',
}, [7]);
checkFailure(() => inspectSourceMedia({ streams: [{ ...image, codec_name: 'vp9' }, audio], format }, {}, {}),
  'UNSUPPORTED_VIDEO_CODEC', { stage: 'source', target: 'video stream', expected: 'h264', actual: 'vp9',
    action: 'Gunakan media sumber dengan video H.264.' });
checkFailure(() => inspectSourceMedia({ streams: [image], format }, {}, {}), 'SOURCE_AUDIO_MISSING');
console.log('Preflight response diagnostics fixtures passed.');
