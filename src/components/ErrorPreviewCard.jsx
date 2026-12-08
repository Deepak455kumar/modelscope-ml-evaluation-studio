import { Target } from 'lucide-react';

export function ErrorPreviewCard({ evalA, evalB, selectedModel, onOpenFullErrors }) {
  const activeEval = selectedModel === 'B' && evalB ? evalB : evalA;

  if (!activeEval || activeEval.isEmpty) {
    return (
      <section className="ms-card glass-panel">
        <h2 className="ms-card-title">Error Explorer</h2>
        <p className="ms-card-subtitle">No evaluated samples available.</p>
      </section>
    );
  }

  // Show top 5 errors prioritized by confidence descending if available, else row order
  const previewErrors = [...activeEval.errors]
    .sort((a, b) => {
      if (a.confidence !== null && b.confidence !== null) {
        return b.confidence - a.confidence;
      }
      return a.csvRowNumber - b.csvRowNumber;
    })
    .slice(0, 5);

  return (
    <section
      className="ms-card glass-panel"
      aria-label={`Error Explorer preview for ${activeEval.modelName}`}
      data-testid="error-preview-card"
    >
      <div className="ms-card-header">
        <div className="ms-card-title-group">
          <Target size={17} color="#ec4899" aria-hidden="true" />
          <h2 className="ms-card-title">Error Explorer ({activeEval.modelName})</h2>
        </div>

        <button
          type="button"
          className="ms-link-btn"
          onClick={onOpenFullErrors}
          data-testid="view-all-errors-btn"
        >
          View All ({activeEval.errorCount.toLocaleString()}) →
        </button>
      </div>

      {previewErrors.length === 0 ? (
        <p className="ms-card-subtitle" style={{ marginTop: 8 }}>
          Zero misclassified rows found for {activeEval.modelName}.
        </p>
      ) : (
        <div className="ms-table-wrap">
          <table className="ms-table">
            <thead>
              <tr>
                <th scope="col">#</th>
                <th scope="col">Actual</th>
                <th scope="col">Predicted</th>
                <th scope="col">Confidence</th>
              </tr>
            </thead>
            <tbody>
              {previewErrors.map((err, i) => (
                <tr key={`${err.sampleId}-${err.csvRowNumber}`}>
                  <td title={`Sample ID: ${err.sampleId}`}>{i + 1}</td>
                  <td>
                    <span className="ms-label-pill pill-actual">{err.actual}</span>
                  </td>
                  <td>
                    <span className="ms-label-pill pill-pred">{err.predicted}</span>
                  </td>
                  <td>
                    {err.confidence !== null ? (
                      <div className="ms-conf-cell">
                        <div className="ms-conf-bar" aria-hidden="true">
                          <div
                            className="ms-conf-fill"
                            style={{ width: `${Math.round(err.confidence * 100)}%` }}
                          />
                        </div>
                        <span>{err.confidence.toFixed(2)}</span>
                      </div>
                    ) : (
                      <span style={{ color: '#64748b', fontSize: '0.73rem' }}>Not provided</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
