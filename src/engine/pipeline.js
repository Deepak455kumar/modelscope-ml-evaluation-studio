import { validateColumnMapping } from './columnMapper.js';
import { extractAlignedDataset, evaluatePredictions } from './evaluator.js';
import { compareModels } from './comparator.js';
import { generateRuleBasedInsights } from './insights.js';

/**
 * Full synchronous evaluation pipeline used both inside the Web Worker and in Node/Vitest tests.
 *
 * @param {object} parsedCsv Validated output from parseAndValidateCsv
 * @param {object} mapping Column mapping object
 * @param {object} [options]
 * @param {'auto' | 'decimal' | 'percentage'} [options.confidenceFormatA='auto']
 * @param {'auto' | 'decimal' | 'percentage'} [options.confidenceFormatB='auto']
 * @param {string} [options.modelAName='Model A']
 * @param {string} [options.modelBName='Model B']
 */
export function runEvaluationPipeline(parsedCsv, mapping, options = {}) {
  const pipelineStart = performance.now();

  if (!parsedCsv || !parsedCsv.ok) {
    return {
      ok: false,
      error: parsedCsv?.error || 'Dataset has not been imported or failed validation.',
    };
  }

  const mappingCheck = validateColumnMapping(mapping, parsedCsv.headers);
  if (!mappingCheck.valid) {
    return {
      ok: false,
      error: mappingCheck.errors.join(' '),
      mappingCheck,
    };
  }

  const {
    confidenceFormatA = 'auto',
    confidenceFormatB = 'auto',
    modelAName = 'Model A',
    modelBName = 'Model B',
  } = options;

  try {
    const aligned = extractAlignedDataset(parsedCsv, mapping);

    if (aligned.alignment.evaluatedAlignedRows === 0) {
      return {
        ok: false,
        error:
          'Zero evaluable rows remained after excluding rows with missing Actual or Prediction values. Check your column mapping.',
        mappingCheck,
        alignment: aligned.alignment,
      };
    }

    const evalA = evaluatePredictions(aligned.samplesA, {
      modelName: modelAName,
      confidenceFormat: confidenceFormatA,
    });

    const evalB = aligned.hasModelB
      ? evaluatePredictions(aligned.samplesB, {
          modelName: modelBName,
          confidenceFormat: confidenceFormatB,
        })
      : null;

    const comparison =
      aligned.hasModelB && evalB
        ? compareModels(evalA, evalB, aligned.samplesA, aligned.samplesB)
        : null;

    const insights = generateRuleBasedInsights(evalA, comparison, evalB, aligned.alignment);

    const totalPipelineMs = Number((performance.now() - pipelineStart).toFixed(2));

    return {
      ok: true,
      error: null,
      mappingCheck,
      alignment: aligned.alignment,
      hasModelB: aligned.hasModelB,
      evalA,
      evalB,
      comparison,
      insights,
      timings: {
        importTimeMs: parsedCsv.stats?.importTimeMs ?? 0,
        evalATimeMs: evalA.evaluationTimeMs,
        evalBTimeMs: evalB?.evaluationTimeMs ?? 0,
        comparisonTimeMs: comparison?.comparisonTimeMs ?? 0,
        totalPipelineMs,
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unexpected evaluation error.',
      mappingCheck,
    };
  }
}
