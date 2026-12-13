import type { SoundEffectType } from '../types';
import { SFX_CONFIGS } from '../utils/sharedMediaMapping';

export function getSfxSynthesisSource(name: string): string {
  let synthSrc = '';

  const eff = name.toLowerCase();
  const cfg = SFX_CONFIGS[eff as SoundEffectType] || SFX_CONFIGS.pop;
  const dur = (cfg?.durationMs ? cfg.durationMs / 1000 : 0.05);
  const baseVol = (cfg?.defaultIntensity ? cfg.defaultIntensity * 0.035 : 0.015);

  switch (eff) {
    case 'impact':
      // Impact: low sub rumble for strong hook
      synthSrc = `sine=f=65:d=${dur.toFixed(3)}:r=48000,volume=${baseVol.toFixed(3)},afade=t=in:ss=0:d=0.02,afade=t=out:st=${(dur * 0.25).toFixed(3)}:d=${(dur * 0.75).toFixed(3)}`;
      break;
    case 'short_impact':
      // Short Impact: tight punch thump
      synthSrc = `sine=f=85:d=${dur.toFixed(3)}:r=48000,volume=${baseVol.toFixed(3)},afade=t=in:ss=0:d=0.01,afade=t=out:st=${(dur * 0.25).toFixed(3)}:d=${(dur * 0.75).toFixed(3)}`;
      break;
    case 'soft_impact':
      // Soft Impact: warm bottom end pulse
      synthSrc = `sine=f=95:d=${dur.toFixed(3)}:r=48000,volume=${baseVol.toFixed(3)},afade=t=out:st=${(dur * 0.2).toFixed(3)}:d=${(dur * 0.8).toFixed(3)}`;
      break;
    case 'riser':
      // Riser: smooth bandpass sweep
      synthSrc = `anoisesrc=d=${dur.toFixed(3)}:c=white:r=48000,bandpass=f=650:w=300,volume=${baseVol.toFixed(3)},afade=t=in:ss=0:d=${(dur * 0.75).toFixed(3)},afade=t=out:st=${(dur * 0.8).toFixed(3)}:d=${(dur * 0.2).toFixed(3)}`;
      break;
    case 'soft_riser':
      // Soft Riser: gentle bandpass sweep
      synthSrc = `anoisesrc=d=${dur.toFixed(3)}:c=white:r=48000,bandpass=f=550:w=250,volume=${baseVol.toFixed(3)},afade=t=in:ss=0:d=${(dur * 0.75).toFixed(3)},afade=t=out:st=${(dur * 0.8).toFixed(3)}:d=${(dur * 0.2).toFixed(3)}`;
      break;
    case 'dark_riser':
      // Dark Riser: low ominous swell
      synthSrc = `sine=f=70:d=${dur.toFixed(3)}:r=48000,volume=${baseVol.toFixed(3)},afade=t=in:ss=0:d=${(dur * 0.75).toFixed(3)},afade=t=out:st=${(dur * 0.8).toFixed(3)}:d=${(dur * 0.2).toFixed(3)}`;
      break;
    case 'glitch':
      // Glitch: crisp rapid burst
      synthSrc = `anoisesrc=d=${dur.toFixed(3)}:c=white:r=48000,bandpass=f=1900:w=800,volume=${baseVol.toFixed(3)},afade=t=out:st=${(dur * 0.2).toFixed(3)}:d=${(dur * 0.8).toFixed(3)}`;
      break;
    case 'whoosh':
    case 'clean_whoosh':
      // Whoosh: white noise with smooth bandpass sweep
      synthSrc = `anoisesrc=d=${dur.toFixed(3)}:c=white:r=48000,bandpass=f=500:w=260,volume=${baseVol.toFixed(3)},afade=t=in:ss=0:d=${(dur * 0.25).toFixed(3)},afade=t=out:st=${(dur * 0.55).toFixed(3)}:d=${(dur * 0.45).toFixed(3)}`;
      break;
    case 'fast_whoosh':
      // Fast Whoosh: rapid swept noise
      synthSrc = `anoisesrc=d=${dur.toFixed(3)}:c=white:r=48000,bandpass=f=750:w=400,volume=${baseVol.toFixed(3)},afade=t=in:ss=0:d=${(dur * 0.2).toFixed(3)},afade=t=out:st=${(dur * 0.45).toFixed(3)}:d=${(dur * 0.55).toFixed(3)}`;
      break;
    case 'swipe':
      // Swipe: light smooth noise bandpass
      synthSrc = `anoisesrc=d=${dur.toFixed(3)}:c=white:r=48000,bandpass=f=600:w=300,volume=${baseVol.toFixed(3)},afade=t=in:ss=0:d=${(dur * 0.2).toFixed(3)},afade=t=out:st=${(dur * 0.45).toFixed(3)}:d=${(dur * 0.55).toFixed(3)}`;
      break;
    case 'low_hit':
    case 'subtle_hit':
      // Low Hit: subtle low frequency tap
      synthSrc = `sine=f=105:d=${dur.toFixed(3)}:r=48000,volume=${baseVol.toFixed(3)},afade=t=out:st=${(dur * 0.2).toFixed(3)}:d=${(dur * 0.8).toFixed(3)}`;
      break;
    case 'tension_pulse':
    case 'tension':
      // Tension Pulse: gentle resonant pulse
      synthSrc = `sine=f=85:d=${dur.toFixed(3)}:r=48000,volume=${baseVol.toFixed(3)},afade=t=in:ss=0:d=${(dur * 0.15).toFixed(3)},afade=t=out:st=${(dur * 0.35).toFixed(3)}:d=${(dur * 0.65).toFixed(3)}`;
      break;
    case 'error_beep':
      // Error Beep: subtle low synth beep
      synthSrc = `sine=f=360:d=${dur.toFixed(3)}:r=48000,volume=${baseVol.toFixed(3)},afade=t=out:st=${(dur * 0.25).toFixed(3)}:d=${(dur * 0.75).toFixed(3)}`;
      break;
    case 'pop':
      // Pop: short resonant tone
      synthSrc = `sine=f=760:d=${dur.toFixed(3)}:r=48000,volume=${baseVol.toFixed(3)},afade=t=out:st=${(dur * 0.2).toFixed(3)}:d=${(dur * 0.8).toFixed(3)}`;
      break;
    case 'soft_pop':
    case 'success_pop':
      // Soft Pop: warm gentle pop
      synthSrc = `sine=f=520:d=${dur.toFixed(3)}:r=48000,volume=${baseVol.toFixed(3)},afade=t=out:st=${(dur * 0.2).toFixed(3)}:d=${(dur * 0.8).toFixed(3)}`;
      break;
    case 'click':
    case 'button_click':
      // Click: crisp filtered pulse
      synthSrc = `anoisesrc=d=${dur.toFixed(3)}:c=white:r=48000,bandpass=f=2400:w=800,volume=${baseVol.toFixed(3)},afade=t=out:st=${(dur * 0.3).toFixed(3)}:d=${(dur * 0.7).toFixed(3)}`;
      break;
    case 'tick':
      // Tick: micro click
      synthSrc = `sine=f=2200:d=${dur.toFixed(3)}:r=48000,volume=${baseVol.toFixed(3)},afade=t=out:st=${(dur * 0.25).toFixed(3)}:d=${(dur * 0.75).toFixed(3)}`;
      break;
    case 'ding':
      // Ding: bell chime harmonic decay
      synthSrc = `sine=f=1200:d=${dur.toFixed(3)}:r=48000,volume=${baseVol.toFixed(3)},afade=t=in:ss=0:d=0.01,afade=t=out:st=${(dur * 0.25).toFixed(3)}:d=${(dur * 0.75).toFixed(3)}`;
      break;
    case 'chime':
    case 'success_chime':
      // Success Chime: sweet chime decay
      synthSrc = `sine=f=1320:d=${dur.toFixed(3)}:r=48000,volume=${baseVol.toFixed(3)},afade=t=in:ss=0:d=0.01,afade=t=out:st=${(dur * 0.22).toFixed(3)}:d=${(dur * 0.78).toFixed(3)}`;
      break;
    case 'notification':
      // Notification: cheerful two-tone chime
      synthSrc = `sine=f=1100:d=${dur.toFixed(3)}:r=48000,volume=${baseVol.toFixed(3)},afade=t=in:ss=0:d=0.01,afade=t=out:st=${(dur * 0.25).toFixed(3)}:d=${(dur * 0.75).toFixed(3)}`;
      break;
    case 'cash_register':
      // Cash Register: bright high bell decay
      synthSrc = `sine=f=1240:d=${dur.toFixed(3)}:r=48000,volume=${baseVol.toFixed(3)},afade=t=in:ss=0:d=0.01,afade=t=out:st=${(dur * 0.25).toFixed(3)}:d=${(dur * 0.75).toFixed(3)}`;
      break;
    case 'data_blip':
      // Data Blip: high pitch chirp
      synthSrc = `sine=f=1760:d=${dur.toFixed(3)}:r=48000,volume=${baseVol.toFixed(3)},afade=t=out:st=${(dur * 0.25).toFixed(3)}:d=${(dur * 0.75).toFixed(3)}`;
      break;
    case 'downlifter':
      // Downlifter: descending sweep
      synthSrc = `anoisesrc=d=${dur.toFixed(3)}:c=white:r=48000,bandpass=f=450:w=250,volume=${baseVol.toFixed(3)},afade=t=in:ss=0:d=${(dur * 0.1).toFixed(3)},afade=t=out:st=${(dur * 0.3).toFixed(3)}:d=${(dur * 0.7).toFixed(3)}`;
      break;
    case 'camera_shutter':
      // Camera Shutter: quick mechanical click
      synthSrc = `anoisesrc=d=${dur.toFixed(3)}:c=white:r=48000,bandpass=f=1600:w=600,volume=${baseVol.toFixed(3)},afade=t=out:st=${(dur * 0.25).toFixed(3)}:d=${(dur * 0.75).toFixed(3)}`;
      break;
    default:
      synthSrc = `sine=f=760:d=${dur.toFixed(3)}:r=48000,volume=${baseVol.toFixed(3)},afade=t=out:st=${(dur * 0.2).toFixed(3)}:d=${(dur * 0.8).toFixed(3)}`;
      break;
  }
  return synthSrc;
}
