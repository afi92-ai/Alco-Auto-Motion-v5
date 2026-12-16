import type { AlcoEditingProject } from '../../types';
import { resolveProgrammaticRendererContracts, resolveProjectVisualContracts } from '../../engine/renderContract';
import { reconcileScenesToSourceDuration } from '../../utils/sceneDurationReconciler';

export function prepareRenderProject(project: AlcoEditingProject, targetDuration?: number, preserveSourceDuration = false): AlcoEditingProject {
  const resolveScenes = targetDuration === undefined
    ? (scenes: AlcoEditingProject['scenes']) => resolveProjectVisualContracts(scenes, project.user_proof_assets, true)
    : (scenes: AlcoEditingProject['scenes']) => resolveProgrammaticRendererContracts(scenes, project.user_proof_assets);
  const initialScenes = resolveScenes(project.scenes);
  const reconciliation = targetDuration === undefined ? undefined :
    reconcileScenesToSourceDuration(initialScenes, targetDuration);
  const originalByContract = new Map(initialScenes.map((scene) => [scene.finalRenderContract, scene]));
  const reconciledScenes = reconciliation?.reconciledScenes.map((scene) => {
    const original = originalByContract.get(scene.finalRenderContract);
    // Reconciliation clears full-span estimated anchors. Reuse the normalized input when the bounds are unchanged.
    return original && original.start === scene.start && original.end === scene.end ? original : scene;
  });
  const scenes = reconciledScenes ? resolveScenes(reconciledScenes) : initialScenes;
  return {
    ...project,
    scenes,
    total_duration: preserveSourceDuration ? project.total_duration : reconciliation?.finalTargetDuration ?? project.total_duration,
    finalRenderContracts: scenes.map((scene) => scene.finalRenderContract)
      .filter((contract): contract is NonNullable<typeof contract> => Boolean(contract)),
  };
}
