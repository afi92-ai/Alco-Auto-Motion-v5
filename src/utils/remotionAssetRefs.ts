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
    const externalRefs = contract?.evidence?.externalLayers
      ?.filter((layer) => layer.render).flatMap((layer) => layer.assetRefs) ??
      [broll?.previewUrl, broll?.sourceUrl, evidence?.userAssetUrl];
    for (const url of [...externalRefs,
      params && 'assetUrl' in params ? params.assetUrl : undefined]) {
      if (typeof url === 'string' && url) urls.add(url);
    }
  }
  return [...urls];
}
