import React from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  Gauge,
  Sparkles,
  Volume2,
  UserCheck,
  ChevronDown,
  AlertCircle,
} from 'lucide-react';
import { OutputQualityAuditResult, RenderDiagnosticInfo } from '../../types';
import { RenderDurationMode, FinalExportReadinessResult } from './types';

interface QualityAuditStageProps {
  auditResult: OutputQualityAuditResult;
  diagnosticInfo: RenderDiagnosticInfo | null;
  finalReadiness: FinalExportReadinessResult;
  detectedSourceDuration: number;
  renderDurationMode: RenderDurationMode;
  audioDetectedInSource: boolean;
}

export const QualityAuditStage: React.FC<QualityAuditStageProps> = ({
  auditResult,
  diagnosticInfo,
  finalReadiness,
  detectedSourceDuration,
  renderDurationMode,
  audioDetectedInSource,
}) => {
  const qaFailureDetails =
    finalReadiness.qaFailureDetails && finalReadiness.qaFailureDetails.length > 0
      ? finalReadiness.qaFailureDetails
      : diagnosticInfo?.renderParity?.qaFailureDetails || [];

  const isNotVerified = finalReadiness.status === 'NOT_VERIFIED';

  return (
    <div
      className={`alco-card p-4 space-y-3 transition-all ${
        finalReadiness.passed
          ? 'border-emerald-500/40 bg-emerald-500/5'
          : isNotVerified
          ? 'border-amber-500/40 bg-amber-500/5'
          : 'border-rose-500/40 bg-rose-500/5'
      }`}
    >
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div
            className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
              finalReadiness.passed
                ? 'bg-emerald-500 text-slate-950 font-bold'
                : isNotVerified
                ? 'bg-amber-500 text-slate-950 font-bold'
                : 'bg-rose-600 text-white font-bold animate-pulse'
            }`}
          >
            {finalReadiness.passed ? <ShieldCheck className="w-5 h-5" /> : <ShieldAlert className="w-5 h-5" />}
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h4 className="text-sm font-extrabold tracking-tight text-[var(--fg-app)]">
                {finalReadiness.passed
                  ? 'Video Final Siap Diunduh'
                  : isNotVerified
                  ? 'Final Export Approval: NOT_VERIFIED'
                  : '⛔ Final Export Approval: BLOCKED'}
              </h4>
              {finalReadiness.passed && (
                <span className="alco-status-success text-[10px] py-0.5 px-2">
                  APPROVED
                </span>
              )}
              {!finalReadiness.passed && finalReadiness.encodingExecutionStatus === 'SUCCESS' && finalReadiness.outputValidationStatus === 'PASS' && (
                <span className="alco-status-warning text-[10px] py-0.5 px-2">
                  Encoding & Output Valid — Diblokir Quality Gate
                </span>
              )}
              {finalReadiness.renderAttemptId && (
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[var(--secondary)] text-[var(--muted-foreground)] border border-[var(--border)]">
                  Attempt: {finalReadiness.renderAttemptId}
                </span>
              )}
            </div>
            <p className="text-xs mt-0.5 text-[var(--muted-foreground)] font-medium leading-relaxed">
              {finalReadiness.passed
                ? 'Semua pemeriksaan visual, audio, dan safe zone Meta Ads lolos optimal.'
                : finalReadiness.mainMessage}
            </p>
            {!finalReadiness.passed && finalReadiness.failureReasons.length > 0 && (
              <ul className="mt-1.5 list-disc list-inside text-xs text-[var(--error)] space-y-0.5 font-medium">
                {finalReadiness.failureReasons.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            )}
            {!finalReadiness.passed && qaFailureDetails.length > 0 && (
              <div className="mt-2 p-2.5 rounded-lg bg-black/30 border border-rose-500/30 space-y-1 text-[10px] font-mono">
                <div className="font-bold text-rose-300 flex items-center gap-1">
                  <AlertCircle className="w-3 h-3" />
                  <span>Structured QA Failure Details ({qaFailureDetails.length})</span>
                </div>
                {qaFailureDetails.map((item, idx) => (
                  <div key={idx} className="text-slate-200 leading-snug border-t border-rose-500/20 pt-1">
                    <span className="font-bold text-rose-300">[Scene {item.sceneId ?? 'ALL'}] [{item.layer}]</span>{' '}
                    Expected: <span className="text-slate-300">{item.expectedCondition}</span> |{' '}
                    Actual: <span className="text-amber-300">{item.actualCondition}</span> —{' '}
                    <span className="text-rose-200">{item.failureReason}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Separated Verification Status Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[10px]">
        <div className="alco-panel p-2 flex flex-col justify-between">
          <span className="text-[var(--muted-foreground)] font-semibold">Pre-Render</span>
          <span className={`font-bold font-mono ${finalReadiness.preRenderReadinessStatus === 'BLOCKED' ? 'text-[var(--error)]' : finalReadiness.preRenderReadinessStatus === 'READY' ? 'text-[var(--success)]' : 'text-[var(--warning)]'}`}>
            {finalReadiness.preRenderReadinessStatus}
          </span>
        </div>
        <div className="alco-panel p-2 flex flex-col justify-between">
          <span className="text-[var(--muted-foreground)] font-semibold">Encoding</span>
          <span className={`font-bold font-mono ${finalReadiness.encodingExecutionStatus === 'SUCCESS' ? 'text-[var(--success)]' : finalReadiness.encodingExecutionStatus === 'FAILED' ? 'text-[var(--error)]' : 'text-[var(--warning)]'}`}>
            {finalReadiness.encodingExecutionStatus}
          </span>
        </div>
        <div className="alco-panel p-2 flex flex-col justify-between">
          <span className="text-[var(--muted-foreground)] font-semibold">Output Valid</span>
          <span className={`font-bold font-mono ${finalReadiness.outputValidationStatus === 'PASS' ? 'text-[var(--success)]' : finalReadiness.outputValidationStatus === 'FAIL' ? 'text-[var(--error)]' : 'text-[var(--warning)]'}`}>
            {finalReadiness.outputValidationStatus}
          </span>
        </div>
        <div className="alco-panel p-2 flex flex-col justify-between">
          <span className="text-[var(--muted-foreground)] font-semibold">Final Export</span>
          <span className={`font-bold font-mono ${finalReadiness.finalExportApprovalStatus === 'APPROVED' ? 'text-[var(--success)]' : finalReadiness.finalExportApprovalStatus === 'BLOCKED' ? 'text-[var(--error)]' : 'text-[var(--warning)]'}`}>
            {finalReadiness.finalExportApprovalStatus}
          </span>
        </div>
      </div>

      {/* Separated Proof-Layer Verification Strip (Contract vs Preparation vs Execution vs Pixel OCR) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[10px]">
        <div className="alco-panel p-2 flex items-center justify-between gap-1">
          <span className="text-[var(--muted-foreground)] font-semibold">Contract Decision</span>
          <span className={`font-bold font-mono ${(finalReadiness.contractDecisionStatus ?? diagnosticInfo?.renderParity?.contractDecisionStatus) === 'PASS' ? 'text-[var(--success)]' : (finalReadiness.contractDecisionStatus ?? diagnosticInfo?.renderParity?.contractDecisionStatus) === 'FAIL' ? 'text-[var(--error)]' : 'text-[var(--warning)]'}`}>
            {finalReadiness.contractDecisionStatus ?? diagnosticInfo?.renderParity?.contractDecisionStatus ?? 'NOT_VERIFIED'}
          </span>
        </div>
        <div className="alco-panel p-2 flex items-center justify-between gap-1">
          <span className="text-[var(--muted-foreground)] font-semibold">Layer Preparation</span>
          <span className={`font-bold font-mono ${(finalReadiness.layerPreparationStatus ?? diagnosticInfo?.renderParity?.layerPreparationStatus) === 'PASS' ? 'text-[var(--success)]' : (finalReadiness.layerPreparationStatus ?? diagnosticInfo?.renderParity?.layerPreparationStatus) === 'FAIL' ? 'text-[var(--error)]' : 'text-[var(--warning)]'}`}>
            {finalReadiness.layerPreparationStatus ?? diagnosticInfo?.renderParity?.layerPreparationStatus ?? 'NOT_VERIFIED'}
          </span>
        </div>
        <div className="alco-panel p-2 flex items-center justify-between gap-1">
          <span className="text-[var(--muted-foreground)] font-semibold">Renderer Execution</span>
          <span className={`font-bold font-mono ${(finalReadiness.rendererExecutionStatus ?? diagnosticInfo?.renderParity?.rendererExecutionStatus) === 'PASS' ? 'text-[var(--success)]' : (finalReadiness.rendererExecutionStatus ?? diagnosticInfo?.renderParity?.rendererExecutionStatus) === 'FAIL' ? 'text-[var(--error)]' : 'text-[var(--warning)]'}`}>
            {finalReadiness.rendererExecutionStatus ?? diagnosticInfo?.renderParity?.rendererExecutionStatus ?? 'NOT_VERIFIED'}
          </span>
        </div>
        <div className="alco-panel p-2 flex items-center justify-between gap-1">
          <span className="text-[var(--muted-foreground)] font-semibold">Pixel Visual (No OCR)</span>
          <span className={`font-bold font-mono ${(finalReadiness.pixelVisualStatus ?? diagnosticInfo?.renderParity?.pixelVisualStatus ?? finalReadiness.actualVisualParityStatus) === 'PASS' ? 'text-[var(--success)]' : (finalReadiness.pixelVisualStatus ?? diagnosticInfo?.renderParity?.pixelVisualStatus ?? finalReadiness.actualVisualParityStatus) === 'FAIL' ? 'text-[var(--error)]' : 'text-[var(--warning)]'}`}>
            {finalReadiness.pixelVisualStatus ?? diagnosticInfo?.renderParity?.pixelVisualStatus ?? finalReadiness.actualVisualParityStatus}
          </span>
        </div>
      </div>

      {/* Quality Metrics Grid & Encoded Frame Telemetry (Collapsible if passed) */}
      <details className="mt-2 pt-2 border-t border-[var(--border)] group" open={!finalReadiness.passed}>
        <summary className="flex items-center justify-between text-xs font-bold text-[var(--fg-app)] cursor-pointer list-none hover:text-[var(--primary)] transition-colors py-1">
          <span className="flex items-center gap-1.5">
            <Gauge className="w-3.5 h-3.5 text-[var(--primary)]" />
            <span>Detail Kualitas & Metrik Paritas</span>
          </span>
          <div className="flex items-center gap-2">
            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                finalReadiness.playbackQualityPass
                  ? 'alco-status-success'
                  : 'alco-status-error font-mono'
              }`}
            >
              {finalReadiness.playbackQualityPass ? 'PASS' : 'FAILED'} (Skor: {auditResult.qualityScore}/100)
            </span>
            <ChevronDown className="w-3.5 h-3.5 text-[var(--muted-foreground)] group-open:rotate-180 transition-transform" />
          </div>
        </summary>

        <div className="space-y-3 pt-2">
          {/* Key Metrics Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-[11px] pt-1">
            <div className="alco-panel p-2.5">
              <span className="text-[var(--muted-foreground)] block text-[10px] font-semibold">Source Duration</span>
              <span className="font-bold text-xs text-[var(--fg-app)]">
                {(auditResult.metrics.sourceDuration ?? detectedSourceDuration).toFixed(1)}s
              </span>
            </div>
            <div className="alco-panel p-2.5">
              <span className="text-[var(--muted-foreground)] block text-[10px] font-semibold">Output Duration</span>
              <span
                className={`font-bold text-xs ${
                  Math.abs((auditResult.metrics.outputDuration ?? 0) - (auditResult.metrics.sourceDuration ?? detectedSourceDuration)) > 2 &&
                  renderDurationMode === 'full_duration'
                    ? 'text-[var(--error)] font-black'
                    : 'text-[var(--fg-app)]'
                }`}
              >
                {(auditResult.metrics.outputDuration ?? 0).toFixed(1)}s
              </span>
            </div>
            <div className="alco-panel p-2.5">
              <span className="text-[var(--muted-foreground)] block text-[10px] font-semibold">Source Audio</span>
              <span
                className={`font-bold text-xs ${
                  (auditResult.metrics.sourceAudioStatus ?? (audioDetectedInSource ? 'detected' : 'not detected')) === 'detected'
                    ? 'text-[var(--success)]'
                    : 'text-[var(--muted-foreground)]'
                }`}
              >
                {auditResult.metrics.sourceAudioStatus ?? (audioDetectedInSource ? 'detected' : 'not detected')}
              </span>
            </div>
            <div className="alco-panel p-2.5">
              <span className="text-[var(--muted-foreground)] block text-[10px] font-semibold">Output Audio</span>
              <span
                className={`font-bold text-xs ${
                  auditResult.metrics.outputAudioStatus === 'detected'
                    ? 'text-[var(--success)]'
                    : auditResult.metrics.outputAudioStatus === 'missing'
                    ? 'text-[var(--error)] font-black'
                    : 'text-[var(--warning)]'
                }`}
              >
                {auditResult.metrics.outputAudioStatus ?? 'unknown'}
              </span>
            </div>
            <div className="alco-panel p-2.5">
              <span className="text-[var(--muted-foreground)] block text-[10px] font-semibold">Render Mode</span>
              <span className="font-bold text-xs text-[var(--primary)]">
                {auditResult.metrics.renderMode ?? (renderDurationMode === 'full_duration' ? 'Full Duration' : 'Test 15s')}
              </span>
            </div>
          </div>

          {/* Encoded Frame Diagnostics */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10px]">
            <div className="alco-panel p-2 flex justify-between">
              <span className="text-[var(--muted-foreground)]">FPS:</span>
              <span className="font-bold text-[var(--fg-app)]">{auditResult.metrics.encodedFps ?? 0} FPS</span>
            </div>
            <div className="alco-panel p-2 flex justify-between">
              <span className="text-[var(--muted-foreground)]">Frames:</span>
              <span className="font-bold text-[var(--fg-app)]">
                {auditResult.metrics.encodedFrames ?? 0}/{auditResult.metrics.targetFrames ?? 0}
              </span>
            </div>
            <div className="alco-panel p-2 flex justify-between">
              <span className="text-[var(--muted-foreground)]">Max Gap:</span>
              <span className="font-bold text-[var(--fg-app)]">{auditResult.metrics.maxFrameGapMs ?? 0}ms</span>
            </div>
            <div className="alco-panel p-2 flex justify-between">
              <span className="text-[var(--muted-foreground)]">Health:</span>
              <span className={`font-bold ${auditResult.isPlaybackCorrupt ? 'text-[var(--error)]' : auditResult.metrics.playbackHealthScore !== undefined ? 'text-[var(--success)]' : 'text-[var(--muted-foreground)]'}`}>
                {auditResult.metrics.playbackHealthScore !== undefined
                  ? `${auditResult.metrics.playbackHealthScore}%`
                  : 'NOT_VERIFIED'}
              </span>
            </div>
          </div>

          {/* Render Parity Status */}
          {diagnosticInfo?.renderParity && (
            <div className="pt-2 border-t border-[var(--border)] space-y-2">
              <div className="flex items-center justify-between text-[11px] font-bold text-[var(--fg-app)]">
                <span className="flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[var(--warning)]" />
                  <span>Audit Paritas Render (Preview vs Final MP4)</span>
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border ${
                    diagnosticInfo.renderParity.sourceMatched
                      ? 'alco-status-success'
                      : 'alco-status-warning'
                  }`}
                >
                  {diagnosticInfo.renderParity.sourceMatched ? 'Source Matched' : 'Fallback Source'}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-[10px]">
                <div className="alco-panel p-2 flex flex-col justify-between">
                  <span className="text-[var(--muted-foreground)] font-semibold">Motion</span>
                  <span
                    className={`font-bold uppercase ${
                      diagnosticInfo.renderParity.motion === 'visible' || diagnosticInfo.renderParity.motion === 'applied'
                        ? 'text-[var(--success)]'
                        : diagnosticInfo.renderParity.motion === 'failed'
                        ? 'text-[var(--error)]'
                        : 'text-[var(--warning)]'
                    }`}
                  >
                    {diagnosticInfo.renderParity.motion}
                  </span>
                </div>

                <div className="alco-panel p-2 flex flex-col justify-between">
                  <span className="text-[var(--muted-foreground)] font-semibold">B-Roll</span>
                  <span
                    className={`font-bold uppercase ${
                      diagnosticInfo.renderParity.broll === 'visible' || diagnosticInfo.renderParity.broll === 'applied'
                        ? 'text-[var(--success)]'
                        : diagnosticInfo.renderParity.broll === 'failed'
                        ? 'text-[var(--error)]'
                        : 'text-[var(--warning)]'
                    }`}
                  >
                    {diagnosticInfo.renderParity.broll}
                  </span>
                </div>

                <div className="alco-panel p-2 flex flex-col justify-between">
                  <span className="text-[var(--muted-foreground)] font-semibold">SFX Audio</span>
                  <span
                    className={`font-bold uppercase ${
                      diagnosticInfo.renderParity.sfx === 'audible' || diagnosticInfo.renderParity.sfx === 'applied'
                        ? 'text-[var(--success)]'
                        : diagnosticInfo.renderParity.sfx === 'failed'
                        ? 'text-[var(--error)]'
                        : 'text-[var(--warning)]'
                    }`}
                  >
                    {diagnosticInfo.renderParity.sfx}
                  </span>
                </div>

                <div className="alco-panel p-2 flex flex-col justify-between">
                  <span className="text-[var(--muted-foreground)] font-semibold">Captions</span>
                  <span
                    className={`font-bold uppercase ${
                      diagnosticInfo.renderParity.captions === 'visible' || diagnosticInfo.renderParity.captions === 'applied'
                        ? 'text-[var(--success)]'
                        : diagnosticInfo.renderParity.captions === 'failed'
                        ? 'text-[var(--error)]'
                        : 'text-[var(--warning)]'
                    }`}
                  >
                    {diagnosticInfo.renderParity.captions}
                  </span>
                </div>

                <div className="alco-panel p-2 flex flex-col justify-between">
                  <span className="text-[var(--muted-foreground)] font-semibold">Talking Head</span>
                  <span
                    className={`font-bold uppercase ${
                      diagnosticInfo.renderParity.talkingHead === 'safe' || diagnosticInfo.renderParity.talkingHead === 'applied'
                        ? 'text-[var(--success)]'
                        : diagnosticInfo.renderParity.talkingHead === 'failed'
                        ? 'text-[var(--error)]'
                        : 'text-[var(--warning)]'
                    }`}
                  >
                    {diagnosticInfo.renderParity.talkingHead}
                  </span>
                </div>
              </div>

              {/* Render Engine Modes and Parity Alignments */}
              <div className="p-2.5 rounded-lg bg-[var(--secondary)] border border-[var(--border)] text-[10px] grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div>
                  <span className="text-[var(--muted-foreground)] block text-[8px] font-semibold uppercase">Preview Engine</span>
                  <span className="font-bold text-[var(--fg-app)]">{diagnosticInfo.renderParity.previewRendererMode || 'ReactWebAudio'}</span>
                </div>
                <div>
                  <span className="text-[var(--muted-foreground)] block text-[8px] font-semibold uppercase">Final Engine</span>
                  <span className="font-bold text-[var(--fg-app)]">{diagnosticInfo.renderParity.finalRendererMode || 'FFmpeg/ASS'}</span>
                </div>
                <div>
                  <span className="text-[var(--muted-foreground)] block text-[8px] font-semibold uppercase">Preview vs Final SFX</span>
                  <span className={`font-bold ${diagnosticInfo.renderParity.previewFinalSfxMatched === undefined ? 'text-[var(--muted-foreground)]' : diagnosticInfo.renderParity.previewFinalSfxMatched ? 'text-[var(--success)]' : 'text-[var(--error)]'}`}>
                    {diagnosticInfo.renderParity.previewFinalSfxMatched === undefined
                      ? 'NOT_VERIFIED'
                      : diagnosticInfo.renderParity.previewFinalSfxMatched
                      ? 'MATCHED'
                      : 'MISMATCH'}
                  </span>
                </div>
                <div>
                  <span className="text-[var(--muted-foreground)] block text-[8px] font-semibold uppercase">Preview vs Final Layers</span>
                  <span className={`font-bold ${diagnosticInfo.renderParity.previewFinalInternalLayerMatched === undefined ? 'text-[var(--muted-foreground)]' : diagnosticInfo.renderParity.previewFinalInternalLayerMatched ? 'text-[var(--success)]' : 'text-[var(--error)]'}`}>
                    {diagnosticInfo.renderParity.previewFinalInternalLayerMatched === undefined
                      ? 'NOT_VERIFIED'
                      : diagnosticInfo.renderParity.previewFinalInternalLayerMatched
                      ? 'MATCHED'
                      : 'MISMATCH'}
                  </span>
                </div>
              </div>

              {/* Internal Visual Layers Parity Diagnostic */}
              <div className="alco-panel space-y-2 text-[11px]">
                <div className="flex items-center justify-between flex-wrap gap-1 font-bold text-[var(--fg-app)]">
                  <span className="flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-[var(--warning)]" />
                    <span>Internal Visual Layers Parity Diagnostic</span>
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded text-[9px] font-mono font-bold border ${
                      diagnosticInfo.renderParity.internalLayerStatus === 'NOT_APPLICABLE'
                        ? 'alco-status-success'
                        : diagnosticInfo.renderParity.internalLayerParityPassed === undefined
                        ? 'alco-status-warning'
                        : diagnosticInfo.renderParity.internalLayerParityPassed
                        ? 'alco-status-success'
                        : 'alco-status-error'
                    }`}
                  >
                    Parity: {diagnosticInfo.renderParity.internalLayerStatus === 'NOT_APPLICABLE' ? 'NOT_APPLICABLE' : diagnosticInfo.renderParity.internalLayerParityPassed === undefined ? 'NOT_VERIFIED' : diagnosticInfo.renderParity.internalLayerParityPassed ? 'PASSED' : 'FAILED'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 text-[10px]">
                  <div className="bg-[var(--card)] p-2 rounded-lg border border-[var(--border)] flex flex-col justify-between">
                    <div>
                      <span className="text-[var(--muted-foreground)] block text-[9px] font-medium">Typography Layer</span>
                      <span className="font-bold text-[var(--fg-app)]">
                        Rendered: {diagnosticInfo.renderParity.renderedTypographyCount ?? 0} / Required: {diagnosticInfo.renderParity.requiredTypographyCount ?? 0}
                      </span>
                    </div>
                    <span
                      className={`text-[9px] font-bold uppercase mt-1 ${
                        diagnosticInfo.renderParity.typographyRenderedInFinal === 'rendered'
                          ? 'text-[var(--success)]'
                          : diagnosticInfo.renderParity.typographyRenderedInFinal === 'not_required'
                          ? 'text-[var(--muted-foreground)]'
                          : 'text-[var(--error)]'
                      }`}
                    >
                      Status: {diagnosticInfo.renderParity.typographyRenderedInFinal === 'not_required' ? 'NOT_APPLICABLE (Suppressed)' : (diagnosticInfo.renderParity.typographyRenderedInFinal || 'NOT_VERIFIED')}
                    </span>
                  </div>

                  <div className="bg-[var(--card)] p-2 rounded-lg border border-[var(--border)] flex flex-col justify-between">
                    <div>
                      <span className="text-[var(--muted-foreground)] block text-[9px] font-medium">Motion Graphic Layer</span>
                      <span className="font-bold text-[var(--fg-app)]">
                        Rendered: {diagnosticInfo.renderParity.renderedMotionGraphicCount ?? 0} / Required: {diagnosticInfo.renderParity.requiredMotionGraphicCount ?? 0}
                      </span>
                    </div>
                    <span
                      className={`text-[9px] font-bold uppercase mt-1 ${
                        diagnosticInfo.renderParity.motionGraphicRenderedInFinal === 'rendered'
                          ? 'text-[var(--success)]'
                          : diagnosticInfo.renderParity.motionGraphicRenderedInFinal === 'not_required'
                          ? 'text-[var(--muted-foreground)]'
                          : 'text-[var(--error)]'
                      }`}
                    >
                      Status: {diagnosticInfo.renderParity.motionGraphicRenderedInFinal === 'not_required' ? 'NOT_APPLICABLE (Suppressed)' : (diagnosticInfo.renderParity.motionGraphicRenderedInFinal || 'NOT_VERIFIED')}
                    </span>
                  </div>

                  <div className="bg-[var(--card)] p-2 rounded-lg border border-[var(--border)] flex flex-col justify-between">
                    <div>
                      <span className="text-[var(--muted-foreground)] block text-[9px] font-medium">Data Card Layer</span>
                      <span className="font-bold text-[var(--fg-app)]">
                        Rendered: {diagnosticInfo.renderParity.renderedDataCardCount ?? 0} / Required: {diagnosticInfo.renderParity.requiredDataCardCount ?? 0}
                      </span>
                    </div>
                    <span
                      className={`text-[9px] font-bold uppercase mt-1 ${
                        diagnosticInfo.renderParity.dataCardRenderedInFinal === 'rendered'
                          ? 'text-[var(--success)]'
                          : diagnosticInfo.renderParity.dataCardRenderedInFinal === 'not_required'
                          ? 'text-[var(--muted-foreground)]'
                          : 'text-[var(--error)]'
                      }`}
                    >
                      Status: {diagnosticInfo.renderParity.dataCardRenderedInFinal === 'not_required' ? 'NOT_APPLICABLE (Suppressed)' : (diagnosticInfo.renderParity.dataCardRenderedInFinal || 'NOT_VERIFIED')}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                  <div className="bg-[var(--card)] p-2 rounded-lg border border-[var(--border)] flex items-center justify-between">
                    <span className="text-[var(--muted-foreground)] font-medium">Hook Visibility</span>
                    <span className={`font-bold font-mono ${diagnosticInfo.renderParity.hookVisibilityStatus === 'PASS' ? 'text-[var(--success)]' : diagnosticInfo.renderParity.hookVisibilityStatus === 'FAIL' ? 'text-[var(--error)]' : 'text-[var(--muted-foreground)]'}`}>
                      {diagnosticInfo.renderParity.hookVisibilityStatus || 'NOT_VERIFIED'}
                    </span>
                  </div>
                  <div className="bg-[var(--card)] p-2 rounded-lg border border-[var(--border)] flex items-center justify-between">
                    <span className="text-[var(--muted-foreground)] font-medium">Caption Pixel Check</span>
                    <span className={`font-bold font-mono ${diagnosticInfo.renderParity.captionActualVisualStatus === 'PASS' ? 'text-[var(--success)]' : diagnosticInfo.renderParity.captionActualVisualStatus === 'FAIL' ? 'text-[var(--error)]' : 'text-[var(--warning)]'}`}>
                      {diagnosticInfo.renderParity.captionActualVisualStatus || 'NOT_VERIFIED'}
                    </span>
                  </div>
                </div>

                {diagnosticInfo.renderParity.sceneLayerValidations && diagnosticInfo.renderParity.sceneLayerValidations.length > 0 && (
                  <div className="bg-[var(--card)] p-2 rounded-lg border border-[var(--border)] space-y-1.5 text-[10px]">
                    <div className="flex items-center justify-between">
                      <span className="text-[var(--muted-foreground)] font-semibold">
                        Per-Scene Layer Execution ({diagnosticInfo.renderParity.sceneLayerValidations.length})
                      </span>
                      <span className="font-mono text-[9px] text-[var(--muted-foreground)]">
                        FAIL: {diagnosticInfo.renderParity.sceneLayerValidations.filter((r) => r.validationStatus === 'FAIL').length}
                      </span>
                    </div>
                    <div className="max-h-36 overflow-y-auto space-y-1 pr-1 font-mono text-[9.5px]">
                      {diagnosticInfo.renderParity.sceneLayerValidations.map((rec, idx) => (
                        <div
                          key={`${rec.sceneId}-${rec.layerType}-${idx}`}
                          className="flex items-center justify-between gap-2 px-1.5 py-1 rounded bg-[var(--secondary)]/60 border border-[var(--border)]"
                        >
                          <div className="truncate">
                            <span className="font-bold text-[var(--fg-app)]">S{rec.sceneId}</span>{' '}
                            <span className="text-[var(--muted-foreground)]">[{rec.layerType}]</span>{' '}
                            <span className="text-[var(--fg-app)]">{rec.layerIdentity}</span>
                            {(rec.preparationStatus || rec.executionStatus) && (
                              <span className="text-[var(--muted-foreground)] ml-1">
                                ({rec.preparationStatus || '?'} → {rec.executionStatus || '?'})
                              </span>
                            )}
                            {rec.failureReason && (
                              <span className="text-[var(--error)] ml-1">— {rec.failureReason}</span>
                            )}
                          </div>
                          <span
                            className={`shrink-0 font-bold ${
                              rec.validationStatus === 'PASS'
                                ? 'text-[var(--success)]'
                                : rec.validationStatus === 'FAIL'
                                ? 'text-[var(--error)]'
                                : rec.validationStatus === 'NOT_APPLICABLE'
                                ? 'text-[var(--muted-foreground)]'
                                : 'text-[var(--warning)]'
                            }`}
                          >
                            {rec.validationStatus === 'NOT_APPLICABLE' ? 'SUPPRESSED' : rec.validationStatus}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* AI Sound Director & Density Diagnostic */}
              <div className="alco-panel space-y-2 text-[11px]">
                <div className="flex items-center justify-between flex-wrap gap-1 font-bold text-[var(--fg-app)]">
                  <span className="flex items-center gap-1.5">
                    <Volume2 className="w-3.5 h-3.5 text-[var(--primary)]" />
                    <span>AI Sound Director & Density Diagnostic</span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`px-2 py-0.5 rounded text-[9px] font-mono font-bold border ${
                        diagnosticInfo.renderParity.audibleSfxStatus === 'audible'
                          ? 'alco-status-success'
                          : diagnosticInfo.renderParity.audibleSfxStatus === 'silent'
                          ? 'alco-status-error'
                          : 'alco-status-warning'
                      }`}
                    >
                      Audible: {diagnosticInfo.renderParity.audibleSfxStatus?.toUpperCase() || (diagnosticInfo.renderParity.sfx === 'audible' ? 'AUDIBLE' : 'UNKNOWN')}
                    </span>
                    {diagnosticInfo.renderParity.sfxVoiceSafeMix && (
                      <span className="px-1.5 py-0.5 rounded text-[9px] font-semibold bg-blue-500/10 text-[var(--primary)] border border-blue-500/30">
                        Voice-Safe Active
                      </span>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[10px]">
                  <div className="bg-[var(--card)] p-1.5 rounded-lg border border-[var(--border)]">
                    <span className="text-[var(--muted-foreground)] block text-[9px] font-medium">Candidate (Usulan)</span>
                    <span className="font-bold text-[var(--fg-app)]">
                      {diagnosticInfo.renderParity.candidateSfxCount ?? diagnosticInfo.renderParity.sfxCandidateCount ?? (diagnosticInfo.renderParity.candidateSfxTimeline?.length ?? 0)} SFX
                    </span>
                  </div>
                  <div className="bg-[var(--card)] p-1.5 rounded-lg border border-[var(--border)]">
                    <span className="text-[var(--muted-foreground)] block text-[9px] font-medium">Approved / Rendered</span>
                    <span className="font-bold text-[var(--primary)]">
                      {diagnosticInfo.renderParity.approvedSfxCount ?? diagnosticInfo.renderParity.sfxApprovedCount ?? (diagnosticInfo.renderParity.approvedSfxTimeline?.length ?? 0)} / {diagnosticInfo.renderParity.renderedSfxCount ?? 0}
                    </span>
                  </div>
                  <div className="bg-[var(--card)] p-1.5 rounded-lg border border-[var(--border)]">
                    <span className="text-[var(--muted-foreground)] block text-[9px] font-medium">Density Actual</span>
                    <span className="font-bold text-[var(--fg-app)]">
                      {diagnosticInfo.renderParity.sfxDensityActual || `${diagnosticInfo.renderParity.renderedSfxCount ?? 0} SFX`}
                    </span>
                  </div>
                  <div className="bg-[var(--card)] p-1.5 rounded-lg border border-[var(--border)]">
                    <span className="text-[var(--muted-foreground)] block text-[9px] font-medium">Audible Count</span>
                    <span className="font-bold text-[var(--fg-app)]">
                      {diagnosticInfo.renderParity.audibleSfxCount !== undefined
                        ? `${diagnosticInfo.renderParity.audibleSfxCount} SFX`
                        : 'Unverified'}
                    </span>
                  </div>
                </div>

                {/* SFX Audibility Engine Probe */}
                <div className="text-[9.5px] bg-[var(--card)] p-2.5 rounded-lg border border-[var(--border)] space-y-1.5 font-mono text-[var(--fg-app)]">
                  <span className="font-semibold block text-[10px] text-[var(--fg-app)]">SFX Audibility Engine Probe:</span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-1 text-[9px]">
                    <div>Mix Graph Applied: <span className="font-bold text-[var(--fg-app)]">{diagnosticInfo.renderParity.sfxMixGraphApplied ? 'TRUE' : 'FALSE'}</span></div>
                    <div>Audio Analysis Status: <span className="font-bold text-[var(--fg-app)]">{diagnosticInfo.renderParity.sfxAudioAnalysisStatus || 'N/A'}</span></div>
                    <div>Audibility Method: <span className="font-bold text-[var(--primary)]">{diagnosticInfo.renderParity.sfxAudibilityMethod || 'integrated_mix_volume_probe'}</span></div>
                    <div>Confidence Score: <span className="font-bold text-[var(--primary)]">{diagnosticInfo.renderParity.sfxAudibilityConfidence || 'unverified_stem_mix'}</span></div>
                  </div>
                </div>
              </div>

              {/* Talking-Head Motion & Pixel-Diff Frame QA */}
              <div className="alco-panel space-y-2 text-[11px]">
                <div className="flex items-center justify-between flex-wrap gap-1 font-bold text-[var(--fg-app)]">
                  <span className="flex items-center gap-1.5">
                    <UserCheck className="w-3.5 h-3.5 text-[var(--success)]" />
                    <span>Talking-Head Motion & Pixel-Diff Frame QA</span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`px-2 py-0.5 rounded text-[9px] font-mono font-bold border ${
                        diagnosticInfo.renderParity.finalFrameAuditPassed
                          ? 'alco-status-success'
                          : 'alco-status-error'
                      }`}
                    >
                      Frame QA: {diagnosticInfo.renderParity.finalFrameAuditPassed ? 'PASSED' : 'FLAGGED'}
                    </span>
                    <span className="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold bg-blue-500/10 text-[var(--primary)] border border-blue-500/30">
                      Profile: {diagnosticInfo.renderParity.talkingHeadMotionProfile?.toUpperCase() || 'HOOK'}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[10px]">
                  <div className="bg-[var(--card)] p-1.5 rounded-lg border border-[var(--border)]">
                    <span className="text-[var(--muted-foreground)] block text-[9px] font-medium">Scale Range</span>
                    <span className="font-bold text-[var(--fg-app)]">
                      {diagnosticInfo.renderParity.talkingHeadScaleStart !== undefined && diagnosticInfo.renderParity.talkingHeadScaleEnd !== undefined
                        ? `${diagnosticInfo.renderParity.talkingHeadScaleStart.toFixed(2)}x → ${diagnosticInfo.renderParity.talkingHeadScaleEnd.toFixed(2)}x`
                        : 'NOT_VERIFIED'}
                    </span>
                  </div>
                  <div className="bg-[var(--card)] p-1.5 rounded-lg border border-[var(--border)]">
                    <span className="text-[var(--muted-foreground)] block text-[9px] font-medium">Eyeline Target</span>
                    <span className="font-bold text-[var(--success)]">
                      {diagnosticInfo.renderParity.talkingHeadEyelineTarget !== undefined
                        ? `${diagnosticInfo.renderParity.talkingHeadEyelineTarget}% (Upper Third)`
                        : 'NOT_VERIFIED'}
                    </span>
                  </div>
                  <div className="bg-[var(--card)] p-1.5 rounded-lg border border-[var(--border)]">
                    <span className="text-[var(--muted-foreground)] block text-[9px] font-medium">Raw Frame Buffers</span>
                    <span className={`font-bold ${diagnosticInfo.renderParity.frameSamplingFailed ? 'text-[var(--error)]' : 'text-[var(--fg-app)]'}`}>
                      {diagnosticInfo.renderParity.rawFrameBufferCount ?? diagnosticInfo.renderParity.sampledFrameCount ?? 0} / {diagnosticInfo.renderParity.expectedRawFrameBufferCount ?? 5}
                    </span>
                  </div>
                  <div className="bg-[var(--card)] p-1.5 rounded-lg border border-[var(--border)]">
                    <span className="text-[var(--muted-foreground)] block text-[9px] font-medium">Pixel Difference</span>
                    <span className={`font-bold ${diagnosticInfo.renderParity.visualChangeDetectedByPixelDiff ? 'text-[var(--primary)]' : 'text-[var(--error)]'}`}>
                      {diagnosticInfo.renderParity.averageFrameDifference !== undefined
                        ? `Avg: ${diagnosticInfo.renderParity.averageFrameDifference}% (Min: ${diagnosticInfo.renderParity.minFrameDifference}%)`
                        : 'NOT_VERIFIED'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Creative Quality & SFX Parity Gate */}
              <div className="alco-panel space-y-2 text-[11px]">
                <div className="flex items-center justify-between flex-wrap gap-1 font-bold text-[var(--fg-app)]">
                  <span className="flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-[var(--warning)]" />
                    <span>Creative Quality & SFX Parity Gate</span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`px-2 py-0.5 rounded text-[9px] font-mono font-bold border ${
                        diagnosticInfo.renderParity.creativeGatePassed === undefined
                          ? 'alco-status-warning'
                          : diagnosticInfo.renderParity.creativeGatePassed
                          ? 'alco-status-success'
                          : 'alco-status-error'
                      }`}
                    >
                      Grade: {diagnosticInfo.renderParity.creativeGrade || 'N/A'} ({diagnosticInfo.renderParity.creativeEditingScore ?? diagnosticInfo.renderParity.creativeAuditScore ?? 'NOT_VERIFIED'}/100)
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded text-[9px] font-mono font-bold border ${
                        diagnosticInfo.renderParity.sfxTimelineMatched === undefined
                          ? 'alco-status-warning'
                          : diagnosticInfo.renderParity.sfxTimelineMatched
                          ? 'alco-status-success'
                          : 'alco-status-error'
                      }`}
                    >
                      SFX Parity: {diagnosticInfo.renderParity.sfxTimelineMatched === undefined ? 'NOT_VERIFIED' : diagnosticInfo.renderParity.sfxTimelineMatched ? 'MATCHED' : 'DROPPED'}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[10px]">
                  <div className="bg-[var(--card)] p-1.5 rounded-lg border border-[var(--border)]">
                    <span className="text-[var(--muted-foreground)] block text-[9px] font-medium">SFX Quality</span>
                    <span className="font-bold text-[var(--primary)]">
                      {diagnosticInfo.renderParity.sfxQualityScore !== undefined ? `${diagnosticInfo.renderParity.sfxQualityScore} / 100` : 'NOT_VERIFIED'}
                    </span>
                  </div>
                  <div className="bg-[var(--card)] p-1.5 rounded-lg border border-[var(--border)]">
                    <span className="text-[var(--muted-foreground)] block text-[9px] font-medium">B-Roll Relevance</span>
                    <span className="font-bold text-[var(--primary)]">
                      {diagnosticInfo.renderParity.brollRelevanceScore !== undefined ? `${diagnosticInfo.renderParity.brollRelevanceScore} / 100` : 'NOT_VERIFIED'}
                    </span>
                  </div>
                  <div className="bg-[var(--card)] p-1.5 rounded-lg border border-[var(--border)]">
                    <span className="text-[var(--muted-foreground)] block text-[9px] font-medium">Rhythm Quality</span>
                    <span className="font-bold text-[var(--primary)]">
                      {diagnosticInfo.renderParity.rhythmQualityScore !== undefined ? `${diagnosticInfo.renderParity.rhythmQualityScore} / 100` : 'NOT_VERIFIED'}
                    </span>
                  </div>
                  <div className="bg-[var(--card)] p-1.5 rounded-lg border border-[var(--border)]">
                    <span className="text-[var(--muted-foreground)] block text-[9px] font-medium">Caption Polish</span>
                    <span className="font-bold text-[var(--primary)]">
                      {diagnosticInfo.renderParity.captionPolishScore !== undefined ? `${diagnosticInfo.renderParity.captionPolishScore} / 100` : 'NOT_VERIFIED'}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </details>
    </div>
  );
};
