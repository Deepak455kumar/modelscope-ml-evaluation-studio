import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, Filter, Target } from 'lucide-react';
import { generateErrorRowsCsv } from '../engine/exporter.js';
import { triggerFileDownload } from '../utils/formatters.js';

export function ErrorExplorerStudio({ evaluation, selectedModel, onSelectModel }) {
  const [searchQuery, setSearchQuery] = useState('');
  const [actualFilter, setActualFilter] = useState('ALL');
  const [predictedFilter, setPredictedFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [confidenceBand, setConfidenceBand] = useState('ALL'); // 'ALL' | 'HIGH' | 'MEDIUM' | 'LOW'
  const [sortBy, setSortBy] = useState('row_asc');
  const [pageSize, setPageSize] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);

  const evalA = evaluation?.evalA;
  const evalB = evaluation?.evalB;
  const activeEval = selectedModel === 'B' && evalB ? evalB : evalA;

  const hasConfidence = Boolean(activeEval?.confidence?.available);

  const categories = useMemo(() => {
    if (!activeEval) return [];
    return Array.from(new Set(activeEval.errors.map((e) => e.errorCategory)));
  }, [activeEval]);

  const filteredErrors = useMemo(() => {
    if (!activeEval || activeEval.isEmpty) return [];
    const q = searchQuery.trim().toLowerCase();

    const matches = activeEval.errors.filter((err) => {
      if (actualFilter !== 'ALL' && err.actual !== actualFilter) return false;
      if (predictedFilter !== 'ALL' && err.predicted !== predictedFilter) return false;
      if (categoryFilter !== 'ALL' && err.errorCategory !== categoryFilter) return false;

      if (hasConfidence && confidenceBand !== 'ALL') {
        if (err.confidence === null) return false;
        if (confidenceBand === 'HIGH' && err.confidence < 0.8) return false;
        if (confidenceBand === 'MEDIUM' && (err.confidence < 0.55 || err.confidence >= 0.8)) {
          return false;
        }
        if (confidenceBand === 'LOW' && err.confidence >= 0.55) return false;
      }

      if (q !== '') {
        const hay = `${err.sampleId} ${err.actual} ${err.predicted} ${err.errorCategory}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });

    const sorted = [...matches];
    sorted.sort((a, b) => {
      switch (sortBy) {
        case 'conf_desc':
          return (b.confidence ?? -1) - (a.confidence ?? -1);
        case 'conf_asc':
          return (a.confidence ?? 2) - (b.confidence ?? 2);
        case 'sample_asc':
          return a.sampleId < b.sampleId ? -1 : a.sampleId > b.sampleId ? 1 : 0;
        case 'actual_asc':
          return a.actual < b.actual ? -1 : a.actual > b.actual ? 1 : 0;
        case 'pred_asc':
          return a.predicted < b.predicted ? -1 : a.predicted > b.predicted ? 1 : 0;
        case 'row_asc':
        default:
          return a.csvRowNumber - b.csvRowNumber;
      }
    });

    return sorted;
  }, [
    activeEval,
    searchQuery,
    actualFilter,
    predictedFilter,
    categoryFilter,
    hasConfidence,
    confidenceBand,
    sortBy,
  ]);

  if (!activeEval || activeEval.isEmpty) {
    return (
      <section className="ms-card glass-panel">
        <h2 className="ms-card-title">Error Explorer</h2>
        <p className="ms-card-subtitle">No evaluated dataset loaded.</p>
      </section>
    );
  }

  const totalPages = Math.max(1, Math.ceil(filteredErrors.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const pageRows = filteredErrors.slice(startIdx, startIdx + pageSize);

  const resetFilters = () => {
    setSearchQuery('');
    setActualFilter('ALL');
    setPredictedFilter('ALL');
    setCategoryFilter('ALL');
    setConfidenceBand('ALL');
    setCurrentPage(1);
  };

  const handleExportFilteredErrors = () => {
    const { content } = generateErrorRowsCsv(filteredErrors, activeEval.modelName);
    const slug = activeEval.modelName.toLowerCase().replace(/\s+/g, '-');
    triggerFileDownload(content, `modelscope-errors-${slug}.csv`, 'text/csv;charset=utf-8');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }} data-testid="error-explorer-studio">
      {/* Top Summary & Most Confused Class Pairs */}
      <section className="ms-card glass-panel">
        <div className="ms-card-header">
          <div className="ms-card-title-group">
            <Target size={18} color="#ec4899" aria-hidden="true" />
            <div>
              <h2 className="ms-card-title">
                Error Explorer — {activeEval.modelName} ({activeEval.errorCount.toLocaleString()}{' '}
                misclassified of {activeEval.totalSamples.toLocaleString()})
              </h2>
              <p className="ms-card-subtitle">
                Inspect rows where Actual Label ≠ Predicted Label. Click any top confusion pair to
                filter immediately.
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <select
              className="ms-select"
              style={{ width: 'auto' }}
              value={selectedModel}
              onChange={(e) => {
                onSelectModel(e.target.value);
                setCurrentPage(1);
              }}
              aria-label="Select model for Error Explorer"
              data-testid="error-model-select"
            >
              <option value="A">Model A</option>
              {evalB && <option value="B">Model B</option>}
            </select>

            <button
              type="button"
              className="ms-act-btn btn-export"
              disabled={filteredErrors.length === 0}
              onClick={handleExportFilteredErrors}
              data-testid="export-error-rows-btn"
              title="Explicit separate export of misclassified rows (formula-injection protected)"
            >
              <Download size={14} aria-hidden="true" />
              <span>Export Filtered Errors CSV ({filteredErrors.length.toLocaleString()})</span>
            </button>
          </div>
        </div>

        {activeEval.confusedPairs.length > 0 && (
          <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap', alignItems: 'center' }}>
            <span style={{ fontSize: '0.74rem', fontWeight: 700, color: '#475569' }}>
              Most Confused Pairs:
            </span>
            {activeEval.confusedPairs.slice(0, 6).map((pair) => {
              const isPairActive =
                actualFilter === pair.actual && predictedFilter === pair.predicted;
              return (
                <button
                  key={`${pair.actual}->${pair.predicted}`}
                  type="button"
                  className="ms-demo-btn"
                  style={{
                    background: isPairActive ? '#fdf2f8' : 'rgba(255,255,255,0.82)',
                    borderColor: isPairActive ? '#ec4899' : 'rgba(139, 92, 246, 0.28)',
                    padding: '4px 10px',
                    fontSize: '0.73rem',
                  }}
                  onClick={() => {
                    if (isPairActive) {
                      setActualFilter('ALL');
                      setPredictedFilter('ALL');
                    } else {
                      setActualFilter(pair.actual);
                      setPredictedFilter(pair.predicted);
                    }
                    setCurrentPage(1);
                  }}
                >
                  {pair.actual} → {pair.predicted} ({pair.count.toLocaleString()})
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Filter Controls & Paginated Table */}
      <section className="ms-card glass-panel">
        <div className="ms-filter-bar">
          <div className="ms-field-group">
            <label className="ms-field-label" htmlFor="err-search">
              Search Sample ID / Label
            </label>
            <input
              id="err-search"
              data-testid="error-search-input"
              type="search"
              className="ms-input"
              placeholder="e.g. MS-00012 or Dog…"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
            />
          </div>

          <div className="ms-field-group">
            <label className="ms-field-label" htmlFor="err-actual-filter">
              Actual Class
            </label>
            <select
              id="err-actual-filter"
              data-testid="error-actual-filter"
              className="ms-select"
              value={actualFilter}
              onChange={(e) => {
                setActualFilter(e.target.value);
                setCurrentPage(1);
              }}
            >
              <option value="ALL">All Actual Classes</option>
              {activeEval.classes.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="ms-field-group">
            <label className="ms-field-label" htmlFor="err-pred-filter">
              Predicted Class
            </label>
            <select
              id="err-pred-filter"
              data-testid="error-predicted-filter"
              className="ms-select"
              value={predictedFilter}
              onChange={(e) => {
                setPredictedFilter(e.target.value);
                setCurrentPage(1);
              }}
            >
              <option value="ALL">All Predicted Classes</option>
              {activeEval.classes.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="ms-field-group">
            <label className="ms-field-label" htmlFor="err-cat-filter">
              Error Category
            </label>
            <select
              id="err-cat-filter"
              data-testid="error-category-filter"
              className="ms-select"
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setCurrentPage(1);
              }}
            >
              <option value="ALL">All Categories</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="ms-field-group">
            <label className="ms-field-label" htmlFor="err-conf-filter">
              Confidence Filter
            </label>
            <select
              id="err-conf-filter"
              data-testid="error-confidence-filter"
              className="ms-select"
              value={confidenceBand}
              disabled={!hasConfidence}
              onChange={(e) => {
                setConfidenceBand(e.target.value);
                setCurrentPage(1);
              }}
            >
              <option value="ALL">
                {hasConfidence ? 'All Confidence Levels' : 'Confidence Not Provided'}
              </option>
              <option value="HIGH">High Confidence (≥ 0.80)</option>
              <option value="MEDIUM">Medium (0.55 – 0.79)</option>
              <option value="LOW">Low (&lt; 0.55)</option>
            </select>
          </div>

          <div className="ms-field-group">
            <label className="ms-field-label" htmlFor="err-sort">
              Sort By
            </label>
            <select
              id="err-sort"
              data-testid="error-sort-select"
              className="ms-select"
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value);
                setCurrentPage(1);
              }}
            >
              <option value="row_asc">CSV Row (Ascending)</option>
              {hasConfidence && <option value="conf_desc">Confidence (High → Low)</option>}
              {hasConfidence && <option value="conf_asc">Confidence (Low → High)</option>}
              <option value="sample_asc">Sample ID (A → Z)</option>
              <option value="actual_asc">Actual Label (A → Z)</option>
              <option value="pred_asc">Predicted Label (A → Z)</option>
            </select>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <div style={{ fontSize: '0.76rem', color: '#475569' }}>
            <Filter size={13} style={{ verticalAlign: 'text-bottom', marginRight: 4 }} />
            Matching Errors: <strong data-testid="filtered-error-count">{filteredErrors.length.toLocaleString()}</strong>
          </div>
          <button type="button" className="ms-link-btn" onClick={resetFilters} data-testid="reset-error-filters-btn">
            Reset Filters
          </button>
        </div>

        <div className="ms-table-wrap">
          <table className="ms-table" data-testid="error-explorer-table">
            <thead>
              <tr>
                <th scope="col">Sample ID</th>
                <th scope="col">CSV Row</th>
                <th scope="col">Actual Label</th>
                <th scope="col">Predicted Label</th>
                <th scope="col">Confidence</th>
                <th scope="col">Error Category</th>
              </tr>
            </thead>
            <tbody>
              {pageRows.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: 20, color: '#64748b' }}>
                    No misclassified rows match the active filter criteria.
                  </td>
                </tr>
              ) : (
                pageRows.map((err) => (
                  <tr key={`${err.sampleId}-${err.csvRowNumber}`}>
                    <td>{err.sampleId}</td>
                    <td>{err.csvRowNumber}</td>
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
                          <span>{err.confidence.toFixed(3)}</span>
                        </div>
                      ) : (
                        <span style={{ color: '#64748b' }}>Not provided</span>
                      )}
                    </td>
                    <td>
                      <span className="ms-badge badge-highlight">{err.errorCategory}</span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="ms-pagination-bar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.76rem' }}>
            <label htmlFor="err-page-size">Rows per page:</label>
            <select
              id="err-page-size"
              data-testid="error-page-size"
              className="ms-select"
              style={{ width: 'auto', padding: '4px 8px' }}
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setCurrentPage(1);
              }}
            >
              <option value={10}>10</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
            </select>
            <span style={{ color: '#64748b' }}>
              {filteredErrors.length === 0
                ? '0–0 of 0'
                : `${startIdx + 1}–${Math.min(startIdx + pageSize, filteredErrors.length)} of ${filteredErrors.length.toLocaleString()}`}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              type="button"
              className="ms-demo-btn"
              disabled={safePage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              data-testid="error-prev-page"
            >
              <ChevronLeft size={14} />
              <span>Previous</span>
            </button>
            <span style={{ fontSize: '0.77rem', fontWeight: 700 }} data-testid="error-page-indicator">
              Page {safePage} of {totalPages}
            </span>
            <button
              type="button"
              className="ms-demo-btn"
              disabled={safePage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              data-testid="error-next-page"
            >
              <span>Next</span>
              <ChevronRight size={14} />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
