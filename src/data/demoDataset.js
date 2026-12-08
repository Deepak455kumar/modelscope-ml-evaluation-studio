/**
 * Deterministic Synthetic Demonstration Dataset Generator
 *
 * Requirements satisfied:
 * - Clearly labeled synthetic data (no external or private user samples)
 * - 12,000 samples across 3 imbalanced classes (Cat: 5,280 [44.0%], Dog: 4,320 [36.0%], Bird: 2,400 [20.0%])
 *   with imbalance ratio 2.20x so Macro vs Weighted metrics and imbalance insights are genuinely demonstrated
 * - Two model prediction columns (pred_a, pred_b)
 * - Realistic correct and incorrect predictions (including frequent Dog -> Bird confusion)
 * - Confidence columns (confidence_a, confidence_b) in [0, 1] decimal scale
 * - Zero hardcoded dashboard statistics: every metric displayed in ModelScope is computed live from these rows.
 */

function createSeededRng(seed = 20261208) {
  let state = seed >>> 0;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generates the synthetic 12,000-row CSV string deterministically in < 25ms.
 */
export function generateSyntheticDemoCsv() {
  const rng = createSeededRng(13013);
  const lines = ['sample_id,actual_label,pred_a,pred_b,confidence_a,confidence_b'];

  // Imbalanced class schedule totaling 12,000 samples:
  // Cat: 5,280 (44.0%), Dog: 4,320 (36.0%), Bird: 2,400 (20.0%)
  const classPlan = [
    {
      actual: 'Cat',
      count: 5280,
      // Model A: ~94.2% recall on Cat; Model B: ~90.5% recall on Cat
      probsA: [
        ['Cat', 0.942],
        ['Dog', 0.038],
        ['Bird', 0.02],
      ],
      probsB: [
        ['Cat', 0.905],
        ['Dog', 0.062],
        ['Bird', 0.033],
      ],
    },
    {
      actual: 'Dog',
      count: 4320,
      // Model A: ~91.2% recall on Dog, dominant error Dog -> Bird (~5.3%); Model B: ~87.8%
      probsA: [
        ['Dog', 0.912],
        ['Bird', 0.054],
        ['Cat', 0.034],
      ],
      probsB: [
        ['Dog', 0.878],
        ['Bird', 0.074],
        ['Cat', 0.048],
      ],
    },
    {
      actual: 'Bird',
      count: 2400,
      // Minority class Bird: Model A ~89.8% recall; Model B ~84.2% recall
      probsA: [
        ['Bird', 0.898],
        ['Dog', 0.064],
        ['Cat', 0.038],
      ],
      probsB: [
        ['Bird', 0.842],
        ['Dog', 0.098],
        ['Cat', 0.06],
      ],
    },
  ];

  const sampleDraw = (dist) => {
    const r = rng();
    let acc = 0;
    for (let i = 0; i < dist.length; i += 1) {
      acc += dist[i][1];
      if (r <= acc || i === dist.length - 1) {
        return dist[i][0];
      }
    }
    return dist[0][0];
  };

  const sampleConfidence = (isCorrect) => {
    if (isCorrect) {
      // Correct predictions skew higher: [0.68, 0.99]
      const val = 0.68 + 0.31 * Math.pow(rng(), 0.65);
      return val.toFixed(2);
    }
    // Incorrect predictions center lower [0.42, 0.89], with occasional high-confidence errors >= 0.80
    const val = 0.42 + 0.47 * Math.pow(rng(), 1.25);
    return val.toFixed(2);
  };

  // Interleave rows deterministically so preview tables contain all classes cleanly
  const rawRecords = [];
  for (const spec of classPlan) {
    for (let i = 0; i < spec.count; i += 1) {
      const predA = sampleDraw(spec.probsA);
      const predB = sampleDraw(spec.probsB);
      const confA = sampleConfidence(predA === spec.actual);
      const confB = sampleConfidence(predB === spec.actual);
      rawRecords.push({
        actual: spec.actual,
        predA,
        predB,
        confA,
        confB,
        shuffleKey: rng(),
      });
    }
  }

  rawRecords.sort((a, b) => a.shuffleKey - b.shuffleKey);

  for (let idx = 0; idx < rawRecords.length; idx += 1) {
    const rec = rawRecords[idx];
    lines.push(
      `MS-${String(idx + 1).padStart(5, '0')},${rec.actual},${rec.predA},${rec.predB},${rec.confA},${rec.confB}`
    );
  }

  const csvText = lines.join('\n') + '\n';
  return {
    fileName: 'synthetic_demo_predictions.csv',
    csvText,
    fileSizeBytes: new TextEncoder().encode(csvText).length,
    isDemo: true,
  };
}
