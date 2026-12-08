import { X } from 'lucide-react';
import { DATASET_LIMITS, EVALUATION_POLICIES } from '../engine/constants.js';

export function HelpModal({ isOpen, onClose }) {
  if (!isOpen) return null;

  return (
    <div
      className="ms-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="help-modal-title"
      data-testid="help-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="ms-modal">
        <div className="ms-card-header" style={{ marginBottom: 12 }}>
          <h2 id="help-modal-title" className="ms-card-title" style={{ fontSize: '1.15rem' }}>
            ModelScope Methodology, Policies &amp; CSV Specification
          </h2>
          <button
            type="button"
            className="ms-icon-circle-btn"
            onClick={onClose}
            aria-label="Close documentation dialog"
            data-testid="close-help-modal-btn"
          >
            <X size={18} />
          </button>
        </div>

        <div style={{ fontSize: '0.82rem', lineHeight: 1.55, color: '#334155', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <section>
            <h3 style={{ margin: '0 0 4px', fontSize: '0.9rem', color: '#1e1b4b' }}>
              1. Classification Metrics &amp; Averaging
            </h3>
            <p style={{ margin: 0 }}>
              ModelScope evaluates binary and multiclass predictions using exact One-vs-Rest (OvR)
              confusion counts per class <em>k</em>: <code>TP</code>, <code>FP</code>,{' '}
              <code>FN</code>, and <code>TN = N − TP − FP − FN</code>. Overall{' '}
              <strong>Accuracy</strong> equals <code>Correct / Total Evaluated Samples</code>.{' '}
              <strong>Macro</strong> averages take the unweighted arithmetic mean across all
              classes; <strong>Weighted</strong> averages weight each class by ground-truth{' '}
              <code>Support</code>; <strong>Micro</strong> averages pool global <code>TP</code>,{' '}
              <code>FP</code>, and <code>FN</code>.
            </p>
          </section>

          <section>
            <h3 style={{ margin: '0 0 4px', fontSize: '0.9rem', color: '#1e1b4b' }}>
              2. Zero-Division Policy (<code>{EVALUATION_POLICIES.ZERO_DIVISION}</code>)
            </h3>
            <p style={{ margin: 0 }}>{EVALUATION_POLICIES.ZERO_DIVISION_DESCRIPTION}</p>
          </section>

          <section>
            <h3 style={{ margin: '0 0 4px', fontSize: '0.9rem', color: '#1e1b4b' }}>
              3. Deterministic Class Ordering &amp; Fair Sample Alignment
            </h3>
            <p style={{ margin: 0 }}>
              {EVALUATION_POLICIES.CLASS_ORDERING_DESCRIPTION}{' '}
              {EVALUATION_POLICIES.SAMPLE_ALIGNMENT_DESCRIPTION}
            </p>
          </section>

          <section>
            <h3 style={{ margin: '0 0 4px', fontSize: '0.9rem', color: '#1e1b4b' }}>
              4. Confidence Scores &amp; Scientific Boundaries
            </h3>
            <p style={{ margin: 0 }}>{EVALUATION_POLICIES.CONFIDENCE_POLICY}</p>
          </section>

          <section>
            <h3 style={{ margin: '0 0 4px', fontSize: '0.9rem', color: '#1e1b4b' }}>
              5. Supported CSV Limits &amp; Privacy Guarantees
            </h3>
            <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>
              <li>
                Maximum file size: {(DATASET_LIMITS.MAX_FILE_BYTES / (1024 * 1024)).toFixed(0)} MB •
                Maximum rows: {DATASET_LIMITS.MAX_ROWS.toLocaleString()} • Maximum columns:{' '}
                {DATASET_LIMITS.MAX_COLUMNS} • Maximum distinct classes:{' '}
                {DATASET_LIMITS.MAX_DISTINCT_CLASSES}.
              </li>
              <li>
                100% browser-local execution via Web Workers: zero dataset uploads, zero external
                APIs, zero persistent storage, and formula-injection-protected CSV exports.
              </li>
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
