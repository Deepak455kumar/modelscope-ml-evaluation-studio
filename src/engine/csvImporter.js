import Papa from 'papaparse';
import { DATASET_LIMITS } from './constants.js';

/**
 * Safely parses and validates CSV text into structured headers, rows, and an audit report.
 * Handles UTF-8 BOM, quoted fields, escaped quotes, multiline fields, duplicate headers,
 * missing/extra columns, and bounded row/byte limits.
 *
 * @param {string} csvText Raw UTF-8 CSV content
 * @param {object} [options]
 * @param {string} [options.fileName='dataset.csv']
 * @param {number} [options.fileSizeBytes]
 * @param {number} [options.maxRows=DATASET_LIMITS.MAX_ROWS]
 * @param {number} [options.maxFileBytes=DATASET_LIMITS.MAX_FILE_BYTES]
 * @param {number} [options.maxColumns=DATASET_LIMITS.MAX_COLUMNS]
 * @param {(progressPct: number) => void} [options.onProgress]
 */
export function parseAndValidateCsv(csvText, options = {}) {
  const startTime = performance.now();
  const {
    fileName = 'dataset.csv',
    fileSizeBytes = typeof csvText === 'string' ? new TextEncoder().encode(csvText).length : 0,
    maxRows = DATASET_LIMITS.MAX_ROWS,
    maxFileBytes = DATASET_LIMITS.MAX_FILE_BYTES,
    maxColumns = DATASET_LIMITS.MAX_COLUMNS,
    onProgress,
  } = options;

  if (typeof csvText !== 'string') {
    return createFailure('CSV content must be a valid UTF-8 text string.', fileName, fileSizeBytes, startTime);
  }

  if (fileSizeBytes > maxFileBytes) {
    const limitMb = (maxFileBytes / (1024 * 1024)).toFixed(0);
    const actualMb = (fileSizeBytes / (1024 * 1024)).toFixed(2);
    return createFailure(
      `File size (${actualMb} MB) exceeds the ${limitMb} MB local processing limit.`,
      fileName,
      fileSizeBytes,
      startTime
    );
  }

  // Strip UTF-8 BOM if present at byte 0
  const normalizedText = csvText.charCodeAt(0) === 0xfeff ? csvText.slice(1) : csvText;

  if (normalizedText.trim().length === 0) {
    return createFailure('The uploaded CSV file is empty.', fileName, fileSizeBytes, startTime);
  }

  // Reject binary / NUL-byte files masquerading as CSV
  if (normalizedText.includes('\u0000')) {
    return createFailure(
      'Binary content detected (NUL bytes found). Please upload a valid UTF-8 CSV text file.',
      fileName,
      fileSizeBytes,
      startTime
    );
  }

  if (onProgress) onProgress(15);

  const parsed = Papa.parse(normalizedText, {
    header: false,
    skipEmptyLines: false,
    dynamicTyping: false,
  });

  if (onProgress) onProgress(65);

  const rawRows = Array.isArray(parsed.data) ? parsed.data : [];
  if (rawRows.length === 0) {
    return createFailure('No rows could be parsed from the CSV file.', fileName, fileSizeBytes, startTime);
  }

  // Remove a single trailing empty line produced by trailing newline at EOF
  let effectiveLength = rawRows.length;
  while (
    effectiveLength > 0 &&
    Array.isArray(rawRows[effectiveLength - 1]) &&
    rawRows[effectiveLength - 1].length === 1 &&
    rawRows[effectiveLength - 1][0] === ''
  ) {
    effectiveLength -= 1;
  }

  if (effectiveLength === 0) {
    return createFailure('The uploaded CSV file contains only blank lines.', fileName, fileSizeBytes, startTime);
  }

  // Check for fatal quote errors reported by PapaParse
  const quoteErrors = (parsed.errors || []).filter((err) => err.type === 'Quotes');
  if (quoteErrors.length > 0) {
    const first = quoteErrors[0];
    const rowLabel = typeof first.row === 'number' ? ` near row ${first.row + 1}` : '';
    return createFailure(
      `Malformed CSV quote structure${rowLabel}: ${first.message || 'Unclosed quoted field'}.`,
      fileName,
      fileSizeBytes,
      startTime
    );
  }

  // Validate header row (index 0)
  const rawHeaderRow = rawRows[0];
  if (!Array.isArray(rawHeaderRow) || rawHeaderRow.length < 2) {
    return createFailure(
      'CSV header must contain at least 2 columns (ground-truth label and at least one prediction column).',
      fileName,
      fileSizeBytes,
      startTime
    );
  }

  if (rawHeaderRow.length > maxColumns) {
    return createFailure(
      `CSV contains ${rawHeaderRow.length} columns, exceeding the maximum supported limit of ${maxColumns} columns.`,
      fileName,
      fileSizeBytes,
      startTime
    );
  }

  const headers = rawHeaderRow.map((cell) => String(cell ?? '').trim());
  const emptyHeaderIndices = [];
  const seenHeaders = new Map();
  const duplicateHeaders = new Set();

  headers.forEach((h, idx) => {
    if (h.length === 0) {
      emptyHeaderIndices.push(idx + 1);
    } else if (seenHeaders.has(h)) {
      duplicateHeaders.add(h);
    } else {
      seenHeaders.set(h, idx);
    }
  });

  if (emptyHeaderIndices.length > 0) {
    return createFailure(
      `CSV header contains empty column name(s) at column position(s): ${emptyHeaderIndices.join(', ')}.`,
      fileName,
      fileSizeBytes,
      startTime
    );
  }

  if (duplicateHeaders.size > 0) {
    return createFailure(
      `Duplicate column names detected: ${Array.from(duplicateHeaders)
        .map((h) => `"${h}"`)
        .join(', ')}. Every CSV header must have a unique name.`,
      fileName,
      fileSizeBytes,
      startTime
    );
  }

  const dataRowCount = effectiveLength - 1;
  if (dataRowCount <= 0) {
    return createFailure(
      'CSV contains a header row but zero prediction data rows.',
      fileName,
      fileSizeBytes,
      startTime
    );
  }

  if (dataRowCount > maxRows) {
    return createFailure(
      `CSV contains ${dataRowCount.toLocaleString()} data rows, exceeding the maximum supported limit of ${maxRows.toLocaleString()} rows.`,
      fileName,
      fileSizeBytes,
      startTime
    );
  }

  const expectedColCount = headers.length;
  const rows = [];
  const malformedRows = [];

  for (let i = 1; i < effectiveLength; i += 1) {
    const rawRow = rawRows[i];
    const csvRowNumber = i + 1; // 1-based line/row index including header

    if (!Array.isArray(rawRow)) {
      malformedRows.push({
        csvRowNumber,
        reason: 'non_array_row',
        detail: 'Row could not be decoded into columns.',
      });
      continue;
    }

    // Interior completely blank row
    if (rawRow.length === 1 && rawRow[0] === '') {
      malformedRows.push({
        csvRowNumber,
        reason: 'blank_row',
        detail: 'Blank row encountered inside dataset.',
      });
      continue;
    }

    if (rawRow.length !== expectedColCount) {
      malformedRows.push({
        csvRowNumber,
        reason: rawRow.length < expectedColCount ? 'missing_columns' : 'extra_columns',
        detail: `Expected ${expectedColCount} columns, found ${rawRow.length}.`,
      });
      continue;
    }

    rows.push({
      csvRowNumber,
      cells: rawRow,
    });
  }

  if (rows.length === 0) {
    return createFailure(
      `All ${dataRowCount} data rows had malformed column counts or were blank.`,
      fileName,
      fileSizeBytes,
      startTime
    );
  }

  if (onProgress) onProgress(100);
  const importTimeMs = Number((performance.now() - startTime).toFixed(2));

  const headerIndexMap = Object.create(null);
  headers.forEach((h, i) => {
    headerIndexMap[h] = i;
  });

  return {
    ok: true,
    error: null,
    fileName,
    fileSizeBytes,
    headers,
    headerIndexMap,
    rows,
    stats: {
      totalRawDataRows: dataRowCount,
      validStructureRows: rows.length,
      malformedRowCount: malformedRows.length,
      malformedRowsSample: malformedRows.slice(0, 25),
      columnCount: headers.length,
      delimiter: parsed.meta?.delimiter || ',',
      importTimeMs,
    },
  };
}

function createFailure(error, fileName, fileSizeBytes, startTime) {
  return {
    ok: false,
    error,
    fileName,
    fileSizeBytes,
    headers: [],
    headerIndexMap: {},
    rows: [],
    stats: {
      totalRawDataRows: 0,
      validStructureRows: 0,
      malformedRowCount: 0,
      malformedRowsSample: [],
      columnCount: 0,
      delimiter: ',',
      importTimeMs: Number((performance.now() - startTime).toFixed(2)),
    },
  };
}
