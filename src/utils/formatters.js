export const CLASS_PALETTE = [
  '#14b8a6', // teal/cyan
  '#f472b6', // pastel pink
  '#8b5cf6', // violet
  '#38bdf8', // sky blue
  '#fb923c', // peach
  '#34d399', // mint
  '#a78bfa', // soft purple
  '#fb7185', // coral
  '#60a5fa', // blue
  '#facc15', // warm amber
];

export function getClassColor(index) {
  return CLASS_PALETTE[index % CLASS_PALETTE.length];
}

export function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatScore(val, digits = 3) {
  if (val === null || val === undefined || !Number.isFinite(val)) return '0.000';
  return val.toFixed(digits);
}

export function formatPct(decimalVal, digits = 1) {
  if (decimalVal === null || decimalVal === undefined || !Number.isFinite(decimalVal)) {
    return '0.0%';
  }
  return `${(decimalVal * 100).toFixed(digits)}%`;
}

export function formatSignedDelta(val, digits = 3, unit = '') {
  if (val === null || val === undefined || !Number.isFinite(val)) return '0.000';
  const eps = Math.pow(10, -(digits + 2));
  if (Math.abs(val) < eps) {
    return `0.${'0'.repeat(digits)}${unit}`;
  }
  const sign = val > 0 ? '+' : '';
  return `${sign}${val.toFixed(digits)}${unit}`;
}

export function triggerFileDownload(content, fileName, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
