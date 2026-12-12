export const DEFAULT_COLOR = '#8b949e';
export const HEX_COLOR_RE = /^#[0-9a-fA-F]{3,8}$/;
export const FONT_STACK = "ui-monospace, SFMono-Regular, 'SF Mono', Menlo, Consolas, 'Liberation Mono', monospace";

export const THEMES = {
  light: {
    bg: '#ffffff',
    frame: '#8c959f',
    title: '#1f2328',
    text: '#1f2328',
    muted: '#59636e',
    track: '#d0d7de',
    accent: '#0969da',
    palette: ['#cf222e', '#9a6700', '#1a7f37', '#0969da', '#8250df', '#bf3989', '#1b7c83', '#59636e'],
    heat: ['#d0d7de', '#9be9a8', '#40c463', '#30a14e', '#216e39'],
  },
  dark: {
    bg: '#0d1117',
    frame: '#484f58',
    title: '#e6edf3',
    text: '#e6edf3',
    muted: '#8b949e',
    track: '#30363d',
    accent: '#58a6ff',
    palette: ['#f85149', '#d29922', '#3fb950', '#58a6ff', '#bc8cff', '#f778ba', '#39c5cf', '#8b949e'],
    heat: ['#30363d', '#0e4429', '#006d32', '#26a641', '#39d353'],
  },
};

export function escapeXml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

export function safeColor(color) {
  return typeof color === 'string' && HEX_COLOR_RE.test(color) ? color : DEFAULT_COLOR;
}

export function truncate(value, maxLen) {
  const clean = String(value).replace(/\s+/g, ' ').trim();
  return clean.length > maxLen ? `${clean.slice(0, maxLen - 1)}…` : clean;
}

export function formatPct(pct) {
  return pct > 0 && pct < 0.05 ? '<0.1%' : `${pct.toFixed(1)}%`;
}

export function formatNum(n) {
  return Math.round(Number(n) || 0).toLocaleString('en-US');
}

export function renderBlockBar(pct, cells, color, trackColor, x, y) {
  const raw = Math.round((pct / 100) * cells);
  const safe = safeColor(color);
  const filled =
    raw === 0 && pct > 0
      ? '▒'
      : '█'.repeat(Math.min(cells, Math.max(0, raw)));
  const empty = '░'.repeat(cells - filled.length);
  return `<text x="${x}" y="${y}"><tspan fill="${safe}">${filled}</tspan><tspan fill="${trackColor}">${empty}</tspan></text>`;
}

export function renderTuiCard({ width = 520, title, desc, themeName = 'dark', rows, minRows = 1 }) {
  const theme = THEMES[themeName];
  if (!theme) {
    throw new Error(`Unknown theme: ${themeName}`);
  }

  const leftX = 16;
  const rightX = width - 26;
  const lineH = 22;
  const rowCount = Math.max(minRows, rows.length);
  const height = 114 + rowCount * lineH;

  const titleText = String(title);
  const titleEndX = 42 + Math.ceil(titleText.length * 8.4) + 8;
  const topRuleLen = Math.max(12, rightX - titleEndX - 2);
  const topRuleChars = '─'.repeat(Math.max(2, Math.round(topRuleLen / 8.4)));
  const bottomRuleLen = rightX - 24.4;
  const bottomRuleChars = '─'.repeat(Math.max(2, Math.round(bottomRuleLen / 8.4)));

  const renderedRows = [
    `<text x="${leftX}" y="50" fill="${theme.frame}">│</text><text x="${rightX}" y="50" fill="${theme.frame}">│</text>`,
  ];

  for (let i = 0; i < rowCount; i++) {
    const y = 72 + i * lineH;
    const entry = i < rows.length ? rows[i] : '';
    const inner = typeof entry === 'function' ? entry(y, theme) : entry;
    renderedRows.push(
      `<text x="${leftX}" y="${y}" fill="${theme.frame}">│</text>` +
      (inner || '') +
      `<text x="${rightX}" y="${y}" fill="${theme.frame}">│</text>`,
    );
  }

  const bottomPadY = 72 + rowCount * lineH;
  const bottomBorderY = 94 + rowCount * lineH;

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="title desc">`,
    `  <title id="title">${escapeXml(titleText)}</title>`,
    `  <desc id="desc">${escapeXml(desc)}</desc>`,
    `  <rect width="${width}" height="${height}" rx="6" fill="${theme.bg}"/>`,
    `  <g font-family="${FONT_STACK}" font-size="14" xml:space="preserve">`,
    `    <text x="${leftX}" y="28" fill="${theme.frame}">┌─</text><text x="42" y="28" fill="${theme.title}" font-weight="600">${escapeXml(titleText)}</text><text x="${titleEndX}" y="28" fill="${theme.frame}" textLength="${topRuleLen}" lengthAdjust="spacingAndGlyphs">${topRuleChars}</text><text x="${rightX}" y="28" fill="${theme.frame}">┐</text>`,
    ...renderedRows.map((line) => `    ${line}`),
    `    <text x="${leftX}" y="${bottomPadY}" fill="${theme.frame}">│</text><text x="${rightX}" y="${bottomPadY}" fill="${theme.frame}">│</text>`,
    `    <text x="${leftX}" y="${bottomBorderY}" fill="${theme.frame}">└</text><text x="24.4" y="${bottomBorderY}" fill="${theme.frame}" textLength="${bottomRuleLen}" lengthAdjust="spacingAndGlyphs">${bottomRuleChars}</text><text x="${rightX}" y="${bottomBorderY}" fill="${theme.frame}">┘</text>`,
    `  </g>`,
    `</svg>`,
    '',
  ].join('\n');
}
