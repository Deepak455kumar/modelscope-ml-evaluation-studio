import { describe, expect, it } from 'vitest';
import { parseAndValidateCsv } from '../../src/engine/csvImporter.js';
import { suggestColumnMapping, validateColumnMapping } from '../../src/engine/columnMapper.js';
import {
  generateCsvMetricsReport,
  generateErrorRowsCsv,
  generateJsonReport,
  sanitizeCsvCell,
} from '../../src/engine/exporter.js';
import { runEvaluationPipeline } from '../../src/engine/pipeline.js';
import { generateSyntheticDemoCsv } from '../../src/data/demoDataset.js';

describe('CSV Importer, Column Mapping, Formula Injection Security & Report Exports', () => {
  it('parses RFC-4180 quoted fields, escaped quotes, multiline labels, and UTF-8 BOM accurately', () => {
    const bom = '\uFEFF';
    const csv =
      bom +
      'sample_id,actual_label,pred_a,confidence_a\r\n' +
      '1,"Class ""Alpha"", Tier 1","Class ""Alpha"", Tier 1",0.94\r\n' +
      '2,"Multiline\nClass","Other, Class",0.61\r\n' +
      '3,日本語ラベル,🐱 Cat,0.52\r\n';

    const res = parseAndValidateCsv(csv, { fileName: 'tricky.csv' });
    expect(res.ok).toBe(true);
    expect(res.headers).toEqual(['sample_id', 'actual_label', 'pred_a', 'confidence_a']);
    expect(res.rows.length).toBe(3);
    expect(res.rows[0].cells[1]).toBe('Class "Alpha", Tier 1');
    expect(res.rows[1].cells[1]).toBe('Multiline\nClass');
    expect(res.rows[2].cells[1]).toBe('日本語ラベル');
    expect(res.rows[2].cells[2]).toBe('🐱 Cat');
  });

  it('rejects duplicate column names, empty files, binary NUL content, and oversized row limits', () => {
    const dup = parseAndValidateCsv('id,pred_a,pred_a\n1,Cat,Dog\n');
    expect(dup.ok).toBe(false);
    expect(dup.error).toMatch(/Duplicate column names/i);

    const empty = parseAndValidateCsv('   \n  ');
    expect(empty.ok).toBe(false);

    const binary = parseAndValidateCsv('a,b\n1,\u00002');
    expect(binary.ok).toBe(false);
    expect(binary.error).toMatch(/Binary content/i);

    const overLimit = parseAndValidateCsv('actual,pred\nA,A\nB,B\nC,C\n', { maxRows: 2 });
    expect(overLimit.ok).toBe(false);
    expect(overLimit.error).toMatch(/exceeding the maximum supported limit/i);
  });

  it('tracks ragged rows with missing or extra columns without silently dropping them', () => {
    const ragged = 'id,actual_label,pred_a\n1,Cat,Cat\n2,Dog\n3,Bird,Cat,ExtraCol\n4,Dog,Bird\n';
    const parsed = parseAndValidateCsv(ragged);
    expect(parsed.ok).toBe(true);
    expect(parsed.stats.totalRawDataRows).toBe(4);
    expect(parsed.stats.validStructureRows).toBe(2);
    expect(parsed.stats.malformedRowCount).toBe(2);
    expect(parsed.stats.malformedRowsSample[0].reason).toBe('missing_columns');
    expect(parsed.stats.malformedRowsSample[1].reason).toBe('extra_columns');
  });

  it('prevents duplicate column assignments in column mapping and allows single-model evaluation', () => {
    const headers = ['sample_id', 'actual_label', 'pred_a', 'pred_b', 'confidence_a'];
    const suggested = suggestColumnMapping(headers);
    expect(suggested.actualLabel).toBe('actual_label');
    expect(suggested.predA).toBe('pred_a');
    expect(suggested.predB).toBe('pred_b');

    // Duplicate assignment must fail validation
    const invalidDup = validateColumnMapping(
      { ...suggested, predB: 'pred_a' },
      headers
    );
    expect(invalidDup.valid).toBe(false);
    expect(invalidDup.errors[0]).toMatch(/cannot be assigned to both/i);

    // Single-model (Model A without Model B) is valid, with canCompare = false
    const singleModel = validateColumnMapping(
      { ...suggested, predB: '', confidenceB: '' },
      headers
    );
    expect(singleModel.valid).toBe(true);
    expect(singleModel.canCompare).toBe(false);
  });

  it('protects CSV exports against spreadsheet formula injection while preserving signed numeric floats', () => {
    expect(sanitizeCsvCell('=CMD|\' /C calc\'!A0')).toBe('"\'=CMD|\' /C calc\'!A0"');
    expect(sanitizeCsvCell('+SUM(A1:A10)')).toBe('"\'+SUM(A1:A10)"');
    expect(sanitizeCsvCell('-1+1')).toBe('"\'-1+1"');
    expect(sanitizeCsvCell('@IMPORTXML(A1,"//a")')).toBe('"\'@IMPORTXML(A1,""//a"")"');
    expect(sanitizeCsvCell('\t=1+1')).toBe('"\'\t=1+1"');
    expect(sanitizeCsvCell('   =HYPERLINK("http://evil")')).toBe(
      '"\'   =HYPERLINK(""http://evil"")"'
    );

    // Genuine numeric negative metric difference must stay a clean number
    expect(sanitizeCsvCell(-0.0284)).toBe('-0.0284');
    expect(sanitizeCsvCell('Cat')).toBe('Cat');
  });

  it('generates privacy-preserving JSON/CSV summary reports (omitting raw sample IDs) and explicit error exports', () => {
    const maliciousCsv = [
      'sample_id,actual_label,pred_a',
      'SECRET_SAMPLE_991,=EvilClass,+PredPayload',
      'SECRET_SAMPLE_992,SafeCat,SafeCat',
    ].join('\n');

    const parsed = parseAndValidateCsv(maliciousCsv, { fileName: 'audit.csv' });
    const mapping = suggestColumnMapping(parsed.headers);
    const result = runEvaluationPipeline(parsed, mapping);
    expect(result.ok).toBe(true);

    const jsonReport = generateJsonReport({
      datasetMeta: { fileName: 'audit.csv', isDemo: false },
      mapping,
      alignment: result.alignment,
      evalA: result.evalA,
      insights: result.insights,
      timestamp: '2026-12-08T12:00:00.000Z',
    });

    // Privacy check: raw sample IDs must NOT appear anywhere in summary JSON export!
    expect(jsonReport.content).not.toContain('SECRET_SAMPLE_991');
    expect(jsonReport.content).not.toContain('SECRET_SAMPLE_992');
    expect(jsonReport.payload.generatedAt).toBe('2026-12-08T12:00:00.000Z');
    expect(jsonReport.payload.evaluationAssumptions.ZERO_DIVISION).toBe('zero_division=0');

    const csvSummary = generateCsvMetricsReport({ evalA: result.evalA });
    expect(csvSummary.content).not.toContain('SECRET_SAMPLE_991');
    // Malicious class labels in per-class CSV summary must be formula-sanitized
    expect(csvSummary.content).toContain('"\'=EvilClass"');
    expect(csvSummary.content).toContain('"\'+PredPayload"');

    // Explicit opt-in error export includes sample IDs and neutralizes formula payloads
    const errorCsv = generateErrorRowsCsv(result.evalA.errors, 'Model A');
    expect(errorCsv.content).toContain('SECRET_SAMPLE_991');
    expect(errorCsv.content).toContain('"\'=EvilClass"');
    expect(errorCsv.content).toContain('"\'+PredPayload"');
  });

  it('computes real metrics dynamically on the 12,000-row synthetic demo dataset', () => {
    const demo = generateSyntheticDemoCsv();
    const parsed = parseAndValidateCsv(demo.csvText, { fileName: demo.fileName });
    expect(parsed.ok).toBe(true);
    expect(parsed.stats.validStructureRows).toBe(12000);

    const mapping = suggestColumnMapping(parsed.headers);
    const pipeline = runEvaluationPipeline(parsed, mapping);
    expect(pipeline.ok).toBe(true);
    expect(pipeline.evalA.totalSamples).toBe(12000);
    expect(pipeline.evalB.totalSamples).toBe(12000);
    expect(pipeline.evalA.classes).toEqual(['Bird', 'Cat', 'Dog']);
    expect(pipeline.evalA.imbalance.isImbalanced).toBe(true);
    expect(pipeline.evalA.accuracy).toBeGreaterThan(pipeline.evalB.accuracy);
  });
});
