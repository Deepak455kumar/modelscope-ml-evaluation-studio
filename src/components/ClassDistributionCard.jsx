import { useMemo, useState } from 'react';
import { PieChart } from 'lucide-react';
import { EChartBox } from './EChartBox.jsx';
import { getClassColor } from '../utils/formatters.js';
import { createSafeTooltipContent } from '../utils/security.js';

/**
 * Builds the ECharts option for Class Distribution.
 * Exported for unit regression testing of XSS-safe tooltip configuration.
 */
export function buildClassDistributionOption(distribution, effectiveType) {
  if (!Array.isArray(distribution) || distribution.length === 0) return null;

  if (effectiveType === 'bar') {
    const topSlice = distribution.slice(0, 20);
    return {
      tooltip: {
        trigger: 'axis',
        renderMode: 'richText',
        confine: true,
        axisPointer: { type: 'shadow' },
        formatter: (params) => {
          const item = Array.isArray(params) ? params[0] : params;
          if (!item) return '';
          const cls = topSlice[item.dataIndex];
          if (!cls) return '';
          // Rendered via ZRender SVG richText (<text>), never HTML innerHTML
          return `${cls.className}: ${cls.count.toLocaleString()} (${cls.percentage.toFixed(1)}%)`;
        },
      },
      grid: { left: 75, right: 20, top: 8, bottom: 22 },
      xAxis: {
        type: 'value',
        axisLabel: { fontSize: 10, color: '#64748b' },
      },
      yAxis: {
        type: 'category',
        inverse: true,
        data: topSlice.map((d) => d.className),
        axisLabel: {
          fontSize: 11,
          color: '#1e1b4b',
          width: 65,
          overflow: 'truncate',
        },
      },
      series: [
        {
          type: 'bar',
          barMaxWidth: 16,
          data: topSlice.map((d, idx) => ({
            value: d.count,
            itemStyle: {
              color: getClassColor(idx),
              borderRadius: [0, 6, 6, 0],
            },
          })),
        },
      ],
    };
  }

  return {
    animationDuration: 250,
    tooltip: {
      trigger: 'item',
      formatter: (p) => {
        const cls =
          typeof p?.dataIndex === 'number' && distribution[p.dataIndex]
            ? distribution[p.dataIndex]
            : null;
        const label = cls ? cls.className : String(p?.name ?? '');
        const count = cls ? cls.count : Number(p?.value ?? 0);
        const pct = cls ? cls.percentage : Number(p?.percent ?? 0);
        return createSafeTooltipContent(
          `${label}: ${count.toLocaleString()} samples (${pct.toFixed(1)}%)`
        );
      },
    },
    series: [
      {
        name: 'Ground-Truth Classes',
        type: 'pie',
        radius: ['58%', '86%'],
        center: ['50%', '50%'],
        avoidLabelOverlap: true,
        itemStyle: {
          borderRadius: 6,
          borderColor: '#ffffff',
          borderWidth: 2,
        },
        label: { show: false },
        data: distribution.map((d, idx) => ({
          name: d.className,
          value: d.count,
          itemStyle: { color: getClassColor(idx) },
        })),
      },
    ],
  };
}

export function ClassDistributionCard({ evalA }) {
  const distribution = evalA?.classDistribution || [];
  const totalSamples = evalA?.totalSamples || 0;
  const [chartType, setChartType] = useState('donut'); // 'donut' | 'bar'

  const effectiveType = distribution.length > 10 && chartType === 'donut' ? 'bar' : chartType;

  const chartOption = useMemo(
    () => buildClassDistributionOption(distribution, effectiveType),
    [distribution, effectiveType]
  );

  return (
    <section
      className="ms-card glass-panel"
      aria-label="Class distribution of actual ground-truth labels"
      data-testid="class-distribution-card"
    >
      <div className="ms-card-header">
        <div className="ms-card-title-group">
          <PieChart size={17} color="#ec4899" aria-hidden="true" />
          <h2 className="ms-card-title">Class Distribution (Actual Labels)</h2>
        </div>

        {distribution.length > 3 && (
          <div className="ms-segmented" role="group" aria-label="Distribution chart style">
            <button
              type="button"
              className={`ms-seg-btn ${effectiveType === 'donut' ? 'is-active' : ''}`}
              onClick={() => setChartType('donut')}
            >
              Donut
            </button>
            <button
              type="button"
              className={`ms-seg-btn ${effectiveType === 'bar' ? 'is-active' : ''}`}
              onClick={() => setChartType('bar')}
            >
              Bars
            </button>
          </div>
        )}
      </div>

      {distribution.length === 0 ? (
        <p className="ms-card-subtitle">No ground-truth class distribution available.</p>
      ) : effectiveType === 'bar' ? (
        <div>
          <EChartBox
            option={chartOption}
            height={Math.min(260, Math.max(150, distribution.slice(0, 20).length * 24))}
            ariaLabel="Horizontal bar chart of ground-truth class distribution"
          />
          <div style={{ fontSize: '0.73rem', color: '#475569', textAlign: 'right' }}>
            Total Evaluated: <strong>{totalSamples.toLocaleString()}</strong> samples across{' '}
            {distribution.length} classes
          </div>
        </div>
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '142px minmax(0, 1fr)',
            alignItems: 'center',
            gap: 10,
          }}
        >
          <div style={{ position: 'relative', width: 142, height: 142 }}>
            <EChartBox
              option={chartOption}
              height={142}
              ariaLabel="Donut chart of ground-truth class distribution"
            />
            <div
              style={{
                position: 'absolute',
                inset: 0,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                pointerEvents: 'none',
                textAlign: 'center',
              }}
            >
              <span style={{ fontSize: '0.96rem', fontWeight: 800, color: '#1e1b4b' }}>
                {totalSamples.toLocaleString()}
              </span>
              <span style={{ fontSize: '0.69rem', fontWeight: 600, color: '#64748b' }}>
                Samples
              </span>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 7,
              maxHeight: 148,
              overflowY: 'auto',
              paddingRight: 4,
            }}
          >
            {distribution.map((cls, idx) => (
              <div
                key={cls.className}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 6,
                  fontSize: '0.77rem',
                }}
              >
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    fontWeight: 700,
                    minWidth: 0,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  <span
                    className="ms-class-dot"
                    style={{ backgroundColor: getClassColor(idx), flexShrink: 0 }}
                  />
                  <span>{cls.className}</span>
                </span>
                <span style={{ fontWeight: 700, color: '#334155', whiteSpace: 'nowrap' }}>
                  {cls.percentage.toFixed(1)}% ({cls.count.toLocaleString()})
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
