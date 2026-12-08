# ModelScope — Design & Architecture Specification

## 1. Visual Design Language

ModelScope follows the approved visual specification in `docs/design-reference.png`, implementing an **Apple-inspired Pastel Liquid Glass (Glassmorphism)** aesthetic tailored for analytical clarity:

- **Surface Palette**: Soft lavender canvas (`#F5F0FF`) layered with pastel pink (`#FBCFE8`), sky cyan (`#BAE6FD`), and warm peach (`#FED7AA`) ambient silk waves.
- **Liquid Glass & Glass Clarity Mode**: Translucent frosted cards (`rgba(255, 255, 255, 0.72)` with moderate `14px` backdrop blur, crisp `1.5px` specular white borders, and soft violet drop shadows), paired with an explicitly labeled **Glass Clarity** button in the header (`rgba(255, 255, 255, 0.94)`) for high-contrast reading. *(Note: Dark Mode is intentionally not implemented in v1.0.)*
- **Custom Gradient Branding**: Custom SVG ribbon `M` mark and matching `ModelScope` wordmark transitioning smoothly across five stops:
  `Cyan (#22D3EE) → Blue (#60A5FA) → Violet (#A855F7) → Pink (#EC4899) → Peach (#FB923C)`.
- **Semantic Metric Encoding**:
  - Diagonal true-positive confusion cells: Mint-emerald gradient (`#86EFAC → #6EE7B7`).
  - Peak off-diagonal misclassification cell: Highlighted pastel magenta (`#FBCFE8 → #F5D0FE`) with `#EC4899` border and linked **Error Insight** + **Actionable Suggestion** callouts.
  - Model A vs. Model B visual identity: Cyan (`#06B6D4`) for Model A and Violet (`#8B5CF6`) for Model B across all comparison bars and ECharts series.

---

## 2. Information Architecture & Responsive Layout

### Desktop Multi-Panel Studio (`1380px – 1920px+`)

- **Header**: Brand lockup, studio title & subtitle, `Local analysis • Private` indicator, `Load Demo Dataset` control, **Glass Clarity** toggle, `?` Methodology documentation modal, and local performance timing badge.
- **Left Sidebar**: Navigation across `Overview`, `Evaluate` (default full multi-panel bento dashboard matching `docs/design-reference.png`), `Compare`, `Error Explorer`, and `Reports`, plus custom pastel glass prism SVG artwork and studio version badge.
- **Top KPI Row**: Four frosted cards displaying `Accuracy`, `Macro F1`, `Macro Precision`, and `Macro Recall` with signed Model A vs. Model B deltas (`pp` for Accuracy, decimal score differences for F1/Precision/Recall).
- **Bottom Quick Actions Bar**: Persistent controls for `Evaluate Model`, `Compare Models`, `View Errors`, and `Export Report`, alongside live sample count status.

### Tablet & Mobile Breakpoints (`1024px`, `768px`, `390px`, `320px`)

- At `≤ 1080px`, the sidebar collapses into a horizontal pill navigation bar while multi-column grids reflow cleanly into 2-column and single-column vertical stacks.
- Confusion matrices and wide data tables sit inside dedicated scrollable containers (`overflow-x: auto`) with minimum cell widths (`66px`), preventing page-level horizontal overflow (`scrollWidth <= innerWidth`) down to `320 × 700`.
- `prefers-reduced-motion: reduce` disables non-essential transitions and animations automatically.

---

## 3. Software & Security Architecture

```text
src/
├── engine/
│   ├── constants.js           # File/row/class limits, policy metadata & injection triggers
│   ├── csvImporter.js         # RFC-4180 CSV parser, null-prototype header map & ragged row checks
│   ├── columnMapper.js        # Auto-suggestion heuristics & duplicate-role prevention
│   ├── confidenceAnalyzer.js  # Outlier-safe [0,1] vs [0,100] validation & ambiguity detection
│   ├── evaluator.js           # Deterministic class ordering, OvR confusion matrix & averages
│   ├── comparator.js          # Strictly aligned 2-model deltas (pp vs decimal) & ranking logic
│   ├── insights.js            # Deterministic rule-based insights backed by computed counts
│   ├── exporter.js            # Privacy-safe JSON/CSV reports & conservative CSV sanitizer
│   └── pipeline.js            # End-to-end synchronous pipeline coordinator
├── workers/
│   └── evaluationWorker.js    # Browser Web Worker decoding File blobs & evaluating off UI thread
├── data/
│   └── demoDataset.js         # Deterministic 12,000-row imbalanced synthetic CSV generator
├── hooks/
│   └── useEvaluationStudio.js # Worker lifecycle, crash recovery & request-sequencing hook
├── utils/
│   ├── formatters.js          # Numeric formatting & Blob download helper
│   └── security.js            # HTML entity encoder & textContent DOM tooltip node builder
├── components/                # Modular Liquid Glass cards & tree-shaken ECharts wrapper
└── views/                     # OverviewStudio, CompareStudio, ErrorExplorerStudio, ReportsStudio
```

### Defense-in-Depth Security Controls

1. **XSS Elimination Across React & ECharts**:
   - All React UI components render imported filenames, column headers, sample IDs, and class labels via React's escaped text nodes (`dangerouslySetInnerHTML` is never used).
   - ECharts bar and histogram charts configure `tooltip: { renderMode: 'richText', confine: true }` so tooltips render inside ZRender SVG `<text>` elements with zero HTML parsing.
   - The compact Class Distribution donut chart constructs floating tooltip nodes strictly via `document.createElement('span')` and `node.textContent` (`createSafeTooltipContent` in `src/utils/security.js`), which ECharts attaches via `appendChild` — ensuring untrusted CSV strings are never passed to `innerHTML`.
2. **Web Worker Isolation, Direct `File` Transfer & Crash Recovery**:
   - Uploaded `File` handles transfer directly into `evaluationWorker.js` (`await file.text()`), avoiding large UTF-16 string duplication on the UI thread.
   - `useEvaluationStudio.js` attaches `worker.onerror` and `worker.onmessageerror` listeners that clear loading indicators, display a recoverable error alert, terminate faulted workers, and respawn a clean worker automatically.
3. **Outlier-Safe Confidence Validation**:
   - `analyzeConfidence` rejects `< 0` and `> 100` values upfront and detects mixed `(0, 1)` + `(1, 100]` distributions or `0 / 1`-only boundary columns, refusing to silently rescale ambiguous data until the user selects `0–1` or `0–100%` explicitly.
4. **Conservative CSV Formula-Injection Hardening & Privacy-by-Default Exports**:
   - `generateJsonReport` and `generateCsvMetricsReport` omit raw sample-level rows by default; misclassified sample export requires explicit user opt-in.
   - `sanitizeCsvCell` neutralizes leading `=`, `+`, `-`, `@`, `|`, C0/C1 controls, Unicode `Cf` formatting prefixes, and formula-prefixed interior lines in multiline strings with `'`, while preserving signed numeric floats and benign text.
5. **Restrictive Production CSP (`vercel.json`)**:
   - Enforces `connect-src 'none'`, `script-src 'self'`, `worker-src 'self'`, `object-src 'none'`, and `frame-ancestors 'none'` alongside `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, and `Permissions-Policy`.
