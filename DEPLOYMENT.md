# ModelScope — GitHub Publication & Vercel Deployment Guide

ModelScope is a 100% static client-side Single-Page Application (SPA) with bundled ES Web Workers. It requires **no backend server, no database, and no environment variables or API keys**.

> **Note**: Git has intentionally not been initialized and no commits or deployments have been executed automatically, allowing you to review and publish manually.

---

## 1. Pre-Publication Verification Checklist

Before initializing Git, verify the local unit tests, production build, and Playwright E2E suite:

```bash
cd modelscope-ml-evaluation-studio
npm run test
npm run build
npm run test:e2e
```

Confirm `.gitignore` excludes `node_modules/`, `dist/`, `.env*`, `test-results/`, `playwright-report/`, logs, and local user datasets (`*.local.csv`, `user-datasets/`, `exports/`).

---

## 2. Manual GitHub Publication

When ready to publish to your GitHub repository:

```bash
git init
git branch -M main
git add .
git status
git commit -m "feat: release ModelScope ML Evaluation & Comparison Studio v1.0"
git remote add origin https://github.com/<your-username>/<your-repo-name>.git
git push -u origin main
```

---

## 3. Deploying to Vercel

### Option A — Vercel Dashboard (Recommended)

1. Sign in to [Vercel](https://vercel.com) and click **Add New… → Project**.
2. Import your published GitHub repository.
3. Verify the auto-detected Vite build settings:
   - **Framework Preset**: `Vite`
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
   - **Install Command**: `npm install`
   - **Environment Variables**: *None required*
4. Click **Deploy**.

### Option B — Vercel CLI

```bash
npx vercel --prod
```

---

## 4. Production Security Headers (`vercel.json`)

The included `vercel.json` configures static response headers across `/(.*)`:

- **`Content-Security-Policy`**:
  `default-src 'self'; script-src 'self'; worker-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'self'; form-action 'none'; frame-ancestors 'none'`
  - `connect-src 'none'` enforces at the browser level that no `fetch`, `XMLHttpRequest`, `WebSocket`, or beacon request can transmit uploaded CSV contents off-device.
  - `style-src 'self' 'unsafe-inline'` is retained for React and ECharts dynamic inline style attributes.
- **`X-Content-Type-Options`**: `nosniff`
- **`X-Frame-Options`**: `DENY` (paired with CSP `frame-ancestors 'none'`)
- **`Referrer-Policy`**: `no-referrer`
- **`Permissions-Policy`**: `camera=(), microphone=(), geolocation=(), payment=(), usb=(), bluetooth=()`
- **`Cross-Origin-Opener-Policy`**: `same-origin`
- **`Cross-Origin-Resource-Policy`**: `same-origin`

> **Post-Deployment Verification Note**: These headers are automatically enforced locally by `vite preview` during `npm run test:e2e`, but live Vercel edge header delivery has not yet been tested against a deployed URL — inspect the HTTP response headers in DevTools (`Network` tab) once deployed to confirm live delivery.

---

## 5. Known Remaining Risks & Dependency Notes

- **Runtime Dependency Advisory (`echarts@5.6.0`, Moderate `GHSA-fgmj-fm8m-jvvx`)**: Upstream ECharts `< 6.1.0` carries an HTML-tooltip XSS advisory requiring a SemVer-major upgrade (`echarts@6.1.0`). ModelScope mitigates this in-app by disabling HTML string tooltip markup across charts (`renderMode: 'richText'` SVG text and `textContent` DOM nodes) and enforcing `script-src 'self'; connect-src 'none'`. Evaluate upgrading to `echarts@^6.1.0` in a dedicated visual regression cycle.
- **Dev-Only Dependency Advisories (`vitest@3.2.7` / `tinypool` / `@vitest/mocker`)**: Flagged by `npm audit` in local development/test tooling only (not bundled into `dist/` or deployed to Vercel); remediable via a future approved SemVer-major upgrade to `vitest@^5.1.2`.
- **Dark Mode**: Not yet implemented; the header **Glass Clarity** toggle adjusts card opacity for contrast and will be complemented by a dedicated dark theme in future maintenance.
