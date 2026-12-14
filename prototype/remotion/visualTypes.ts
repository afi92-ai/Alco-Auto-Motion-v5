import type { NormalizedRect, ProgrammaticVisualLayout } from '../../src/types';
import type { AnyTreatmentParams, VisualVariant } from '../../src/visualTreatments/types';

export type Asset = { url: string; kind: 'image' | 'video'; duration?: number; width: number; height: number; identity: string };
export type AssetMap = Record<string, Asset | undefined>;
export type VisualState = 'NOT_REQUIRED' | 'NO_CANDIDATE' | 'TRANSFORMED' | 'EXECUTED' | 'VERIFIED' | 'NOT_VERIFIED' | 'APPROVED' | 'MAPPED' | 'SUPPORTED' | 'SCHEDULED' | 'SUPPRESSED' | 'UNSUPPORTED' | 'MISSING_ASSET';
export type LayerDiagnostic = {
  sceneId: number; layer: string; states: VisualState[]; runtime: 'NOT_VERIFIED';
  reason?: string; assetIdentity?: string; sourceFrames?: { from: number; to: number };
  outputFrames?: { from: number; to: number }[];
};
export type VisualLayer = {
  start: number; end: number; anchor: NormalizedRect; placement: string; priority?: number;
};
export type Treatment = VisualLayer & { params: AnyTreatmentParams; layout?: ProgrammaticVisualLayout; asset?: Asset; variant?: VisualVariant; maxAnimationScale?: number };
export type InternalLayer = VisualLayer & { format: 'typography' | 'motion_graphic' | 'data_card'; text: string; maxAnimationScale?: number };
export type ExternalLayer = VisualLayer & {
  asset: Asset; fit: 'cover' | 'contain'; opacity: number; transition?: 'fade' | 'zoom_in' | 'slide_left';
  title?: string; subtitle?: string; badge?: string; metric?: string; mediaStart?: number;
};
