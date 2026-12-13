import type { AlcoEditingProject } from '../types';
import { remotionAssetRefs } from './remotionAssetRefs';

type PreparedAsset = { ref: string; identity: string; data: Blob; kind: 'image' | 'video'; duration?: number; width: number; height: number };
const snapshots = new WeakMap<AlcoEditingProject, Promise<PreparedAsset[]>>();
const mimePattern = /^(image\/(png|jpeg|gif|webp)|video\/(mp4|webm|quicktime))$/;

async function inspect(blob: Blob) {
  if (blob.type.startsWith('image/')) {
    const bitmap = await createImageBitmap(blob);
    const { width, height } = bitmap;
    bitmap.close();
    return { kind: 'image' as const, width, height };
  }
  const url = URL.createObjectURL(blob);
  const video = document.createElement('video');
  try {
    const duration = await new Promise<number>((resolve, reject) => {
      const timer = window.setTimeout(() => reject(new Error('Asset metadata timeout.')), 10_000);
      video.onloadedmetadata = () => { clearTimeout(timer); resolve(video.duration); };
      video.onerror = () => { clearTimeout(timer); reject(new Error('Unsupported video asset.')); };
      video.preload = 'metadata';
      video.src = url;
    });
    if (!Number.isFinite(duration) || duration <= 0) throw new Error('Video asset has no finite duration.');
    return { kind: 'video' as const, duration, width: video.videoWidth, height: video.videoHeight };
  } finally {
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(url);
  }
}

/** The preview and export of a project snapshot retain the same asset bytes. */
export function prepareRemotionAssets(project: AlcoEditingProject) {
  let snapshot = snapshots.get(project);
  if (!snapshot) {
    snapshot = (async () => {
      const prepared: PreparedAsset[] = [];
      for (const ref of remotionAssetRefs(project.scenes)) {
        const original = project.user_proof_assets?.find((asset) => asset.url === ref);
        try {
          let data: Blob;
          if (original?.file) data = original.file;
          else {
            const url = new URL(ref, location.href);
            if (!['blob:', 'http:', 'https:'].includes(url.protocol) ||
                (url.protocol === 'blob:' && url.origin !== location.origin)) continue;
            const response = await fetch(url, { credentials: 'omit', signal: AbortSignal.timeout(15_000) });
            if (!response.ok) continue;
            data = await response.blob();
          }
          if (!data.size || !mimePattern.test(data.type)) continue;
          prepared.push({ ref, data, identity: original?.id ?? ref, ...await inspect(data) });
        } catch {
          // Unavailable refs remain absent and the shared adapter emits MISSING_ASSET.
        }
      }
      return prepared;
    })();
    snapshots.set(project, snapshot);
  }
  return snapshot;
}
