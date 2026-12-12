import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { fetchOwnedReposData } from './github.mjs';
import {
  DEFAULT_COLOR,
  escapeXml,
  formatPct,
  renderBlockBar,
  renderTuiCard,
  safeColor,
  truncate,
} from './tui.mjs';

export { escapeXml };

export function fetchOwnedReposLanguages(token) {
  return fetchOwnedReposData(token);
}

export function aggregateLanguages(repos, topN = 6) {
  const byName = new Map();

  for (const repo of repos ?? []) {
    for (const edge of repo?.languages?.edges ?? []) {
      const name = edge?.node?.name;
      const size = edge?.size;
      if (!name || !(size > 0)) continue;

      const existing = byName.get(name);
      if (existing) {
        existing.bytes += size;
      } else {
        byName.set(name, { name, bytes: size, color: safeColor(edge.node.color) });
      }
    }
  }

  const sorted = [...byName.values()].sort(
    (a, b) => b.bytes - a.bytes || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0),
  );
  const totalBytes = sorted.reduce((sum, item) => sum + item.bytes, 0);
  if (totalBytes === 0) return [];

  const top = sorted.slice(0, topN);
  if (sorted.length > topN) {
    const otherBytes = sorted.slice(topN).reduce((sum, item) => sum + item.bytes, 0);
    top.push({ name: 'Other', bytes: otherBytes, color: DEFAULT_COLOR });
  }

  return top.map((item) => ({ ...item, pct: (item.bytes / totalBytes) * 100 }));
}

export function renderSvg(items, themeName = 'dark') {
  const desc = items.length === 0
    ? 'No language data yet'
    : items.map((item) => `${item.name} ${formatPct(item.pct)}`).join(', ');

  const rows = items.length === 0
    ? [(y, theme) => `<text x="34" y="${y}" fill="${theme.muted}">No language data yet</text>`]
    : items.map((item) => (y, theme) =>
        `<text x="34" y="${y}" fill="${theme.text}" font-weight="600">${escapeXml(truncate(item.name, 14))}</text>` +
        renderBlockBar(item.pct, 25, item.color, theme.track, 168, y) +
        `<text x="482" y="${y}" text-anchor="end" fill="${theme.muted}">${escapeXml(formatPct(item.pct))}</text>`,
      );

  return renderTuiCard({
    width: 520,
    title: 'Top Languages',
    desc,
    themeName,
    rows,
    minRows: 7,
  });
}

async function main() {
  const token = process.env.PROFILE_TOKEN?.trim();
  if (!token) {
    process.stderr.write('Error: PROFILE_TOKEN environment variable is required.\n');
    process.exitCode = 1;
    return;
  }

  const repos = await fetchOwnedReposLanguages(token);
  const items = aggregateLanguages(repos);

  mkdirSync('assets', { recursive: true });
  writeFileSync('assets/top-languages-light.svg', renderSvg(items, 'light'), 'utf8');
  writeFileSync('assets/top-languages-dark.svg', renderSvg(items, 'dark'), 'utf8');
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await main();
}
