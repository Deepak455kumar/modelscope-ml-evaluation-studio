import { Layers, RefreshCw, ShieldCheck, Target } from 'lucide-react';
import { formatPct, formatScore, formatSignedDelta } from '../utils/formatters.js';

function MiniSparkline({ color }) {
  return (
    <svg className="ms-kpi-spark" viewBox="0 0 64 36" fill="none" aria-hidden="true">
      <path
        d="M4 28L18 21L30 24L45 13L60 6"
        stroke={color}
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="18" cy="21" r="2.2" fill={color} />
      <circle cx="30" cy="24" r="2.2" fill={color} />
      <circle cx="45" cy="13" r="2.2" fill={color} />
      <circle cx="60" cy="6" r="2.6" fill={color} />
    </svg>
  );
}

export function MetricCardsRow({ evalA, comparison }) {
  const hasComp = Boolean(comparison);

  const cards = [
    {
      id: 'accuracy',
      label: 'Accuracy',
      value: evalA ? formatPct(evalA.accuracy, 1) : '—',
      deltaValue: hasComp ? comparison.deltas.accuracyPp : null,
      deltaText: hasComp
        ? `${formatSignedDelta(comparison.deltas.accuracyPp, 1, ' pp')} vs Model B`
        : evalA
          ? `${evalA.correctCount.toLocaleString()} / ${evalA.totalSamples.toLocaleString()} correct`
          : 'No data',
      tint: 'tint-peach',
      iconClass: 'icon-peach',
      Icon: Target,
      sparkColor: '#16a34a',
    },
    {
      id: 'macro-f1',
      label: 'Macro F1',
      value: evalA ? formatScore(evalA.macro.f1, 3) : '—',
      deltaValue: hasComp ? comparison.deltas.macroF1 : null,
      deltaText: hasComp
        ? `${formatSignedDelta(comparison.deltas.macroF1, 3)} vs Model B`
        : evalA
          ? `Weighted F1: ${formatScore(evalA.weighted.f1, 3)}`
          : 'No data',
      tint: 'tint-violet',
      iconClass: 'icon-violet',
      Icon: Layers,
      sparkColor: '#10b981',
    },
    {
      id: 'macro-precision',
      label: 'Macro Precision',
      value: evalA ? formatScore(evalA.macro.precision, 3) : '—',
      deltaValue: hasComp ? comparison.deltas.macroPrecision : null,
      deltaText: hasComp
        ? `${formatSignedDelta(comparison.deltas.macroPrecision, 3)} vs Model B`
        : evalA
          ? `${evalA.classes.length} evaluated classes`
          : 'No data',
      tint: 'tint-cyan',
      iconClass: 'icon-cyan',
      Icon: ShieldCheck,
      sparkColor: '#16a34a',
    },
    {
      id: 'macro-recall',
      label: 'Macro Recall',
      value: evalA ? formatScore(evalA.macro.recall, 3) : '—',
      deltaValue: hasComp ? comparison.deltas.macroRecall : null,
      deltaText: hasComp
        ? `${formatSignedDelta(comparison.deltas.macroRecall, 3)} vs Model B`
        : evalA
          ? `${evalA.errorCount.toLocaleString()} total errors`
          : 'No data',
      tint: 'tint-pink',
      iconClass: 'icon-pink',
      Icon: RefreshCw,
      sparkColor: '#db2777',
    },
  ];

  return (
    <section className="ms-kpi-grid" aria-label="Top classification metrics">
      {cards.map(({ id, label, value, deltaValue, deltaText, tint, iconClass, Icon, sparkColor }) => {
        let deltaState = 'is-neutral';
        let arrow = '';
        if (deltaValue !== null) {
          if (deltaValue > 1e-6) {
            deltaState = 'is-pos';
            arrow = '▲ ';
          } else if (deltaValue < -1e-6) {
            deltaState = 'is-neg';
            arrow = '▼ ';
          }
        }

        return (
          <article
            key={id}
            className={`ms-kpi-card glass-panel ${tint}`}
            data-testid={`kpi-${id}`}
          >
            <div className="ms-kpi-left">
              <div className={`ms-kpi-icon ${iconClass}`}>
                <Icon size={20} aria-hidden="true" />
              </div>
              <div>
                <div className="ms-kpi-label">{label}</div>
                <div className="ms-kpi-value" data-testid={`kpi-value-${id}`}>
                  {value}
                </div>
                <div className={`ms-kpi-delta ${deltaState}`}>
                  <span>
                    {arrow}
                    {deltaText}
                  </span>
                </div>
              </div>
            </div>
            <MiniSparkline color={sparkColor} />
          </article>
        );
      })}
    </section>
  );
}
