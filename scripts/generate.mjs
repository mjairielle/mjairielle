import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { fetchOwnedReposData, fetchProfileData } from './github.mjs';
import { aggregateLanguages, renderSvg as renderTopLanguagesSvg } from './top-languages.mjs';
import {
  computeCodingSchedule,
  computeHeatmapAndStreak,
  computeStats,
  renderHeatmapSvg,
  renderNeofetchSvg,
  renderReposSvg,
  renderScheduleSvg,
  renderStatsSvg,
  selectPublicRepos,
} from './widgets.mjs';

async function main() {
  const token = process.env.PROFILE_TOKEN?.trim();
  if (!token) {
    process.stderr.write('Error: PROFILE_TOKEN environment variable is required.\n');
    process.exitCode = 1;
    return;
  }

  const profile = await fetchProfileData(token);
  const repos = await fetchOwnedReposData(token, profile.id);

  const calendar = profile.contributionsCollection?.contributionCalendar ?? null;
  const commitDates = repos.flatMap(
    (repo) => (repo?.defaultBranchRef?.target?.history?.nodes ?? []).map((n) => n?.committedDate).filter(Boolean),
  );

  const languages = aggregateLanguages(repos);
  const stats = computeStats(profile, repos);
  const schedule = computeCodingSchedule(commitDates, calendar, 8);
  const heatmap = computeHeatmapAndStreak(calendar);
  const publicRepos = selectPublicRepos(profile);

  const outputs = [
    ['neofetch', (t) => renderNeofetchSvg(profile, t)],
    ['stats', (t) => renderStatsSvg(stats, t)],
    ['top-languages', (t) => renderTopLanguagesSvg(languages, t)],
    ['coding-schedule', (t) => renderScheduleSvg(schedule, t)],
    ['heatmap', (t) => renderHeatmapSvg(heatmap, t)],
    ['repos', (t) => renderReposSvg(publicRepos, t)],
  ];

  mkdirSync('assets', { recursive: true });
  for (const [name, render] of outputs) {
    for (const theme of ['light', 'dark']) {
      writeFileSync(`assets/${name}-${theme}.svg`, render(theme), 'utf8');
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await main();
}
