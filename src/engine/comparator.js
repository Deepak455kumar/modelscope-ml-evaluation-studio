import { orderClassLabelsDeterministically } from './evaluator.js';

export const RANKING_METRICS = Object.freeze([
  {
    id: 'macroF1',
    label: 'Macro F1',
    unit: 'score',
    description:
      'Treats every class equally regardless of class size; sensitive to minority-class failures.',
  },
  {
    id: 'accuracy',
    label: 'Accuracy',
    unit: 'pp',
    description:
      'Share of total predictions that are correct; dominated by majority classes on imbalanced datasets.',
  },
  {
    id: 'weightedF1',
    label: 'Weighted F1',
    unit: 'score',
    description:
      'Support-weighted average of per-class F1 scores; reflects dataset class prevalence.',
  },
  {
    id: 'macroPrecision',
    label: 'Macro Precision',
    unit: 'score',
    description:
      'Unweighted average precision across classes; prioritizes low false-positive rates across all classes.',
  },
  {
    id: 'macroRecall',
    label: 'Macro Recall',
    unit: 'score',
    description:
      'Unweighted average recall across classes; prioritizes low false-negative rates on every class.',
  },
]);

/**
 * Compares Model A and Model B evaluations computed over the exact same aligned sample set.
 * Computes honest units: percentage points (pp) for Accuracy, decimal differences for F1/Precision/Recall.
 *
 * @param {object} evalA Output of evaluatePredictions for Model A
 * @param {object} evalB Output of evaluatePredictions for Model B
 * @param {Array<{ actual: string, predicted: string }>} samplesA
 * @param {Array<{ actual: string, predicted: string }>} samplesB
 */
export function compareModels(evalA, evalB, samplesA = [], samplesB = []) {
  const startTime = performance.now();

  if (!evalA || !evalB || evalA.isEmpty || evalB.isEmpty) {
    return null;
  }

  if (evalA.totalSamples !== evalB.totalSamples || samplesA.length !== samplesB.length) {
    throw new Error(
      `Fair comparison violation: Model A (${evalA.totalSamples}) and Model B (${evalB.totalSamples}) do not have identical aligned sample counts.`
    );
  }

  // Verify sample-by-sample ground-truth alignment and compute agreement breakdown
  let bothCorrect = 0;
  let onlyACorrect = 0;
  let onlyBCorrect = 0;
  let bothWrong = 0;
  let bothWrongSamePrediction = 0;
  let agreementCount = 0;

  for (let i = 0; i < samplesA.length; i += 1) {
    const a = samplesA[i];
    const b = samplesB[i];
    if (a.actual !== b.actual) {
      throw new Error(`Ground-truth mismatch at aligned sample index ${i}.`);
    }
    const aOk = a.actual === a.predicted;
    const bOk = b.actual === b.predicted;
    if (a.predicted === b.predicted) agreementCount += 1;

    if (aOk && bOk) {
      bothCorrect += 1;
    } else if (aOk && !bOk) {
      onlyACorrect += 1;
    } else if (!aOk && bOk) {
      onlyBCorrect += 1;
    } else {
      bothWrong += 1;
      if (a.predicted === b.predicted) {
        bothWrongSamePrediction += 1;
      }
    }
  }

  const totalAligned = evalA.totalSamples;

  // Overall deltas with explicit units
  const deltas = {
    // Accuracy difference in percentage points (pp), NOT relative %
    accuracyPp: (evalA.accuracy - evalB.accuracy) * 100,
    accuracyDecimal: evalA.accuracy - evalB.accuracy,
    macroPrecision: evalA.macro.precision - evalB.macro.precision,
    macroRecall: evalA.macro.recall - evalB.macro.recall,
    macroF1: evalA.macro.f1 - evalB.macro.f1,
    weightedPrecision: evalA.weighted.precision - evalB.weighted.precision,
    weightedRecall: evalA.weighted.recall - evalB.weighted.recall,
    weightedF1: evalA.weighted.f1 - evalB.weighted.f1,
    errorCountDiff: evalA.errorCount - evalB.errorCount,
  };

  // Unified per-class comparison across union of classes
  const allClasses = orderClassLabelsDeterministically([...evalA.classes, ...evalB.classes]);
  const mapA = new Map(evalA.perClass.map((c) => [c.className, c]));
  const mapB = new Map(evalB.perClass.map((c) => [c.className, c]));

  const emptyClass = (className) => ({
    className,
    tp: 0,
    fp: 0,
    fn: 0,
    tn: totalAligned,
    support: 0,
    supportPct: 0,
    predictedCount: 0,
    precision: 0,
    recall: 0,
    f1: 0,
  });

  const perClassComparison = allClasses.map((className) => {
    const a = mapA.get(className) || emptyClass(className);
    const b = mapB.get(className) || emptyClass(className);
    return {
      className,
      support: Math.max(a.support, b.support),
      modelA: {
        precision: a.precision,
        recall: a.recall,
        f1: a.f1,
        predictedCount: a.predictedCount,
      },
      modelB: {
        precision: b.precision,
        recall: b.recall,
        f1: b.f1,
        predictedCount: b.predictedCount,
      },
      diff: {
        precision: a.precision - b.precision,
        recall: a.recall - b.recall,
        f1: a.f1 - b.f1,
      },
    };
  });

  // Ranking per metric to check if different metrics rank differently
  const rankingsByMetric = {};
  const winners = new Set();

  for (const metric of RANKING_METRICS) {
    const valA = getMetricValue(evalA, metric.id);
    const valB = getMetricValue(evalB, metric.id);
    const rawDiff = valA - valB;
    const eps = 1e-12;
    let leader = 'Tie';
    if (rawDiff > eps) leader = evalA.modelName;
    else if (rawDiff < -eps) leader = evalB.modelName;

    if (leader !== 'Tie') winners.add(leader);

    rankingsByMetric[metric.id] = {
      metricId: metric.id,
      label: metric.label,
      unit: metric.unit,
      modelAValue: valA,
      modelBValue: valB,
      diff: metric.unit === 'pp' ? rawDiff * 100 : rawDiff,
      leader,
    };
  }

  const hasMetricDivergence = winners.size > 1;

  // Also check per-class divergence (does trailing model win on at least one class F1?)
  const classesWonByA = perClassComparison.filter((c) => c.diff.f1 > 1e-9).map((c) => c.className);
  const classesWonByB = perClassComparison.filter((c) => c.diff.f1 < -1e-9).map((c) => c.className);

  const comparisonTimeMs = Number((performance.now() - startTime).toFixed(2));

  return {
    alignedSamples: totalAligned,
    modelAName: evalA.modelName,
    modelBName: evalB.modelName,
    deltas,
    perClassComparison,
    agreement: {
      bothCorrect,
      onlyACorrect,
      onlyBCorrect,
      bothWrong,
      bothWrongSamePrediction,
      bothWrongDifferentPrediction: bothWrong - bothWrongSamePrediction,
      predictionAgreementRate: totalAligned > 0 ? agreementCount / totalAligned : 0,
    },
    rankingsByMetric,
    hasMetricDivergence,
    classesWonByA,
    classesWonByB,
    rankingExplanation: buildRankingNuanceExplanation(
      evalA,
      evalB,
      hasMetricDivergence,
      classesWonByA,
      classesWonByB
    ),
    comparisonTimeMs,
  };
}

function getMetricValue(evaluation, metricId) {
  switch (metricId) {
    case 'accuracy':
      return evaluation.accuracy;
    case 'macroF1':
      return evaluation.macro.f1;
    case 'weightedF1':
      return evaluation.weighted.f1;
    case 'macroPrecision':
      return evaluation.macro.precision;
    case 'macroRecall':
      return evaluation.macro.recall;
    default:
      return evaluation.macro.f1;
  }
}

function buildRankingNuanceExplanation(evalA, evalB, hasMetricDivergence, classesWonByA, classesWonByB) {
  if (hasMetricDivergence) {
    return `Different aggregate metrics rank ${evalA.modelName} and ${evalB.modelName} differently because Accuracy and Weighted F1 weight classes by sample count, whereas Macro F1, Macro Precision, and Macro Recall weight every class equally. Select the metric aligned with your domain cost of errors rather than assuming universal superiority.`;
  }
  if (classesWonByA.length > 0 && classesWonByB.length > 0) {
    return `Even though aggregate metrics align on the leading model, per-class F1 trade-offs remain: ${evalA.modelName} leads on ${classesWonByA.length} class(es) while ${evalB.modelName} leads on ${classesWonByB.length} class(es).`;
  }
  return `Aggregate metrics are evaluated on ${evalA.totalSamples.toLocaleString()} strictly aligned samples. No single metric implies universal superiority across all deployment thresholds or class costs.`;
}
