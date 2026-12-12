import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { renderSvg as renderTopLanguagesSvg } from './top-languages.mjs';
import {
  computeCodingSchedule,
  computeStats,
  renderHeaderSvg,
  renderNeofetchSvg,
  renderReposSvg,
  renderScheduleSvg,
  renderStatsSvg,
  selectPublicRepos,
} from './widgets.mjs';

const getHeight = (svg) => {
  const match = svg.match(/height="(\d+)"/);
  return match ? Number(match[1]) : null;
};

describe('renderNeofetchSvg', () => {
  it('renders light/dark cards, omits blank fields, strips protocol, and escapes XML', () => {
    const profile = {
      login: 'mjairielle',
      name: 'MJ & <Dev>',
      bio: '',
      location: 'Manila',
      company: null,
      websiteUrl: 'https://mjairielle.dev/',
      createdAt: '2021-03-15T00:00:00Z',
      followers: { totalCount: 42 },
      repositories: { totalCount: 15 },
    };

    for (const [theme, bg] of [['light', '#ffffff'], ['dark', '#0d1117']]) {
      const svg = renderNeofetchSvg(profile, theme);
      assert.ok(svg.includes(`fill="${bg}"`));
      assert.ok(svg.includes('mjairielle@github'));
      assert.ok(svg.includes('MJ &amp; &lt;Dev&gt;'));
      assert.ok(svg.includes('Manila'));
      assert.ok(svg.includes('mjairielle.dev'));
      assert.equal(svg.includes('https://'), false);
      assert.equal(svg.includes('Bio'), false);
      assert.equal(svg.includes('Org'), false);
      assert.equal(getHeight(svg), 268);
      assert.equal(svg.includes('NaN'), false);
      assert.equal(svg.includes('undefined'), false);
    }
  });
});

describe('computeStats & renderStatsSvg', () => {
  it('sums repo stars, formats numbers with commas, and matches paired height', () => {
    const profile = {
      followers: { totalCount: 1200 },
      repositories: { totalCount: 24 },
      contributionsCollection: {
        totalCommitContributions: 1500,
        totalPullRequestContributions: 35,
        totalIssueContributions: 12,
        contributionCalendar: { totalContributions: 2048 },
      },
    };
    const repos = [{ stargazerCount: 50 }, { stargazerCount: 1050 }];

    const stats = computeStats(profile, repos);
    assert.deepEqual(stats, {
      totalContributions: 2048,
      commits: 1500,
      prs: 35,
      issues: 12,
      stars: 1100,
      repos: 24,
      followers: 1200,
    });

    const svg = renderStatsSvg(stats, 'dark');
    assert.ok(svg.includes('2,048'));
    assert.ok(svg.includes('1,500'));
    assert.ok(svg.includes('1,100'));
    assert.ok(svg.includes('1,200'));
    assert.equal(getHeight(svg), 268);
  });
});

describe('computeCodingSchedule & renderScheduleSvg', () => {
  it('applies UTC+8 rollover across midnight and identifies peak window and busiest day', () => {
    // 2026-01-01T16:30:00Z -> 2026-01-02T00:30:00+08:00 (Night, Friday)
    // 2026-01-01T00:30:00Z -> 2026-01-01T08:30:00+08:00 (Morning, Thursday)
    // 2026-01-01T01:30:00Z -> 2026-01-01T09:30:00+08:00 (Morning, Thursday)
    const dates = [
      '2026-01-01T16:30:00Z',
      '2026-01-01T00:30:00Z',
      '2026-01-01T01:30:00Z',
    ];
    const schedule = computeCodingSchedule(dates, null, 8);
    assert.equal(schedule.totalCommits, 3);
    assert.equal(schedule.peakWindow.key, 'morning');
    assert.equal(schedule.buckets.find((b) => b.key === 'night').count, 1);
    assert.equal(schedule.busiestDay, 'Thursday');

    const svg = renderScheduleSvg(schedule, 'dark');
    assert.ok(svg.includes('Morning 06-12 (UTC+8)'));
    assert.ok(svg.includes('Thursday'));
    assert.equal(getHeight(svg), 268);

    const emptySvg = renderScheduleSvg(computeCodingSchedule([], null, 8), 'light');
    assert.ok(emptySvg.includes('No recent commits yet'));
    assert.equal(getHeight(emptySvg), 268);
  });
});

describe('selectPublicRepos & renderReposSvg', () => {
  it('excludes private pinned repos, falls back to public repos, and escapes XML', () => {
    const profileAllPrivatePinned = {
      pinnedItems: {
        nodes: [
          { name: 'secret-repo', description: 'Top secret', stargazerCount: 99, isPrivate: true, primaryLanguage: null },
        ],
      },
      recentPublicRepos: {
        nodes: [
          { name: 'leaked-if-bug', description: 'Private', stargazerCount: 5, isPrivate: true, primaryLanguage: null },
          {
            name: 'open-tool',
            description: 'CLI <fast> & clean',
            stargazerCount: 12,
            isPrivate: false,
            primaryLanguage: { name: 'TypeScript', color: 'bad"color' },
          },
        ],
      },
    };

    const selection = selectPublicRepos(profileAllPrivatePinned);
    assert.equal(selection.mode, 'recent');
    assert.equal(selection.repos.length, 1);
    assert.equal(selection.repos[0].name, 'open-tool');

    const svg = renderReposSvg(selection, 'dark');
    assert.equal(svg.includes('secret-repo'), false);
    assert.equal(svg.includes('Top secret'), false);
    assert.equal(svg.includes('leaked-if-bug'), false);
    assert.ok(svg.includes('open-tool'));
    assert.ok(svg.includes('CLI &lt;fast&gt; &amp; clean'));
    assert.ok(svg.includes('fill="#8b949e"'));
    assert.ok(svg.includes('width="1056"'));

    const emptySvg = renderReposSvg({ mode: 'recent', repos: [] }, 'light');
    assert.ok(emptySvg.includes('No public repositories yet'));
  });
});

describe('paired card height parity', () => {
  it('matches Neofetch + Stats and Top Languages + Coding Schedule heights', () => {
    const neoH = getHeight(renderNeofetchSvg({ login: 'mjairielle' }, 'dark'));
    const statsH = getHeight(renderStatsSvg(computeStats({}, []), 'dark'));
    const langH = getHeight(renderTopLanguagesSvg([{ name: 'JS', bytes: 10, color: '#f1e05a', pct: 100 }], 'dark'));
    const schedH = getHeight(renderScheduleSvg(computeCodingSchedule(['2026-01-01T00:00:00Z']), 'dark'));

    assert.equal(neoH, 268);
    assert.equal(statsH, 268);
    assert.equal(langH, 268);
    assert.equal(schedH, 268);
  });
});

describe('renderHeaderSvg', () => {
  it('renders light/dark compositor-only animated header SVGs matching assets/header-*.svg', () => {
    for (const theme of ['light', 'dark']) {
      const svg = renderHeaderSvg(theme);
      assert.ok(svg.startsWith('<svg '));
      assert.ok(svg.trimEnd().endsWith('</svg>'));
      assert.ok(svg.includes('width="1056"'));
      assert.ok(svg.includes('beside the JAI nameplate'));
      assert.ok(svg.includes('@media (prefers-reduced-motion: reduce)'));
      assert.ok(svg.includes('steam-rise'));
      assert.ok(svg.includes('cursor-blink'));
      assert.equal(svg.includes('NaN'), false);
      assert.equal(svg.includes('undefined'), false);

      const keyframesSection = svg.slice(svg.indexOf('@keyframes'), svg.indexOf('@media'));
      for (const forbidden of ['width:', 'height:', 'top:', 'left:']) {
        assert.equal(keyframesSection.includes(forbidden), false);
      }

      const asset = readFileSync(`assets/header-${theme}.svg`, 'utf8');
      assert.equal(svg, asset);
    }
  });
});
