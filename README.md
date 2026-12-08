# ModelScope — ML Evaluation Studio

**Local-First Machine Learning Classification Evaluation, Error Analysis & Model Comparison Studio**

ModelScope is a browser-local machine learning evaluation application engineered for data scientists and ML engineers. Upload real binary or multiclass prediction CSVs, validate column mappings, compute mathematically exact One-vs-Rest classification metrics, inspect interactive confusion matrices, compare aligned candidate models fairly, filter misclassified samples in the Error Explorer, and export spreadsheet-hardened JSON and CSV evaluation reports — all locally in the browser with zero backend and zero data exfiltration.

---

## Key Capabilities

- **100% Local-First & Private Execution**: File decoding, CSV parsing, and mathematical evaluation run inside a browser Web Worker (`File` handles transfer directly to the Worker without main-thread string duplication). No dataset uploads, no external inference servers, no API keys, no telemetry, and no persistent browser storage by default.
- **Exact Binary & Multiclass Classification Engine**:
  - Overall Accuracy (`Correct / Evaluated Samples`).
  - Per-class One-vs-Rest `TP`, `FP`, `FN`, `TN`, `Precision`, `Recall`, `F1 Score`, and `Support`.
  - Complete averaging suite: **Macro**, **Weighted**, and **Micro** Precision, Recall, and F1.
  - Explicit `zero_division=0` convention (matching scikit-learn) and deterministic locale-independent class ordering without silent label coercion (`"01" ≠ "1"`).
- **Interactive Confusion Matrix**:
  - Actual ground-truth rows vs. Predicted class columns.
  - Toggle between **Absolute Counts** and **Row-Normalized Percentages (`Row %`)**.
  - Interactive cell tooltips/focus readouts, Model A / Model B switcher, peak misclassification highlighting, and class filtering/scrolling for high-cardinality multiclass datasets.
- **Fair Aligned Two-Model Comparison**:
  - Strictly evaluates Model A and Model B over the identical complete-case aligned sample set, reporting any excluded incomplete rows explicitly.
  - Honest difference units: **percentage points (`pp`)** for Accuracy and **decimal score deltas** for Precision, Recall, and F1.
  - Interactive **Metric Ranking Selector** explaining why Accuracy, Weighted F1, and Macro F1 can rank models differently on imbalanced datasets without claiming universal superiority.
- **Error Explorer & Outlier-Safe Confidence Analysis**:
  - Search, Actual/Predicted class filtering, Error Category filtering, Confidence filtering, multi-column sorting, and bounded pagination (`10 / 25 / 50` rows per page).
  - Never fabricates confidence scores (displays `"Not provided"` when unmapped or blank).
  - Validates `[0, 1]` decimal vs. `[0, 100]` percentage confidence scales. Mixed-scale columns (including single `> 1` outliers in decimal columns) or ambiguous `0 / 1`-only columns are never silently rescaled — ModelScope prompts for explicit user scale selection before computing confidence summaries while keeping classification metrics 100% unaffected.
- **Privacy-Safe & Spreadsheet-Sanitized Reports**:
  - **JSON Summary Report** and **CSV Metrics Report** omit raw sample-level rows and sample identifiers by default.
  - **Explicit Opt-In Error Log CSV** allows separate export of misclassified rows when needed.
  - Conservative CSV formula sanitization neutralizes leading `=`, `+`, `-`, `@`, `|`, ASCII C0/C1 control bytes, Unicode formatting (`Cf`) prefixes, and formula-prefixed interior lines within multiline cells.
- **Resilient Worker Recovery & Synthetic Demo Mode**:
  - Automatic Web Worker crash recovery (`onerror` / `onmessageerror`) prevents stuck loading states and respawns a clean worker instance.
  - Launches with a clearly badged `12,000`-sample imbalanced 3-class synthetic dataset (`Cat`, `Dog`, `Bird`) evaluated dynamically on load, plus a **Load Demo Dataset** control available at any time.

---

## Technology Stack

| Layer | Technology |
| --- | --- |
| UI Framework | React 19 + Modern CSS (Pastel Liquid Glass / Glassmorphism + **Glass Clarity** mode) |
| Build Tooling | Vite 6 (ES2022 modules + bundled ES Web Worker) |
| CSV Parsing | Papa Parse 5 (RFC-4180 quotes, escaped quotes, multiline, UTF-8 BOM) |
| Visualizations | Apache ECharts 5 (Tree-shaken SVG Donut, Grouped Bar & Histogram charts with XSS-safe tooltips) |
| Icons | Lucide React + Custom SVG Brand Mark |
| Unit & Security Testing | Vitest 3 + JSDOM |
| Browser & Responsive E2E | Playwright |

---

## Quick Start (Local Installation & Execution)

### Prerequisites

- **Node.js** `v18.18+` or `v20+` / `v22+` / `v24+`
- **npm** `v9+`

### 1. Install Dependencies

```bash
cd modelscope-ml-evaluation-studio
npm install
```

### 2. Start Local Development Server

```bash
npm run dev
```

Open the local URL printed by Vite (typically `http://localhost:5173`).

### 3. Build & Preview Production Bundle (with Security Headers)

```bash
npm run build
npm run preview
```

### 4. Run Automated Tests & Benchmarks

```bash
# Mathematical, CSV, XSS & security regression unit tests (Vitest)
npm run test

# End-to-end browser, CSP header & 7-viewport responsive tests (Playwright)
npm run test:e2e

# Synthetic dataset performance benchmarks (1k to 100k rows)
npm run benchmark
```

---

## Expected CSV Format & Column Mapping

Upload any UTF-8 `.csv` file containing a header row and at least two columns (ground-truth label and Model A prediction):

```csv
sample_id,actual_label,pred_a,pred_b,confidence_a,confidence_b
1,Cat,Cat,Cat,0.95,0.91
2,Dog,Bird,Dog,0.72,0.89
3,Bird,Bird,Cat,0.93,0.64
4,Cat,Dog,Cat,0.58,0.94
5,Dog,Dog,Dog,0.97,0.96
```

### Column Mapping Roles

1. **Actual Label (`y_true`)** — *Required*: Ground-truth categorical class label.
2. **Model A Prediction** — *Required*: Primary model predicted class label.
3. **Model B Prediction** — *Optional*: Challenger/baseline model predicted class label. Unlocks fair aligned comparison when mapped.
4. **Model A Confidence** — *Optional*: Numeric confidence score in `[0, 1]` decimal or `[0, 100]` percentage format (with per-model `Auto`, `0–1`, or `0–100%` scale selection).
5. **Model B Confidence** — *Optional*: Numeric confidence score for Model B (active when Model B Prediction is mapped).
6. **Sample ID** — *Optional*: Row identifier shown in Error Explorer (falls back to 1-based row index if omitted).

---

## Mathematical Definitions & Policies

### Per-Class One-vs-Rest Metrics

Given $N$ aligned evaluated samples and $K$ ordered distinct classes $C = \{c_1, \dots, c_K\}$ (the union of labels present in ground truth and predictions):

- $\text{Accuracy} = \frac{1}{N} \sum_{k=1}^{K} M_{k,k}$
- For class $k$:
  - $TP_k = M_{k,k}$, $\quad FP_k = \left(\sum_{i=1}^{K} M_{i,k}\right) - TP_k$, $\quad FN_k = \left(\sum_{j=1}^{K} M_{k,j}\right) - TP_k$, $\quad TN_k = N - TP_k - FP_k - FN_k$
  - $\text{Support}_k = TP_k + FN_k$
  - $\text{Precision}_k = \frac{TP_k}{TP_k + FP_k}$, $\quad \text{Recall}_k = \frac{TP_k}{TP_k + FN_k}$, $\quad \text{F1}_k = \frac{2 \cdot \text{Precision}_k \cdot \text{Recall}_k}{\text{Precision}_k + \text{Recall}_k}$

### Zero-Division Convention (`zero_division=0`)

Following scikit-learn's `zero_division=0` convention:
- If $TP_k + FP_k = 0$ (class $k$ was never predicted), $\text{Precision}_k = 0$.
- If $TP_k + FN_k = 0$ (class $k$ appeared in predictions with zero ground-truth support), $\text{Recall}_k = 0$, and row-normalized confusion matrix percentages for row $k$ resolve to `0.0%`.
- If $\text{Precision}_k + \text{Recall}_k = 0$, $\text{F1}_k = 0$.

### Averaging Formulas

- **Macro Average**: $\frac{1}{K} \sum_{k=1}^{K} \text{Metric}_k$ (weights every class in $C$ equally).
- **Weighted Average**: $\frac{1}{N} \sum_{k=1}^{K} \text{Support}_k \cdot \text{Metric}_k$ (weights each class by ground-truth prevalence).
- **Micro Average**: Computed from globally pooled $\sum TP_k$, $\sum FP_k$, and $\sum FN_k$.

---

## CSV Export Protections & Serialization Behavior

To reduce spreadsheet formula/DDE execution risks when opening exported `.csv` files in desktop or cloud spreadsheet tools:

- Finite numeric primitives (including negative metric deltas such as `-0.0284`) and normal text, commas, quotes, or benign multiline strings serialize per RFC-4180 without modification.
- When a string cell (or an interior line inside a multiline cell) starts with `=`, `+`, `-`, `@`, `|`, ASCII C0/C1 control bytes (`0x00–0x1F`, `0x7F–0x9F`), Unicode formatting code points (`\p{Cf}`, such as zero-width spaces or bidi overrides), or leading whitespace followed by one of those triggers, ModelScope prepends a literal single quote (`'`) and wraps the cell in RFC-4180 double quotes.
- *Scope note*: Spreadsheet applications vary in non-standard delimiter and formula parsing behavior; these conservative protections mitigate common CSV injection vectors without claiming universal immunity across every third-party spreadsheet parser configuration.

---

## Supported Limits & Measured Local Performance

- **Guardrails**: `25 MB` max file size • `200,000` max rows • `64` max columns • `200` max distinct classes • `120`-character max label length.

| Rows | Classes | CSV Size | CSV Import | Model A Eval | Model B + Compare | JSON + CSV Report Gen |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1,000 | 4 | 0.04 MB | 3.20 ms | 3.06 ms | 19.80 ms | 2.91 ms |
| 12,000 | 3 | 0.49 MB | 11.56 ms | 13.12 ms | 5.65 ms | 0.37 ms |
| 50,000 | 10 | 2.09 MB | 35.79 ms | 46.15 ms | 37.61 ms | 0.57 ms |
| 100,000 | 12 | 4.19 MB | 76.01 ms | 55.28 ms | 54.58 ms | 0.64 ms |

---

## Known Limitations

- **No Dark Mode Yet**: ModelScope currently ships exclusively with the approved pastel Liquid Glass palette. The header **Glass Clarity** control toggles between translucent Liquid Glass cards (`0.72` alpha) and higher-opacity High-Clarity surfaces (`0.94` alpha) for contrast; a full dark theme is planned for future maintenance.
- **Classification Only**: Evaluates single-label binary and multiclass classification predictions; multi-label set predictions, regression, and object-detection IoU metrics are out of scope.
- **Top-1 Confidence Scope**: Single predicted-class confidence columns cannot establish probability calibration or full multiclass ROC-AUC curves without full per-class probability vectors.
- **In-Memory Session**: Uploaded datasets remain only in volatile browser memory and clear on page refresh/close.

---

## Additional Documentation

- [DESIGN.md](./DESIGN.md) — Visual design language, UI architecture, and security architecture.
- [TESTING.md](./TESTING.md) — Automated Vitest mathematical/security verification and Playwright browser tests.
- [DEPLOYMENT.md](./DEPLOYMENT.md) — Manual GitHub publication, `vercel.json` security headers, and deployment guide.
