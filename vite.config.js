import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function loadProductionPreviewHeaders() {
  try {
    const vercelConfigPath = path.join(__dirname, 'vercel.json');
    const raw = JSON.parse(fs.readFileSync(vercelConfigPath, 'utf-8'));
    const headerList = raw?.headers?.[0]?.headers || [];
    return Object.fromEntries(headerList.map(({ key, value }) => [key, value]));
  } catch {
    return {};
  }
}

export default defineConfig({
  plugins: [react()],
  worker: {
    format: 'es',
  },
  preview: {
    headers: loadProductionPreviewHeaders(),
  },
  build: {
    target: 'es2022',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/echarts') || id.includes('node_modules/zrender')) {
            return 'echarts';
          }
          if (id.includes('node_modules/react')) {
            return 'react';
          }
          return undefined;
        },
      },
    },
  },
});
