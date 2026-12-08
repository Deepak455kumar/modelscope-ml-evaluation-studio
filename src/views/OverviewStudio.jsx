import { useMemo, useState } from 'react';
import { Activity, AlertTriangle, Clock, ShieldAlert, Sparkles } from 'lucide-react';
import { EChartBox } from '../components/EChartBox.jsx';
import { formatPct, formatScore } from '../utils/formatters.js';

export function OverviewStudio({
  evaluation,
  datasetMeta,
  confidenceFormatA,
  confidenceFormatB,
  onUpdateConfidenceFormat,
  onNavigate,
}) {
  const [confModel, setConfModel] = useState('A');

  const evalA = evaluation?.evalA;
  const evalB = evaluation?.evalB;
  const insights = evaluation?.insights || [];
  const alignment = evaluation?.alignment;
  const timings = evaluation?.timings;

  const activeConfEval = confModel === 'B' && evalB ? evalB : evalA;
  const conf = activeConfEval?.confidence;

  const confChartOption = useMemo(() => {
    if (!conf?.available || !conf.histogram?.length) return null;
    return {
      tooltip: {
        trigger: 'axis',
        renderMode: 'richText',
        confine: true,
        axisPointer: { type: 'shadow' },
      },
      legend: {
        top: 0,
        textStyle: { fontSize: 11, color: '#334155' },
      },
      grid: { left: 42, right: 16, top: 32, bottom: 28 },
      xAxis: {
        type: 'category',
        data: conf.histogram.map((b) => b.label),
        axisLabel: { fontSize: 10, color: '#475569' },
      },
      yAxis: {
        type: 'value',
        axisLabel: { fontSize: 10, color: '#475569' },
      },
      series: [
        {
          name: 'Correct Predictions',
          type: 'bar',
          stack: 'total',
          data: conf.histogram.map((b) => b.correctCount),
          itemStyle: { color: '#34d399', borderRadius: [0, 0, 0, 0] },
        },
        {
          name: 'Incorrect Predictions',
          type: 'bar',
          stack: 'total',
          data: conf.histogram.map((b) => b.incorrectCount),
          itemStyle: { color: '#f472b6', borderRadius: [4, 4, 0, 0] },
        },
      ],
    };
  }, [conf]);

  if (!evalA) {
    return (
      <section className="ms-card glass-panel">
        <h2 className="ms-card-title">Studio Overview</h2>
        <p className="ms-card-subtitle">
          Upload a prediction CSV and map columns in the Evaluate tab to inspect insights and
          confidence distributions.
        </p>
      </section>
    );
  }

  const activeFormat = confModel === 'B' ? confidenceFormatB : confidenceFormatA;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }} data-testid="overview-studio">
      {/* Deterministic Rule-Based Insights */}
      <section className="ms-card glass-panel" aria-label="Deterministic rule-based insights">
        <div className="ms-card-header">
          <div className="ms-card-title-group">
            <Sparkles size={18} color="#9333ea" aria-hidden="true" />
            <div>
              <h2 className="ms-card-title">Rule-Based Evaluation Insights</h2>
              <p className="ms-card-subtitle">
                Deterministic diagnostics derived strictly from computed confusion matrices &amp;
                class supports (not generative AI; no trained model runs inside ModelScope).
              </p>
            </div>
          </div>

          <button
            type="button"
            className="ms-link-btn"
            onClick={() => onNavigate('evaluate')}
          >
            Back to Dashboard →
          </button>
        </div>

        <div className="ms-insight-grid" data-testid="insights-grid">
          {insights.map((ins) => (
            <article key={ins.id} className="ms-insight-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                <span className={`ms-badge badge-${ins.severity}`}>{ins.category}</span>
              </div>
              <h3 style={{ margin: '0 0 4px', fontSize: '0.84rem', color: '#1e1b4b' }}>
                {ins.title}
              </h3>
              <p style={{ margin: '0 0 6px', fontSize: '0.76rem', color: '#334155', lineHeight: 1.45 }}>
                {ins.message}
              </p>
              <p style={{ margin: 0, fontSize: '0.72rem', color: '#64748b' }}>
                <strong>Action:</strong> {ins.suggestion}
              </p>
            </article>
          ))}
        </div>
      </section>

      <div className="ms-view-grid-2">
        {/* Complete Averaging Matrix (Macro, Weighted, Micro) */}
        <section className="ms-card glass-panel" aria-label="Averaging methodology breakdown">
          <div className="ms-card-title-group">
            <Activity size={17} color="#06b6d4" aria-hidden="true" />
            <h2 className="ms-card-title">Complete Averaging Matrix (zero_division=0)</h2>
          </div>
          <p className="ms-card-subtitle">
            Macro weights all {evalA.classes.length} classes equally; Weighted scales by ground-truth
            support; Micro pools global TP, FP, and FN counts.
          </p>

          <div className="ms-table-wrap">
            <table className="ms-table" data-testid="averaging-matrix-table">
              <thead>
                <tr>
                  <th scope="col">Model &amp; Averaging</th>
                  <th scope="col">Precision</th>
                  <th scope="col">Recall</th>
                  <th scope="col">F1 Score</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Model A — Macro</td>
                  <td>{formatScore(evalA.macro.precision, 4)}</td>
                  <td>{formatScore(evalA.macro.recall, 4)}</td>
                  <td>{formatScore(evalA.macro.f1, 4)}</td>
                </tr>
                <tr>
                  <td>Model A — Weighted</td>
                  <td>{formatScore(evalA.weighted.precision, 4)}</td>
                  <td>{formatScore(evalA.weighted.recall, 4)}</td>
                  <td>{formatScore(evalA.weighted.f1, 4)}</td>
                </tr>
                <tr>
                  <td>Model A — Micro</td>
                  <td>{formatScore(evalA.micro.precision, 4)}</td>
                  <td>{formatScore(evalA.micro.recall, 4)}</td>
                  <td>{formatScore(evalA.micro.f1, 4)}</td>
                </tr>
                {evalB && (
                  <>
                    <tr className="ms-subsummary-row">
                      <td>Model B — Macro</td>
                      <td>{formatScore(evalB.macro.precision, 4)}</td>
                      <td>{formatScore(evalB.macro.recall, 4)}</td>
                      <td>{formatScore(evalB.macro.f1, 4)}</td>
                    </tr>
                    <tr className="ms-subsummary-row">
                      <td>Model B — Weighted</td>
                      <td>{formatScore(evalB.weighted.precision, 4)}</td>
                      <td>{formatScore(evalB.weighted.recall, 4)}</td>
                      <td>{formatScore(evalB.weighted.f1, 4)}</td>
                    </tr>
                    <tr className="ms-subsummary-row">
                      <td>Model B — Micro</td>
                      <td>{formatScore(evalB.micro.precision, 4)}</td>
                      <td>{formatScore(evalB.micro.recall, 4)}</td>
                      <td>{formatScore(evalB.micro.f1, 4)}</td>
                    </tr>
                  </>
                )}
              </tbody>
            </table>
          </div>

          <div
            style={{
              marginTop: 'auto',
              padding: '9px 11px',
              borderRadius: 11,
              background: 'rgba(241, 245, 249, 0.72)',
              fontSize: '0.74rem',
              color: '#334155',
              display: 'flex',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 8,
            }}
          >
            <span>
              <Clock size={13} style={{ verticalAlign: 'text-bottom', marginRight: 4 }} />
              Import: <strong>{timings?.importTimeMs ?? 0} ms</strong> • Eval:{' '}
              <strong>{timings?.totalPipelineMs ?? 0} ms</strong>
            </span>
            <span>
              Aligned Rows:{' '}
              <strong>{(alignment?.evaluatedAlignedRows ?? 0).toLocaleString()}</strong> /{' '}
              {(alignment?.totalCsvDataRows ?? 0).toLocaleString()}
              {datasetMeta?.isDemo ? ' (Synthetic Demo)' : ''}
            </span>
          </div>
        </section>

        {/* Confidence Analysis Studio */}
        <section
          className="ms-card glass-panel"
          aria-label="Prediction confidence analysis"
          data-testid="confidence-analysis-card"
        >
          <div className="ms-card-header">
            <div className="ms-card-title-group">
              <ShieldAlert size={17} color="#ec4899" aria-hidden="true" />
              <h2 className="ms-card-title">Confidence Analysis ({activeConfEval.modelName})</h2>
            </div>

            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              {evalB && (
                <select
                  className="ms-select"
                  style={{ width: 'auto', padding: '4px 8px', fontSize: '0.74rem' }}
                  value={confModel}
                  onChange={(e) => setConfModel(e.target.value)}
                  aria-label="Select model for confidence analysis"
                >
                  <option value="A">Model A</option>
                  <option value="B">Model B</option>
                </select>
              )}

              <select
                className="ms-select"
                style={{ width: 'auto', padding: '4px 8px', fontSize: '0.74rem' }}
                value={activeFormat}
                onChange={(e) => onUpdateConfidenceFormat(confModel, e.target.value)}
                aria-label="Select confidence numeric format"
                data-testid="overview-conf-format-select"
              >
                <option value="auto">Auto Scale</option>
                <option value="decimal">0–1 Decimal</option>
                <option value="percentage">0–100%</option>
              </select>
            </div>
          </div>

          {!conf?.available ? (
            <div
              style={{
                padding: '16px 14px',
                borderRadius: 12,
                background: conf?.requiresExplicitSelection
                  ? 'rgba(254, 243, 199, 0.85)'
                  : 'rgba(241, 245, 249, 0.78)',
                border: conf?.requiresExplicitSelection
                  ? '1px solid rgba(245, 158, 11, 0.35)'
                  : 'none',
                fontSize: '0.78rem',
                color: conf?.requiresExplicitSelection ? '#92400e' : '#475569',
                lineHeight: 1.5,
              }}
              data-testid="confidence-unavailable-msg"
            >
              {conf?.requiresExplicitSelection ? (
                <>
                  <strong>Explicit confidence scale required.</strong> {conf.ambiguityMessage}
                </>
              ) : (
                <>
                  <strong>Confidence analysis unavailable.</strong> Map a valid numeric confidence
                  column (0–1 decimal or 0–100 percentage) in Column Mapping to inspect correct vs.
                  incorrect confidence distributions.
                </>
              )}
              {conf?.invalidCount > 0 && (
                <div style={{ marginTop: 6, color: '#9f1239', fontWeight: 700 }}>
                  Rejected {conf.invalidCount} out-of-range or non-numeric confidence value(s).
                </div>
              )}
            </div>
          ) : (
            <>
              <div className="ms-view-grid-3">
                <div className="ms-insight-card" style={{ padding: '8px 10px' }}>
                  <div style={{ fontSize: '0.7rem', color: '#64748b', fontWeight: 700 }}>
                    Mean Confidence
                  </div>
                  <div style={{ fontSize: '1.1rem', fontWeight: 800 }}>
                    {formatScore(conf.meanConfidence, 3)}
                  </div>
                  <div style={{ fontSize: '0.68rem', color: '#64748b' }}>
                    Scale: {conf.resolvedScale}
                  </div>
                </div>

                <div className="ms-insight-card" style={{ padding: '8px 10px' }}>
                  <div style={{ fontSize: '0.7rem', color: '#15803d', fontWeight: 700 }}>
                    Correct Mean
                  </div>
                  <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#166534' }}>
                    {conf.meanCorrectConfidence !== null
                      ? formatScore(conf.meanCorrectConfidence, 3)
                      : 'N/A'}
                  </div>
                  <div style={{ fontSize: '0.68rem', color: '#64748b' }}>
                    {conf.correctWithConfidenceCount.toLocaleString()} correct
                  </div>
                </div>

                <div className="ms-insight-card" style={{ padding: '8px 10px' }}>
                  <div style={{ fontSize: '0.7rem', color: '#be123c', fontWeight: 700 }}>
                    Incorrect Mean
                  </div>
                  <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#9f1239' }}>
                    {conf.meanIncorrectConfidence !== null
                      ? formatScore(conf.meanIncorrectConfidence, 3)
                      : 'N/A'}
                  </div>
                  <div style={{ fontSize: '0.68rem', color: '#64748b' }}>
                    {conf.highConfidenceErrorCount.toLocaleString()} errors ≥ 0.80
                  </div>
                </div>
              </div>

              {(conf.isAmbiguousScale || conf.invalidCount > 0) && (
                <div className="ms-validation-status is-warn">
                  <AlertTriangle size={14} style={{ flexShrink: 0, marginTop: 1 }} />
                  <span>
                    {conf.isAmbiguousScale
                      ? 'Confidence values contained only 0/1 integers; confirm Decimal [0–1] vs Percentage [0–100%] above. '
                      : ''}
                    {conf.invalidCount > 0
                      ? `${conf.invalidCount} out-of-range confidence cell(s) were excluded.`
                      : ''}
                  </span>
                </div>
              )}

              <EChartBox
                option={confChartOption}
                height={180}
                ariaLabel="Confidence distribution histogram comparing correct and incorrect predictions"
              />

              <p style={{ margin: 0, fontSize: '0.7rem', color: '#64748b', lineHeight: 1.4 }}>
                Note: Top-1 predicted-class confidence is not assumed to be a calibrated probability
                distribution; ROC-AUC and calibration claims are intentionally omitted without full
                per-class probability vectors. Confidence covers{' '}
                {formatPct(conf.validCount / activeConfEval.totalSamples, 1)} of evaluated rows.
              </p>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
