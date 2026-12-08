/**
 * Deterministic Rule-Based Insights Generator
 * Every insight is derived purely from computed evaluation statistics and real numbers.
 * Never claims generative AI or live model training/inference.
 */

/**
 * @param {object} evalA Primary evaluation result
 * @param {object | null} comparison Optional Model A vs Model B comparison result
 * @param {object | null} evalB Optional Model B evaluation result
 * @param {object | null} alignment Optional alignment summary
 */
export function generateRuleBasedInsights(evalA, comparison = null, evalB = null, alignment = null) {
  if (!evalA || evalA.isEmpty) {
    return [];
  }

  const insights = [];

  // 1. Dominant confusion pair insight
  if (evalA.confusedPairs.length > 0) {
    const top = evalA.confusedPairs[0];
    insights.push({
      id: 'dominant-confusion',
      severity: 'highlight',
      category: 'Confusion Pattern',
      title: `Most frequent error: ${top.actual} → ${top.predicted}`,
      message: `${top.count.toLocaleString()} ${top.actual} samples were misclassified as ${top.predicted} (${top.pctOfActualClass.toFixed(1)}% of all ${top.actual} samples, ${top.pctOfAllErrors.toFixed(1)}% of ${evalA.modelName} errors).`,
      suggestion: `Inspect feature overlap or labeling ambiguity between "${top.actual}" and "${top.predicted}" samples in the Error Explorer.`,
    });
  } else {
    insights.push({
      id: 'zero-errors',
      severity: 'positive',
      category: 'Exact Match',
      title: 'Zero misclassifications on evaluated set',
      message: `${evalA.modelName} predicted all ${evalA.totalSamples.toLocaleString()} evaluated samples accurately (100.0% accuracy).`,
      suggestion: 'Verify that ground-truth labels or data splits did not leak into prediction features.',
    });
  }

  // 2. Lowest recall ground-truth class
  const supportedClasses = evalA.perClass.filter((c) => c.support > 0);
  if (supportedClasses.length > 1) {
    const sortedByRecall = [...supportedClasses].sort((a, b) => a.recall - b.recall);
    const lowest = sortedByRecall[0];
    const highest = sortedByRecall[sortedByRecall.length - 1];
    if (highest.recall - lowest.recall >= 0.01) {
      insights.push({
        id: 'lowest-recall',
        severity: lowest.recall < 0.8 ? 'warning' : 'info',
        category: 'Per-Class Recall',
        title: `Class "${lowest.className}" has the lowest recall (${lowest.recall.toFixed(3)})`,
        message: `${evalA.modelName} missed ${lowest.fn.toLocaleString()} of ${lowest.support.toLocaleString()} "${lowest.className}" samples (recall ${lowest.recall.toFixed(3)} vs ${highest.recall.toFixed(3)} on "${highest.className}").`,
        suggestion: `Review false negatives for "${lowest.className}" if missed detections carry high domain cost.`,
      });
    }
  }

  // 3. Class imbalance & Accuracy vs Macro metric caution
  if (evalA.imbalance.isImbalanced && supportedClasses.length > 1) {
    const sortedSupport = [...supportedClasses].sort((a, b) => b.support - a.support);
    const majority = sortedSupport[0];
    const minority = sortedSupport[sortedSupport.length - 1];
    const gap = Math.abs(evalA.accuracy - evalA.macro.f1);
    insights.push({
      id: 'class-imbalance',
      severity: evalA.imbalance.imbalanceRatio >= 2.5 || gap >= 0.03 ? 'warning' : 'info',
      category: 'Class Distribution',
      title: `Class imbalance ratio of ${evalA.imbalance.imbalanceRatio.toFixed(2)}× detected`,
      message: `"${majority.className}" (${majority.support.toLocaleString()} samples, ${majority.supportPct.toFixed(1)}%) has ${evalA.imbalance.imbalanceRatio.toFixed(2)}× the support of "${minority.className}" (${minority.support.toLocaleString()} samples, ${minority.supportPct.toFixed(1)}%). Accuracy (${(evalA.accuracy * 100).toFixed(1)}%) can mask minority-class performance compared with Macro F1 (${evalA.macro.f1.toFixed(3)}).`,
      suggestion: 'Prioritize Macro F1 and per-class recall when minority-class errors matter equally.',
    });
  }

  // 4. Unseen predicted labels (0 support in ground truth)
  if (evalA.unseenPredictedClasses.length > 0) {
    const names = evalA.unseenPredictedClasses.map((c) => `"${c}"`).join(', ');
    insights.push({
      id: 'unseen-predicted',
      severity: 'warning',
      category: 'Label Schema',
      title: `${evalA.unseenPredictedClasses.length} predicted label(s) absent from ground truth`,
      message: `${evalA.modelName} emitted label(s) ${names} with 0 ground-truth support. Under zero_division=0, these classes have 0.000 precision, recall, and F1 and lower unweighted Macro averages.`,
      suggestion: 'Check for label-name mismatches or out-of-distribution classes in the prediction export.',
    });
  }

  // 5. Model A vs Model B comparison insight
  if (comparison && evalB) {
    const f1Rank = comparison.rankingsByMetric.macroF1;
    const accRank = comparison.rankingsByMetric.accuracy;
    if (comparison.hasMetricDivergence) {
      insights.push({
        id: 'model-divergence',
        severity: 'warning',
        category: 'Model Comparison',
        title: 'Model ranking depends on evaluation metric',
        message: `Across ${comparison.alignedSamples.toLocaleString()} aligned samples, ${accRank.leader} leads on Accuracy (${Math.abs(accRank.diff).toFixed(2)} pp difference) while ${f1Rank.leader} leads on Macro F1 (${Math.abs(f1Rank.diff).toFixed(3)} score difference).`,
        suggestion: 'Inspect per-class F1 deltas in the Compare studio before selecting a model.',
      });
    } else if (f1Rank.leader !== 'Tie') {
      const winner = f1Rank.leader;
      const runnerUp = winner === evalA.modelName ? evalB.modelName : evalA.modelName;
      insights.push({
        id: 'model-comparison',
        severity: 'positive',
        category: 'Model Comparison',
        title: `${winner} achieves higher Macro F1 than ${runnerUp}`,
        message: `${winner} leads Macro F1 by ${Math.abs(f1Rank.diff).toFixed(3)} (${evalA.macro.f1.toFixed(3)} vs ${evalB.macro.f1.toFixed(3)}) and Accuracy by ${Math.abs(accRank.diff).toFixed(2)} pp (${(evalA.accuracy * 100).toFixed(1)}% vs ${(evalB.accuracy * 100).toFixed(1)}%) on ${comparison.alignedSamples.toLocaleString()} aligned samples.`,
        suggestion:
          comparison.agreement.onlyBCorrect > 0 && winner === evalA.modelName
            ? `Note that ${evalB.modelName} still correctly solved ${comparison.agreement.onlyBCorrect.toLocaleString()} samples where ${evalA.modelName} erred.`
            : 'Review per-class trade-offs to confirm improvement holds on critical classes.',
      });
    }
  }

  // 6. Confidence insight (only when valid confidence data exists)
  if (evalA.confidence?.available) {
    const c = evalA.confidence;
    if (c.highConfidenceErrorCount > 0) {
      insights.push({
        id: 'high-confidence-errors',
        severity: 'warning',
        category: 'Confidence Profile',
        title: `${c.highConfidenceErrorCount.toLocaleString()} high-confidence misclassifications (≥ 0.80)`,
        message: `Mean normalized confidence is ${c.meanCorrectConfidence !== null ? c.meanCorrectConfidence.toFixed(3) : 'N/A'} on correct predictions versus ${c.meanIncorrectConfidence !== null ? c.meanIncorrectConfidence.toFixed(3) : 'N/A'} on errors (${c.resolvedScale} scale).`,
        suggestion: 'Filter Error Explorer by confidence ≥ 0.80 to audit potential ground-truth mislabels.',
      });
    }
  }

  // 7. Excluded / missing row alignment notice
  if (alignment && (alignment.excludedRowCount > 0 || alignment.malformedCsvRowCount > 0)) {
    const totalSkipped = alignment.excludedRowCount + alignment.malformedCsvRowCount;
    insights.push({
      id: 'data-hygiene',
      severity: 'warning',
      category: 'Data Hygiene & Alignment',
      title: `${totalSkipped.toLocaleString()} row(s) excluded to preserve data integrity`,
      message: `Evaluated ${alignment.evaluatedAlignedRows.toLocaleString()} complete aligned rows (${alignment.excludedRowCount} row(s) had missing required labels; ${alignment.malformedCsvRowCount} row(s) had malformed CSV column counts).`,
      suggestion: 'Inspect missing predictions in your upstream export pipeline if full coverage is expected.',
    });
  }

  return insights;
}
