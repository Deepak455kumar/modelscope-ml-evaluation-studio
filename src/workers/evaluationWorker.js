import { parseAndValidateCsv } from '../engine/csvImporter.js';
import { suggestColumnMapping } from '../engine/columnMapper.js';
import { runEvaluationPipeline } from '../engine/pipeline.js';

/**
 * Web Worker keeping file decoding, parsed CSV rows, and metric evaluation off the UI thread.
 * Supports direct File/Blob transfer so large UTF-8 strings are decoded inside the Worker
 * rather than duplicated on the main thread. Never logs dataset contents to the console.
 */
let cachedParsedCsv = null;

self.onmessage = async (event) => {
  const { requestId, type, payload } = event.data || {};

  try {
    if (type === 'IMPORT_CSV') {
      const { file, fileName, fileSizeBytes } = payload || {};
      let csvText = payload?.csvText;

      if (file && typeof file.text === 'function') {
        self.postMessage({ requestId, type: 'PROGRESS', progressPct: 8 });
        csvText = await file.text();
      }

      const parsed = parseAndValidateCsv(csvText, {
        fileName,
        fileSizeBytes: typeof fileSizeBytes === 'number' ? fileSizeBytes : file?.size,
        onProgress: (progressPct) => {
          self.postMessage({ requestId, type: 'PROGRESS', progressPct });
        },
      });

      if (!parsed.ok) {
        self.postMessage({
          requestId,
          type: 'IMPORT_ERROR',
          error: parsed.error,
          stats: parsed.stats,
        });
        return;
      }

      cachedParsedCsv = parsed;
      const suggestedMapping = suggestColumnMapping(parsed.headers);
      const initialEval = runEvaluationPipeline(parsed, suggestedMapping, {
        confidenceFormatA: 'auto',
        confidenceFormatB: 'auto',
      });

      self.postMessage({
        requestId,
        type: 'IMPORT_SUCCESS',
        datasetMeta: {
          fileName: parsed.fileName,
          fileSizeBytes: parsed.fileSizeBytes,
          headers: parsed.headers,
          stats: parsed.stats,
          isDemo: Boolean(payload?.isDemo),
        },
        suggestedMapping,
        evaluation: initialEval,
      });
      return;
    }

    if (type === 'RUN_EVALUATION') {
      if (!cachedParsedCsv) {
        self.postMessage({
          requestId,
          type: 'EVALUATION_ERROR',
          error: 'No dataset is loaded in the evaluation worker.',
        });
        return;
      }

      const { mapping, options } = payload || {};
      const evaluation = runEvaluationPipeline(cachedParsedCsv, mapping, options);
      self.postMessage({
        requestId,
        type: 'EVALUATION_RESULT',
        evaluation,
      });
    }
  } catch (err) {
    self.postMessage({
      requestId,
      type: 'WORKER_ERROR',
      error: err instanceof Error ? err.message : 'Worker processing failed.',
    });
  }
};
