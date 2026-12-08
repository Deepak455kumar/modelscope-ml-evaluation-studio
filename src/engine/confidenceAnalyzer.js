/**
 * Confidence Validation & Statistical Analysis
 *
 * Security & Mathematical Guarantees:
 * - Validates [0, 1] decimal vs [0, 100] percentage confidence formats.
 * - Detects mixed decimal/percentage distributions (including single >1 outliers in decimal columns)
 *   and boundary-only (0/1) columns, refusing to silently rescale ambiguous data and requiring
 *   explicit user scale selection ('decimal' or 'percentage') before computing summary statistics.
 * - Clearly identifies out-of-range (< 0, > 100, or > 1 in explicit decimal mode) and non-numeric values.
 * - Never fabricates values and never claims probability calibration or ROC-AUC from top-1 confidence.
 */

const HISTOGRAM_BINS = 10;
const EPS = 1e-9;

/**
 * Inspects and normalizes raw confidence strings for an aligned sample array.
 *
 * @param {Array<{ rawConfidence: string | null | undefined, isCorrect: boolean }>} records
 * @param {'auto' | 'decimal' | 'percentage'} [formatMode='auto']
 */
export function analyzeConfidence(records, formatMode = 'auto') {
  if (!Array.isArray(records) || records.length === 0) {
    return createUnavailableConfidence(formatMode);
  }

  const parsedEntries = [];
  let missingCount = 0;
  let invalidCount = 0;
  const invalidExamples = [];

  // Distribution counters over universally in-range [0, 100] numeric values
  let inRangeCount = 0;
  let pctSymbolCount = 0;
  let strictFractionCount = 0; // !hasPct && 0 < val < 1
  let aboveOneCount = 0; // 1 < val <= 100
  let exactOneCount = 0; // !hasPct && val === 1

  for (let i = 0; i < records.length; i += 1) {
    const raw = records[i]?.rawConfidence;
    const str = raw === null || raw === undefined ? '' : String(raw).trim();
    const isCorrect = Boolean(records[i]?.isCorrect);

    if (str === '') {
      missingCount += 1;
      parsedEntries.push({ status: 'missing', numericValue: null, hasPct: false, isCorrect });
      continue;
    }

    const hasPct = str.endsWith('%');
    const numericStr = hasPct ? str.slice(0, -1).trim() : str;
    const num = Number(numericStr);

    // Reject non-numeric, negative, or > 100 values upfront in every scale
    if (numericStr === '' || !Number.isFinite(num) || num < -EPS || num > 100 + EPS) {
      invalidCount += 1;
      if (invalidExamples.length < 5) invalidExamples.push(str);
      parsedEntries.push({ status: 'invalid', numericValue: null, hasPct, isCorrect });
      continue;
    }

    inRangeCount += 1;
    if (hasPct) {
      pctSymbolCount += 1;
    } else if (num > EPS && num < 1 - EPS) {
      strictFractionCount += 1;
    } else if (Math.abs(num - 1) <= EPS) {
      exactOneCount += 1;
    }

    if (num > 1 + EPS) {
      aboveOneCount += 1;
    }

    parsedEntries.push({
      status: 'candidate',
      numericValue: num,
      hasPct,
      isCorrect,
    });
  }

  if (inRangeCount === 0) {
    return {
      ...createUnavailableConfidence(formatMode),
      missingCount,
      invalidCount,
      invalidExamples,
      normalizedValues: new Array(records.length).fill(null),
    };
  }

  // Resolve scale in 'auto' mode without silent rescaling of mixed or ambiguous distributions
  let detectedScale = formatMode;

  if (formatMode === 'auto') {
    const hasMixedDecimalAndPercentage =
      strictFractionCount > 0 && (aboveOneCount > 0 || pctSymbolCount > 0);
    const hasAmbiguousZeroOneOnly =
      strictFractionCount === 0 && aboveOneCount === 0 && pctSymbolCount === 0 && exactOneCount > 0;

    if (hasMixedDecimalAndPercentage) {
      return {
        ...createUnavailableConfidence(formatMode),
        isAmbiguousScale: true,
        requiresExplicitSelection: true,
        ambiguityReason: 'mixed_scale',
        ambiguityMessage: `Ambiguous mixed confidence scale: found ${strictFractionCount.toLocaleString()} decimal fraction(s) in (0, 1) alongside ${(aboveOneCount + pctSymbolCount).toLocaleString()} percentage-range value(s) (> 1 or '%'). Select Decimal [0–1] or Percentage [0–100%] explicitly to avoid misleading statistics.`,
        candidateCount: inRangeCount,
        missingCount,
        invalidCount,
        invalidExamples,
        normalizedValues: new Array(records.length).fill(null),
      };
    }

    if (hasAmbiguousZeroOneOnly) {
      return {
        ...createUnavailableConfidence(formatMode),
        isAmbiguousScale: true,
        requiresExplicitSelection: true,
        ambiguityReason: 'boundary_zero_one',
        ambiguityMessage:
          'Ambiguous boundary confidence values: column contains only 0 and/or 1 without fractional decimals or values > 1. Select Decimal [0–1] or Percentage [0–100%] explicitly.',
        candidateCount: inRangeCount,
        missingCount,
        invalidCount,
        invalidExamples,
        normalizedValues: new Array(records.length).fill(null),
      };
    }

    if (aboveOneCount > 0 || pctSymbolCount > 0) {
      detectedScale = 'percentage';
    } else {
      detectedScale = 'decimal';
    }
  }

  const maxAllowed = detectedScale === 'percentage' ? 100 : 1;
  const divisor = detectedScale === 'percentage' ? 100 : 1;

  const normalizedValues = new Array(parsedEntries.length);
  let sumAll = 0;
  let validCount = 0;
  let sumCorrect = 0;
  let countCorrect = 0;
  let sumIncorrect = 0;
  let countIncorrect = 0;
  let highConfidenceErrorCount = 0;

  const bins = Array.from({ length: HISTOGRAM_BINS }, (_, idx) => {
    const low = idx / HISTOGRAM_BINS;
    const high = (idx + 1) / HISTOGRAM_BINS;
    return {
      label: `${low.toFixed(1)}–${high.toFixed(1)}`,
      rangeStart: low,
      rangeEnd: high,
      correctCount: 0,
      incorrectCount: 0,
      totalCount: 0,
    };
  });

  for (let i = 0; i < parsedEntries.length; i += 1) {
    const entry = parsedEntries[i];
    if (entry.status !== 'candidate') {
      normalizedValues[i] = null;
      continue;
    }

    const val = entry.numericValue;
    // In explicit 'decimal' mode, reject explicit '%' strings and values > 1 (e.g. outlier 85)
    if ((detectedScale === 'decimal' && entry.hasPct) || val < -EPS || val > maxAllowed + EPS) {
      invalidCount += 1;
      if (invalidExamples.length < 5) {
        invalidExamples.push(entry.hasPct ? `${val}%` : String(val));
      }
      normalizedValues[i] = null;
      continue;
    }

    const clamped = Math.min(1, Math.max(0, val / divisor));
    normalizedValues[i] = clamped;

    validCount += 1;
    sumAll += clamped;

    if (entry.isCorrect) {
      countCorrect += 1;
      sumCorrect += clamped;
    } else {
      countIncorrect += 1;
      sumIncorrect += clamped;
      if (clamped >= 0.8) {
        highConfidenceErrorCount += 1;
      }
    }

    const binIdx = Math.min(HISTOGRAM_BINS - 1, Math.floor(clamped * HISTOGRAM_BINS));
    bins[binIdx].totalCount += 1;
    if (entry.isCorrect) {
      bins[binIdx].correctCount += 1;
    } else {
      bins[binIdx].incorrectCount += 1;
    }
  }

  if (validCount === 0) {
    return {
      ...createUnavailableConfidence(formatMode),
      missingCount,
      invalidCount,
      invalidExamples,
      normalizedValues,
    };
  }

  return {
    available: true,
    requestedFormat: formatMode,
    resolvedScale: detectedScale,
    isAmbiguousScale: false,
    requiresExplicitSelection: false,
    ambiguityReason: null,
    ambiguityMessage: null,
    candidateCount: inRangeCount,
    validCount,
    missingCount,
    invalidCount,
    invalidExamples,
    meanConfidence: sumAll / validCount,
    meanCorrectConfidence: countCorrect > 0 ? sumCorrect / countCorrect : null,
    meanIncorrectConfidence: countIncorrect > 0 ? sumIncorrect / countIncorrect : null,
    correctWithConfidenceCount: countCorrect,
    incorrectWithConfidenceCount: countIncorrect,
    highConfidenceErrorCount,
    histogram: bins,
    normalizedValues,
  };
}

function createUnavailableConfidence(formatMode = 'auto') {
  return {
    available: false,
    requestedFormat: formatMode,
    resolvedScale: null,
    isAmbiguousScale: false,
    requiresExplicitSelection: false,
    ambiguityReason: null,
    ambiguityMessage: null,
    candidateCount: 0,
    validCount: 0,
    missingCount: 0,
    invalidCount: 0,
    invalidExamples: [],
    meanConfidence: null,
    meanCorrectConfidence: null,
    meanIncorrectConfidence: null,
    correctWithConfidenceCount: 0,
    incorrectWithConfidenceCount: 0,
    highConfidenceErrorCount: 0,
    histogram: [],
    normalizedValues: [],
  };
}
