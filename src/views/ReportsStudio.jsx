import { useMemo } from 'react';
import { Download, FileCode, FileSpreadsheet, Lock, ShieldCheck } from 'lucide-react';
import {
  generateCsvMetricsReport,
  generateErrorRowsCsv,
  generateJsonReport,
} from '../engine/exporter.js';
import { triggerFileDownload } from '../utils/formatters.js';

export function ReportsStudio({ datasetMeta, mapping, evaluation }) {
  const evalA = evaluation?.evalA;
  const evalB = evaluation?.evalB;
  const comparison = evaluation?.comparison;
  const alignment = evaluation?.alignment;
  const insights = evaluation?.insights || [];

  const jsonPreview = useMemo(() => {
    if (!evalA) return null;
    return generateJsonReport({
      datasetMeta,
      mapping,
      alignment,
      evalA,
      evalB,
      comparison,
      insights,
    });
  }, [datasetMeta, mapping, alignment, evalA, evalB, comparison, insights]);

  const csvPreview = useMemo(() => {
    if (!evalA) return null;
    return generateCsvMetricsReport({ evalA, evalB, comparison });
  }, [evalA, evalB, comparison]);

  if (!evalA || !jsonPreview || !csvPreview) {
    return (
      <section className="ms-card glass-panel">
        <h2 className="ms-card-title">Evaluation Reports</h2>
        <p className="ms-card-subtitle">Load and evaluate a dataset to generate downloadable reports.</p>
      </section>
    );
  }

  const handleDownloadJson = () => {
    const fresh = generateJsonReport({
      datasetMeta,
      mapping,
      alignment,
      evalA,
      evalB,
      comparison,
      insights,
    });
    triggerFileDownload(fresh.content, 'modelscope-evaluation-report.json', 'application/json');
  };

  const handleDownloadCsv = () => {
    const fresh = generateCsvMetricsReport({ evalA, evalB, comparison });
    triggerFileDownload(fresh.content, 'modelscope-metrics-report.csv', 'text/csv;charset=utf-8');
  };

  const handleExplicitErrorCsv = (ev) => {
    const { content } = generateErrorRowsCsv(ev.errors, ev.modelName);
    const slug = ev.modelName.toLowerCase().replace(/\s+/g, '-');
    triggerFileDownload(content, `modelscope-error-rows-${slug}.csv`, 'text/csv;charset=utf-8');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }} data-testid="reports-studio">
      <section className="ms-card glass-panel">
        <div className="ms-card-header">
          <div className="ms-card-title-group">
            <ShieldCheck size={19} color="#16a34a" aria-hidden="true" />
            <div>
              <h2 className="ms-card-title">Privacy-Safe Evaluation Report Exports</h2>
              <p className="ms-card-subtitle">
                Summary JSON and CSV exports include aggregate metrics, confusion matrices, and
                evaluation assumptions while omitting raw sample-level rows by default.
              </p>
            </div>
          </div>

          <span className="ms-badge badge-positive">
            JSON: {jsonPreview.generationTimeMs} ms • CSV: {csvPreview.generationTimeMs} ms
          </span>
        </div>

        <div className="ms-view-grid-2">
          <div className="ms-insight-card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <FileCode size={18} color="#7c3aed" />
              <strong style={{ fontSize: '0.88rem' }}>JSON Summary Report</strong>
            </div>
            <p style={{ margin: 0, fontSize: '0.75rem', color: '#475569', lineHeight: 1.45 }}>
              Includes dataset summary, model names, class supports, count &amp; row-normalized
              confusion matrices, overall &amp; per-class metrics, aligned model comparison deltas,
              rule-based insights, evaluation policies, and ISO-8601 timestamp.
            </p>
            <button
              type="button"
              className="ms-act-btn btn-evaluate"
              style={{ alignSelf: 'flex-start', marginTop: 'auto' }}
              onClick={handleDownloadJson}
              data-testid="reports-download-json-btn"
            >
              <Download size={15} />
              <span>Download JSON Report</span>
            </button>
          </div>

          <div className="ms-insight-card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <FileSpreadsheet size={18} color="#06b6d4" />
              <strong style={{ fontSize: '0.88rem' }}>CSV Metrics Report</strong>
            </div>
            <p style={{ margin: 0, fontSize: '0.75rem', color: '#475569', lineHeight: 1.45 }}>
              Includes model-level summary metrics (Accuracy, Macro, Weighted, Micro) and complete
              per-class confusion counts &amp; scores. Protected against spreadsheet formula
              injection (<code>=</code>, <code>+</code>, <code>-</code>, <code>@</code>, control
              tabs).
            </p>
            <button
              type="button"
              className="ms-act-btn btn-compare"
              style={{ alignSelf: 'flex-start', marginTop: 'auto' }}
              onClick={handleDownloadCsv}
              data-testid="reports-download-csv-btn"
            >
              <Download size={15} />
              <span>Download CSV Metrics Report</span>
            </button>
          </div>
        </div>

        {/* Separate Explicit Sample-Level Error Row Export */}
        <div
          style={{
            padding: '11px 14px',
            borderRadius: 13,
            background: 'rgba(254, 242, 242, 0.72)',
            border: '1px solid rgba(244, 63, 94, 0.25)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 10,
          }}
        >
          <div style={{ fontSize: '0.75rem', color: '#881337', maxWidth: 620 }}>
            <Lock size={13} style={{ verticalAlign: 'text-bottom', marginRight: 5 }} />
            <strong>Separate Sample-Level Error Log (Explicit Opt-In):</strong> Exports individual
            misclassified Sample IDs and labels with spreadsheet formula-injection sanitization.
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="ms-demo-btn"
              onClick={() => handleExplicitErrorCsv(evalA)}
              data-testid="reports-explicit-errors-a-btn"
            >
              Export Model A Errors ({evalA.errorCount.toLocaleString()})
            </button>
            {evalB && (
              <button
                type="button"
                className="ms-demo-btn"
                onClick={() => handleExplicitErrorCsv(evalB)}
                data-testid="reports-explicit-errors-b-btn"
              >
                Export Model B Errors ({evalB.errorCount.toLocaleString()})
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Live Preview of Summary JSON Report */}
      <section className="ms-card glass-panel">
        <h2 className="ms-card-title">JSON Summary Report Live Preview</h2>
        <pre className="ms-code-preview" data-testid="json-report-preview">
          {jsonPreview.content}
        </pre>
      </section>
    </div>
  );
}
