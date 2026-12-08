import { useEffect, useState } from 'react';
import { useEvaluationStudio } from './hooks/useEvaluationStudio.js';
import { Header } from './components/Header.jsx';
import { Sidebar } from './components/Sidebar.jsx';
import { MetricCardsRow } from './components/MetricCardsRow.jsx';
import { UploadMappingCard } from './components/UploadMappingCard.jsx';
import { ConfusionMatrixCard } from './components/ConfusionMatrixCard.jsx';
import { PerClassMetricsCard } from './components/PerClassMetricsCard.jsx';
import { ErrorPreviewCard } from './components/ErrorPreviewCard.jsx';
import { ModelComparisonCard } from './components/ModelComparisonCard.jsx';
import { ClassDistributionCard } from './components/ClassDistributionCard.jsx';
import { BottomActionBar } from './components/BottomActionBar.jsx';
import { HelpModal } from './components/HelpModal.jsx';
import { OverviewStudio } from './views/OverviewStudio.jsx';
import { CompareStudio } from './views/CompareStudio.jsx';
import { ErrorExplorerStudio } from './views/ErrorExplorerStudio.jsx';
import { ReportsStudio } from './views/ReportsStudio.jsx';
import { generateCsvMetricsReport, generateJsonReport } from './engine/exporter.js';
import { triggerFileDownload } from './utils/formatters.js';

export default function App() {
  // Default active tab is 'evaluate', displaying the approved multi-panel dashboard layout
  const [activeTab, setActiveTab] = useState('evaluate');
  const [selectedModel, setSelectedModel] = useState('A');
  const [highClarity, setHighClarity] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  const studio = useEvaluationStudio();
  const {
    isProcessing,
    importProgress,
    importError,
    evaluationError,
    datasetMeta,
    mapping,
    mappingValidation,
    updateMappingField,
    confidenceFormatA,
    confidenceFormatB,
    updateConfidenceFormat,
    evaluation,
    executeEvaluation,
    handleFileUpload,
    loadDemoDataset,
  } = studio;

  const evalA = evaluation?.evalA || null;
  const evalB = evaluation?.evalB || null;
  const comparison = evaluation?.comparison || null;
  const alignment = evaluation?.alignment || null;
  const hasModelB = Boolean(evaluation?.hasModelB && evalB);

  // Reset selectedModel back to 'A' whenever Model B is unmapped
  useEffect(() => {
    if (!hasModelB && selectedModel === 'B') {
      setSelectedModel('A');
    }
  }, [hasModelB, selectedModel]);

  // Apply high-clarity attribute on document root
  useEffect(() => {
    document.documentElement.setAttribute('data-clarity', highClarity ? 'high' : 'liquid');
  }, [highClarity]);

  const handleQuickEvaluate = () => {
    executeEvaluation();
    setActiveTab('evaluate');
  };

  const handleQuickExportJson = () => {
    if (!evalA) return;
    const { content } = generateJsonReport({
      datasetMeta,
      mapping,
      alignment,
      evalA,
      evalB,
      comparison,
      insights: evaluation?.insights || [],
    });
    triggerFileDownload(content, 'modelscope-evaluation-report.json', 'application/json');
  };

  const handleQuickExportCsv = () => {
    if (!evalA) return;
    const { content } = generateCsvMetricsReport({ evalA, evalB, comparison });
    triggerFileDownload(content, 'modelscope-metrics-report.csv', 'text/csv;charset=utf-8');
  };

  return (
    <div className="ms-app-shell">
      {/* Decorative Pastel Silk Wave SVG Background matching approved UI reference */}
      <svg
        className="ms-ambient-wave"
        viewBox="0 0 1440 900"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="silk-a" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#DDD6FE" stopOpacity="0.55" />
            <stop offset="50%" stopColor="#FBCFE8" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#BAE6FD" stopOpacity="0.4" />
          </linearGradient>
          <linearGradient id="silk-b" x1="100%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FED7AA" stopOpacity="0.42" />
            <stop offset="55%" stopColor="#F5D0FE" stopOpacity="0.48" />
            <stop offset="100%" stopColor="#E0F2FE" stopOpacity="0.35" />
          </linearGradient>
        </defs>
        <path
          d="M0,120 C340,20 720,230 1080,90 C1250,25 1360,60 1440,110 L1440,0 L0,0 Z"
          fill="url(#silk-a)"
        />
        <path
          d="M0,760 C380,660 760,880 1180,730 C1310,680 1390,710 1440,740 L1440,900 L0,900 Z"
          fill="url(#silk-b)"
        />
      </svg>

      <Header
        highClarity={highClarity}
        onToggleClarity={() => setHighClarity((c) => !c)}
        onOpenHelp={() => setHelpOpen(true)}
        onLoadDemo={loadDemoDataset}
        isDemo={Boolean(datasetMeta?.isDemo)}
        timings={evaluation?.timings}
      />

      <div className="ms-body-layout">
        <Sidebar activeTab={activeTab} onSelectTab={setActiveTab} />

        <main className="ms-main-column">
          <MetricCardsRow evalA={evalA} comparison={comparison} />

          {activeTab === 'evaluate' && (
            <div className="ms-evaluate-bento" data-testid="evaluate-dashboard">
              <UploadMappingCard
                datasetMeta={datasetMeta}
                isProcessing={isProcessing}
                importProgress={importProgress}
                importError={importError}
                evaluationError={evaluationError}
                mapping={mapping}
                mappingValidation={mappingValidation}
                onUpdateMapping={updateMappingField}
                confidenceFormatA={confidenceFormatA}
                confidenceFormatB={confidenceFormatB}
                onUpdateConfidenceFormat={updateConfidenceFormat}
                onUploadFile={handleFileUpload}
                onLoadDemo={loadDemoDataset}
                alignment={alignment}
                evalA={evalA}
                evalB={evalB}
              />

              <div className="ms-center-stack">
                <ConfusionMatrixCard
                  evalA={evalA}
                  evalB={evalB}
                  selectedModel={selectedModel}
                  onSelectModel={setSelectedModel}
                  hasModelB={hasModelB}
                />

                <div className="ms-center-bottom-grid">
                  <PerClassMetricsCard
                    evalA={evalA}
                    evalB={evalB}
                    selectedModel={selectedModel}
                  />
                  <ErrorPreviewCard
                    evalA={evalA}
                    evalB={evalB}
                    selectedModel={selectedModel}
                    onOpenFullErrors={() => setActiveTab('errors')}
                  />
                </div>
              </div>

              <div className="ms-right-stack">
                <ModelComparisonCard
                  evalA={evalA}
                  evalB={evalB}
                  comparison={comparison}
                  onOpenCompareStudio={() => setActiveTab('compare')}
                />
                <ClassDistributionCard evalA={evalA} />
              </div>
            </div>
          )}

          {activeTab === 'overview' && (
            <OverviewStudio
              evaluation={evaluation}
              datasetMeta={datasetMeta}
              confidenceFormatA={confidenceFormatA}
              confidenceFormatB={confidenceFormatB}
              onUpdateConfidenceFormat={updateConfidenceFormat}
              onNavigate={setActiveTab}
            />
          )}

          {activeTab === 'compare' && (
            <CompareStudio
              evaluation={evaluation}
              onNavigateEvaluate={() => setActiveTab('evaluate')}
            />
          )}

          {activeTab === 'errors' && (
            <ErrorExplorerStudio
              evaluation={evaluation}
              selectedModel={selectedModel}
              onSelectModel={setSelectedModel}
            />
          )}

          {activeTab === 'reports' && (
            <ReportsStudio
              datasetMeta={datasetMeta}
              mapping={mapping}
              evaluation={evaluation}
            />
          )}
        </main>
      </div>

      <BottomActionBar
        canEvaluate={mappingValidation.valid}
        canCompare={Boolean(mappingValidation.canCompare && hasModelB)}
        hasEvaluation={Boolean(evalA)}
        totalSamples={evalA?.totalSamples || 0}
        isDemo={Boolean(datasetMeta?.isDemo)}
        isProcessing={isProcessing}
        onEvaluate={handleQuickEvaluate}
        onCompare={() => setActiveTab('compare')}
        onViewErrors={() => setActiveTab('errors')}
        onExportJson={handleQuickExportJson}
        onExportCsv={handleQuickExportCsv}
        onOpenReports={() => setActiveTab('reports')}
      />

      <HelpModal isOpen={helpOpen} onClose={() => setHelpOpen(false)} />
    </div>
  );
}
