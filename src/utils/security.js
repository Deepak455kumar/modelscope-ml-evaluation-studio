/**
 * Security & Output Encoding Utilities
 * Guarantees untrusted CSV strings are never interpreted as HTML markup.
 */

const HTML_ESCAPE_MAP = Object.freeze({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
  '`': '&#96;',
});

const HTML_ESCAPE_RE = /[&<>"'`]/g;

/**
 * Context-appropriate HTML entity encoder for untrusted text strings.
 * @param {unknown} value
 * @returns {string}
 */
export function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value).replace(HTML_ESCAPE_RE, (ch) => HTML_ESCAPE_MAP[ch]);
}

/**
 * Builds a safe tooltip payload for Apache ECharts without ever passing untrusted
 * CSV strings into innerHTML.
 *
 * - In browser DOM environments, returns an HTMLElement populated strictly via
 *   `textContent` (which ECharts attaches with `appendChild`, bypassing HTML parsing).
 * - In non-DOM test environments (Node/Vitest), returns an HTML-entity-escaped string.
 *
 * @param {string} text Plain-text tooltip message
 * @returns {HTMLElement | string}
 */
export function createSafeTooltipContent(text) {
  const safeText = text === null || text === undefined ? '' : String(text);
  if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    const span = document.createElement('span');
    span.textContent = safeText;
    return span;
  }
  return escapeHtml(safeText);
}
