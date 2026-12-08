/**
 * ModelScope Evaluation Engine Constants & Guardrails
 * All dataset limits and mathematical conventions are centralized and documented here.
 */

export const DATASET_LIMITS = Object.freeze({
  MAX_FILE_BYTES: 25 * 1024 * 1024, // 25 MB practical browser limit
  MAX_ROWS: 200_000, // 200,000 prediction rows
  MAX_COLUMNS: 64, // Maximum CSV columns
  MAX_LABEL_LENGTH: 120, // Maximum single class label length
  MAX_DISTINCT_CLASSES: 200, // Protects O(K^2) confusion matrix from continuous columns
  MATRIX_COMFORTABLE_CLASSES: 12, // Threshold before scroll/filter controls engage
  WORKER_ROW_THRESHOLD: 2_500, // Offload parsing/evaluation to Web Worker above this size (or all files)
});

export const EVALUATION_POLICIES = Object.freeze({
  ZERO_DIVISION: 'zero_division=0',
  ZERO_DIVISION_DESCRIPTION:
    'When TP + FP = 0 (undefined Precision), TP + FN = 0 (undefined Recall), or Precision + Recall = 0 (undefined F1), the metric resolves to 0.000 in per-class and aggregate calculations (scikit-learn zero_division=0 convention).',
  CLASS_ORDERING: 'deterministic_canonical',
  CLASS_ORDERING_DESCRIPTION:
    'Distinct class labels are preserved as exact trimmed strings without case-folding or type coercion ("01" ≠ "1"). Pure canonical integers sort numerically ascending; all other label sets sort by deterministic UTF-16 code-unit order.',
  SAMPLE_ALIGNMENT: 'strict_complete_case_alignment',
  SAMPLE_ALIGNMENT_DESCRIPTION:
    'When comparing Model A and Model B, both models are evaluated exclusively on the identical subset of rows containing non-empty Actual, Model A, and Model B labels. Excluded rows and reasons are reported explicitly.',
  CONFIDENCE_POLICY:
    'Single predicted-class confidence scores are validated as [0, 1] decimals or [0, 100] percentages. Ambiguous or mixed-scale columns require explicit user selection rather than silent rescaling. Confidence values are not assumed to be calibrated probabilities, and ROC-AUC is intentionally not computed from top-1 predicted-class confidence alone.',
  CSV_EXPORT_SAFETY:
    'Conservative spreadsheet sanitization prepends a single quote (\') and applies RFC-4180 quoting to string cells (or embedded multiline segments) starting with formula triggers (=, +, -, @, |), C0/C1 control characters, or Unicode formatting prefixes, while leaving finite numeric metrics unaltered.',
});

export const FORMULA_INJECTION_TRIGGERS = new Set(['=', '+', '-', '@', '|']);
