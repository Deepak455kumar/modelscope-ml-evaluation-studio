import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { generateSyntheticDemoCsv } from '../data/demoDataset.js';
import { suggestColumnMapping, validateColumnMapping } from '../engine/columnMapper.js';
import { parseAndValidateCsv } from '../engine/csvImporter.js';
import { runEvaluationPipeline } from '../engine/pipeline.js';
import { DATASET_LIMITS } from '../engine/constants.js';

/**
 * Coordinates CSV import, Web Worker execution (with crash recovery and synchronous fallback),
 * explicit column mapping validation, confidence scale selection, and active evaluation state.
 */
export function useEvaluationStudio() {
  const workerRef = useRef(null);
  const fallbackParsedRef = useRef(null);
  const requestSeqRef = useRef(0);

  const [isProcessing, setIsProcessing] = useState(true);
  const [importProgress, setImportProgress] = useState(0);
  const [importError, setImportError] = useState(null);
  const [evaluationError, setEvaluationError] = useState(null);

  const [datasetMeta, setDatasetMeta] = useState(null);
  const [mapping, setMapping] = useState({
    actualLabel: '',
    predA: '',
    predB: '',
    confidenceA: '',
    confidenceB: '',
    sampleId: '',
  });
  const [confidenceFormatA, setConfidenceFormatA] = useState('auto');
  const [confidenceFormatB, setConfidenceFormatB] = useState('auto');
  const [evaluation, setEvaluation] = useState(null);

  const attachWorkerInstance = useCallback(() => {
    try {
      if (workerRef.current) {
        workerRef.current.terminate();
        workerRef.current = null;
      }

      const worker = new Worker(new URL('../workers/evaluationWorker.js', import.meta.url), {
        type: 'module',
      });
      workerRef.current = worker;

      const handleWorkerCrash = (recoverableMessage) => {
        // Invalidate pending request and prevent stuck loading indicator
        requestSeqRef.current += 1;
        setIsProcessing(false);
        setImportProgress(0);
        setImportError(recoverableMessage);

        try {
          worker.terminate();
        } catch {
          // ignore termination errors on already-faulted worker
        }
        if (workerRef.current === worker) {
          workerRef.current = null;
          // Respawn a clean worker so the next upload or demo reload recovers automatically
          attachWorkerInstance();
        }
      };

      worker.onerror = (errEvent) => {
        if (errEvent && typeof errEvent.preventDefault === 'function') {
          errEvent.preventDefault();
        }
        handleWorkerCrash(
          'Background evaluation worker encountered an unexpected failure. Retry uploading a valid CSV or click Reload Demo Dataset to recover.'
        );
      };

      worker.onmessageerror = () => {
        handleWorkerCrash(
          'Background evaluation worker could not deserialize dataset message. Retry uploading your CSV or click Reload Demo Dataset.'
        );
      };

      worker.onmessage = (event) => {
        const msg = event.data || {};
        if (msg.requestId !== requestSeqRef.current) {
          return; // Stale response superseded by newer request
        }

        if (msg.type === 'PROGRESS') {
          setImportProgress(msg.progressPct);
          return;
        }

        if (msg.type === 'IMPORT_ERROR') {
          setIsProcessing(false);
          setImportProgress(0);
          setImportError(msg.error);
          return;
        }

        if (msg.type === 'IMPORT_SUCCESS') {
          setIsProcessing(false);
          setImportProgress(100);
          setImportError(null);
          setDatasetMeta(msg.datasetMeta);
          setMapping(msg.suggestedMapping);
          setConfidenceFormatA('auto');
          setConfidenceFormatB('auto');

          if (msg.evaluation?.ok) {
            setEvaluation(msg.evaluation);
            setEvaluationError(null);
          } else {
            setEvaluation(null);
            setEvaluationError(msg.evaluation?.error || null);
          }
          return;
        }

        if (msg.type === 'EVALUATION_RESULT') {
          setIsProcessing(false);
          if (msg.evaluation?.ok) {
            setEvaluation(msg.evaluation);
            setEvaluationError(null);
          } else {
            setEvaluation(null);
            setEvaluationError(msg.evaluation?.error || 'Evaluation could not be completed.');
          }
          return;
        }

        if (msg.type === 'EVALUATION_ERROR' || msg.type === 'WORKER_ERROR') {
          setIsProcessing(false);
          setImportProgress(0);
          setEvaluationError(msg.error || 'Worker processing error.');
        }
      };

      return worker;
    } catch {
      workerRef.current = null;
      return null;
    }
  }, []);

  // Initialize Web Worker on mount
  useEffect(() => {
    attachWorkerInstance();
    return () => {
      if (workerRef.current) {
        workerRef.current.terminate();
        workerRef.current = null;
      }
    };
  }, [attachWorkerInstance]);

  const applySynchronousFallbackImport = useCallback(
    ({ csvText, fileName, fileSizeBytes, isDemo }) => {
      const parsed = parseAndValidateCsv(csvText, { fileName, fileSizeBytes });
      if (!parsed.ok) {
        setIsProcessing(false);
        setImportProgress(0);
        setImportError(parsed.error);
        return;
      }
      fallbackParsedRef.current = parsed;
      const suggested = suggestColumnMapping(parsed.headers);
      const result = runEvaluationPipeline(parsed, suggested, {
        confidenceFormatA: 'auto',
        confidenceFormatB: 'auto',
      });
      setDatasetMeta({
        fileName: parsed.fileName,
        fileSizeBytes: parsed.fileSizeBytes,
        headers: parsed.headers,
        stats: parsed.stats,
        isDemo,
      });
      setMapping(suggested);
      setConfidenceFormatA('auto');
      setConfidenceFormatB('auto');
      if (result.ok) {
        setEvaluation(result);
        setEvaluationError(null);
      } else {
        setEvaluation(null);
        setEvaluationError(result.error);
      }
      setIsProcessing(false);
    },
    []
  );

  const importCsvContent = useCallback(
    ({ csvText, file, fileName, fileSizeBytes, isDemo = false }) => {
      requestSeqRef.current += 1;
      const requestId = requestSeqRef.current;

      setIsProcessing(true);
      setImportProgress(10);
      setImportError(null);
      setEvaluationError(null);

      const activeWorker = workerRef.current || attachWorkerInstance();
      if (activeWorker) {
        activeWorker.postMessage({
          requestId,
          type: 'IMPORT_CSV',
          payload: file
            ? { file, fileName, fileSizeBytes, isDemo }
            : { csvText, fileName, fileSizeBytes, isDemo },
        });
        return;
      }

      // Synchronous fallback when Web Workers are unavailable
      if (file && typeof file.text === 'function') {
        file
          .text()
          .then((decodedText) => {
            if (requestSeqRef.current !== requestId) return;
            applySynchronousFallbackImport({
              csvText: decodedText,
              fileName,
              fileSizeBytes,
              isDemo,
            });
          })
          .catch(() => {
            if (requestSeqRef.current !== requestId) return;
            setIsProcessing(false);
            setImportProgress(0);
            setImportError(`Could not read "${fileName}" from disk.`);
          });
        return;
      }

      applySynchronousFallbackImport({ csvText, fileName, fileSizeBytes, isDemo });
    },
    [attachWorkerInstance, applySynchronousFallbackImport]
  );

  const loadDemoDataset = useCallback(() => {
    const demo = generateSyntheticDemoCsv();
    importCsvContent(demo);
  }, [importCsvContent]);

  // Load synthetic demo dataset automatically on launch
  useEffect(() => {
    loadDemoDataset();
  }, [loadDemoDataset]);

  const handleFileUpload = useCallback(
    (file) => {
      if (!file) return;

      if (file.size > DATASET_LIMITS.MAX_FILE_BYTES) {
        const limitMb = (DATASET_LIMITS.MAX_FILE_BYTES / (1024 * 1024)).toFixed(0);
        const actualMb = (file.size / (1024 * 1024)).toFixed(2);
        setImportError(`File "${file.name}" (${actualMb} MB) exceeds the ${limitMb} MB local limit.`);
        return;
      }

      const lowerName = file.name.toLowerCase();
      if (!lowerName.endsWith('.csv') && !lowerName.endsWith('.txt') && !lowerName.endsWith('.tsv')) {
        setImportError(
          `Unsupported file extension for "${file.name}". Please upload a UTF-8 .csv prediction file.`
        );
        return;
      }

      // Transfer File handle directly to the Web Worker without allocating decoded string on UI thread
      importCsvContent({
        file,
        fileName: file.name,
        fileSizeBytes: file.size,
        isDemo: false,
      });
    },
    [importCsvContent]
  );

  const mappingValidation = useMemo(() => {
    return validateColumnMapping(mapping, datasetMeta?.headers || []);
  }, [mapping, datasetMeta]);

  const executeEvaluation = useCallback(
    (overrideMapping = mapping, overrideFmtA = confidenceFormatA, overrideFmtB = confidenceFormatB) => {
      const check = validateColumnMapping(overrideMapping, datasetMeta?.headers || []);
      if (!check.valid) {
        setEvaluationError(check.errors.join(' '));
        return false;
      }

      requestSeqRef.current += 1;
      const requestId = requestSeqRef.current;
      setIsProcessing(true);
      setEvaluationError(null);

      const options = {
        confidenceFormatA: overrideFmtA,
        confidenceFormatB: overrideFmtB,
        modelAName: 'Model A',
        modelBName: 'Model B',
      };

      if (workerRef.current) {
        workerRef.current.postMessage({
          requestId,
          type: 'RUN_EVALUATION',
          payload: { mapping: overrideMapping, options },
        });
        return true;
      }

      if (fallbackParsedRef.current) {
        const res = runEvaluationPipeline(fallbackParsedRef.current, overrideMapping, options);
        setIsProcessing(false);
        if (res.ok) {
          setEvaluation(res);
          setEvaluationError(null);
          return true;
        }
        setEvaluation(null);
        setEvaluationError(res.error);
      }
      return false;
    },
    [mapping, confidenceFormatA, confidenceFormatB, datasetMeta]
  );

  const updateMappingField = useCallback(
    (role, columnName) => {
      setMapping((prev) => {
        const next = { ...prev, [role]: columnName };
        if (role === 'predB' && !columnName) {
          next.confidenceB = '';
        }
        const check = validateColumnMapping(next, datasetMeta?.headers || []);
        if (check.valid) {
          executeEvaluation(next, confidenceFormatA, confidenceFormatB);
        }
        return next;
      });
    },
    [datasetMeta, executeEvaluation, confidenceFormatA, confidenceFormatB]
  );

  const updateConfidenceFormat = useCallback(
    (whichModel, nextFormat) => {
      if (whichModel === 'A') {
        setConfidenceFormatA(nextFormat);
        if (mappingValidation.valid) {
          executeEvaluation(mapping, nextFormat, confidenceFormatB);
        }
      } else {
        setConfidenceFormatB(nextFormat);
        if (mappingValidation.valid) {
          executeEvaluation(mapping, confidenceFormatA, nextFormat);
        }
      }
    },
    [mapping, mappingValidation.valid, executeEvaluation, confidenceFormatA, confidenceFormatB]
  );

  return {
    isProcessing,
    importProgress,
    importError,
    clearImportError: () => setImportError(null),
    evaluationError,
    datasetMeta,
    mapping,
    mappingValidation,
    updateMappingField,
    confidenceFormatA,
    confidenceFormatB,
    updateConfidenceFormat,
    evaluation,
    executeEvaluation,
    handleFileUpload,
    loadDemoDataset,
  };
}
