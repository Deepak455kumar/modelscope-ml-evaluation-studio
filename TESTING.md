# ModelScope — Testing & Verification Guide

ModelScope includes two automated verification tiers: **Vitest** mathematical and security regression unit tests, and **Playwright** end-to-end browser, CSP header, and multi-viewport responsive tests.

---

## 1. Unit, Mathematical & Security Regression Tests (Vitest)

Run all unit tests:

```bash
npm run test
```

### Covered Test Suites

- **`tests/unit/metrics.test.js` (10 test cases)**:
  - Binary (`2 × 2`) and multiclass (`3 × 3`) confusion matrices, row-normalized percentages, One-vs-Rest `TP / FP / FN / TN`, Precision, Recall, F1, Accuracy, Macro, Weighted, and Micro averages cross-checked against hand/scikit-learn reference fractions.
  - `zero_division=0` handling for unpredicted ground-truth classes and unseen predicted labels (`Support = 0`).
  - Deterministic class ordering (`"01" ≠ "1"`, canonical integers, Unicode labels), `9:1` class imbalance divergence, strict complete-case sample alignment, percentage-point (`pp`) accuracy deltas, metric ranking divergence, high-cardinality guards, and standalone single-model mode.

- **`tests/unit/csvAndSecurity.test.js` (7 test cases)**:
  - RFC-4180 quoted commas, escaped quotes (`""`), multiline cells, UTF-8 BOM stripping, duplicate header rejection, empty/binary NUL rejection, row-limit enforcement, ragged-row accounting, column mapping validation, summary report privacy (omitting raw sample IDs), and live `12,000`-row synthetic demo evaluation.

- **`tests/unit/securityRegressions.test.js` (11 focused security regression cases)**:
  - **HIGH-01 (DOM XSS Prevention)**: Verifies `escapeHtml`, `createSafeTooltipContent`, and `buildClassDistributionOption` (`richText` bar mode and JSDOM `HTMLElement` donut mode with `children.length === 0`) across HTML tags, `onerror`/`onload` event handlers, quotes, ampersands, Unicode, and `<script>` strings.
  - **HIGH-02 (Repository Hygiene)**: Scans all intended public source, test, config, and documentation files to enforce zero personal user-profile paths, zero session identifiers, and zero `dangerouslySetInnerHTML` sinks.
  - **MED-01 (CSV Formula & Control Sanitization)**: Verifies `=`, `+`, `-`, `@`, `|`, tabs, `\r`, `\n`, vertical/form-feed tabs, C0/C1 control bytes (`\x01`, `\x1B`, `\x7F`), zero-width/bidi Unicode `Cf` characters (`\u200B`, `\u2060`, `\uFEFF`, `\u202E`), and interior multiline formula lines, while confirming zero unnecessary mutation on benign text, quotes, multiline labels, and negative numbers.
  - **MED-02 (Confidence Scale Ambiguity & Metric Invariance)**: Verifies pure decimal, pure percentage, mixed-scale, single `> 1` outlier, missing, negative, `> 100`, and `0 / 1 / 100` boundary cases, plus exact invariance of Accuracy, Precision, Recall, and F1 across `'auto'`, `'decimal'`, and `'percentage'`.
  - **MED-03 (`vercel.json` Header Policy)**: Verifies presence of `connect-src 'none'`, `script-src 'self'`, `worker-src 'self'`, `frame-ancestors 'none'`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, and `Permissions-Policy`.

---

## 2. Browser End-to-End, Security & Responsive Tests (Playwright)

Build the production bundle and execute the Playwright browser suite (which serves `dist/` via `vite preview` with the exact HTTP headers from `vercel.json`):

```bash
npm run build
npm run test:e2e
```

### Covered Browser Workflows (`tests/e2e/modelscope.spec.js`)

1. **CSP Header Enforcement, Demo Walkthrough, Glass Clarity & Exports**:
   - Asserts HTTP response headers (`Content-Security-Policy` including `connect-src 'none'`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`) and verifies zero `pageerror` or `securitypolicyviolation` events throughout execution.
   - Verifies **Glass Clarity** header toggle (`aria-pressed` and `data-clarity="high"`), methodology modal, interactive confusion matrix, Compare Studio `pp` deltas, Error Explorer pagination/filtering, and privacy-safe JSON/CSV downloads.
2. **Custom CSV Upload, Mapping Validation & Malformed File Rejection**:
   - Verifies 5-row custom CSV accuracy (`60.0%`), `"Not provided"` missing confidence handling, single-model mode, duplicate column blocking, and duplicate-header CSV error handling.
3. **Browser XSS Chart Hover, Ambiguous Confidence Resolution & Web Worker Crash Recovery**:
   - Uploads a CSV containing `<img onerror=...>`, `<script>...</script>`, quotes, ampersands, and Unicode class labels alongside a mixed-scale confidence outlier (`85` with `0.91`), hovers both Donut and Bar ECharts visualizations, confirms `window.__xssExecuted === false`, resolves the confidence ambiguity alert via explicit `0–1` selection, triggers a simulated Worker `ErrorEvent`, verifies the recoverable error alert clears the loading state, and confirms automatic Worker recovery via **Reload Demo Dataset**.
4. **7-Viewport Responsive & Overflow Audit**:
   - Verifies zero horizontal overflow (`scrollWidth <= innerWidth`) and control visibility across `1920 × 1080`, `1600 × 900`, `1366 × 768`, `1024 × 768`, `768 × 1024`, `390 × 844`, and `320 × 700`, saving screenshots to gitignored `test-results/screenshots/`.
