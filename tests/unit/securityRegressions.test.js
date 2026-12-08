import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { createSafeTooltipContent, escapeHtml } from '../../src/utils/security.js';
import { buildClassDistributionOption } from '../../src/components/ClassDistributionCard.jsx';
import {
  generateCsvMetricsReport,
  generateErrorRowsCsv,
  sanitizeCsvCell,
} from '../../src/engine/exporter.js';
import { analyzeConfidence } from '../../src/engine/confidenceAnalyzer.js';
import { parseAndValidateCsv } from '../../src/engine/csvImporter.js';
import { runEvaluationPipeline } from '../../src/engine/pipeline.js';

const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

describe('Pre-Publication Security Remediation Regression Suite', () => {
  describe('HIGH-01 — DOM-Based XSS Prevention in ECharts Tooltips', () => {
    const adversarialLabels = [
      '<b>BoldClass</b>',
      '<img src=x onerror="window.__xss=1">',
      '<svg onload="alert(1)">Vector</svg>',
      'Quote "Double" & \'Single\' & `Tick`',
      'R&D & QA <Tier 1>',
      '🐱 ネコ — Étoile — 日本語',
      '<script>window.__pwned = true;</script>',
    ];

    it('escapes HTML meta-characters accurately in string mode while preserving Unicode', () => {
      for (const label of adversarialLabels) {
        const escaped = escapeHtml(label);
        expect(escaped).not.toMatch(/<[a-z!/]/i);
      }
      expect(escapeHtml('🐱 ネコ & "Cat" <1>')).toBe('🐱 ネコ &amp; &quot;Cat&quot; &lt;1&gt;');
    });

    it('uses ZRender richText in bar mode and safe textContent DOM nodes (zero child HTML elements) in donut mode', () => {
      const distribution = adversarialLabels.map((className, idx) => ({
        className,
        count: (idx + 1) * 10,
        percentage: 100 / adversarialLabels.length,
      }));

      // 1. Bar mode must use renderMode: 'richText' (SVG text, no HTML parsing)
      const barOption = buildClassDistributionOption(distribution, 'bar');
      expect(barOption.tooltip.renderMode).toBe('richText');
      expect(barOption.tooltip.confine).toBe(true);
      const barText = barOption.tooltip.formatter([{ dataIndex: 1 }]);
      expect(barText).toContain('<img src=x onerror="window.__xss=1">: 20');

      // 2. Donut mode in a real DOM environment must return an HTMLElement with zero parsed HTML child tags
      const dom = new JSDOM('<!doctype html><html><body></body></html>');
      const prevDocument = globalThis.document;
      globalThis.document = dom.window.document;
      try {
        const donutOption = buildClassDistributionOption(distribution, 'donut');
        for (let i = 0; i < adversarialLabels.length; i += 1) {
          const node = donutOption.tooltip.formatter({
            dataIndex: i,
            name: adversarialLabels[i],
            value: distribution[i].count,
            percent: distribution[i].percentage,
          });
          expect(node.nodeType).toBe(1); // ELEMENT_NODE
          expect(node.children.length).toBe(0); // Zero injected <img>, <svg>, <script>, <b> elements!
          expect(node.textContent).toContain(adversarialLabels[i]);
        }

        const directNode = createSafeTooltipContent('<script>alert("xss")</script>');
        expect(directNode.children.length).toBe(0);
        expect(directNode.textContent).toBe('<script>alert("xss")</script>');
      } finally {
        globalThis.document = prevDocument;
      }
    });
  });

  describe('HIGH-02 — Repository Personal Path & Unsafe Sink Hygiene', () => {
    it('contains zero personal user-profile paths, session directories, or dangerouslySetInnerHTML in intended public files', () => {
      const ignoredDirs = new Set(['node_modules', 'dist', 'test-results', '.git', '.vite']);
      const checkedFiles = [];

      function walk(dir) {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          if (ignoredDirs.has(entry.name)) continue;
          const full = path.join(dir, entry.name);
          if (entry.isDirectory()) {
            walk(full);
          } else if (/\.(js|jsx|mjs|json|md|html|css|svg)$/i.test(entry.name)) {
            if (entry.name === 'package-lock.json') continue;
            checkedFiles.push(full);
          }
        }
      }

      walk(PROJECT_ROOT);
      expect(checkedFiles.length).toBeGreaterThan(25);

      for (const filePath of checkedFiles) {
        const rel = path.relative(PROJECT_ROOT, filePath);
        const content = fs.readFileSync(filePath, 'utf-8');

        // No Windows/macOS/Linux personal home profile paths or .gemini session paths
        expect(content, `Personal user path in ${rel}`).not.toMatch(/[A-Za-z]:[\\/]Users[\\/]/i);
        expect(content, `Antigravity session path in ${rel}`).not.toMatch(/\.gemini[\\/]antigravity/i);

        // No dangerouslySetInnerHTML anywhere in src/
        if (rel.startsWith(`src${path.sep}`)) {
          expect(content, `Unsafe HTML sink in ${rel}`).not.toContain('dangerouslySetInnerHTML');
        }
      }
    });
  });

  describe('MED-01 — CSV Formula, Control-Character, Pipe, Unicode Format & Multiline Sanitization', () => {
    it('neutralizes all leading formula triggers, pipe prefixes, C0/C1 controls, and zero-width Unicode prefixes', () => {
      // Direct triggers: =, +, -, @, |
      expect(sanitizeCsvCell('=1+1')).toBe('"\'=1+1"');
      expect(sanitizeCsvCell('+SUM(A1:A5)')).toBe('"\'+SUM(A1:A5)"');
      expect(sanitizeCsvCell('-2+3')).toBe('"\'-2+3"');
      expect(sanitizeCsvCell('@IMPORTXML(A1,"//a")')).toBe('"\'@IMPORTXML(A1,""//a"")"');
      expect(sanitizeCsvCell('|calc.exe')).toBe('"\'|calc.exe"');

      // Tabs, CR, LF, VT, FF, and C0/C1 control characters
      expect(sanitizeCsvCell('\t=1+1')).toBe('"\'\t=1+1"');
      expect(sanitizeCsvCell('   \tIndentedTab')).toBe('"\'   \tIndentedTab"');
      expect(sanitizeCsvCell('\r=1+1')).toBe('"\'\r\'=1+1"');
      expect(sanitizeCsvCell('\n=1+1')).toBe('"\'\n\'=1+1"');
      expect(sanitizeCsvCell('\vVerticalTab')).toBe('"\'\vVerticalTab"');
      expect(sanitizeCsvCell('\f=1+1')).toBe('"\'\f=1+1"');
      expect(sanitizeCsvCell('\x01=1+1')).toBe('"\'\x01=1+1"');
      expect(sanitizeCsvCell('\x1B+SUM(A1)')).toBe('"\'\x1B+SUM(A1)"');
      expect(sanitizeCsvCell('\x7F-1+1')).toBe('"\'\x7F-1+1"');

      // Zero-width and Unicode Cf formatting characters
      expect(sanitizeCsvCell('\u200B=1+1')).toBe('"\'\u200B=1+1"');
      expect(sanitizeCsvCell('  \u200B|pipe')).toBe('"\'  \u200B|pipe"');
      expect(sanitizeCsvCell('\u2060+1+1')).toBe('"\'\u2060+1+1"');
      expect(sanitizeCsvCell('\uFEFF@SUM(A1)')).toBe('"\'\uFEFF@SUM(A1)"');
      expect(sanitizeCsvCell('\u202E=1+1')).toBe('"\'\u202E=1+1"');
    });

    it('neutralizes formula triggers on interior lines of multiline cells while preserving benign multiline and quoted data', () => {
      // Malicious multiline cell
      expect(sanitizeCsvCell('SafeHeader\n=CMD|\' /C calc\'!A0')).toBe(
        '"SafeHeader\n\'=CMD|\' /C calc\'!A0"'
      );
      expect(sanitizeCsvCell('Line1\r\n   +SUM(A1:A2)')).toBe('"Line1\r\n\'   +SUM(A1:A2)"');

      // Legitimate data must NOT be mutated with leading single quotes
      expect(sanitizeCsvCell('Cat')).toBe('Cat');
      expect(sanitizeCsvCell('Class "Alpha", Tier 1')).toBe('"Class ""Alpha"", Tier 1"');
      expect(sanitizeCsvCell('Benign Line 1\nBenign Line 2')).toBe(
        '"Benign Line 1\nBenign Line 2"'
      );
      expect(sanitizeCsvCell(-0.0425)).toBe('-0.0425');
      expect(sanitizeCsvCell(0.918)).toBe('0.918');
    });

    it('produces properly sanitized CSV output in both metrics and error-row exports', () => {
      const csv = [
        'sample_id,actual_label,pred_a',
        '"\u200B=ID_1","|PipeClass","SafeLine\n=EvilLine"',
        'ID_2,NormalClass,NormalClass',
      ].join('\n');

      const parsed = parseAndValidateCsv(csv);
      const res = runEvaluationPipeline(parsed, {
        sampleId: 'sample_id',
        actualLabel: 'actual_label',
        predA: 'pred_a',
        predB: '',
        confidenceA: '',
        confidenceB: '',
      });

      expect(res.ok).toBe(true);
      const metricsCsv = generateCsvMetricsReport({ evalA: res.evalA }).content;
      expect(metricsCsv).toContain('"\'|PipeClass"');
      expect(metricsCsv).toContain('"SafeLine\n\'=EvilLine"');

      const errorsCsv = generateErrorRowsCsv(res.evalA.errors, 'Model A').content;
      expect(errorsCsv).toContain('"\'\u200B=ID_1"');
      expect(errorsCsv).toContain('"\'|PipeClass"');
      expect(errorsCsv).toContain('"SafeLine\n\'=EvilLine"');
    });
  });

  describe('MED-02 — Confidence Scale Ambiguity, Outlier Protection & Metric Invariance', () => {
    it('auto-detects pure decimal and pure percentage distributions accurately', () => {
      const pureDec = analyzeConfidence(
        [
          { rawConfidence: '0', isCorrect: false },
          { rawConfidence: '0.75', isCorrect: true },
          { rawConfidence: '1', isCorrect: true },
        ],
        'auto'
      );
      expect(pureDec.available).toBe(true);
      expect(pureDec.resolvedScale).toBe('decimal');
      expect(pureDec.requiresExplicitSelection).toBe(false);
      expect(pureDec.meanConfidence).toBeCloseTo((0 + 0.75 + 1) / 3, 8);

      const purePct = analyzeConfidence(
        [
          { rawConfidence: '0', isCorrect: false },
          { rawConfidence: '1', isCorrect: false },
          { rawConfidence: '100', isCorrect: true },
        ],
        'auto'
      );
      expect(purePct.available).toBe(true);
      expect(purePct.resolvedScale).toBe('percentage');
      expect(purePct.meanConfidence).toBeCloseTo((0 + 0.01 + 1.0) / 3, 8);
    });

    it('refuses to silently rescale mixed-scale columns or decimal columns with a single >1 outlier', () => {
      // 4 decimal values + 1 single outlier (85)
      const singleOutlier = [
        { rawConfidence: '0.95', isCorrect: true },
        { rawConfidence: '0.91', isCorrect: true },
        { rawConfidence: '0.88', isCorrect: true },
        { rawConfidence: '0.62', isCorrect: false },
        { rawConfidence: '85', isCorrect: true },
      ];

      const autoOutlier = analyzeConfidence(singleOutlier, 'auto');
      expect(autoOutlier.available).toBe(false);
      expect(autoOutlier.isAmbiguousScale).toBe(true);
      expect(autoOutlier.requiresExplicitSelection).toBe(true);
      expect(autoOutlier.ambiguityReason).toBe('mixed_scale');
      expect(autoOutlier.meanConfidence).toBeNull();

      // Explicit user selection of 'decimal' preserves the 4 valid decimals and flags '85' as invalid
      const resolvedDecimal = analyzeConfidence(singleOutlier, 'decimal');
      expect(resolvedDecimal.available).toBe(true);
      expect(resolvedDecimal.resolvedScale).toBe('decimal');
      expect(resolvedDecimal.validCount).toBe(4);
      expect(resolvedDecimal.invalidCount).toBe(1);
      expect(resolvedDecimal.meanConfidence).toBeCloseTo((0.95 + 0.91 + 0.88 + 0.62) / 4, 8);

      // Mixed decimal and '%' symbol also requires explicit selection
      const mixedPct = analyzeConfidence(
        [
          { rawConfidence: '0.82', isCorrect: true },
          { rawConfidence: '82%', isCorrect: true },
        ],
        'auto'
      );
      expect(mixedPct.available).toBe(false);
      expect(mixedPct.requiresExplicitSelection).toBe(true);
    });

    it('handles missing values, negative numbers, >100 values, and 0/1 boundary ambiguity cleanly', () => {
      // Negative and >100 values are rejected upfront without breaking decimal detection of 0.80
      const dirtyDec = analyzeConfidence(
        [
          { rawConfidence: '', isCorrect: true },
          { rawConfidence: '-0.25', isCorrect: false },
          { rawConfidence: '140', isCorrect: true },
          { rawConfidence: '0.80', isCorrect: true },
        ],
        'auto'
      );
      expect(dirtyDec.available).toBe(true);
      expect(dirtyDec.resolvedScale).toBe('decimal');
      expect(dirtyDec.missingCount).toBe(1);
      expect(dirtyDec.invalidCount).toBe(2);
      expect(dirtyDec.validCount).toBe(1);
      expect(dirtyDec.meanConfidence).toBeCloseTo(0.8, 8);

      // Boundary 0 and 1 alone require explicit selection in auto mode
      const zeroOne = [
        { rawConfidence: '0', isCorrect: false },
        { rawConfidence: '1', isCorrect: true },
      ];
      const autoZeroOne = analyzeConfidence(zeroOne, 'auto');
      expect(autoZeroOne.available).toBe(false);
      expect(autoZeroOne.requiresExplicitSelection).toBe(true);
      expect(analyzeConfidence(zeroOne, 'decimal').meanConfidence).toBeCloseTo(0.5, 8);
      expect(analyzeConfidence(zeroOne, 'percentage').meanConfidence).toBeCloseTo(0.005, 8);
    });

    it('keeps classification accuracy, precision, recall, and F1 strictly invariant to confidence-scale choices', () => {
      const csv = [
        'sample_id,actual_label,pred_a,confidence_a',
        '1,Cat,Cat,0.94',
        '2,Dog,Bird,85',
        '3,Bird,Bird,-4',
        '4,Cat,Dog,120',
        '5,Dog,Dog,',
      ].join('\n');

      const parsed = parseAndValidateCsv(csv);
      const mapping = {
        sampleId: 'sample_id',
        actualLabel: 'actual_label',
        predA: 'pred_a',
        predB: '',
        confidenceA: 'confidence_a',
        confidenceB: '',
      };

      const runAuto = runEvaluationPipeline(parsed, mapping, { confidenceFormatA: 'auto' });
      const runDec = runEvaluationPipeline(parsed, mapping, { confidenceFormatA: 'decimal' });
      const runPct = runEvaluationPipeline(parsed, mapping, { confidenceFormatA: 'percentage' });

      expect(runAuto.evalA.confidence.requiresExplicitSelection).toBe(true);
      expect(runDec.evalA.confidence.available).toBe(true);
      expect(runPct.evalA.confidence.available).toBe(true);

      for (const other of [runDec, runPct]) {
        expect(other.evalA.accuracy).toBe(runAuto.evalA.accuracy);
        expect(other.evalA.macro).toEqual(runAuto.evalA.macro);
        expect(other.evalA.weighted).toEqual(runAuto.evalA.weighted);
        expect(other.evalA.micro).toEqual(runAuto.evalA.micro);
        expect(other.evalA.perClass).toEqual(runAuto.evalA.perClass);
      }
    });
  });

  describe('MED-03 — Vercel Production Security Headers Configuration', () => {
    it('defines restrictive CSP (connect-src none) and framing/MIME/referrer protections in vercel.json', () => {
      const raw = fs.readFileSync(path.join(PROJECT_ROOT, 'vercel.json'), 'utf-8');
      const config = JSON.parse(raw);
      const headers = Object.fromEntries(
        config.headers[0].headers.map((h) => [h.key.toLowerCase(), h.value])
      );

      expect(headers['content-security-policy']).toContain("default-src 'self'");
      expect(headers['content-security-policy']).toContain("script-src 'self'");
      expect(headers['content-security-policy']).toContain("worker-src 'self'");
      expect(headers['content-security-policy']).toContain("connect-src 'none'");
      expect(headers['content-security-policy']).toContain("frame-ancestors 'none'");
      expect(headers['x-content-type-options']).toBe('nosniff');
      expect(headers['x-frame-options']).toBe('DENY');
      expect(headers['referrer-policy']).toBe('no-referrer');
      expect(headers['permissions-policy']).toContain('camera=()');
    });
  });
});
