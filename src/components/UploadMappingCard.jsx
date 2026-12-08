import { useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, FileSpreadsheet, Upload } from 'lucide-react';
import { formatBytes } from '../utils/formatters.js';

export function UploadMappingCard({
  datasetMeta,
  isProcessing,
  importProgress,
  importError,
  evaluationError,
  mapping,
  mappingValidation,
  onUpdateMapping,
  confidenceFormatA,
  confidenceFormatB,
  onUpdateConfidenceFormat,
  onUploadFile,
  onLoadDemo,
  alignment,
  evalA,
  evalB,
}) {
  const fileInputRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);

  const headers = datasetMeta?.headers || [];

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) {
      onUploadFile(file);
    }
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      onUploadFile(file);
    }
    e.target.value = '';
  };

  return (
    <section className="ms-card glass-panel" aria-label="Upload prediction data and column mapping">
      <div>
        <div className="ms-card-title-group">
          <Upload size={17} color="#9333ea" aria-hidden="true" />
          <h2 className="ms-card-title">Upload Prediction Data</h2>
        </div>
        <p className="ms-card-subtitle" style={{ marginTop: 3 }}>
          CSV with actual label and model predictions
        </p>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept=".csv,.txt,.tsv,text/csv"
        onChange={handleFileChange}
        style={{ display: 'none' }}
        data-testid="csv-file-input"
        aria-label="Upload CSV prediction file"
      />

      <div
        className={`ms-dropzone ${isDragging ? 'is-dragging' : ''}`}
        role="button"
        tabIndex={0}
        aria-label="Drop CSV file here or press Enter to browse"
        data-testid="csv-dropzone"
        onClick={() => fileInputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            fileInputRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
      >
        <div className="ms-file-row">
          <div className="ms-file-info">
            <FileSpreadsheet size={24} color="#7c3aed" aria-hidden="true" />
            <div style={{ minWidth: 0 }}>
              <div className="ms-file-name" data-testid="loaded-file-name">
                {datasetMeta?.fileName || 'Select or drop CSV'}
              </div>
              {datasetMeta && (
                <div className="ms-file-meta">
                  {(datasetMeta.stats?.validStructureRows ?? 0).toLocaleString()} rows •{' '}
                  {datasetMeta.stats?.columnCount ?? 0} columns •{' '}
                  {formatBytes(datasetMeta.fileSizeBytes)}
                </div>
              )}
              {datasetMeta?.isDemo && (
                <span className="ms-demo-tag" data-testid="synthetic-demo-badge">
                  Synthetic Demo Data
                </span>
              )}
            </div>
          </div>
          {datasetMeta && !importError && (
            <CheckCircle2 size={19} color="#16a34a" aria-label="CSV file parsed" />
          )}
        </div>

        {isProcessing && (
          <div className="ms-progress-track" role="progressbar" aria-valuenow={importProgress}>
            <div className="ms-progress-fill" style={{ width: `${Math.max(12, importProgress)}%` }} />
          </div>
        )}
      </div>

      {importError && (
        <div className="ms-validation-status is-err" role="alert" data-testid="import-error-alert">
          <AlertCircle size={15} style={{ flexShrink: 0, marginTop: 1 }} />
          <span>{importError}</span>
        </div>
      )}

      <h3 className="ms-section-divider-title">Column Mapping</h3>

      <div className="ms-mapping-list">
        <div className="ms-field-group">
          <label className="ms-field-label" htmlFor="map-actual">
            <span>Actual Label (y_true)</span>
            <span className="ms-optional-tag">Required</span>
          </label>
          <select
            id="map-actual"
            data-testid="map-actual"
            className="ms-select"
            value={mapping.actualLabel}
            onChange={(e) => onUpdateMapping('actualLabel', e.target.value)}
          >
            <option value="">— Select column —</option>
            {headers.map((h) => (
              <option key={h} value={h}>
                {h}
              </option>
            ))}
          </select>
        </div>

        <div className="ms-field-group">
          <label className="ms-field-label" htmlFor="map-pred-a">
            <span>Model A Prediction</span>
            <span className="ms-optional-tag">Required</span>
          </label>
          <select
            id="map-pred-a"
            data-testid="map-pred-a"
            className="ms-select"
            value={mapping.predA}
            onChange={(e) => onUpdateMapping('predA', e.target.value)}
          >
            <option value="">— Select column —</option>
            {headers.map((h) => (
              <option key={h} value={h}>
                {h}
              </option>
            ))}
          </select>
        </div>

        <div className="ms-field-group">
          <label className="ms-field-label" htmlFor="map-pred-b">
            <span>Model B Prediction</span>
            <span className="ms-optional-tag">Optional</span>
          </label>
          <select
            id="map-pred-b"
            data-testid="map-pred-b"
            className="ms-select"
            value={mapping.predB}
            onChange={(e) => onUpdateMapping('predB', e.target.value)}
          >
            <option value="">None (Single model)</option>
            {headers.map((h) => (
              <option key={h} value={h}>
                {h}
              </option>
            ))}
          </select>
        </div>

        <div className="ms-optional-grid">
          <div className="ms-field-group">
            <label className="ms-field-label" htmlFor="map-conf-a">
              <span>Conf. A</span>
              <span className="ms-optional-tag">Opt</span>
            </label>
            <select
              id="map-conf-a"
              data-testid="map-conf-a"
              className="ms-select"
              value={mapping.confidenceA}
              onChange={(e) => onUpdateMapping('confidenceA', e.target.value)}
            >
              <option value="">Not provided</option>
              {headers.map((h) => (
                <option key={h} value={h}>
                  {h}
                </option>
              ))}
            </select>
          </div>

          <div className="ms-field-group">
            <label className="ms-field-label" htmlFor="map-conf-b">
              <span>Conf. B</span>
              <span className="ms-optional-tag">Opt</span>
            </label>
            <select
              id="map-conf-b"
              data-testid="map-conf-b"
              className="ms-select"
              value={mapping.confidenceB}
              disabled={!mapping.predB}
              onChange={(e) => onUpdateMapping('confidenceB', e.target.value)}
            >
              <option value="">Not provided</option>
              {headers.map((h) => (
                <option key={h} value={h}>
                  {h}
                </option>
              ))}
            </select>
          </div>

          <div className="ms-field-group">
            <label className="ms-field-label" htmlFor="map-sample-id">
              <span>Sample ID</span>
              <span className="ms-optional-tag">Opt</span>
            </label>
            <select
              id="map-sample-id"
              data-testid="map-sample-id"
              className="ms-select"
              value={mapping.sampleId}
              onChange={(e) => onUpdateMapping('sampleId', e.target.value)}
            >
              <option value="">Auto (#1…)</option>
              {headers.map((h) => (
                <option key={h} value={h}>
                  {h}
                </option>
              ))}
            </select>
          </div>

          {mapping.confidenceA && (
            <div className="ms-field-group">
              <label className="ms-field-label" htmlFor="conf-format-select">
                <span>Conf. A Scale</span>
              </label>
              <select
                id="conf-format-select"
                data-testid="conf-format-select"
                className="ms-select"
                value={confidenceFormatA}
                onChange={(e) => onUpdateConfidenceFormat('A', e.target.value)}
              >
                <option value="auto">Auto</option>
                <option value="decimal">0–1</option>
                <option value="percentage">0–100%</option>
              </select>
            </div>
          )}

          {mapping.predB && mapping.confidenceB && (
            <div className="ms-field-group">
              <label className="ms-field-label" htmlFor="conf-format-b-select">
                <span>Conf. B Scale</span>
              </label>
              <select
                id="conf-format-b-select"
                data-testid="conf-format-b-select"
                className="ms-select"
                value={confidenceFormatB}
                onChange={(e) => onUpdateConfidenceFormat('B', e.target.value)}
              >
                <option value="auto">Auto</option>
                <option value="decimal">0–1</option>
                <option value="percentage">0–100%</option>
              </select>
            </div>
          )}
        </div>
      </div>

      {(evalA?.confidence?.requiresExplicitSelection ||
        evalB?.confidence?.requiresExplicitSelection) && (
        <div
          className="ms-validation-status is-warn"
          role="alert"
          data-testid="confidence-ambiguous-alert"
        >
          <AlertCircle size={15} style={{ flexShrink: 0, marginTop: 1 }} />
          <span>
            {evalA?.confidence?.ambiguityMessage || evalB?.confidence?.ambiguityMessage}
          </span>
        </div>
      )}

      {!mappingValidation.valid ? (
        <div className="ms-validation-status is-err" role="alert" data-testid="mapping-error-alert">
          <AlertCircle size={15} style={{ flexShrink: 0, marginTop: 1 }} />
          <span>{mappingValidation.errors[0]}</span>
        </div>
      ) : evaluationError ? (
        <div className="ms-validation-status is-err" role="alert" data-testid="eval-error-alert">
          <AlertCircle size={15} style={{ flexShrink: 0, marginTop: 1 }} />
          <span>{evaluationError}</span>
        </div>
      ) : (
        <div className="ms-validation-status is-ok" data-testid="mapping-valid-badge">
          <CheckCircle2 size={15} style={{ flexShrink: 0, marginTop: 1 }} />
          <span>
            Data validated successfully
            {alignment?.excludedRowCount > 0
              ? ` (${alignment.excludedRowCount} incomplete row(s) excluded for alignment)`
              : ''}
          </span>
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 'auto' }}>
        <button
          type="button"
          className="ms-change-file-btn"
          onClick={() => fileInputRef.current?.click()}
          data-testid="change-file-btn"
        >
          <Upload size={16} aria-hidden="true" />
          <span>Change File</span>
        </button>
        {!datasetMeta?.isDemo && (
          <button
            type="button"
            className="ms-link-btn"
            onClick={onLoadDemo}
            style={{ textAlign: 'center' }}
          >
            Reset to Synthetic Demo Dataset
          </button>
        )}
      </div>
    </section>
  );
}
