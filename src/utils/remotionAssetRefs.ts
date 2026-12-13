import type { SceneEditPlan } from '../types';

export function remotionAssetRefs(scenes: Pick<SceneEditPlan, 'finalRenderContract'>[]): string[] {
  const urls = new Set<string>();
  for (const scene of scenes) {
    const contract = scene.finalRenderContract;
    const broll = contract?.evidence?.broll;
    const evidence = contract?.evidence?.visualEvidence;
    const treatment = contract?.visualTreatment;
    const params = treatment?.render && !treatment.suppressionReason && treatment.spatialPlacement !== 'suppressed'
      ? treatment.plan?.params : undefined;
    for (const url of [broll?.previewUrl, broll?.sourceUrl, evidence?.userAssetUrl,
      params && 'assetUrl' in params ? params.assetUrl : undefined]) {
      if (typeof url === 'string' && url) urls.add(url);
    }
  }
  return [...urls];
}
