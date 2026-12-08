import { EVALUATION_POLICIES, FORMULA_INJECTION_TRIGGERS } from './constants.js';

// Matches leading ASCII C0/C1 control bytes (including \t, \r, \n, \v, \f) or Unicode Cf formatting code points (e.g. \u200B, \u2060, \uFEFF, bidi overrides)
const LEADING_CONTROL_OR_FORMAT_RE = /^[\x00-\x1F\x7F-\x9F\p{Cf}]/u;
// Matches any leading run of whitespace, C0/C1 control bytes, or Unicode Cf formatting characters
const LEADING_IGNORABLE_RE = /^[\s\x00-\x1F\x7F-\x9F\p{Cf}]+/u;
// Detects whether a leading whitespace prefix contains non-space control or Unicode Cf characters
const CONTROL_OR_FORMAT_ANYWHERE_RE = /[\x00-\x1F\x7F-\x9F\p{Cf}]/u;

function isLineFormulaOrControlRisk(line) {
  if (!line || line.length === 0) return false;

  const first = line[0];
  if (FORMULA_INJECTION_TRIGGERS.has(first)) {
    return true;
  }

  if (LEADING_CONTROL_OR_FORMAT_RE.test(line)) {
    return true;
  }

  const prefixMatch = line.match(LEADING_IGNORABLE_RE);
  if (prefixMatch) {
    const prefix = prefixMatch[0];
    const restFirst = line.slice(prefix.length)[0] || '';
    if (FORMULA_INJECTION_TRIGGERS.has(restFirst)) {
      return true;
    }
    if (CONTROL_OR_FORMAT_ANYWHERE_RE.test(prefix)) {
      return true;
    }
  }

  return false;
}

/**
 * Conservative CSV cell sanitizer protecting spreadsheet imports against formula/DDE
 * injection while preserving RFC-4180 quoting and avoiding unnecessary data mutation.
 *
 * Serialization rules:
 * - Finite numeric primitives (including negative numbers such as -0.0284) serialize directly.
 * - Normal text, commas, quotes, and benign multiline strings serialize per RFC-4180 without added `'`.
 * - Strings (or interior lines within multiline cells) beginning with `=`, `+`, `-`, `@`, `|`,
 *   ASCII C0/C1 control characters (`0x00–0x1F`, `0x7F–0x9F`), Unicode formatting characters (`\p{Cf}`),
 *   or leading whitespace/control/format runs followed by a trigger character are prefixed with `'`
 *   and enclosed in RFC-4180 double quotes.
 *
 * Note: Spreadsheet applications vary in import behavior; this applies conservative industry
 * mitigations without claiming universal protection across every third-party parser configuration.
 *
 * @param {unknown} value
 * @returns {string}
 */
export function sanitizeCsvCell(value) {
  if (value === null || value === undefined) {
    return '';
  }

  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : '';
  }

  if (typeof value === 'boolean') {
    return value ? 'true' : 'false';
  }

  let str = String(value);
  if (str.length === 0) {
    return '';
  }

  const startsWithRisk = isLineFormulaOrControlRisk(str);
  let interiorSanitized = false;

  if (str.includes('\n') || str.includes('\r')) {
    const parts = str.split(/(\r\n|\r|\n)/);
    for (let idx = 2; idx < parts.length; idx += 2) {
      if (isLineFormulaOrControlRisk(parts[idx])) {
        parts[idx] = `'${parts[idx]}`;
        interiorSanitized = true;
      }
    }
    if (interiorSanitized) {
      str = parts.join('');
    }
  }

  if (startsWithRisk) {
    str = `'${str}`;
  }

  const wasSanitized = startsWithRisk || interiorSanitized;

  const needsQuotes =
    wasSanitized ||
    str.includes(',') ||
    str.includes('"') ||
    str.includes('\n') ||
    str.includes('\r') ||
    str.includes('\t') ||
    CONTROL_OR_FORMAT_ANYWHERE_RE.test(str) ||
    str !== str.trim();

  if (needsQuotes) {
    return `"${str.replace(/"/g, '""')}"`;
  }

  return str;
}

/**
 * Serializes an array of row arrays into an RFC-4180 CSV string hardened against formula injection.
 * @param {Array<Array<unknown>>} rows
 * @returns {string}
 */
export function serializeSafeCsvRows(rows) {
  return rows.map((row) => row.map((cell) => sanitizeCsvCell(cell)).join(',')).join('\r\n') + '\r\n';
}

/**
 * Generates a privacy-preserving JSON summary report.
 * By default, NO raw sample-level rows or sample IDs are included in summary reports.
 */
export function generateJsonReport({
  datasetMeta,
  mapping,
  alignment,
  evalA,
  evalB = null,
  comparison = null,
  insights = [],
  timestamp = new Date().toISOString(),
}) {
  const startTime = performance.now();

  const summarizeEval = (ev) => {
    if (!ev || ev.isEmpty) return null;
    return {
      modelName: ev.modelName,
      evaluatedSamples: ev.totalSamples,
      correctPredictions: ev.correctCount,
      incorrectPredictions: ev.errorCount,
      overallMetrics: {
        accuracy: round6(ev.accuracy),
        macroPrecision: round6(ev.macro.precision),
        macroRecall: round6(ev.macro.recall),
        macroF1: round6(ev.macro.f1),
        weightedPrecision: round6(ev.weighted.precision),
        weightedRecall: round6(ev.weighted.recall),
        weightedF1: round6(ev.weighted.f1),
        microPrecision: round6(ev.micro.precision),
        microRecall: round6(ev.micro.recall),
        microF1: round6(ev.micro.f1),
      },
      classCounts: ev.classDistribution.map((c) => ({
        className: c.className,
        support: c.count,
        percentage: round4(c.percentage),
      })),
      unseenPredictedClasses: ev.unseenPredictedClasses,
      confusionMatrix: {
        labels: ev.confusionMatrix.labels,
        counts: ev.confusionMatrix.counts,
        rowNormalizedPercentages: ev.confusionMatrix.rowNormalizedPct.map((row) =>
          row.map((v) => round4(v))
        ),
      },
      perClassMetrics: ev.perClass.map((c) => ({
        className: c.className,
        tp: c.tp,
        fp: c.fp,
        fn: c.fn,
        tn: c.tn,
        support: c.support,
        predictedCount: c.predictedCount,
        precision: round6(c.precision),
        recall: round6(c.recall),
        f1: round6(c.f1),
        precisionUndefined: c.precisionUndefined,
        recallUndefined: c.recallUndefined,
        f1Undefined: c.f1Undefined,
      })),
      topConfusedPairs: ev.confusedPairs.slice(0, 15).map((p) => ({
        actual: p.actual,
        predicted: p.predicted,
        count: p.count,
        pctOfActualClass: round4(p.pctOfActualClass),
        pctOfAllErrors: round4(p.pctOfAllErrors),
      })),
      confidenceSummary: ev.confidence.available
        ? {
            resolvedScale: ev.confidence.resolvedScale,
            validCount: ev.confidence.validCount,
            missingCount: ev.confidence.missingCount,
            invalidCount: ev.confidence.invalidCount,
            meanConfidence: round6(ev.confidence.meanConfidence),
            meanCorrectConfidence:
              ev.confidence.meanCorrectConfidence !== null
                ? round6(ev.confidence.meanCorrectConfidence)
                : null,
            meanIncorrectConfidence:
              ev.confidence.meanIncorrectConfidence !== null
                ? round6(ev.confidence.meanIncorrectConfidence)
                : null,
            highConfidenceErrorCount: ev.confidence.highConfidenceErrorCount,
          }
        : {
            available: false,
            requiresExplicitSelection: Boolean(ev.confidence.requiresExplicitSelection),
            ambiguityReason: ev.confidence.ambiguityReason || null,
            invalidCount: ev.confidence.invalidCount || 0,
          },
    };
  };

  const payload = {
    reportSchema: 'modelscope-evaluation-report-v1.0',
    generatedAt: timestamp,
    privacyNotice:
      'Summary export omits raw sample-level prediction rows and sample identifiers by default.',
    datasetSummary: {
      fileName: datasetMeta?.fileName || 'unknown.csv',
      isSyntheticDemo: Boolean(datasetMeta?.isDemo),
      totalCsvRows: alignment?.totalCsvDataRows ?? 0,
      evaluatedAlignedSamples: alignment?.evaluatedAlignedRows ?? evalA?.totalSamples ?? 0,
      excludedRowCount: alignment?.excludedRowCount ?? 0,
      malformedCsvRowCount: alignment?.malformedCsvRowCount ?? 0,
      exclusionBreakdown: {
        missingActual: alignment?.missingActualCount ?? 0,
        missingModelA: alignment?.missingPredACount ?? 0,
        missingModelB: alignment?.missingPredBCount ?? 0,
        oversizedLabels: alignment?.oversizedLabelCount ?? 0,
      },
      mappedColumns: {
        actualLabel: mapping?.actualLabel || null,
        modelAPrediction: mapping?.predA || null,
        modelBPrediction: mapping?.predB || null,
        modelAConfidence: mapping?.confidenceA || null,
        modelBConfidence: mapping?.confidenceB || null,
        sampleIdMapped: Boolean(mapping?.sampleId),
      },
    },
    modelNames: evalB ? [evalA.modelName, evalB.modelName] : [evalA.modelName],
    models: {
      modelA: summarizeEval(evalA),
      modelB: summarizeEval(evalB),
    },
    comparisonMetrics: comparison
      ? {
          alignedSamples: comparison.alignedSamples,
          differencesModelAMinusModelB: {
            accuracyPercentagePoints: round4(comparison.deltas.accuracyPp),
            macroPrecision: round6(comparison.deltas.macroPrecision),
            macroRecall: round6(comparison.deltas.macroRecall),
            macroF1: round6(comparison.deltas.macroF1),
            weightedF1: round6(comparison.deltas.weightedF1),
            errorCountDiff: comparison.deltas.errorCountDiff,
          },
          agreementSummary: comparison.agreement,
          hasMetricDivergence: comparison.hasMetricDivergence,
          rankingExplanation: comparison.rankingExplanation,
          perClassDifferences: comparison.perClassComparison.map((c) => ({
            className: c.className,
            support: c.support,
            precisionDiff: round6(c.diff.precision),
            recallDiff: round6(c.diff.recall),
            f1Diff: round6(c.diff.f1),
          })),
        }
      : null,
    ruleBasedInsights: insights.map(({ id, category, title, message, suggestion }) => ({
      id,
      category,
      title,
      message,
      suggestion,
    })),
    evaluationAssumptions: EVALUATION_POLICIES,
  };

  const jsonText = JSON.stringify(payload, null, 2);
  const generationTimeMs = Number((performance.now() - startTime).toFixed(2));

  return {
    content: jsonText,
    payload,
    generationTimeMs,
  };
}

/**
 * Generates a formula-injection-hardened CSV summary report containing model-level
 * and per-class metrics (without raw sample-level rows).
 */
export function generateCsvMetricsReport({ evalA, evalB = null, comparison = null }) {
  const startTime = performance.now();
  const rows = [];

  // Section 1: Model-Level Summary
  rows.push([
    'Section',
    'Model',
    'Evaluated_Samples',
    'Correct',
    'Errors',
    'Accuracy',
    'Macro_Precision',
    'Macro_Recall',
    'Macro_F1',
    'Weighted_Precision',
    'Weighted_Recall',
    'Weighted_F1',
    'Micro_Precision',
    'Micro_Recall',
    'Micro_F1',
  ]);

  const appendModelSummary = (ev) => {
    if (!ev || ev.isEmpty) return;
    rows.push([
      'Model_Summary',
      ev.modelName,
      ev.totalSamples,
      ev.correctCount,
      ev.errorCount,
      round6(ev.accuracy),
      round6(ev.macro.precision),
      round6(ev.macro.recall),
      round6(ev.macro.f1),
      round6(ev.weighted.precision),
      round6(ev.weighted.recall),
      round6(ev.weighted.f1),
      round6(ev.micro.precision),
      round6(ev.micro.recall),
      round6(ev.micro.f1),
    ]);
  };

  appendModelSummary(evalA);
  appendModelSummary(evalB);

  if (comparison) {
    rows.push([
      'Comparison_Delta_pp_or_Score',
      `${evalA.modelName} minus ${evalB.modelName}`,
      comparison.alignedSamples,
      evalA.correctCount - evalB.correctCount,
      comparison.deltas.errorCountDiff,
      `${round4(comparison.deltas.accuracyPp)} pp`,
      round6(comparison.deltas.macroPrecision),
      round6(comparison.deltas.macroRecall),
      round6(comparison.deltas.macroF1),
      round6(comparison.deltas.weightedPrecision),
      round6(comparison.deltas.weightedRecall),
      round6(comparison.deltas.weightedF1),
      round6(evalA.micro.precision - evalB.micro.precision),
      round6(evalA.micro.recall - evalB.micro.recall),
      round6(evalA.micro.f1 - evalB.micro.f1),
    ]);
  }

  rows.push([]);

  // Section 2: Per-Class Metrics
  rows.push([
    'Section',
    'Model',
    'Class_Label',
    'Support',
    'Predicted_Count',
    'TP',
    'FP',
    'FN',
    'TN',
    'Precision',
    'Recall',
    'F1_Score',
  ]);

  const appendPerClass = (ev) => {
    if (!ev || ev.isEmpty) return;
    for (const c of ev.perClass) {
      rows.push([
        'Per_Class',
        ev.modelName,
        c.className,
        c.support,
        c.predictedCount,
        c.tp,
        c.fp,
        c.fn,
        c.tn,
        round6(c.precision),
        round6(c.recall),
        round6(c.f1),
      ]);
    }
  };

  appendPerClass(evalA);
  appendPerClass(evalB);

  const csvContent = serializeSafeCsvRows(rows);
  const generationTimeMs = Number((performance.now() - startTime).toFixed(2));

  return {
    content: csvContent,
    generationTimeMs,
  };
}

/**
 * Explicit, separate export of misclassified rows for Error Explorer auditing.
 * Hardened against CSV formula injection on Sample_ID, Actual_Label, and Predicted_Label.
 */
export function generateErrorRowsCsv(errors = [], modelName = 'Model A') {
  const startTime = performance.now();
  const rows = [
    [
      'Model',
      'CSV_Row',
      'Sample_ID',
      'Actual_Label',
      'Predicted_Label',
      'Normalized_Confidence',
      'Error_Category',
    ],
  ];

  for (const err of errors) {
    rows.push([
      modelName,
      err.csvRowNumber,
      err.sampleId,
      err.actual,
      err.predicted,
      err.confidence !== null && err.confidence !== undefined
        ? round4(err.confidence)
        : 'Not provided',
      err.errorCategory,
    ]);
  }

  const content = serializeSafeCsvRows(rows);
  const generationTimeMs = Number((performance.now() - startTime).toFixed(2));
  return { content, generationTimeMs };
}

function round6(n) {
  return typeof n === 'number' && Number.isFinite(n) ? Number(n.toFixed(6)) : 0;
}

function round4(n) {
  return typeof n === 'number' && Number.isFinite(n) ? Number(n.toFixed(4)) : 0;
}
