import { useState } from 'react';
import { Eye, HelpCircle, Lock, Sparkles } from 'lucide-react';

export function Header({
  highClarity,
  onToggleClarity,
  onOpenHelp,
  onLoadDemo,
  isDemo,
  timings,
}) {
  const [showSessionInfo, setShowSessionInfo] = useState(false);

  return (
    <header className="ms-header glass-panel" data-testid="app-header">
      <div className="ms-brand-group">
        <div className="ms-logo-lockup" aria-label="ModelScope Brand">
          {/* Custom SVG ModelScope Gradient Ribbon Logo (Cyan -> Blue -> Violet -> Pink -> Peach) */}
          <svg
            className="ms-logo-svg"
            viewBox="0 0 68 58"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
          >
            <defs>
              <linearGradient
                id="modelscope-logo-gradient"
                x1="4"
                y1="50"
                x2="64"
                y2="8"
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0%" stopColor="#22D3EE" />
                <stop offset="26%" stopColor="#60A5FA" />
                <stop offset="54%" stopColor="#A855F7" />
                <stop offset="79%" stopColor="#EC4899" />
                <stop offset="100%" stopColor="#FB923C" />
              </linearGradient>
            </defs>
            <path
              d="M9 47L19.2 14.5C20.5 10.3 26.3 10.1 28 14.1L34 28.4L40 14.1C41.7 10.1 47.5 10.3 48.8 14.5L59 47"
              stroke="url(#modelscope-logo-gradient)"
              strokeWidth="10.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span className="ms-wordmark" data-testid="brand-wordmark">
            ModelScope
          </span>
        </div>

        <div className="ms-brand-divider" aria-hidden="true" />

        <div className="ms-title-stack">
          <h1 className="ms-studio-title">ML Evaluation Studio</h1>
          <p className="ms-studio-subtitle">Evaluate • Compare • Analyze • Understand</p>
        </div>
      </div>

      <div className="ms-header-actions">
        <div
          className="ms-privacy-pill"
          title="100% browser-local execution: no dataset uploads, no external servers, no telemetry."
          data-testid="privacy-indicator"
        >
          <Lock size={14} aria-hidden="true" />
          <span>Local analysis • Private</span>
        </div>

        <button
          type="button"
          className="ms-demo-btn"
          onClick={onLoadDemo}
          data-testid="load-demo-btn"
          title="Load synthetic 12,000-sample multi-class benchmark dataset"
        >
          <Sparkles size={14} aria-hidden="true" />
          <span>{isDemo ? 'Reload Demo Dataset' : 'Load Demo Dataset'}</span>
        </button>

        <button
          type="button"
          className="ms-demo-btn"
          onClick={onToggleClarity}
          aria-pressed={highClarity}
          aria-label="Glass Clarity: toggle high-clarity frosted surface mode"
          data-testid="glass-clarity-btn"
          title={
            highClarity
              ? 'Glass Clarity: High-Clarity surfaces active (click for Liquid Glass translucency)'
              : 'Glass Clarity: Toggle higher-opacity frosted card surfaces for extra contrast'
          }
        >
          <Eye size={14} aria-hidden="true" />
          <span>Glass Clarity</span>
        </button>

        <button
          type="button"
          className="ms-icon-circle-btn"
          onClick={onOpenHelp}
          aria-label="Open documentation and metric definitions"
          data-testid="help-btn"
          title="Documentation, Zero-Division Policy & CSV Format"
        >
          <HelpCircle size={18} aria-hidden="true" />
        </button>

        <div style={{ position: 'relative' }}>
          <button
            type="button"
            className="ms-avatar-badge"
            onClick={() => setShowSessionInfo((s) => !s)}
            aria-label="View local session performance timings"
            title="Local Session & Performance Metrics"
          >
            MS
          </button>
          {showSessionInfo && (
            <div
              className="ms-export-dropdown"
              style={{ top: 'calc(100% + 8px)', bottom: 'auto', width: 255 }}
              role="dialog"
              aria-label="Local session performance summary"
            >
              <div style={{ padding: '6px 8px', fontSize: '0.75rem', lineHeight: 1.45 }}>
                <div style={{ fontWeight: 800, marginBottom: 4 }}>Local-First Session</div>
                <div>CSV Import: {timings?.importTimeMs ?? 0} ms</div>
                <div>Model A Eval: {timings?.evalATimeMs ?? 0} ms</div>
                <div>Model B Eval: {timings?.evalBTimeMs ?? 0} ms</div>
                <div>Comparison: {timings?.comparisonTimeMs ?? 0} ms</div>
                <div style={{ color: '#64748b', marginTop: 4 }}>
                  Zero network calls • In-memory only
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
