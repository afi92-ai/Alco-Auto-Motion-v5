import { execFile } from 'node:child_process';
import { constants } from 'node:fs';
import { access, stat } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { video } from './contract';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
export const exec = promisify(execFile);
const ffprobe = process.env.FFPROBE_PATH || (process.platform === 'win32'
  ? join(repo, 'resources', 'ffmpeg', 'ffprobe.exe') : 'ffprobe');
type ProbeStream = { codec_type: string; codec_name?: string; width?: number; height?: number;
  duration?: string; start_time?: string; avg_frame_rate?: string; nb_frames?: string; nb_read_frames?: string };
type Probe = { streams?: ProbeStream[]; format?: { duration?: string } };

export async function probe(file: string, countFrames = false): Promise<Probe> {
  const { stdout } = await exec(ffprobe, [
    '-v', 'error', ...(countFrames ? ['-count_frames', '-select_streams', 'v:0'] : []),
    '-show_entries', 'format=duration:stream=codec_type,codec_name,width,height,duration,start_time,avg_frame_rate,nb_frames,nb_read_frames',
    '-of', 'json', file,
  ], { timeout: 120_000, windowsHide: true });
  return JSON.parse(stdout);
}

export async function validateOutput(file: string, target = video) {
  await access(file, constants.R_OK);
  const metadata = await stat(file);
  if (!metadata.isFile() || metadata.size <= 0) throw new Error('Output is empty or is not a file.');
  const result = await probe(file);
  const image = result.streams?.find((stream) => stream.codec_type === 'video');
  const audio = result.streams?.find((stream) => stream.codec_type === 'audio');
  if (!image || image.codec_name !== 'h264') throw new Error('Valid H.264 video stream is missing.');
  const [numerator, denominator] = (image.avg_frame_rate ?? '').split('/').map(Number);
  const fps = numerator / denominator;
  if (image.width !== target.width || image.height !== target.height || fps !== target.fps) {
    throw new Error('Unexpected video format: ' + image.width + 'x' + image.height + ' at ' + fps + ' FPS.');
  }
  let frameCount = Number(image.nb_frames);
  if (!Number.isSafeInteger(frameCount) || frameCount <= 0) {
    frameCount = Number((await probe(file, true)).streams?.[0]?.nb_read_frames);
  }
  if (frameCount !== target.durationInFrames) throw new Error('Expected ' + target.durationInFrames + ' measured frames, found ' + frameCount + '.');
  const videoDuration = Number(image.duration);
  const fileDuration = Number(result.format?.duration);
  if (![videoDuration, fileDuration].every((value) => Number.isFinite(value) &&
      Math.abs(value - target.durationInFrames / target.fps) <= 1 / target.fps)) throw new Error('Video or container duration is outside one frame of the target.');
  const audioDuration = Number(audio?.duration);
  const startDeltaMs = Math.abs(Number(image.start_time) - Number(audio?.start_time)) * 1000;
  const durationDeltaMs = Math.abs(videoDuration - audioDuration) * 1000;
  if (!audio?.codec_name || !Number.isFinite(startDeltaMs) || !Number.isFinite(durationDeltaMs) ||
      audioDuration <= 0 || Math.max(startDeltaMs, durationDeltaMs) > 80) {
    throw new Error('Narration audio stream or A/V sync evidence is invalid. Start delta=' + startDeltaMs +
      'ms, duration delta=' + durationDeltaMs + 'ms.');
  }
  return { renderCompleted: true, outputFileExists: true, outputFileReadable: true, outputFileSizeBytes: metadata.size,
    ffprobeSucceeded: true, videoCodec: image.codec_name, width: image.width, height: image.height, fps,
    frameCount, videoDuration, fileDuration, audioCodec: audio.codec_name, audioDuration, startDeltaMs, durationDeltaMs };
}

