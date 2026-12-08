/**
 * Column Mapping Suggestion & Validation Engine
 * Prevents duplicate/incompatible role assignments and enforces explicit validation before evaluation.
 */

const ROLE_LABELS = Object.freeze({
  actualLabel: 'Actual Label (y_true)',
  predA: 'Model A Prediction',
  predB: 'Model B Prediction',
  confidenceA: 'Model A Confidence',
  confidenceB: 'Model B Confidence',
  sampleId: 'Sample ID',
});

const PATTERNS = {
  sampleId: [/^(sample_?id|row_?id|item_?id|record_?id|id|index|uid)$/i, /(_id|^id_)/i],
  actualLabel: [
    /^(actual_?label|y_?true|ground_?truth|true_?label|actual|target|label|class|gold)$/i,
    /(actual|y_true|truth|target)/i,
  ],
  predA: [
    /^(pred_?a|model_?a|y_?pred_?a|prediction_?a|pred_?1|model_?1|y_?pred|prediction|predicted|pred)$/i,
    /(pred.*a|model.*a|^pred)/i,
  ],
  predB: [
    /^(pred_?b|model_?b|y_?pred_?b|prediction_?b|pred_?2|model_?2|challenger|baseline_?pred)$/i,
    /(pred.*b|model.*b|pred.*2|model.*2)/i,
  ],
  confidenceA: [
    /^(confidence_?a|conf_?a|prob_?a|score_?a|confidence_?1|conf_?1|confidence|conf|prob|probability)$/i,
    /(conf.*a|prob.*a|score.*a|^conf)/i,
  ],
  confidenceB: [
    /^(confidence_?b|conf_?b|prob_?b|score_?b|confidence_?2|conf_?2)$/i,
    /(conf.*b|prob.*b|score.*b|conf.*2|prob.*2)/i,
  ],
};

/**
 * Generates reasonable initial column suggestions without assigning any column to two roles.
 * @param {string[]} headers
 */
export function suggestColumnMapping(headers = []) {
  const used = new Set();
  const mapping = {
    actualLabel: '',
    predA: '',
    predB: '',
    confidenceA: '',
    confidenceB: '',
    sampleId: '',
  };

  if (!Array.isArray(headers) || headers.length === 0) {
    return mapping;
  }

  const pickMatch = (role) => {
    const regexList = PATTERNS[role] || [];
    for (const regex of regexList) {
      const match = headers.find((h) => !used.has(h) && regex.test(h.trim()));
      if (match) {
        used.add(match);
        return match;
      }
    }
    return '';
  };

  // Prioritize required & structural columns first
  mapping.sampleId = pickMatch('sampleId');
  mapping.actualLabel = pickMatch('actualLabel');
  mapping.predA = pickMatch('predA');
  mapping.predB = pickMatch('predB');
  mapping.confidenceA = pickMatch('confidenceA');
  if (mapping.predB) {
    mapping.confidenceB = pickMatch('confidenceB');
  }

  return mapping;
}

/**
 * Validates user-selected column mappings against available CSV headers.
 * Prevents assigning the same column to multiple incompatible roles.
 *
 * @param {object} mapping
 * @param {string[]} headers
 */
export function validateColumnMapping(mapping, headers = []) {
  const errors = [];
  const warnings = [];
  const headerSet = new Set(headers);

  if (!mapping || typeof mapping !== 'object') {
    return {
      valid: false,
      canCompare: false,
      errors: ['Column mapping configuration is missing.'],
      warnings: [],
    };
  }

  const {
    actualLabel = '',
    predA = '',
    predB = '',
    confidenceA = '',
    confidenceB = '',
    sampleId = '',
  } = mapping;

  if (!actualLabel) {
    errors.push('Select an Actual Label (ground-truth) column.');
  } else if (!headerSet.has(actualLabel)) {
    errors.push(`Selected Actual Label column "${actualLabel}" does not exist in the CSV.`);
  }

  if (!predA) {
    errors.push('Select a Model A Prediction column.');
  } else if (!headerSet.has(predA)) {
    errors.push(`Selected Model A Prediction column "${predA}" does not exist in the CSV.`);
  }

  const optionalSelections = [
    ['predB', predB],
    ['confidenceA', confidenceA],
    ['confidenceB', confidenceB],
    ['sampleId', sampleId],
  ];

  for (const [role, col] of optionalSelections) {
    if (col && !headerSet.has(col)) {
      errors.push(`Selected ${ROLE_LABELS[role]} column "${col}" does not exist in the CSV.`);
    }
  }

  if (confidenceB && !predB) {
    warnings.push(
      'Model B Confidence is selected without a Model B Prediction column; Model B confidence will be ignored until Model B Prediction is mapped.'
    );
  }

  // Prevent duplicate assignment across roles
  const assignedByColumn = new Map();
  const allEntries = [
    ['actualLabel', actualLabel],
    ['predA', predA],
    ['predB', predB],
    ['confidenceA', confidenceA],
    ['confidenceB', confidenceB],
    ['sampleId', sampleId],
  ];

  for (const [role, col] of allEntries) {
    if (!col) continue;
    if (assignedByColumn.has(col)) {
      const existingRole = assignedByColumn.get(col);
      errors.push(
        `Column "${col}" cannot be assigned to both ${ROLE_LABELS[existingRole]} and ${ROLE_LABELS[role]}.`
      );
    } else {
      assignedByColumn.set(col, role);
    }
  }

  const valid = errors.length === 0;
  const canCompare = valid && Boolean(predB);

  return {
    valid,
    canCompare,
    errors,
    warnings,
  };
}
