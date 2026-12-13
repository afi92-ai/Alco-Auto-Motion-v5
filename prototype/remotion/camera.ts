import type { CSSProperties } from 'react';
import type { MotionPreset } from '../../src/types';
import { resolveTalkingHeadMotionProfile } from '../../src/config/talkingHeadMotionConfig';
import { getRuntimeRhythmDirective, getRhythmAdjustedTransition } from '../../src/engine/editingRhythmRuntime';
import type { VisualScene } from './visualAdapter';

export const cameraPresets = new Set<MotionPreset>(['normal', 'slow_zoom_in', 'slow_zoom_out', 'punch_zoom', 'pan_left', 'pan_right']);
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

export function cameraStyle(scene: VisualScene, time: number, focus?: { start: number; end: number }): CSSProperties {
  const motion = scene.finalRenderContract?.motion;
  if (!motion || !cameraPresets.has(motion.preset) || !Number.isFinite(motion.scale) || motion.scale <= 0) return {};
  const { talking_head_framing: framing } = scene;
  const protectedFallback = framing?.protection_status === 'SAFE_FALLBACK';
  const isTalkingHead = framing?.is_talking_head !== false && !protectedFallback;
  const profile = resolveTalkingHeadMotionProfile({ ...scene, motion: motion.preset, motion_scale: motion.scale,
    talking_head_framing: protectedFallback ? undefined : framing }, scene.adRole, isTalkingHead, scene.finalRenderContract?.sceneIndex);
  const elapsed = Math.max(0, time - scene.start);
  const duration = scene.end - scene.start;
  const progress = clamp(elapsed / duration, 0, 1);
  const rhythm = getRuntimeRhythmDirective(scene, time, elapsed);
  const camera = scene.camera_dynamics;
  const floor = Math.min(1, motion.scale);
  const ceiling = Math.max(floor, Math.min(motion.scale, profile.maxScale,
    framing?.smart_reframe_scale && (isTalkingHead || protectedFallback) ? framing.smart_reframe_scale : Infinity));
  const strength = protectedFallback ? 0 : clamp(rhythm.motionMultiplier, 0, 1) * (rhythm.suppressAggressiveMotion ? 0.25 : 1);
  const fraction = camera?.zoomSpeed === 'ease_in_out' && motion.preset !== 'punch_zoom' ? progress * progress * (3 - 2 * progress) : progress;
  const travel = Math.min(ceiling - floor, Math.abs(profile.scaleEnd - profile.scaleStart)) * strength;
  let scale = ceiling;
  let pan = 0;
  switch (motion.preset) {
    case 'normal':
      if (focus && !protectedFallback) scale = ceiling - travel * (1 - clamp((time - focus.start) / (focus.end - focus.start), 0, 1));
      break;
    case 'slow_zoom_in': scale = ceiling - travel * (1 - fraction); break;
    case 'slow_zoom_out': scale = ceiling - travel * fraction; break;
    case 'punch_zoom': {
      const hit = clamp(elapsed / 0.35, 0, 1);
      const settle = clamp((elapsed - 0.35) / Math.max(0.5, duration - 0.35), 0, 1);
      scale = ceiling - travel * (1 - hit) - Math.min(travel, Math.abs(profile.scaleEnd - (profile.settleScale ?? profile.scaleStart))) * settle;
      break;
    }
    case 'pan_left':
    case 'pan_right':
      pan = Math.abs(profile.cropXEnd - profile.cropXStart) * strength * (fraction - 0.5) * (motion.preset === 'pan_left' ? -1 : 1);
      break;
  }
  const dynamic = motion.preset !== 'normal' && !protectedFallback;
  scale = clamp(scale + (dynamic ? rhythm.effectiveMotionScale : 0), floor, ceiling);
  const room = Math.max(0, (scale - 1) / (2 * scale) * 100);
  const crop = framing?.crop_shift_offset;
  const x = clamp((protectedFallback ? 0 : crop?.x ?? profile.cropXStart) + pan + (dynamic ? rhythm.effectiveCropXOffset : 0), -room, room);
  const y = clamp((protectedFallback ? 0 : crop?.y ?? profile.cropY) + (dynamic ? rhythm.effectiveCropYOffset : 0), -room, room);
  const correction = scene.visual_correction;
  const flash = getRhythmAdjustedTransition(scene).transition === 'flash' ? 0.35 * Math.max(0, 1 - elapsed / 0.18) : 0;
  return { transform: 'scale(' + scale + ') translate(' + x + '%,' + y + '%)',
    filter: correction || flash ? 'brightness(' + ((correction?.brightness ?? 100) / 100 + flash) +
      ') contrast(' + (correction?.contrast ?? 100) / 100 + ') saturate(' + (correction?.saturate ?? 100) / 100 + ')' : undefined };
}
