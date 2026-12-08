import { describe, expect, it } from 'vitest';
import {
  evaluatePredictions,
  extractAlignedDataset,
  orderClassLabelsDeterministically,
} from '../../src/engine/evaluator.js';
import { compareModels } from '../../src/engine/comparator.js';
import { analyzeConfidence } from '../../src/engine/confidenceAnalyzer.js';
import { parseAndValidateCsv } from '../../src/engine/csvImporter.js';
import { runEvaluationPipeline } from '../../src/engine/pipeline.js';

function makeSamples(pairs, confs = []) {
  return pairs.map(([actual, predicted], idx) => ({
    csvRowNumber: idx + 2,
    sampleId: `S-${idx + 1}`,
    actual,
    predicted,
    rawConfidence: confs[idx] ?? null,
  }));
}

describe('Classification Evaluation Engine — Known-Answer Mathematical Verification', () => {
  it('computes exact binary confusion matrix, TP/FP/FN/TN, precision, recall, F1, and accuracy', () => {
    // 10 samples across classes Neg, Pos (lexicographical order: ['Neg', 'Pos'])
    // Pos: TP = 4, FP = 1 (Neg->Pos), FN = 2 (Pos->Neg), TN = 3 (Neg->Neg)
    // Neg: TP = 3, FP = 2, FN = 1, TN = 4
    const pairs = [
      ['Pos', 'Pos'],
      ['Pos', 'Pos'],
      ['Pos', 'Pos'],
      ['Pos', 'Pos'],
      ['Pos', 'Neg'],
      ['Pos', 'Neg'],
      ['Neg', 'Pos'],
      ['Neg', 'Neg'],
      ['Neg', 'Neg'],
      ['Neg', 'Neg'],
    ];

    const res = evaluatePredictions(makeSamples(pairs), { modelName: 'BinaryModel' });

    expect(res.classes).toEqual(['Neg', 'Pos']);
    expect(res.totalSamples).toBe(10);
    expect(res.correctCount).toBe(7);
    expect(res.errorCount).toBe(3);
    expect(res.accuracy).toBeCloseTo(0.7, 10);

    // Matrix rows=Actual [Neg, Pos], cols=Predicted [Neg, Pos]
    expect(res.confusionMatrix.counts).toEqual([
      [3, 1], // Actual Neg: 3 Neg, 1 Pos
      [2, 4], // Actual Pos: 2 Neg, 4 Pos
    ]);

    expect(res.confusionMatrix.rowNormalizedPct[0][0]).toBeCloseTo(75.0, 8);
    expect(res.confusionMatrix.rowNormalizedPct[0][1]).toBeCloseTo(25.0, 8);
    expect(res.confusionMatrix.rowNormalizedPct[1][0]).toBeCloseTo(33.33333333, 6);
    expect(res.confusionMatrix.rowNormalizedPct[1][1]).toBeCloseTo(66.66666667, 6);

    const neg = res.perClass.find((c) => c.className === 'Neg');
    const pos = res.perClass.find((c) => c.className === 'Pos');

    expect(pos).toMatchObject({ tp: 4, fp: 1, fn: 2, tn: 3, support: 6 });
    expect(pos.precision).toBeCloseTo(4 / 5, 10); // 0.8
    expect(pos.recall).toBeCloseTo(4 / 6, 10); // 2/3
    expect(pos.f1).toBeCloseTo((2 * 0.8 * (4 / 6)) / (0.8 + 4 / 6), 10); // 8/11 = 0.727272...

    expect(neg).toMatchObject({ tp: 3, fp: 2, fn: 1, tn: 4, support: 4 });
    expect(neg.precision).toBeCloseTo(3 / 5, 10); // 0.6
    expect(neg.recall).toBeCloseTo(3 / 4, 10); // 0.75
    expect(neg.f1).toBeCloseTo((2 * 0.6 * 0.75) / (0.6 + 0.75), 10); // 2/3 = 0.666666...

    // Macro averages
    expect(res.macro.precision).toBeCloseTo((0.8 + 0.6) / 2, 10); // 0.7
    expect(res.macro.recall).toBeCloseTo((4 / 6 + 3 / 4) / 2, 10); // 17/24 = 0.708333...
    expect(res.macro.f1).toBeCloseTo((8 / 11 + 2 / 3) / 2, 10); // 46/66 = 23/33

    // Weighted averages (weights: Neg=4/10, Pos=6/10)
    expect(res.weighted.precision).toBeCloseTo(0.4 * 0.6 + 0.6 * 0.8, 10); // 0.72
    expect(res.weighted.recall).toBeCloseTo(0.4 * 0.75 + 0.6 * (4 / 6), 10); // 0.70 === accuracy
    expect(res.weighted.f1).toBeCloseTo(0.4 * (2 / 3) + 0.6 * (8 / 11), 10);

    // Micro averages (single-label multiclass: micro P = micro R = micro F1 = accuracy)
    expect(res.micro.precision).toBeCloseTo(0.7, 10);
    expect(res.micro.recall).toBeCloseTo(0.7, 10);
    expect(res.micro.f1).toBeCloseTo(0.7, 10);
  });

  it('computes exact multiclass metrics matching independent hand/scikit-learn calculations', () => {
    // Prompt example dataset (5 samples across Bird, Cat, Dog)
    // 1: Cat -> Cat
    // 2: Dog -> Bird
    // 3: Bird -> Bird
    // 4: Cat -> Dog
    // 5: Dog -> Dog
    const pairs = [
      ['Cat', 'Cat'],
      ['Dog', 'Bird'],
      ['Bird', 'Bird'],
      ['Cat', 'Dog'],
      ['Dog', 'Dog'],
    ];

    const res = evaluatePredictions(makeSamples(pairs));
    // Deterministic class order: ['Bird', 'Cat', 'Dog']
    expect(res.classes).toEqual(['Bird', 'Cat', 'Dog']);
    expect(res.accuracy).toBeCloseTo(3 / 5, 10); // 0.6

    // Bird: Actual=1 (row 3), Pred=2 (rows 2,3) -> TP=1, FP=1, FN=0, TN=3 -> P=0.5, R=1.0, F1=2/3
    // Cat:  Actual=2 (rows 1,4), Pred=1 (row 1) -> TP=1, FP=0, FN=1, TN=3 -> P=1.0, R=0.5, F1=2/3
    // Dog:  Actual=2 (rows 2,5), Pred=2 (rows 4,5) -> TP=1, FP=1, FN=1, TN=2 -> P=0.5, R=0.5, F1=0.5
    const [bird, cat, dog] = res.perClass;

    expect(bird).toMatchObject({ className: 'Bird', tp: 1, fp: 1, fn: 0, tn: 3, support: 1 });
    expect(bird.precision).toBeCloseTo(0.5, 10);
    expect(bird.recall).toBeCloseTo(1.0, 10);
    expect(bird.f1).toBeCloseTo(2 / 3, 10);

    expect(cat).toMatchObject({ className: 'Cat', tp: 1, fp: 0, fn: 1, tn: 3, support: 2 });
    expect(cat.precision).toBeCloseTo(1.0, 10);
    expect(cat.recall).toBeCloseTo(0.5, 10);
    expect(cat.f1).toBeCloseTo(2 / 3, 10);

    expect(dog).toMatchObject({ className: 'Dog', tp: 1, fp: 1, fn: 1, tn: 2, support: 2 });
    expect(dog.precision).toBeCloseTo(0.5, 10);
    expect(dog.recall).toBeCloseTo(0.5, 10);
    expect(dog.f1).toBeCloseTo(0.5, 10);

    // Macro F1 = (2/3 + 2/3 + 1/2) / 3 = (11/6) / 3 = 11/18
    expect(res.macro.precision).toBeCloseTo((0.5 + 1.0 + 0.5) / 3, 10);
    expect(res.macro.recall).toBeCloseTo((1.0 + 0.5 + 0.5) / 3, 10);
    expect(res.macro.f1).toBeCloseTo(11 / 18, 10);

    // Weighted F1 = (1*(2/3) + 2*(2/3) + 2*(1/2)) / 5 = (2 + 1) / 5 = 3/5 = 0.6
    expect(res.weighted.f1).toBeCloseTo(0.6, 10);
  });

  it('enforces zero_division=0 when a ground-truth class is never predicted and when an unseen label is predicted', () => {
    // Ground truth has 'A' (2 samples) and 'B' (2 samples).
    // Model never predicts 'B' (TP+FP=0 for B -> precision undefined -> 0)
    // Model predicts unseen 'Ghost' once (TP+FN=0 for Ghost -> support=0, recall undefined -> 0)
    const pairs = [
      ['A', 'A'],
      ['A', 'A'],
      ['B', 'A'],
      ['B', 'Ghost'],
    ];

    const res = evaluatePredictions(makeSamples(pairs));
    expect(res.classes).toEqual(['A', 'B', 'Ghost']);
    expect(res.unseenPredictedClasses).toEqual(['Ghost']);

    const clsA = res.perClass.find((c) => c.className === 'A');
    const clsB = res.perClass.find((c) => c.className === 'B');
    const clsGhost = res.perClass.find((c) => c.className === 'Ghost');

    // A: TP=2, FP=1, FN=0 -> P=2/3, R=1, F1=4/5
    expect(clsA.precision).toBeCloseTo(2 / 3, 10);
    expect(clsA.recall).toBeCloseTo(1.0, 10);
    expect(clsA.f1).toBeCloseTo(0.8, 10);

    // B: TP=0, FP=0, FN=2 -> P undefined (0), R=0, F1 undefined (0)
    expect(clsB.precisionUndefined).toBe(true);
    expect(clsB.recallUndefined).toBe(false);
    expect(clsB.f1Undefined).toBe(true);
    expect(clsB.precision).toBe(0);
    expect(clsB.recall).toBe(0);
    expect(clsB.f1).toBe(0);

    // Ghost: TP=0, FP=1, FN=0, support=0 -> P=0, R undefined (0), F1 undefined (0)
    expect(clsGhost.support).toBe(0);
    expect(clsGhost.isUnseenInGroundTruth).toBe(true);
    expect(clsGhost.precisionUndefined).toBe(false);
    expect(clsGhost.recallUndefined).toBe(true);
    expect(clsGhost.precision).toBe(0);
    expect(clsGhost.recall).toBe(0);
    expect(clsGhost.f1).toBe(0);
    // Row-normalized percentage row for 0-support class must not contain NaN
    const ghostIdx = res.classes.indexOf('Ghost');
    expect(res.confusionMatrix.rowNormalizedPct[ghostIdx]).toEqual([0, 0, 0]);

    // Macro F1 across 3 union classes: (0.8 + 0 + 0) / 3
    expect(res.macro.f1).toBeCloseTo(0.8 / 3, 10);
    // Weighted F1 weights by support (A=2, B=2, Ghost=0): (2*0.8 + 2*0 + 0*0)/4 = 0.4
    expect(res.weighted.f1).toBeCloseTo(0.4, 10);
  });

  it('handles empty datasets safely without NaN or division-by-zero exceptions', () => {
    const empty = evaluatePredictions([]);
    expect(empty.isEmpty).toBe(true);
    expect(empty.accuracy).toBe(0);
    expect(empty.macro).toEqual({ precision: 0, recall: 0, f1: 0 });
    expect(empty.weighted).toEqual({ precision: 0, recall: 0, f1: 0 });
    expect(empty.micro).toEqual({ precision: 0, recall: 0, f1: 0 });
  });

  it('preserves distinct numeric-looking, leading-zero, case-sensitive, and Unicode class labels', () => {
    const labels = ['10', '2', '01', '1', 'cat', 'Cat', '🐱 ネコ', 'Étoile'];
    const ordered = orderClassLabelsDeterministically(labels);
    // Because '01', 'cat', etc. are not all canonical integers, none are merged!
    expect(ordered.length).toBe(8);
    expect(new Set(ordered).size).toBe(8);

    // Pure canonical integers sort numerically
    expect(orderClassLabelsDeterministically(['10', '2', '-1', '0', '1'])).toEqual([
      '-1',
      '0',
      '1',
      '2',
      '10',
    ]);
  });

  it('captures class imbalance ratio and highlights Accuracy vs Macro F1 divergence on imbalanced data', () => {
    // 90 Majority ('Maj') all predicted 'Maj', 10 Minority ('Min') all predicted 'Maj'
    const pairs = [
      ...Array.from({ length: 90 }, () => ['Maj', 'Maj']),
      ...Array.from({ length: 10 }, () => ['Min', 'Maj']),
    ];
    const res = evaluatePredictions(makeSamples(pairs));
    expect(res.imbalance.isImbalanced).toBe(true);
    expect(res.imbalance.imbalanceRatio).toBeCloseTo(9.0, 8);
    expect(res.accuracy).toBeCloseTo(0.9, 10); // High accuracy (90%)
    // Maj: TP=90, FP=10, FN=0 -> P=0.9, R=1.0, F1=180/190 = 18/19 (~0.9474)
    // Min: TP=0, FP=0, FN=10 -> P=0, R=0, F1=0
    // Macro F1 = (18/19 + 0) / 2 = 9/19 (~0.4737) << 0.90!
    expect(res.macro.f1).toBeCloseTo(9 / 19, 10);
  });

  it('validates confidence scales ([0,1] decimal vs [0,100] percentage) and rejects invalid values safely', () => {
    const pctRecords = [
      { rawConfidence: '92.5', isCorrect: true },
      { rawConfidence: '84.0%', isCorrect: false },
      { rawConfidence: '', isCorrect: true },
      { rawConfidence: '145', isCorrect: false }, // invalid > 100
      { rawConfidence: 'not-a-num', isCorrect: false }, // invalid
    ];
    const pctAnalysis = analyzeConfidence(pctRecords, 'auto');
    expect(pctAnalysis.available).toBe(true);
    expect(pctAnalysis.resolvedScale).toBe('percentage');
    expect(pctAnalysis.validCount).toBe(2);
    expect(pctAnalysis.missingCount).toBe(1);
    expect(pctAnalysis.invalidCount).toBe(2);
    expect(pctAnalysis.meanCorrectConfidence).toBeCloseTo(0.925, 8);
    expect(pctAnalysis.meanIncorrectConfidence).toBeCloseTo(0.84, 8);
    expect(pctAnalysis.highConfidenceErrorCount).toBe(1);

    // Ambiguous 0/1 values trigger isAmbiguousScale in auto mode
    const binaryOnly = analyzeConfidence(
      [
        { rawConfidence: '1', isCorrect: true },
        { rawConfidence: '0', isCorrect: false },
      ],
      'auto'
    );
    expect(binaryOnly.isAmbiguousScale).toBe(true);
  });

  it('enforces strict sample alignment when missing predictions exist and detects metric ranking divergence', () => {
    // 12 rows: 1 row missing pred_b, 1 row missing actual_label -> 10 strictly aligned rows
    // On the 10 aligned rows (8 Majority 'M', 2 Minority 'R'):
    // Model A gets all 8 'M' right and 0 'R' right -> Accuracy = 8/10 = 80%, F1_M = 16/18=8/9, F1_R = 0 -> Macro F1 = 4/9 (~0.444)
    // Model B gets 6 'M' right (2 M->R) and 2 'R' right -> Accuracy = 8/10 or 7/10:
    // Let's make Model B get 5 'M' right (3 M->R) and 2 'R' right -> Accuracy = 7/10 = 70% (< 80%!),
    // while for Model B:
    //   M: TP=5, FP=0, FN=3 -> P=1, R=5/8, F1=10/13 (~0.769)
    //   R: TP=2, FP=3, FN=0 -> P=2/5, R=1, F1=4/7 (~0.571)
    //   Macro F1 = (10/13 + 4/7)/2 = 122/182 (~0.670) > Model A's 0.444!
    // Look! Model A wins Accuracy (+10.00 pp), while Model B wins Macro F1!
    const csv = [
      'id,actual_label,pred_a,pred_b',
      '1,M,M,M',
      '2,M,M,M',
      '3,M,M,M',
      '4,M,M,M',
      '5,M,M,M',
      '6,M,M,R',
      '7,M,M,R',
      '8,M,M,R',
      '9,R,M,R',
      '10,R,M,R',
      '11,M,M,', // missing pred_b -> must be excluded from BOTH models for fair alignment!
      '12,,M,M', // missing actual_label -> excluded
    ].join('\n');

    const parsed = parseAndValidateCsv(csv);
    expect(parsed.ok).toBe(true);

    const mapping = {
      sampleId: 'id',
      actualLabel: 'actual_label',
      predA: 'pred_a',
      predB: 'pred_b',
      confidenceA: '',
      confidenceB: '',
    };

    const aligned = extractAlignedDataset(parsed, mapping);
    expect(aligned.alignment.evaluatedAlignedRows).toBe(10);
    expect(aligned.alignment.excludedRowCount).toBe(2);
    expect(aligned.alignment.missingPredBCount).toBe(1);
    expect(aligned.alignment.missingActualCount).toBe(1);

    const pipeline = runEvaluationPipeline(parsed, mapping);
    expect(pipeline.ok).toBe(true);
    expect(pipeline.evalA.totalSamples).toBe(10);
    expect(pipeline.evalB.totalSamples).toBe(10);

    // Accuracy difference in percentage points: 80% - 70% = +10.00 pp
    expect(pipeline.comparison.deltas.accuracyPp).toBeCloseTo(10.0, 8);
    // Macro F1 difference: 4/9 - 122/182 < 0 (Model B wins Macro F1!)
    expect(pipeline.comparison.deltas.macroF1).toBeLessThan(0);
    expect(pipeline.comparison.hasMetricDivergence).toBe(true);
    expect(pipeline.comparison.rankingsByMetric.accuracy.leader).toBe('Model A');
    expect(pipeline.comparison.rankingsByMetric.macroF1.leader).toBe('Model B');

    // Also verify compareModels rejects unaligned arrays if called directly
    expect(() =>
      compareModels(pipeline.evalA, { ...pipeline.evalB, totalSamples: 9 }, aligned.samplesA, aligned.samplesB)
    ).toThrow(/Fair comparison violation/);
  });

  it('rejects explicit decimal confidence values > 1 and guards against unbounded distinct class cardinality', () => {
    const explicitDec = analyzeConfidence(
      [
        { rawConfidence: '0.85', isCorrect: true },
        { rawConfidence: '85', isCorrect: true }, // out of [0,1] when explicit 'decimal' selected
      ],
      'decimal'
    );
    expect(explicitDec.resolvedScale).toBe('decimal');
    expect(explicitDec.validCount).toBe(1);
    expect(explicitDec.invalidCount).toBe(1);

    // High-cardinality guard (> maxDistinctClasses) prevents O(K^2) memory exhaustion
    const continuousSamples = Array.from({ length: 12 }, (_, idx) => ({
      csvRowNumber: idx + 2,
      sampleId: `${idx}`,
      actual: `unique_${idx}`,
      predicted: `pred_${idx}`,
    }));
    expect(() =>
      evaluatePredictions(continuousSamples, { maxDistinctClasses: 10 })
    ).toThrow(/distinct class labels/i);
  });

  it('supports single-model evaluation without Model B and produces deterministic rule-based insights', () => {
    const csv = [
      'sample_id,actual_label,pred_a',
      '1,Dog,Bird',
      '2,Dog,Bird',
      '3,Dog,Bird',
      '4,Cat,Cat',
      '5,Cat,Cat',
      '6,Cat,Cat',
      '7,Cat,Cat',
      '8,Bird,Bird',
    ].join('\n');

    const parsed = parseAndValidateCsv(csv);
    const result = runEvaluationPipeline(parsed, {
      sampleId: 'sample_id',
      actualLabel: 'actual_label',
      predA: 'pred_a',
      predB: '',
      confidenceA: '',
      confidenceB: '',
    });

    expect(result.ok).toBe(true);
    expect(result.hasModelB).toBe(false);
    expect(result.evalB).toBeNull();
    expect(result.comparison).toBeNull();
    expect(result.evalA.accuracy).toBeCloseTo(5 / 8, 10);
    expect(result.evalA.confusedPairs[0]).toMatchObject({
      actual: 'Dog',
      predicted: 'Bird',
      count: 3,
    });
    expect(result.insights.some((i) => i.id === 'dominant-confusion')).toBe(true);
    expect(result.insights.some((i) => i.id === 'lowest-recall')).toBe(true);
  });
});
