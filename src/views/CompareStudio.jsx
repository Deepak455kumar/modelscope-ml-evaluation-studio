import { useMemo, useState } from 'react';
import { Award, CheckCircle2, Info, Scale } from 'lucide-react';
import { EChartBox } from '../components/EChartBox.jsx';
import { RANKING_METRICS } from '../engine/comparator.js';
import { formatPct, formatScore, formatSignedDelta } from '../utils/formatters.js';

export function CompareStudio({ evaluation, onNavigateEvaluate }) {
  const [rankingMetric, setRankingMetric] = useState('macroF1');
  const [classChartMetric, setClassChartMetric] = useState('f1'); // 'f1' | 'precision' | 'recall'

  const evalA = evaluation?.evalA;
  const evalB = evaluation?.evalB;
  const comparison = evaluation?.comparison;
  const alignment = evaluation?.alignment;

  const perClassOption = useMemo(() => {
    if (!comparison) return null;
    const items = comparison.perClassComparison.slice(0, 25);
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
      grid: { left: 46, right: 18, top: 32, bottom: 32 },
      xAxis: {
        type: 'category',
        data: items.map((c) => c.className),
        axisLabel: { fontSize: 11, color: '#1e1b4b' },
      },
      yAxis: {
        type: 'value',
        min: 0,
        max: 1,
        axisLabel: { fontSize: 10, color: '#64748b' },
      },
      series: [
        {
          name: 'Model A',
          type: 'bar',
          barMaxWidth: 26,
          data: items.map((c) => Number(c.modelA[classChartMetric].toFixed(4))),
          itemStyle: { color: '#06b6d4', borderRadius: [5, 5, 0, 0] },
        },
        {
          name: 'Model B',
          type: 'bar',
          barMaxWidth: 26,
          data: items.map((c) => Number(c.modelB[classChartMetric].toFixed(4))),
          itemStyle: { color: '#8b5cf6', borderRadius: [5, 5, 0, 0] },
        },
      ],
    };
  }, [comparison, classChartMetric]);

  if (!evalA || !evalB || !comparison) {
    return (
      <section className="ms-card glass-panel" data-testid="compare-studio-disabled">
        <div className="ms-card-title-group">
          <Scale size={18} color="#7c3aed" />
          <h2 className="ms-card-title">Model Comparison Unavailable</h2>
        </div>
        <p className="ms-card-subtitle" style={{ fontSize: '0.82rem', lineHeight: 1.5 }}>
          Fair side-by-side comparison requires valid predictions for both <strong>Model A</strong>{' '}
          and <strong>Model B</strong> on aligned ground-truth samples. Map a{' '}
          <em>Model B Prediction</em> column in the Evaluate panel to unlock model comparison.
        </p>
        <div>
          <button
            type="button"
            className="ms-act-btn btn-evaluate"
            onClick={onNavigateEvaluate}
          >
            Go to Column Mapping
          </button>
        </div>
      </section>
    );
  }

  const activeRank = comparison.rankingsByMetric[rankingMetric] || comparison.rankingsByMetric.macroF1;
  const activeMetricSpec =
    RANKING_METRICS.find((m) => m.id === rankingMetric) || RANKING_METRICS[0];

  const overallRows = [
    {
      metric: 'Accuracy',
      valA: formatPct(evalA.accuracy, 2),
      valB: formatPct(evalB.accuracy, 2),
      diff: formatSignedDelta(comparison.deltas.accuracyPp, 2, ' pp'),
      unitNote: 'Percentage points (pp), not relative %',
    },
    {
      metric: 'Macro Precision',
      valA: formatScore(evalA.macro.precision, 4),
      valB: formatScore(evalB.macro.precision, 4),
      diff: formatSignedDelta(comparison.deltas.macroPrecision, 4),
      unitNote: 'Decimal score difference',
    },
    {
      metric: 'Macro Recall',
      valA: formatScore(evalA.macro.recall, 4),
      valB: formatScore(evalB.macro.recall, 4),
      diff: formatSignedDelta(comparison.deltas.macroRecall, 4),
      unitNote: 'Decimal score difference',
    },
    {
      metric: 'Macro F1',
      valA: formatScore(evalA.macro.f1, 4),
      valB: formatScore(evalB.macro.f1, 4),
      diff: formatSignedDelta(comparison.deltas.macroF1, 4),
      unitNote: 'Decimal score difference',
    },
    {
      metric: 'Weighted F1',
      valA: formatScore(evalA.weighted.f1, 4),
      valB: formatScore(evalB.weighted.f1, 4),
      diff: formatSignedDelta(comparison.deltas.weightedF1, 4),
      unitNote: 'Support-weighted decimal score difference',
    },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }} data-testid="compare-studio">
      {/* Strict Sample Alignment & Metric Ranking Selector */}
      <section className="ms-card glass-panel">
        <div className="ms-card-header">
          <div className="ms-card-title-group">
            <Award size={18} color="#7c3aed" aria-hidden="true" />
            <div>
              <h2 className="ms-card-title">Fair Aligned Comparison &amp; Metric Ranking</h2>
              <p className="ms-card-subtitle">
                Both models evaluated on identical{' '}
                <strong>{comparison.alignedSamples.toLocaleString()}</strong> aligned samples
                {alignment?.excludedRowCount > 0
                  ? ` (${alignment.excludedRowCount} incomplete row(s) excluded: ${alignment.missingActualCount} missing actual, ${alignment.missingPredACount} missing Model A, ${alignment.missingPredBCount} missing Model B)`
                  : ' (100% complete row alignment)'}
                .
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <label htmlFor="ranking-metric-select" style={{ fontSize: '0.76rem', fontWeight: 700 }}>
              Rank Models By:
            </label>
            <select
              id="ranking-metric-select"
              data-testid="ranking-metric-select"
              className="ms-select"
              style={{ width: 'auto' }}
              value={rankingMetric}
              onChange={(e) => setRankingMetric(e.target.value)}
            >
              {RANKING_METRICS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="ms-view-grid-2">
          <div className="ms-insight-card" data-testid="ranking-result-banner">
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 4 }}>
              <CheckCircle2 size={16} color="#16a34a" />
              <span style={{ fontSize: '0.86rem', fontWeight: 800 }}>
                Selected Metric Leader ({activeRank.label}): {activeRank.leader}
              </span>
            </div>
            <p style={{ margin: '0 0 4px', fontSize: '0.77rem', color: '#334155' }}>
              Model A:{' '}
              <strong>
                {activeRank.unit === 'pp'
                  ? formatPct(activeRank.modelAValue, 2)
                  : formatScore(activeRank.modelAValue, 4)}
              </strong>{' '}
              vs Model B:{' '}
              <strong>
                {activeRank.unit === 'pp'
                  ? formatPct(activeRank.modelBValue, 2)
                  : formatScore(activeRank.modelBValue, 4)}
              </strong>{' '}
              (Δ A−B:{' '}
              <strong>
                {activeRank.unit === 'pp'
                  ? formatSignedDelta(activeRank.diff, 2, ' pp')
                  : formatSignedDelta(activeRank.diff, 4)}
              </strong>
              )
            </p>
            <p style={{ margin: 0, fontSize: '0.72rem', color: '#64748b' }}>
              {activeMetricSpec.description}
            </p>
          </div>

          <div className="ms-insight-card">
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
              <Info size={15} color="#7c3aed" />
              <span style={{ fontSize: '0.82rem', fontWeight: 800 }}>
                Why Rankings Can Differ Across Metrics
              </span>
            </div>
            <p style={{ margin: 0, fontSize: '0.75rem', color: '#334155', lineHeight: 1.45 }}>
              {comparison.rankingExplanation}
            </p>
          </div>
        </div>
      </section>

      <div className="ms-view-grid-2">
        {/* Overall Differences Table */}
        <section className="ms-card glass-panel" aria-label="Overall model metric differences">
          <h2 className="ms-card-title">Overall Performance Deltas (Model A − Model B)</h2>
          <div className="ms-table-wrap">
            <table className="ms-table" data-testid="overall-comparison-table">
              <thead>
                <tr>
                  <th scope="col">Metric</th>
                  <th scope="col">Model A</th>
                  <th scope="col">Model B</th>
                  <th scope="col">Difference (A − B)</th>
                  <th scope="col">Units</th>
                </tr>
              </thead>
              <tbody>
                {overallRows.map((r) => (
                  <tr key={r.metric}>
                    <td>{r.metric}</td>
                    <td>{r.valA}</td>
                    <td>{r.valB}</td>
                    <td style={{ fontWeight: 800 }}>{r.diff}</td>
                    <td style={{ fontSize: '0.71rem', color: '#64748b' }}>{r.unitNote}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Sample Agreement Summary */}
          <div className="ms-view-grid-2" style={{ marginTop: 6 }}>
            <div className="ms-insight-card" style={{ padding: '8px 10px' }}>
              <div style={{ fontSize: '0.71rem', color: '#64748b' }}>Both Models Correct</div>
              <div style={{ fontSize: '1rem', fontWeight: 800, color: '#166534' }}>
                {comparison.agreement.bothCorrect.toLocaleString()}
              </div>
            </div>
            <div className="ms-insight-card" style={{ padding: '8px 10px' }}>
              <div style={{ fontSize: '0.71rem', color: '#64748b' }}>Prediction Agreement Rate</div>
              <div style={{ fontSize: '1rem', fontWeight: 800 }}>
                {formatPct(comparison.agreement.predictionAgreementRate, 1)}
              </div>
            </div>
            <div className="ms-insight-card" style={{ padding: '8px 10px' }}>
              <div style={{ fontSize: '0.71rem', color: '#0f766e' }}>Only Model A Correct</div>
              <div style={{ fontSize: '1rem', fontWeight: 800, color: '#0f766e' }}>
                {comparison.agreement.onlyACorrect.toLocaleString()}
              </div>
            </div>
            <div className="ms-insight-card" style={{ padding: '8px 10px' }}>
              <div style={{ fontSize: '0.71rem', color: '#6d28d9' }}>Only Model B Correct</div>
              <div style={{ fontSize: '1rem', fontWeight: 800, color: '#6d28d9' }}>
                {comparison.agreement.onlyBCorrect.toLocaleString()}
              </div>
            </div>
          </div>
        </section>

        {/* Per-Class Grouped Bar Chart */}
        <section className="ms-card glass-panel" aria-label="Per-class model comparison chart">
          <div className="ms-card-header">
            <h2 className="ms-card-title">Per-Class Comparison Chart</h2>
            <div className="ms-segmented" role="group" aria-label="Per-class metric selector">
              {['f1', 'precision', 'recall'].map((m) => (
                <button
                  key={m}
                  type="button"
                  className={`ms-seg-btn ${classChartMetric === m ? 'is-active' : ''}`}
                  onClick={() => setClassChartMetric(m)}
                >
                  {m === 'f1' ? 'F1 Score' : m[0].toUpperCase() + m.slice(1)}
                </button>
              ))}
            </div>
          </div>

          <EChartBox
            option={perClassOption}
            height={235}
            ariaLabel="Grouped bar chart comparing per-class scores for Model A and Model B"
          />
        </section>
      </div>

      {/* Per-Class Comparison Delta Table */}
      <section className="ms-card glass-panel" aria-label="Per-class comparison delta table">
        <h2 className="ms-card-title">Per-Class Precision, Recall &amp; F1 Deltas</h2>
        <div className="ms-table-wrap">
          <table className="ms-table" data-testid="per-class-comparison-table">
            <thead>
              <tr>
                <th scope="col">Class</th>
                <th scope="col">Support</th>
                <th scope="col">Model A F1</th>
                <th scope="col">Model B F1</th>
                <th scope="col">Δ F1 (A−B)</th>
                <th scope="col">Δ Precision (A−B)</th>
                <th scope="col">Δ Recall (A−B)</th>
              </tr>
            </thead>
            <tbody>
              {comparison.perClassComparison.map((c) => (
                <tr key={c.className}>
                  <td>{c.className}</td>
                  <td>{c.support.toLocaleString()}</td>
                  <td>{formatScore(c.modelA.f1, 3)}</td>
                  <td>{formatScore(c.modelB.f1, 3)}</td>
                  <td
                    style={{
                      color:
                        c.diff.f1 > 1e-6 ? '#15803d' : c.diff.f1 < -1e-6 ? '#be123c' : '#334155',
                      fontWeight: 800,
                    }}
                  >
                    {formatSignedDelta(c.diff.f1, 3)}
                  </td>
                  <td>{formatSignedDelta(c.diff.precision, 3)}</td>
                  <td>{formatSignedDelta(c.diff.recall, 3)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
