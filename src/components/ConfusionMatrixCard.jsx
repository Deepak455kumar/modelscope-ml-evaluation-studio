import { useMemo, useState } from 'react';
import { Grid3X3, Info, Lightbulb, Target } from 'lucide-react';
import { DATASET_LIMITS } from '../engine/constants.js';

export function ConfusionMatrixCard({
  evalA,
  evalB,
  selectedModel,
  onSelectModel,
  hasModelB,
}) {
  const [displayMode, setDisplayMode] = useState('counts'); // 'counts' | 'rowPct'
  const [classLimit, setClassLimit] = useState('all'); // 'all' | '10' | '15'
  const [classSearch, setClassSearch] = useState('');
  const [hoveredCell, setHoveredCell] = useState(null);

  const activeEval = selectedModel === 'B' && evalB ? evalB : evalA;

  const visibleIndices = useMemo(() => {
    if (!activeEval || activeEval.isEmpty) return [];
    const { classes, perClass } = activeEval;
    let indices = classes.map((_, idx) => idx);

    if (classSearch.trim() !== '') {
      const q = classSearch.trim().toLowerCase();
      indices = indices.filter((idx) => classes[idx].toLowerCase().includes(q));
    }

    if (classLimit !== 'all') {
      const limitNum = Number(classLimit);
      const sortedBySupport = [...indices].sort(
        (i, j) => (perClass[j]?.support ?? 0) - (perClass[i]?.support ?? 0)
      );
      const topSet = new Set(sortedBySupport.slice(0, limitNum));
      indices = indices.filter((idx) => topSet.has(idx));
    }

    return indices;
  }, [activeEval, classLimit, classSearch]);

  if (!activeEval || activeEval.isEmpty) {
    return (
      <section className="ms-card glass-panel">
        <h2 className="ms-card-title">Confusion Matrix</h2>
        <p className="ms-card-subtitle">Upload and map valid prediction columns to view matrix.</p>
      </section>
    );
  }

  const { confusionMatrix, confusedPairs, totalSamples } = activeEval;
  const topError = confusedPairs[0] || null;
  const maxOffDiagonal = topError ? topError.count : 0;
  const manyClasses = confusionMatrix.labels.length > DATASET_LIMITS.MATRIX_COMFORTABLE_CLASSES;

  return (
    <section
      className="ms-card glass-panel"
      aria-label={`Confusion Matrix for ${activeEval.modelName}`}
      data-testid="confusion-matrix-card"
    >
      <div className="ms-card-header">
        <div className="ms-card-title-group">
          <Grid3X3 size={18} color="#9333ea" aria-hidden="true" />
          <h2 className="ms-card-title">Confusion Matrix — {activeEval.modelName}</h2>
          <span
            title="Rows represent Actual ground-truth classes; columns represent Predicted classes. Row % normalizes each cell by its Actual class support (zero_division=0)."
            style={{ display: 'inline-flex', color: '#64748b', cursor: 'help' }}
          >
            <Info size={14} aria-hidden="true" />
          </span>
        </div>

        <div className="ms-matrix-controls">
          <div className="ms-segmented" role="group" aria-label="Matrix value display mode">
            <button
              type="button"
              className={`ms-seg-btn ${displayMode === 'counts' ? 'is-active' : ''}`}
              onClick={() => setDisplayMode('counts')}
              data-testid="matrix-mode-counts"
            >
              Counts
            </button>
            <button
              type="button"
              className={`ms-seg-btn ${displayMode === 'rowPct' ? 'is-active' : ''}`}
              onClick={() => setDisplayMode('rowPct')}
              data-testid="matrix-mode-pct"
            >
              Row %
            </button>
          </div>

          {confusionMatrix.labels.length > 6 && (
            <select
              className="ms-select"
              style={{ width: 'auto', padding: '4px 8px', fontSize: '0.74rem' }}
              value={classLimit}
              onChange={(e) => setClassLimit(e.target.value)}
              aria-label="Filter number of displayed classes"
              data-testid="matrix-class-limit"
            >
              <option value="all">All ({confusionMatrix.labels.length})</option>
              <option value="10">Top 10 by Support</option>
              <option value="15">Top 15 by Support</option>
            </select>
          )}

          <select
            className="ms-select"
            style={{ width: 'auto', padding: '4px 10px', fontSize: '0.76rem' }}
            value={selectedModel}
            onChange={(e) => onSelectModel(e.target.value)}
            aria-label="Select model for confusion matrix"
            data-testid="matrix-model-select"
          >
            <option value="A">Model A</option>
            {hasModelB && <option value="B">Model B</option>}
          </select>
        </div>
      </div>

      {manyClasses && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <input
            type="search"
            className="ms-input"
            style={{ maxWidth: 220, padding: '4px 9px', fontSize: '0.75rem' }}
            placeholder="Filter class labels…"
            value={classSearch}
            onChange={(e) => setClassSearch(e.target.value)}
            aria-label="Filter confusion matrix class labels"
          />
          <span style={{ fontSize: '0.72rem', color: '#64748b' }}>
            Showing {visibleIndices.length} of {confusionMatrix.labels.length} classes (scroll matrix
            horizontally/vertically)
          </span>
        </div>
      )}

      <div className="ms-matrix-layout">
        <div>
          <div className="ms-matrix-axis-caption">Predicted</div>
          <div className="ms-matrix-wrapper">
            <div className="ms-matrix-y-caption">Actual</div>
            <div className="ms-matrix-scroll">
              <table className="ms-matrix-table" data-testid="confusion-matrix-table">
                <thead>
                  <tr>
                    <th scope="col" aria-label="Actual versus Predicted corner" />
                    {visibleIndices.map((cIdx) => (
                      <th key={confusionMatrix.labels[cIdx]} scope="col">
                        {confusionMatrix.labels[cIdx]}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {visibleIndices.map((rIdx) => {
                    const actualLabel = confusionMatrix.labels[rIdx];
                    return (
                      <tr key={actualLabel}>
                        <th scope="row" style={{ textAlign: 'right', paddingRight: 8 }}>
                          {actualLabel}
                        </th>
                        {visibleIndices.map((cIdx) => {
                          const predLabel = confusionMatrix.labels[cIdx];
                          const count = confusionMatrix.counts[rIdx][cIdx];
                          const rowPct = confusionMatrix.rowNormalizedPct[rIdx][cIdx];
                          const totalPct = totalSamples > 0 ? (count / totalSamples) * 100 : 0;
                          const isDiag = rIdx === cIdx;
                          const isPeakError =
                            !isDiag &&
                            topError &&
                            topError.rowIndex === rIdx &&
                            topError.colIndex === cIdx;

                          const intensity =
                            !isDiag && !isPeakError && maxOffDiagonal > 0
                              ? 0.35 + 0.45 * (count / maxOffDiagonal)
                              : 0.45;

                          const dynamicBg =
                            !isDiag && !isPeakError
                              ? {
                                  background:
                                    count > 0
                                      ? `rgba(224, 214, 255, ${intensity.toFixed(2)})`
                                      : 'rgba(241, 245, 249, 0.55)',
                                }
                              : undefined;

                          const cellDisplay =
                            displayMode === 'counts'
                              ? count.toLocaleString()
                              : `${rowPct.toFixed(1)}%`;

                          const tooltipText = `Actual ${actualLabel} → Predicted ${predLabel}: ${count.toLocaleString()} samples (${rowPct.toFixed(1)}% of Actual ${actualLabel}, ${totalPct.toFixed(1)}% of dataset)`;

                          return (
                            <td
                              key={`${actualLabel}-${predLabel}`}
                              className={`ms-matrix-cell ${isDiag ? 'is-diagonal' : ''} ${
                                isPeakError ? 'is-peak-error' : ''
                              }`}
                              style={dynamicBg}
                              title={tooltipText}
                              tabIndex={0}
                              data-testid={`matrix-cell-${rIdx}-${cIdx}`}
                              onMouseEnter={() =>
                                setHoveredCell({
                                  actualLabel,
                                  predLabel,
                                  count,
                                  rowPct,
                                  totalPct,
                                  isDiag,
                                })
                              }
                              onFocus={() =>
                                setHoveredCell({
                                  actualLabel,
                                  predLabel,
                                  count,
                                  rowPct,
                                  totalPct,
                                  isDiag,
                                })
                              }
                            >
                              {cellDisplay}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="ms-matrix-tooltip-bar" data-testid="matrix-cell-readout" style={{ marginTop: 6 }}>
            {hoveredCell ? (
              <span>
                <strong>
                  Actual {hoveredCell.actualLabel} → Predicted {hoveredCell.predLabel}:
                </strong>{' '}
                {hoveredCell.count.toLocaleString()} samples ({hoveredCell.rowPct.toFixed(1)}% of{' '}
                {hoveredCell.actualLabel} row • {hoveredCell.totalPct.toFixed(1)}% of total)
              </span>
            ) : (
              <span>Hover or focus any cell to inspect exact count and row-normalized percentage.</span>
            )}
          </div>
        </div>

        <div className="ms-matrix-insights">
          <div className="ms-callout-pink" data-testid="matrix-error-insight">
            <div className="ms-callout-title">
              <Target size={15} color="#db2777" aria-hidden="true" />
              <span>Error Insight</span>
            </div>
            <p className="ms-callout-body">
              {topError ? (
                <>
                  <strong>{topError.count.toLocaleString()}</strong> {topError.actual} samples were
                  misclassified as <strong>{topError.predicted}</strong> (
                  {topError.pctOfActualClass.toFixed(1)}% of all {topError.actual} samples).
                </>
              ) : (
                <>
                  Zero off-diagonal misclassifications across {totalSamples.toLocaleString()}{' '}
                  evaluated samples.
                </>
              )}
            </p>
          </div>

          <div className="ms-callout-peach">
            <div className="ms-callout-title">
              <Lightbulb size={15} color="#ea580c" aria-hidden="true" />
              <span>Suggestion</span>
            </div>
            <p className="ms-callout-body">
              {topError ? (
                <>
                  Check for feature overlap between <strong>{topError.actual}</strong> and{' '}
                  <strong>{topError.predicted}</strong> classes or inspect high-confidence errors in
                  Error Explorer.
                </>
              ) : (
                <>
                  Confirm evaluation split independence to ensure 100% accuracy reflects held-out
                  generalization.
                </>
              )}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
