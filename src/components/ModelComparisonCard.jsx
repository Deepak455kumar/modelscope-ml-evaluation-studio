import { Scale } from 'lucide-react';
import { formatPct, formatScore } from '../utils/formatters.js';

export function ModelComparisonCard({ evalA, evalB, comparison, onOpenCompareStudio }) {
  const canCompare = Boolean(evalA && evalB && comparison);

  const rows = canCompare
    ? [
        {
          label: 'Accuracy',
          aVal: evalA.accuracy,
          bVal: evalB.accuracy,
          aText: formatPct(evalA.accuracy, 1),
          bText: formatPct(evalB.accuracy, 1),
        },
        {
          label: 'Precision (Macro)',
          aVal: evalA.macro.precision,
          bVal: evalB.macro.precision,
          aText: formatScore(evalA.macro.precision, 3),
          bText: formatScore(evalB.macro.precision, 3),
        },
        {
          label: 'Recall (Macro)',
          aVal: evalA.macro.recall,
          bVal: evalB.macro.recall,
          aText: formatScore(evalA.macro.recall, 3),
          bText: formatScore(evalB.macro.recall, 3),
        },
        {
          label: 'F1 Score (Macro)',
          aVal: evalA.macro.f1,
          bVal: evalB.macro.f1,
          aText: formatScore(evalA.macro.f1, 3),
          bText: formatScore(evalB.macro.f1, 3),
        },
        {
          label: 'F1 (Weighted)',
          aVal: evalA.weighted.f1,
          bVal: evalB.weighted.f1,
          aText: formatScore(evalA.weighted.f1, 3),
          bText: formatScore(evalB.weighted.f1, 3),
        },
      ]
    : [];

  return (
    <section
      className="ms-card glass-panel"
      aria-label="Model comparison overview"
      data-testid="model-comparison-card"
    >
      <div className="ms-card-header">
        <div className="ms-card-title-group">
          <Scale size={17} color="#7c3aed" aria-hidden="true" />
          <h2 className="ms-card-title">Model Comparison</h2>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: '0.73rem', fontWeight: 700 }}>
          <span>
            <span className="ms-class-dot" style={{ background: '#06b6d4' }} />
            Model A
          </span>
          <span>
            <span className="ms-class-dot" style={{ background: '#8b5cf6' }} />
            Model B
          </span>
        </div>
      </div>

      {!canCompare ? (
        <div
          style={{
            padding: '16px 12px',
            borderRadius: 12,
            background: 'rgba(243, 236, 255, 0.55)',
            fontSize: '0.78rem',
            color: '#475569',
            lineHeight: 1.45,
          }}
          data-testid="comparison-disabled-notice"
        >
          <strong>Model comparison disabled.</strong> Select a valid <em>Model B Prediction</em>{' '}
          column in Column Mapping to evaluate both models on an identical aligned sample set.
        </div>
      ) : (
        <>
          <div className="ms-comp-rows">
            {rows.map((r) => (
              <div key={r.label} className="ms-comp-row">
                <div className="ms-comp-metric-name">{r.label}</div>
                <div className="ms-comp-bars">
                  <div className="ms-bar-track" title={`Model A ${r.label}: ${r.aText}`}>
                    <div
                      className="ms-bar-fill-a"
                      style={{ width: `${Math.max(3, Math.round(r.aVal * 100))}%` }}
                    />
                  </div>
                  <div className="ms-bar-track" title={`Model B ${r.label}: ${r.bText}`}>
                    <div
                      className="ms-bar-fill-b"
                      style={{ width: `${Math.max(3, Math.round(r.bVal * 100))}%` }}
                    />
                  </div>
                </div>
                <div className="ms-comp-vals">
                  <span className="ms-comp-val-a">{r.aText}</span>
                  <span className="ms-comp-val-b">{r.bText}</span>
                </div>
              </div>
            ))}
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingTop: 4,
              fontSize: '0.72rem',
              color: '#64748b',
            }}
          >
            <span>{comparison.alignedSamples.toLocaleString()} aligned samples</span>
            <button
              type="button"
              className="ms-link-btn"
              onClick={onOpenCompareStudio}
              data-testid="open-compare-studio-link"
            >
              Deep Compare →
            </button>
          </div>
        </>
      )}
    </section>
  );
}
