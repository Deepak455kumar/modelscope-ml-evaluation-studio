import { useState } from 'react';
import { BarChart2 } from 'lucide-react';
import { formatScore, getClassColor } from '../utils/formatters.js';

export function PerClassMetricsCard({ evalA, evalB, selectedModel }) {
  const [showCounts, setShowCounts] = useState(false);
  const activeEval = selectedModel === 'B' && evalB ? evalB : evalA;

  if (!activeEval || activeEval.isEmpty) {
    return (
      <section className="ms-card glass-panel">
        <h2 className="ms-card-title">Per-Class Metrics</h2>
        <p className="ms-card-subtitle">No evaluated classes available.</p>
      </section>
    );
  }

  return (
    <section
      className="ms-card glass-panel"
      aria-label={`Per-class metrics for ${activeEval.modelName}`}
      data-testid="per-class-metrics-card"
    >
      <div className="ms-card-header">
        <div className="ms-card-title-group">
          <BarChart2 size={17} color="#8b5cf6" aria-hidden="true" />
          <h2 className="ms-card-title">Per-Class Metrics — {activeEval.modelName}</h2>
        </div>

        <button
          type="button"
          className="ms-link-btn"
          onClick={() => setShowCounts((s) => !s)}
          data-testid="toggle-ovr-counts-btn"
        >
          {showCounts ? 'Compact View' : 'Show TP/FP/FN/TN'}
        </button>
      </div>

      <div className="ms-table-wrap" style={{ maxHeight: 245, overflowY: 'auto' }}>
        <table className="ms-table">
          <thead>
            <tr>
              <th scope="col">Class</th>
              <th scope="col">Precision</th>
              <th scope="col">Recall</th>
              <th scope="col">F1 Score</th>
              <th scope="col">Support</th>
              {showCounts && (
                <>
                  <th scope="col">TP</th>
                  <th scope="col">FP</th>
                  <th scope="col">FN</th>
                  <th scope="col">TN</th>
                </>
              )}
            </tr>
          </thead>
          <tbody>
            {activeEval.perClass.map((cls, idx) => (
              <tr key={cls.className}>
                <td>
                  <span
                    className="ms-class-dot"
                    style={{ backgroundColor: getClassColor(idx) }}
                    aria-hidden="true"
                  />
                  <span>{cls.className}</span>
                </td>
                <td title={cls.precisionUndefined ? '0/0 resolved to 0.000 (zero_division=0)' : undefined}>
                  {formatScore(cls.precision, 3)}
                </td>
                <td title={cls.recallUndefined ? '0/0 resolved to 0.000 (zero_division=0)' : undefined}>
                  {formatScore(cls.recall, 3)}
                </td>
                <td>{formatScore(cls.f1, 3)}</td>
                <td>{cls.support.toLocaleString()}</td>
                {showCounts && (
                  <>
                    <td>{cls.tp.toLocaleString()}</td>
                    <td>{cls.fp.toLocaleString()}</td>
                    <td>{cls.fn.toLocaleString()}</td>
                    <td>{cls.tn.toLocaleString()}</td>
                  </>
                )}
              </tr>
            ))}

            <tr className="ms-summary-row" data-testid="macro-avg-row">
              <td>Macro Avg</td>
              <td>{formatScore(activeEval.macro.precision, 3)}</td>
              <td>{formatScore(activeEval.macro.recall, 3)}</td>
              <td>{formatScore(activeEval.macro.f1, 3)}</td>
              <td>{activeEval.totalSamples.toLocaleString()}</td>
              {showCounts && <td colSpan={4}>Unweighted mean across {activeEval.classes.length} classes</td>}
            </tr>

            <tr className="ms-subsummary-row" data-testid="weighted-avg-row">
              <td>Weighted Avg</td>
              <td>{formatScore(activeEval.weighted.precision, 3)}</td>
              <td>{formatScore(activeEval.weighted.recall, 3)}</td>
              <td>{formatScore(activeEval.weighted.f1, 3)}</td>
              <td>{activeEval.totalSamples.toLocaleString()}</td>
              {showCounts && <td colSpan={4}>Support-weighted mean</td>}
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  );
}
