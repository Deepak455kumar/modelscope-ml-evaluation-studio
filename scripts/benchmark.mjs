import { performance } from 'node:perf_hooks';
import { parseAndValidateCsv } from '../src/engine/csvImporter.js';
import { suggestColumnMapping } from '../src/engine/columnMapper.js';
import { extractAlignedDataset, evaluatePredictions } from '../src/engine/evaluator.js';
import { compareModels } from '../src/engine/comparator.js';
import { generateRuleBasedInsights } from '../src/engine/insights.js';
import { generateCsvMetricsReport, generateJsonReport } from '../src/engine/exporter.js';

function makeSyntheticBenchmarkCsv(rowCount, classCount = 6) {
  const classes = Array.from({ length: classCount }, (_, i) => `Class_${String.fromCharCode(65 + i)}`);
  const lines = ['sample_id,actual_label,pred_a,pred_b,confidence_a,confidence_b'];
  let seed = 424242;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let i = 0; i < rowCount; i += 1) {
    // Imbalanced distribution
    const r = Math.pow(rand(), 1.35);
    const actualIdx = Math.min(classCount - 1, Math.floor(r * classCount));
    const actual = classes[actualIdx];
    const predA = rand() < 0.89 ? actual : classes[(actualIdx + 1) % classCount];
    const predB = rand() < 0.84 ? actual : classes[(actualIdx + 2) % classCount];
    const confA = (0.55 + 0.44 * rand()).toFixed(3);
    const confB = (0.5 + 0.48 * rand()).toFixed(3);
    lines.push(`S-${i + 1},${actual},${predA},${predB},${confA},${confB}`);
  }
  return lines.join('\n') + '\n';
}

const sizes = [
  { rows: 1_000, classes: 4 },
  { rows: 12_000, classes: 3 },
  { rows: 50_000, classes: 10 },
  { rows: 100_000, classes: 12 },
];

console.log('ModelScope Local Performance Benchmark');
console.log('======================================');

for (const { rows, classes } of sizes) {
  const csvText = makeSyntheticBenchmarkCsv(rows, classes);
  const bytes = Buffer.byteLength(csvText, 'utf-8');

  const t0 = performance.now();
  const parsed = parseAndValidateCsv(csvText, { fileName: `bench_${rows}.csv`, fileSizeBytes: bytes });
  const importMs = performance.now() - t0;

  const mapping = suggestColumnMapping(parsed.headers);

  const t1 = performance.now();
  const aligned = extractAlignedDataset(parsed, mapping);
  const evalA = evaluatePredictions(aligned.samplesA, { modelName: 'Model A' });
  const evalAMs = performance.now() - t1;

  const t2 = performance.now();
  const evalB = evaluatePredictions(aligned.samplesB, { modelName: 'Model B' });
  const comp = compareModels(evalA, evalB, aligned.samplesA, aligned.samplesB);
  const insights = generateRuleBasedInsights(evalA, comp, evalB, aligned.alignment);
  const compareMs = performance.now() - t2;

  const t3 = performance.now();
  const jsonRep = generateJsonReport({
    datasetMeta: { fileName: `bench_${rows}.csv`, isDemo: true },
    mapping,
    alignment: aligned.alignment,
    evalA,
    evalB,
    comparison: comp,
    insights,
  });
  const csvRep = generateCsvMetricsReport({ evalA, evalB, comparison: comp });
  const reportMs = performance.now() - t3;

  console.log(
    JSON.stringify({
      rows,
      classes,
      sizeMB: Number((bytes / (1024 * 1024)).toFixed(2)),
      importMs: Number(importMs.toFixed(2)),
      evalAMs: Number(evalAMs.toFixed(2)),
      evalBAndCompareMs: Number(compareMs.toFixed(2)),
      reportGenMs: Number(reportMs.toFixed(2)),
      jsonBytes: jsonRep.content.length,
      csvBytes: csvRep.content.length,
    })
  );
}
