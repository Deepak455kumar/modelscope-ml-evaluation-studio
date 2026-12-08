import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

// Project-relative gitignored screenshot output directory (no personal paths)
const SCREENSHOT_OUTPUT_DIR = path.resolve('test-results', 'screenshots');

test.describe('ModelScope — ML Evaluation Studio End-to-End & Security Verification', () => {
  test('enforces production security headers, loads synthetic demo dataset, verifies matrix, comparison, error explorer, Glass Clarity, and exports', async ({
    page,
  }) => {
    const pageErrors = [];
    const cspViolations = [];

    page.on('pageerror', (err) => pageErrors.push(err.message));
    await page.exposeFunction('__recordCspViolation', (directive) => {
      cspViolations.push(directive);
    });
    await page.addInitScript(() => {
      document.addEventListener('securitypolicyviolation', (e) => {
        window.__recordCspViolation(e.violatedDirective);
      });
    });

    await page.setViewportSize({ width: 1600, height: 900 });
    const response = await page.goto('/');
    expect(response).not.toBeNull();

    // Verify MED-03 production security headers served by preview server
    const headers = response.headers();
    expect(headers['content-security-policy']).toContain("connect-src 'none'");
    expect(headers['content-security-policy']).toContain("script-src 'self'");
    expect(headers['content-security-policy']).toContain("frame-ancestors 'none'");
    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers['x-frame-options']).toBe('DENY');
    expect(headers['referrer-policy']).toBe('no-referrer');

    // 1. Verify synthetic demo dataset auto-loads and computes real metrics
    await expect(page.getByTestId('brand-wordmark')).toHaveText('ModelScope');
    await expect(page.getByTestId('privacy-indicator')).toContainText('Local analysis • Private');
    await expect(page.getByTestId('synthetic-demo-badge')).toBeVisible();
    await expect(page.getByTestId('status-bar-text')).toContainText('12,000 samples loaded');

    // Verify LOW-01 relabeled Glass Clarity button toggles surface clarity cleanly
    const clarityBtn = page.getByTestId('glass-clarity-btn');
    await expect(clarityBtn).toContainText('Glass Clarity');
    await expect(clarityBtn).toHaveAttribute('aria-pressed', 'false');
    await clarityBtn.click();
    await expect(clarityBtn).toHaveAttribute('aria-pressed', 'true');
    const clarityAttr = await page.evaluate(() =>
      document.documentElement.getAttribute('data-clarity')
    );
    expect(clarityAttr).toBe('high');
    await clarityBtn.click();

    const accText = await page.getByTestId('kpi-value-accuracy').textContent();
    expect(accText).toMatch(/^\d+\.\d%$/);

    await page.waitForTimeout(350);

    fs.mkdirSync(SCREENSHOT_OUTPUT_DIR, { recursive: true });
    await page.screenshot({
      path: path.join(SCREENSHOT_OUTPUT_DIR, 'desktop-1600x900.png'),
      fullPage: false,
    });

    // 2. Open and verify documentation modal
    await page.getByTestId('help-btn').click();
    await expect(page.getByTestId('help-modal')).toContainText('zero_division=0');
    await page.getByTestId('close-help-modal-btn').click();
    await expect(page.getByTestId('help-modal')).toBeHidden();

    // 3. Confusion matrix interaction: Counts -> Row %, focus readout, Model A -> Model B
    await page.getByTestId('matrix-cell-0-0').focus();
    await expect(page.getByTestId('matrix-cell-readout')).toContainText('Actual Bird → Predicted Bird');

    await page.getByTestId('matrix-mode-pct').click();
    await expect(page.getByTestId('matrix-cell-0-0')).toContainText('%');
    await page.getByTestId('matrix-mode-counts').click();

    await page.getByTestId('matrix-model-select').selectOption('B');
    await expect(page.getByTestId('confusion-matrix-card')).toContainText('Confusion Matrix — Model B');
    await page.getByTestId('matrix-model-select').selectOption('A');

    // 4. Navigate to Compare Studio and test metric ranking selector
    await page.getByTestId('action-compare-btn').click();
    await expect(page.getByTestId('compare-studio')).toBeVisible();
    await expect(page.getByTestId('overall-comparison-table')).toContainText('pp');

    await page.getByTestId('ranking-metric-select').selectOption('accuracy');
    await expect(page.getByTestId('ranking-result-banner')).toContainText('Accuracy');

    // 5. Navigate to Error Explorer: test pagination, class filtering, and reset
    await page.getByTestId('action-errors-btn').click();
    await expect(page.getByTestId('error-explorer-studio')).toBeVisible();
    await expect(page.getByTestId('error-page-indicator')).toContainText('Page 1 of');

    await page.getByTestId('error-next-page').click();
    await expect(page.getByTestId('error-page-indicator')).toContainText('Page 2 of');

    await page.getByTestId('error-actual-filter').selectOption('Dog');
    await page.getByTestId('error-predicted-filter').selectOption('Bird');
    await expect(page.getByTestId('error-page-indicator')).toContainText('Page 1 of');

    const rowsAfterFilter = page.locator('[data-testid="error-explorer-table"] tbody tr');
    await expect(rowsAfterFilter.first()).toContainText('Dog');
    await expect(rowsAfterFilter.first()).toContainText('Bird');

    await page.getByTestId('reset-error-filters-btn').click();

    // 6. Test JSON & CSV report downloads via Quick Actions Export menu
    await page.getByTestId('action-export-btn').click();
    const [jsonDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('menu-export-json').click(),
    ]);
    const jsonPath = await jsonDownload.path();
    const jsonRaw = fs.readFileSync(jsonPath, 'utf-8');
    const reportObj = JSON.parse(jsonRaw);
    expect(reportObj.reportSchema).toBe('modelscope-evaluation-report-v1.0');
    expect(reportObj.models.modelA.evaluatedSamples).toBe(12000);
    expect(jsonRaw).not.toContain('MS-00001');

    await page.getByTestId('action-export-btn').click();
    const [csvDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('menu-export-csv').click(),
    ]);
    const csvPath = await csvDownload.path();
    const csvRaw = fs.readFileSync(csvPath, 'utf-8');
    expect(csvRaw).toContain('Model_Summary');
    expect(csvRaw).toContain('Per_Class');

    expect(pageErrors).toEqual([]);
    expect(cspViolations).toEqual([]);
  });

  test('uploads custom CSV, validates column mapping constraints, handles single-model mode, and rejects malformed CSV safely', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto('/');
    await expect(page.getByTestId('status-bar-text')).toContainText('12,000 samples loaded');

    const customCsv = [
      'sample_id,actual_label,pred_a,pred_b,confidence_a',
      'ID-1,Cat,Cat,Cat,0.95',
      'ID-2,Dog,Bird,Dog,0.72',
      'ID-3,Bird,Bird,Cat,0.93',
      'ID-4,Cat,Dog,Cat,',
      'ID-5,Dog,Dog,Dog,0.97',
    ].join('\n');

    await page.getByTestId('csv-file-input').setInputFiles({
      name: 'custom_eval.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(customCsv, 'utf-8'),
    });

    await expect(page.getByTestId('loaded-file-name')).toHaveText('custom_eval.csv');
    await expect(page.getByTestId('kpi-value-accuracy')).toHaveText('60.0%');
    await expect(page.getByTestId('status-bar-text')).toContainText('5 samples loaded');
    await expect(page.getByTestId('error-preview-card')).toContainText('Not provided');

    // Single-model evaluation (unmap Model B -> Compare disabled)
    await page.getByTestId('map-pred-b').selectOption('');
    await expect(page.getByTestId('action-compare-btn')).toBeDisabled();
    await expect(page.getByTestId('comparison-disabled-notice')).toBeVisible();

    // Duplicate column mapping prevention
    await page.getByTestId('map-pred-a').selectOption('actual_label');
    await expect(page.getByTestId('mapping-error-alert')).toContainText('cannot be assigned to both');
    await expect(page.getByTestId('action-evaluate-btn')).toBeDisabled();

    await page.getByTestId('map-pred-a').selectOption('pred_a');
    await page.getByTestId('map-pred-b').selectOption('pred_b');
    await expect(page.getByTestId('mapping-valid-badge')).toBeVisible();
    await expect(page.getByTestId('action-compare-btn')).toBeEnabled();

    // Malformed duplicate-header CSV
    await page.getByTestId('csv-file-input').setInputFiles({
      name: 'duplicate_cols.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from('id,pred_a,pred_a\n1,Cat,Dog\n', 'utf-8'),
    });
    await expect(page.getByTestId('import-error-alert')).toContainText('Duplicate column names');

    await page.getByTestId('load-demo-btn').click();
    await expect(page.getByTestId('status-bar-text')).toContainText('12,000 samples loaded');
  });

  test('security regressions: prevents XSS on adversarial class labels in ECharts tooltips, flags ambiguous confidence scales, and recovers from Web Worker crash', async ({
    page,
  }) => {
    // Wrap Worker constructor in test context so we can trigger a synthetic Worker ErrorEvent on demand
    await page.addInitScript(() => {
      window.__xssExecuted = false;
      window.__activeTestWorkers = [];
      const NativeWorker = window.Worker;
      window.Worker = function PatchedWorker(...args) {
        const instance = new NativeWorker(...args);
        window.__activeTestWorkers.push(instance);
        return instance;
      };
      window.Worker.prototype = NativeWorker.prototype;
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await expect(page.getByTestId('status-bar-text')).toContainText('12,000 samples loaded');

    // 1. Upload CSV with HTML/event-handler/quote/ampersand/Unicode/script class labels AND a mixed-scale confidence outlier (85 alongside 0.91)
    const xssAndMixedConfCsv = [
      'sample_id,actual_label,pred_a,confidence_a',
      'S1,"<img src=x onerror=""window.__xssExecuted=true"">","<img src=x onerror=""window.__xssExecuted=true"">",0.91',
      'S2,"<script>window.__xssExecuted=true</script>","R&D & ""QA"" <1>",0.74',
      'S3,"R&D & ""QA"" <1>","R&D & ""QA"" <1>",85',
      'S4,"🐱 ネコ Unicode","<img src=x onerror=""window.__xssExecuted=true"">",0.68',
    ].join('\n');

    await page.getByTestId('csv-file-input').setInputFiles({
      name: 'adversarial_labels.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(xssAndMixedConfCsv, 'utf-8'),
    });

    await expect(page.getByTestId('loaded-file-name')).toHaveText('adversarial_labels.csv');
    await expect(page.getByTestId('kpi-value-accuracy')).toHaveText('50.0%');

    // Verify MED-02: mixed confidence scale warning appears and requires explicit scale selection
    await expect(page.getByTestId('confidence-ambiguous-alert')).toContainText(
      'Ambiguous mixed confidence scale'
    );

    // Select explicit 'decimal' (0–1) scale and verify warning resolves while accuracy remains 50.0%
    await page.getByTestId('conf-format-select').selectOption('decimal');
    await expect(page.getByTestId('confidence-ambiguous-alert')).toBeHidden();
    await expect(page.getByTestId('kpi-value-accuracy')).toHaveText('50.0%');

    // Verify HIGH-01: literal adversarial strings appear as safe text and hovering donut + bar ECharts executes zero JS
    const distCard = page.getByTestId('class-distribution-card');
    await expect(distCard).toContainText('<img src=x onerror="window.__xssExecuted=true">');
    await expect(distCard).toContainText('<script>window.__xssExecuted=true</script>');
    await expect(distCard).toContainText('🐱 ネコ Unicode');

    const chartSvg = distCard.locator('svg').first();
    const box = await chartSvg.boundingBox();
    if (box) {
      // Hover across donut ring positions to trigger ECharts item tooltips
      await page.mouse.move(box.x + box.width * 0.82, box.y + box.height * 0.5);
      await page.waitForTimeout(100);
      await page.mouse.move(box.x + box.width * 0.18, box.y + box.height * 0.5);
      await page.waitForTimeout(100);
    }

    // Switch Class Distribution to Bars mode (4 classes > 3) and hover bars to exercise richText tooltip
    await distCard.getByRole('button', { name: 'Bars' }).click();
    const barSvg = distCard.locator('svg').first();
    const barBox = await barSvg.boundingBox();
    if (barBox) {
      await page.mouse.move(barBox.x + barBox.width * 0.55, barBox.y + barBox.height * 0.25);
      await page.waitForTimeout(100);
    }

    const xssFlag = await page.evaluate(() => window.__xssExecuted);
    expect(xssFlag).toBe(false);

    // 2. Verify LOW-02: simulate an asynchronous Web Worker ErrorEvent and confirm UI exits loading state and recovers
    await page.evaluate(() => {
      const currentWorker = window.__activeTestWorkers[window.__activeTestWorkers.length - 1];
      if (currentWorker && typeof currentWorker.onerror === 'function') {
        currentWorker.onerror(new ErrorEvent('error', { message: 'Simulated worker crash' }));
      }
    });

    await expect(page.getByTestId('import-error-alert')).toContainText(
      'Background evaluation worker encountered an unexpected failure'
    );
    await expect(page.getByTestId('status-bar-text')).not.toContainText('Processing dataset');

    // Click Load Demo Dataset and verify newly respawned Worker recovers cleanly
    await page.getByTestId('load-demo-btn').click();
    await expect(page.getByTestId('status-bar-text')).toContainText('12,000 samples loaded');
  });

  test('preserves layout and prevents page-level horizontal overflow across all 7 required viewports', async ({
    page,
  }) => {
    const viewports = [
      { width: 1920, height: 1080, tag: '1920x1080' },
      { width: 1600, height: 900, tag: '1600x900' },
      { width: 1366, height: 768, tag: '1366x768' },
      { width: 1024, height: 768, tag: '1024x768' },
      { width: 768, height: 1024, tag: '768x1024' },
      { width: 390, height: 844, tag: '390x844' },
      { width: 320, height: 700, tag: '320x700' },
    ];

    await page.goto('/');
    await expect(page.getByTestId('status-bar-text')).toContainText('12,000 samples loaded');

    fs.mkdirSync(SCREENSHOT_OUTPUT_DIR, { recursive: true });

    for (const vp of viewports) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.waitForTimeout(150);

      const overflowPx = await page.evaluate(() => {
        return document.documentElement.scrollWidth - window.innerWidth;
      });
      expect(overflowPx, `Horizontal overflow at ${vp.tag}`).toBeLessThanOrEqual(1);

      await expect(page.getByTestId('brand-wordmark')).toBeVisible();
      await expect(page.getByTestId('kpi-accuracy')).toBeVisible();
      await expect(page.getByTestId('change-file-btn')).toBeVisible();
      await expect(page.getByTestId('confusion-matrix-card')).toBeVisible();
      await expect(page.getByTestId('action-export-btn')).toBeVisible();

      if (vp.tag === '768x1024' || vp.tag === '390x844') {
        await page.screenshot({
          path: path.join(SCREENSHOT_OUTPUT_DIR, `responsive-${vp.tag}.png`),
          fullPage: false,
        });
      }
    }
  });
});
