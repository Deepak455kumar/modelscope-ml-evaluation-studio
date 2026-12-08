import { DATASET_LIMITS, EVALUATION_POLICIES } from './constants.js';
import { analyzeConfidence } from './confidenceAnalyzer.js';

const CANONICAL_INTEGER_RE = /^-?(0|[1-9]\d*)$/;

/**
 * Deterministic, locale-independent class ordering.
 * If every distinct label is a canonical integer string (e.g. "0", "1", "2", "10" — note "01" is NOT),
 * sorts numerically ascending. Otherwise sorts by exact UTF-16 code-unit order so distinct labels
 * never collide or vary by OS locale.
 *
 * @param {Iterable<string>} labelIterable
 * @returns {string[]}
 */
export function orderClassLabelsDeterministically(labelIterable) {
  const unique = Array.from(new Set(labelIterable));
  if (unique.length <= 1) return unique;

  const allCanonicalInts = unique.every(
    (lbl) => CANONICAL_INTEGER_RE.test(lbl) && Number.isSafeInteger(Number(lbl))
  );

  if (allCanonicalInts) {
    return unique.sort((a, b) => Number(a) - Number(b));
  }

  return unique.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

/**
 * Evaluates a single model's predictions on pre-aligned samples.
 * Implements exact binary & multiclass one-vs-rest classification metrics with zero_division=0.
 *
 * @param {Array<{
 *   csvRowNumber: number,
 *   sampleId: string,
 *   actual: string,
 *   predicted: string,
 *   rawConfidence?: string | null
 * }>} samples
 * @param {object} [options]
 * @param {string} [options.modelName='Model A']
 * @param {'auto' | 'decimal' | 'percentage'} [options.confidenceFormat='auto']
 * @param {number} [options.maxDistinctClasses=DATASET_LIMITS.MAX_DISTINCT_CLASSES]
 */
export function evaluatePredictions(samples, options = {}) {
  const startTime = performance.now();
  const {
    modelName = 'Model A',
    confidenceFormat = 'auto',
    maxDistinctClasses = DATASET_LIMITS.MAX_DISTINCT_CLASSES,
  } = options;

  if (!Array.isArray(samples) || samples.length === 0) {
    return createEmptyEvaluation(modelName, startTime);
  }

  const totalSamples = samples.length;
  const distinctLabelSet = new Set();
  const groundTruthLabelSet = new Set();
  const predictedOnlyLabelSet = new Set();

  for (let i = 0; i < totalSamples; i += 1) {
    const { actual, predicted } = samples[i];
    distinctLabelSet.add(actual);
    distinctLabelSet.add(predicted);
    groundTruthLabelSet.add(actual);
    if (distinctLabelSet.size > maxDistinctClasses) {
      throw new Error(
        `Detected more than ${maxDistinctClasses} distinct class labels in "${modelName}". Verify that Actual and Prediction columns contain categorical class labels rather than continuous scores or unique IDs.`
      );
    }
  }

  for (const lbl of distinctLabelSet) {
    if (!groundTruthLabelSet.has(lbl)) {
      predictedOnlyLabelSet.add(lbl);
    }
  }

  const classes = orderClassLabelsDeterministically(distinctLabelSet);
  const numClasses = classes.length;
  const classIndex = new Map(classes.map((c, idx) => [c, idx]));

  // Confusion matrix: rows = actual, cols = predicted
  const matrix = Array.from({ length: numClasses }, () => new Array(numClasses).fill(0));
  const rowSums = new Array(numClasses).fill(0);
  const colSums = new Array(numClasses).fill(0);

  let correctCount = 0;
  const confidenceInput = new Array(totalSamples);

  for (let i = 0; i < totalSamples; i += 1) {
    const s = samples[i];
    const r = classIndex.get(s.actual);
    const c = classIndex.get(s.predicted);
    matrix[r][c] += 1;
    rowSums[r] += 1;
    colSums[c] += 1;
    const isCorrect = r === c;
    if (isCorrect) correctCount += 1;

    confidenceInput[i] = {
      rawConfidence: s.rawConfidence,
      isCorrect,
    };
  }

  const confidence = analyzeConfidence(confidenceInput, confidenceFormat);
  const errorCount = totalSamples - correctCount;
  const accuracy = correctCount / totalSamples;

  // Row-normalized percentage matrix (0..100)
  const normalizedMatrix = matrix.map((row, rIdx) => {
    const support = rowSums[rIdx];
    if (support === 0) {
      return row.map(() => 0);
    }
    return row.map((count) => (count / support) * 100);
  });

  // Per-class metrics (One-vs-Rest) with zero_division = 0
  const perClass = classes.map((className, k) => {
    const tp = matrix[k][k];
    const fp = colSums[k] - tp;
    const fn = rowSums[k] - tp;
    const tn = totalSamples - tp - fp - fn;
    const support = rowSums[k];
    const predictedCount = colSums[k];

    const precisionUndefined = tp + fp === 0;
    const recallUndefined = tp + fn === 0;
    const precision = precisionUndefined ? 0 : tp / (tp + fp);
    const recall = recallUndefined ? 0 : tp / (tp + fn);

    const f1Undefined = precision + recall === 0;
    const f1 = f1Undefined ? 0 : (2 * precision * recall) / (precision + recall);

    return {
      className,
      tp,
      fp,
      fn,
      tn,
      support,
      supportPct: (support / totalSamples) * 100,
      predictedCount,
      precision,
      recall,
      f1,
      precisionUndefined,
      recallUndefined,
      f1Undefined,
      isUnseenInGroundTruth: support === 0,
    };
  });

  // Aggregate Averages: Macro, Weighted, Micro
  let macroPrecisionSum = 0;
  let macroRecallSum = 0;
  let macroF1Sum = 0;

  let weightedPrecisionSum = 0;
  let weightedRecallSum = 0;
  let weightedF1Sum = 0;

  let pooledTp = 0;
  let pooledFp = 0;
  let pooledFn = 0;

  for (let k = 0; k < numClasses; k += 1) {
    const m = perClass[k];
    macroPrecisionSum += m.precision;
    macroRecallSum += m.recall;
    macroF1Sum += m.f1;

    weightedPrecisionSum += m.support * m.precision;
    weightedRecallSum += m.support * m.recall;
    weightedF1Sum += m.support * m.f1;

    pooledTp += m.tp;
    pooledFp += m.fp;
    pooledFn += m.fn;
  }

  const macro = {
    precision: numClasses > 0 ? macroPrecisionSum / numClasses : 0,
    recall: numClasses > 0 ? macroRecallSum / numClasses : 0,
    f1: numClasses > 0 ? macroF1Sum / numClasses : 0,
  };

  const weighted = {
    precision: totalSamples > 0 ? weightedPrecisionSum / totalSamples : 0,
    recall: totalSamples > 0 ? weightedRecallSum / totalSamples : 0,
    f1: totalSamples > 0 ? weightedF1Sum / totalSamples : 0,
  };

  const microPrecision = pooledTp + pooledFp > 0 ? pooledTp / (pooledTp + pooledFp) : 0;
  const microRecall = pooledTp + pooledFn > 0 ? pooledTp / (pooledTp + pooledFn) : 0;
  const microF1 =
    microPrecision + microRecall > 0
      ? (2 * microPrecision * microRecall) / (microPrecision + microRecall)
      : 0;

  const micro = {
    precision: microPrecision,
    recall: microRecall,
    f1: microF1,
  };

  // Off-diagonal confused pairs ranked by count descending, then deterministic label tie-break
  const confusedPairs = [];
  for (let r = 0; r < numClasses; r += 1) {
    for (let c = 0; c < numClasses; c += 1) {
      if (r === c) continue;
      const count = matrix[r][c];
      if (count > 0) {
        const support = rowSums[r];
        confusedPairs.push({
          actual: classes[r],
          predicted: classes[c],
          rowIndex: r,
          colIndex: c,
          count,
          pctOfActualClass: support > 0 ? (count / support) * 100 : 0,
          pctOfAllErrors: errorCount > 0 ? (count / errorCount) * 100 : 0,
        });
      }
    }
  }

  confusedPairs.sort((a, b) => {
    if (b.count !== a.count) return b.count - a.count;
    if (a.actual !== b.actual) return a.actual < b.actual ? -1 : 1;
    return a.predicted < b.predicted ? -1 : 1;
  });

  const topPairKey =
    confusedPairs.length > 0 ? `${confusedPairs[0].actual}\u0000${confusedPairs[0].predicted}` : null;
  const minorityThreshold = Math.min(0.15 * totalSamples, 0.55 * (totalSamples / Math.max(1, groundTruthLabelSet.size)));

  // Build Error Explorer records (Actual != Predicted)
  const errors = [];
  for (let i = 0; i < totalSamples; i += 1) {
    const s = samples[i];
    if (s.actual === s.predicted) continue;

    const normConf = confidence.normalizedValues[i] ?? null;
    const rawConfStr =
      s.rawConfidence === null || s.rawConfidence === undefined || String(s.rawConfidence).trim() === ''
        ? null
        : String(s.rawConfidence).trim();

    const actualSupport = rowSums[classIndex.get(s.actual)];
    const pairKey = `${s.actual}\u0000${s.predicted}`;

    let errorCategory = 'Standard Misclassification';
    if (normConf !== null && normConf >= 0.8) {
      errorCategory = 'High-Confidence Error';
    } else if (actualSupport > 0 && actualSupport <= minorityThreshold) {
      errorCategory = 'Minority-Class Error';
    } else if (pairKey === topPairKey) {
      errorCategory = 'Dominant Confusion Pair';
    } else if (normConf !== null && normConf < 0.55) {
      errorCategory = 'Low-Confidence Boundary';
    }

    errors.push({
      errorIndex: errors.length + 1,
      csvRowNumber: s.csvRowNumber,
      sampleId: s.sampleId,
      actual: s.actual,
      predicted: s.predicted,
      confidence: normConf,
      rawConfidence: rawConfStr,
      errorCategory,
    });
  }

  // Class distribution (Actual ground-truth classes)
  const classDistribution = perClass
    .filter((m) => m.support > 0)
    .map((m) => ({
      className: m.className,
      count: m.support,
      percentage: m.supportPct,
    }));

  const supports = classDistribution.map((c) => c.count);
  const maxSupport = supports.length > 0 ? Math.max(...supports) : 0;
  const minSupport = supports.length > 0 ? Math.min(...supports) : 0;
  const imbalanceRatio = minSupport > 0 ? maxSupport / minSupport : null;

  const evaluationTimeMs = Number((performance.now() - startTime).toFixed(2));

  return {
    modelName,
    isEmpty: false,
    totalSamples,
    correctCount,
    errorCount,
    accuracy,
    classes,
    unseenPredictedClasses: Array.from(predictedOnlyLabelSet),
    confusionMatrix: {
      labels: classes,
      counts: matrix,
      rowNormalizedPct: normalizedMatrix,
      rowSupports: rowSums,
      colPredictedCounts: colSums,
    },
    perClass,
    macro,
    weighted,
    micro,
    confusedPairs,
    errors,
    confidence,
    classDistribution,
    imbalance: {
      maxSupport,
      minSupport,
      imbalanceRatio,
      isImbalanced: imbalanceRatio !== null && imbalanceRatio >= 1.5,
    },
    policies: EVALUATION_POLICIES,
    evaluationTimeMs,
  };
}

/**
 * Extracts and aligns samples from parsed CSV rows according to the validated column mapping,
 * ensuring no silent row drops and strict sample alignment when two models are mapped.
 */
export function extractAlignedDataset(parsedCsv, mapping) {
  const { headerIndexMap, rows, stats } = parsedCsv;
  const actualIdx = headerIndexMap[mapping.actualLabel];
  const predAIdx = headerIndexMap[mapping.predA];
  const predBIdx = mapping.predB ? headerIndexMap[mapping.predB] : -1;
  const confAIdx = mapping.confidenceA ? headerIndexMap[mapping.confidenceA] : -1;
  const confBIdx = mapping.predB && mapping.confidenceB ? headerIndexMap[mapping.confidenceB] : -1;
  const sampleIdIdx = mapping.sampleId ? headerIndexMap[mapping.sampleId] : -1;

  const hasModelB = predBIdx >= 0;

  const samplesA = [];
  const samplesB = [];
  const excludedRows = [];

  let missingActualCount = 0;
  let missingPredACount = 0;
  let missingPredBCount = 0;
  let oversizedLabelCount = 0;

  for (let i = 0; i < rows.length; i += 1) {
    const { csvRowNumber, cells } = rows[i];
    const rawSampleId = sampleIdIdx >= 0 ? String(cells[sampleIdIdx] ?? '').trim() : '';
    const sampleId = rawSampleId !== '' ? rawSampleId : `${csvRowNumber - 1}`;

    const actual = String(cells[actualIdx] ?? '').trim();
    const predA = String(cells[predAIdx] ?? '').trim();
    const predB = hasModelB ? String(cells[predBIdx] ?? '').trim() : '';

    const reasons = [];
    if (actual === '') {
      missingActualCount += 1;
      reasons.push('missing_actual');
    }
    if (predA === '') {
      missingPredACount += 1;
      reasons.push('missing_pred_a');
    }
    if (hasModelB && predB === '') {
      missingPredBCount += 1;
      reasons.push('missing_pred_b');
    }

    if (
      reasons.length === 0 &&
      (actual.length > DATASET_LIMITS.MAX_LABEL_LENGTH ||
        predA.length > DATASET_LIMITS.MAX_LABEL_LENGTH ||
        (hasModelB && predB.length > DATASET_LIMITS.MAX_LABEL_LENGTH))
    ) {
      oversizedLabelCount += 1;
      reasons.push('label_exceeds_max_length');
    }

    if (reasons.length > 0) {
      excludedRows.push({
        csvRowNumber,
        sampleId,
        reasons,
      });
      continue;
    }

    samplesA.push({
      csvRowNumber,
      sampleId,
      actual,
      predicted: predA,
      rawConfidence: confAIdx >= 0 ? cells[confAIdx] : null,
    });

    if (hasModelB) {
      samplesB.push({
        csvRowNumber,
        sampleId,
        actual,
        predicted: predB,
        rawConfidence: confBIdx >= 0 ? cells[confBIdx] : null,
      });
    }
  }

  return {
    hasModelB,
    samplesA,
    samplesB,
    alignment: {
      totalCsvDataRows: stats?.totalRawDataRows ?? rows.length,
      validStructureRows: rows.length,
      malformedCsvRowCount: stats?.malformedRowCount ?? 0,
      evaluatedAlignedRows: samplesA.length,
      excludedRowCount: excludedRows.length,
      missingActualCount,
      missingPredACount,
      missingPredBCount,
      oversizedLabelCount,
      excludedRowsSample: excludedRows.slice(0, 25),
      isStrictlyAligned: true,
    },
  };
}

function createEmptyEvaluation(modelName, startTime) {
  return {
    modelName,
    isEmpty: true,
    totalSamples: 0,
    correctCount: 0,
    errorCount: 0,
    accuracy: 0,
    classes: [],
    unseenPredictedClasses: [],
    confusionMatrix: {
      labels: [],
      counts: [],
      rowNormalizedPct: [],
      rowSupports: [],
      colPredictedCounts: [],
    },
    perClass: [],
    macro: { precision: 0, recall: 0, f1: 0 },
    weighted: { precision: 0, recall: 0, f1: 0 },
    micro: { precision: 0, recall: 0, f1: 0 },
    confusedPairs: [],
    errors: [],
    confidence: analyzeConfidence([], 'auto'),
    classDistribution: [],
    imbalance: { maxSupport: 0, minSupport: 0, imbalanceRatio: null, isImbalanced: false },
    policies: EVALUATION_POLICIES,
    evaluationTimeMs: Number((performance.now() - startTime).toFixed(2)),
  };
}
