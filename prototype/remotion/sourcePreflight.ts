import type { probe } from './media';
import { PreflightIssue } from './timeline';

export function inspectSourceMedia(input: Awaited<ReturnType<typeof probe>>, preflight: Record<string, unknown>, validation: Record<string, string>) {
  const image = input.streams?.find((stream) => stream.codec_type === 'video');
  const audio = input.streams?.find((stream) => stream.codec_type === 'audio');
  const positive = (value: unknown) => Number.isFinite(Number(value)) && Number(value) > 0 ? Number(value) : undefined;
  const containerDuration = positive(input.format?.duration);
  const videoDuration = positive(image?.duration);
  const audioDuration = positive(audio?.duration);
  const [rate, scale] = (image?.avg_frame_rate ?? '').split('/').map(Number);
  preflight.source = { containerDuration, videoDuration, audioDuration, videoCodec: image?.codec_name,
    audioCodec: audio?.codec_name, fps: positive(rate / scale), frameCount: positive(image?.nb_frames) };
  if (!image) throw new PreflightIssue('SOURCE_VIDEO_MISSING', 'Trek video tidak ditemukan.');
  if (image.codec_name !== 'h264') throw new PreflightIssue('UNSUPPORTED_VIDEO_CODEC', 'Video sumber harus menggunakan H.264.', [], {
    stage: 'source', target: 'video stream', expected: 'h264', actual: image.codec_name ?? 'NOT_VERIFIED',
    action: 'Gunakan media sumber dengan video H.264.' });
  validation.video = 'PASS';
  if (!audio) throw new PreflightIssue('SOURCE_AUDIO_MISSING', 'Trek audio sumber tidak ditemukan.');
  validation.audio = 'PASS';
  if (!containerDuration || !image.width || !image.height) throw new PreflightIssue('INVALID_MEDIA_DURATION', 'Durasi atau dimensi media tidak valid.');
  return { audio, audioDuration, sourceDuration: Math.min(containerDuration, videoDuration ?? containerDuration) };
}
