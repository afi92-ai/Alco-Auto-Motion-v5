import React, { Suspense, lazy, useState, useEffect } from 'react';
import { Header } from './components/Header';
import { Sidebar } from './components/Sidebar';
import { InputTab } from './components/InputTab';
import { ApiKeyModal } from './components/ApiKeyModal';
import { AlcoLicenseModal } from './components/AlcoLicenseModal';
import { ContentType, AlcoEditingProject, SampleVideoOption, UserProofAsset } from './types';
import { SAMPLE_VIDEOS } from './data/sampleVideos';
import { useAiWorkflow } from './hooks/useAiWorkflow';
import { useTheme } from './hooks/useTheme';
import { useAlcoLicense } from './hooks/useAlcoLicense';
import { ShieldCheck, RefreshCw } from 'lucide-react';

const AiAnalysisTab = lazy(() =>
  import('./components/AiAnalysisTab').then((module) => ({ default: module.AiAnalysisTab }))
);
const EditPlanTab = lazy(() =>
  import('./components/EditPlanTab').then((module) => ({ default: module.EditPlanTab }))
);
const ExportModal = lazy(() =>
  import('./components/ExportModal').then((module) => ({ default: module.ExportModal }))
);
const AiProcessingModal = lazy(() =>
  import('./components/AiProcessingModal').then((module) => ({ default: module.AiProcessingModal }))
);
const AiProposalModal = lazy(() =>
  import('./components/AiProposalModal').then((module) => ({ default: module.AiProposalModal }))
);

export default function App() {
  const { theme, setTheme, resolvedTheme } = useTheme();
  const {
    licenseStatus,
    isLoading: isLicenseLoading,
    isLicenseModalOpen,
    setIsLicenseModalOpen,
    refreshStatus: refreshLicenseStatus,
  } = useAlcoLicense();
  const [activeTab, setActiveTab] = useState<'input' | 'analysis' | 'edit_preview'>('input');
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState<boolean>(false);
  const [contentType, setContentType] = useState<ContentType>('education');
  const [rawScript, setRawScript] = useState<string>(SAMPLE_VIDEOS[0].rawTranscript);
  const [videoGoal, setVideoGoal] = useState<string>(SAMPLE_VIDEOS[0].goal);
  const [ctaText, setCtaText] = useState<string>(SAMPLE_VIDEOS[0].cta);
  const [selectedSampleId, setSelectedSampleId] = useState<string>(SAMPLE_VIDEOS[0].id);
  const [videoUrl, setVideoUrl] = useState<string>(SAMPLE_VIDEOS[0].videoUrl);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [uploadedUrl, setUploadedUrl] = useState<string | null>(null);
  const [videoDuration, setVideoDuration] = useState<number>(SAMPLE_VIDEOS[0].duration);
  const [videoMeta, setVideoMeta] = useState<{ width: number; height: number; aspect: string } | null>({
    width: 720,
    height: 1280,
    aspect: '9:16 Vertical (Optimized)',
  });
  const [userAssets, setUserAssets] = useState<UserProofAsset[]>([]);

  const handleAddUserAsset = (asset: Omit<UserProofAsset, 'id'>) => {
    const newAsset: UserProofAsset = {
      ...asset,
      id: `asset-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    };
    setUserAssets((prev) => [...prev, newAsset]);
  };

  const handleRemoveUserAsset = (id: string) => {
    setUserAssets((prev) => prev.filter((a) => a.id !== id));
  };

  const [project, setProject] = useState<AlcoEditingProject | null>(null);
  const [proposalProject, setProposalProject] = useState<AlcoEditingProject | null>(null);
  const [isProposalModalOpen, setIsProposalModalOpen] = useState<boolean>(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState<boolean>(false);
  const [isApiKeyModalOpen, setIsApiKeyModalOpen] = useState<boolean>(false);

  // Helper to handle custom file upload with safe object URL lifecycle & session storage
  const handleUploadCustomFile = (file: File) => {
    if (!file.type.startsWith('video/')) {
      alert('Format file tidak didukung. Mohon upload video format MP4/MOV/WebM.');
      return;
    }

    // Revoke previous object URL if one was created to prevent memory leaks
    if (uploadedUrl && uploadedUrl.startsWith('blob:')) {
      try {
        URL.revokeObjectURL(uploadedUrl);
      } catch (_) {}
    }

    const newObjUrl = URL.createObjectURL(file);
    setUploadedFile(file);
    setUploadedUrl(newObjUrl);
    setVideoFile(file);
    setVideoUrl(newObjUrl);
    setSelectedSampleId('custom');

    try {
      sessionStorage.setItem('alco_custom_video_name', file.name);
      sessionStorage.setItem('alco_custom_video_size', String(file.size));
    } catch (_) {}

    // Extract metadata from file
    const tempVideo = document.createElement('video');
    tempVideo.src = newObjUrl;
    tempVideo.preload = 'metadata';
    tempVideo.onloadedmetadata = () => {
      const dur = Math.round(tempVideo.duration * 10) / 10 || 25;
      setVideoDuration(dur);
      const w = tempVideo.videoWidth || 720;
      const h = tempVideo.videoHeight || 1280;
      const aspect = w < h ? '9:16 Vertical (Optimized)' : w === h ? '1:1 Square' : '16:9 Landscape';
      setVideoMeta({ width: w, height: h, aspect });
    };
  };

  // Helper to restore previously uploaded custom video
  const handleRestoreUploadedFile = () => {
    if (uploadedFile && uploadedUrl) {
      setVideoFile(uploadedFile);
      setVideoUrl(uploadedUrl);
      setSelectedSampleId('custom');
    }
  };

  // Helper to clear uploaded file and return to default sample
  const handleClearCustomUpload = () => {
    if (uploadedUrl && uploadedUrl.startsWith('blob:')) {
      try {
        URL.revokeObjectURL(uploadedUrl);
      } catch (_) {}
    }
    setUploadedFile(null);
    setUploadedUrl(null);
    handleSelectSample(SAMPLE_VIDEOS[0]);
  };

  // Helper to select sample preset
  const handleSelectSample = (sample: SampleVideoOption) => {
    setSelectedSampleId(sample.id);
    setVideoUrl(sample.videoUrl);
    setVideoFile(null);
    setVideoDuration(sample.duration);
    setContentType(sample.contentType);
    setRawScript(sample.rawTranscript);
    setVideoGoal(sample.goal);
    setCtaText(sample.cta);
    setVideoMeta({ width: 720, height: 1280, aspect: '9:16 Vertical (Optimized)' });
  };

  // Hook for AI Workflow & Real-Time Loading Management
  const {
    processingState,
    runAnalysis,
    retryLast,
    dismissError,
  } = useAiWorkflow({
    rawScript,
    videoDuration,
    contentType,
    videoGoal,
    ctaText,
    videoUrl,
    videoFile,
    userProofAssets: userAssets,
    onScriptExtracted: setRawScript,
    onSuccess: (newProject) => {
      // Ensure custom upload source is preserved if in custom mode
      if (selectedSampleId === 'custom' && uploadedUrl) {
        newProject.raw_video_url = uploadedUrl;
      }
      setProject(newProject);
      setProposalProject(newProject);
      // Open proposal summary review modal to give creator full transparency
      setIsProposalModalOpen(true);
    },
  });

  const handleApplyAiProposal = (acceptedProject: AlcoEditingProject) => {
    setProject(acceptedProject);
    setIsProposalModalOpen(false);
    setActiveTab('edit_preview');
  };

  // Batch 1: Helper to get active video source consistently across preview and export
  const getActiveVideoSource = (): string => {
    if (selectedSampleId === 'custom' && uploadedUrl) {
      return uploadedUrl;
    }
    return project?.raw_video_url || videoUrl;
  };

  const activeVideoUrl = getActiveVideoSource();
  const activeVideoFile = videoFile || uploadedFile;

  // ============================================================================
  // ALCO APP STANDARD v2.8 & ALCO LICENSE STANDARD v1.0: Startup License Gate
  // App Start → Load Stored License → Verify Signature → Match App ID/Device ID
  // → Check Expiration → Decide Access
  // Fresh Install + No License → Activation Screen Only (BLOKIR akses workspace)
  // ============================================================================
  if (isLicenseLoading) {
    return (
      <div className="h-screen w-screen bg-[var(--bg-app)] text-[var(--fg-app)] flex flex-col items-center justify-center p-6 select-none font-sans">
        <div className="flex flex-col items-center gap-4 text-center max-w-sm">
          <div className="w-14 h-14 rounded-2xl bg-blue-500/10 border border-blue-500/25 flex items-center justify-center text-blue-500 animate-pulse shadow-lg">
            <ShieldCheck className="w-7 h-7" />
          </div>
          <div>
            <h1 className="text-base font-bold tracking-tight text-[var(--fg-app)]">
              ALCO Auto Motion
            </h1>
            <p className="text-xs text-[var(--muted-foreground)] mt-1">
              Memverifikasi lisensi digital Ed25519 & Device ID...
            </p>
          </div>
          <div className="flex items-center gap-2 text-[11px] text-blue-400 font-mono mt-1">
            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            <span>ALCO License Gate (Master Standard)</span>
          </div>
        </div>
      </div>
    );
  }

  // If unactivated / invalid / expired, display Activation Screen Only and BLOCK workspace
  if (!licenseStatus?.active) {
    return (
      <div className="h-screen w-screen bg-[var(--bg-app)] text-[var(--fg-app)] flex flex-col items-center justify-center p-4 select-none font-sans relative overflow-hidden">
        <div className="absolute inset-0 pointer-events-none opacity-40 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-blue-900/20 via-transparent to-transparent" />
        <AlcoLicenseModal
          isOpen={true}
          isGate={true}
          onClose={() => {}}
          licenseStatus={licenseStatus}
          onRefreshStatus={refreshLicenseStatus}
        />
      </div>
    );
  }

  return (
    <div className="h-screen w-screen overflow-hidden bg-[var(--bg-app)] text-[var(--fg-app)] flex flex-col font-sans selection:bg-blue-600 selection:text-white">
      {/* Top Header */}
      <Header
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        hasPlan={!!project}
        isProcessing={processingState.isProcessing}
        onOpenApiKeyModal={() => setIsApiKeyModalOpen(true)}
        onOpenExportModal={() => setIsExportModalOpen(true)}
        onToggleMobileSidebar={() => setIsMobileSidebarOpen((prev) => !prev)}
        theme={theme}
        resolvedTheme={resolvedTheme}
        onThemeChange={setTheme}
        licenseStatus={licenseStatus}
        onOpenLicenseModal={() => setIsLicenseModalOpen(true)}
      />

      {/* Main Workspace Body with Sidebar Rail */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* Sidebar */}
        <Sidebar
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          hasPlan={!!project}
          isProcessing={processingState.isProcessing}
          onOpenApiKeyModal={() => setIsApiKeyModalOpen(true)}
          onOpenExportModal={() => setIsExportModalOpen(true)}
          isMobileOpen={isMobileSidebarOpen}
          onMobileClose={() => setIsMobileSidebarOpen(false)}
          licenseStatus={licenseStatus}
          onOpenLicenseModal={() => setIsLicenseModalOpen(true)}
        />

        {/* Main Workspace Content */}
        <main className="flex-1 min-w-0 overflow-y-auto alco-scrollbar p-4 md:p-6">
          {activeTab === 'input' && (
            <InputTab
              contentType={contentType}
              setContentType={setContentType}
              rawScript={rawScript}
              setRawScript={setRawScript}
              videoGoal={videoGoal}
              setVideoGoal={setVideoGoal}
              ctaText={ctaText}
              setCtaText={setCtaText}
              videoUrl={activeVideoUrl}
              videoFile={activeVideoFile}
              uploadedFile={uploadedFile}
              uploadedUrl={uploadedUrl}
              selectedSampleId={selectedSampleId}
              onSelectSample={handleSelectSample}
              onUploadCustomFile={handleUploadCustomFile}
              onRestoreUploadedFile={handleRestoreUploadedFile}
              videoDuration={videoDuration}
              setVideoDuration={setVideoDuration}
              videoMeta={videoMeta}
              setVideoMeta={setVideoMeta}
              userAssets={userAssets}
              onAddUserAsset={handleAddUserAsset}
              onRemoveUserAsset={handleRemoveUserAsset}
              onStartAnalysis={(sample) => runAnalysis(sample)}
              processingState={processingState}
              onOpenApiKeyModal={() => setIsApiKeyModalOpen(true)}
            />
          )}

          <Suspense fallback={null}>
            {activeTab === 'analysis' && (
              <AiAnalysisTab
                project={project}
                onProceedToPreview={() => setActiveTab('edit_preview')}
              />
            )}

            {activeTab === 'edit_preview' && project && (
              <EditPlanTab
                project={project}
                videoUrl={activeVideoUrl}
                onUpdateProject={setProject}
                onOpenExportModal={() => setIsExportModalOpen(true)}
                onRegenerateAll={() => runAnalysis()}
                onOpenProposalModal={() => {
                  setProposalProject(project);
                  setIsProposalModalOpen(true);
                }}
                isProcessing={processingState.isProcessing}
              />
            )}
          </Suspense>
        </main>
      </div>

      {/* Real-time Multi-Step AI Processing Modal */}
      <Suspense fallback={null}>
        {processingState.isProcessing && (
          <AiProcessingModal
            state={processingState}
            onRetry={retryLast}
            onClose={dismissError}
          />
        )}
      </Suspense>

      {/* Gemini BYO API Key Configuration Modal */}
      <ApiKeyModal
        isOpen={isApiKeyModalOpen}
        onClose={() => setIsApiKeyModalOpen(false)}
      />

      {/* AI Proposal Summary Modal (Transparency before Workspace) */}
      <Suspense fallback={null}>
        {isProposalModalOpen && (
          <AiProposalModal
            isOpen={isProposalModalOpen}
            project={proposalProject || project}
            onClose={() => {
              setIsProposalModalOpen(false);
              setActiveTab('edit_preview');
            }}
            onApplyDecisions={handleApplyAiProposal}
          />
        )}
      </Suspense>

      {/* Export Modal */}
      <Suspense fallback={null}>
        {project && isExportModalOpen && (
          <ExportModal
            isOpen={isExportModalOpen}
            onClose={() => setIsExportModalOpen(false)}
            project={project}
            videoUrl={activeVideoUrl}
            videoFile={activeVideoFile}
            onUpdateProject={setProject}
          />
        )}
      </Suspense>

      {/* Official ALCO App Standard v2.6 License Modal */}
      <AlcoLicenseModal
        isOpen={isLicenseModalOpen}
        onClose={() => setIsLicenseModalOpen(false)}
        licenseStatus={licenseStatus}
        onRefreshStatus={refreshLicenseStatus}
        isGate={false}
      />
    </div>
  );
}
