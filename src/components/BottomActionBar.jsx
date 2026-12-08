import { useEffect, useRef, useState } from 'react';
import { BarChart3, CheckCircle2, ChevronDown, FileDown, Play, Scale, Zap } from 'lucide-react';

export function BottomActionBar({
  canEvaluate,
  canCompare,
  hasEvaluation,
  totalSamples,
  isDemo,
  isProcessing,
  onEvaluate,
  onCompare,
  onViewErrors,
  onExportJson,
  onExportCsv,
  onOpenReports,
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    const handleOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  return (
    <footer className="ms-action-bar glass-panel" data-testid="bottom-action-bar">
      <div className="ms-action-left">
        <Zap size={18} color="#ec4899" aria-hidden="true" />
        <span>Quick Actions</span>
      </div>

      <div className="ms-action-buttons">
        <button
          type="button"
          className="ms-act-btn btn-evaluate"
          disabled={!canEvaluate || isProcessing}
          onClick={onEvaluate}
          data-testid="action-evaluate-btn"
        >
          <Play size={15} fill="currentColor" aria-hidden="true" />
          <span>Evaluate Model</span>
        </button>

        <button
          type="button"
          className="ms-act-btn btn-compare"
          disabled={!canCompare || !hasEvaluation || isProcessing}
          onClick={onCompare}
          title={
            canCompare
              ? 'Open side-by-side Model A vs Model B comparison'
              : 'Map a valid Model B Prediction column to enable comparison'
          }
          data-testid="action-compare-btn"
        >
          <Scale size={15} aria-hidden="true" />
          <span>Compare Models</span>
        </button>

        <button
          type="button"
          className="ms-act-btn btn-errors"
          disabled={!hasEvaluation}
          onClick={onViewErrors}
          data-testid="action-errors-btn"
        >
          <BarChart3 size={15} aria-hidden="true" />
          <span>View Errors</span>
        </button>

        <div className="ms-export-menu-wrap" ref={menuRef}>
          <button
            type="button"
            className="ms-act-btn btn-export"
            disabled={!hasEvaluation}
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            onClick={() => setMenuOpen((o) => !o)}
            data-testid="action-export-btn"
          >
            <FileDown size={15} aria-hidden="true" />
            <span>Export Report</span>
            <ChevronDown size={14} aria-hidden="true" />
          </button>

          {menuOpen && (
            <div className="ms-export-dropdown" role="menu" data-testid="export-dropdown-menu">
              <button
                type="button"
                role="menuitem"
                className="ms-export-item"
                data-testid="menu-export-json"
                onClick={() => {
                  setMenuOpen(false);
                  onExportJson();
                }}
              >
                Download JSON Summary Report
              </button>
              <button
                type="button"
                role="menuitem"
                className="ms-export-item"
                data-testid="menu-export-csv"
                onClick={() => {
                  setMenuOpen(false);
                  onExportCsv();
                }}
              >
                Download CSV Metrics Report
              </button>
              <button
                type="button"
                role="menuitem"
                className="ms-export-item"
                data-testid="menu-open-reports"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenReports();
                }}
              >
                Open Reports Studio…
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="ms-ready-status" data-testid="status-bar-text">
        <CheckCircle2 size={17} color="#16a34a" aria-hidden="true" />
        <span>
          {isProcessing
            ? 'Processing dataset locally…'
            : hasEvaluation
              ? `Ready • ${totalSamples.toLocaleString()} samples loaded${isDemo ? ' (Demo)' : ''}`
              : 'Awaiting valid column mapping'}
        </span>
      </div>
    </footer>
  );
}
