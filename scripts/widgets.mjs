import {
  escapeXml,
  FONT_STACK,
  formatNum,
  formatPct,
  renderBlockBar,
  renderTuiCard,
  safeColor,
  THEMES,
  truncate,
} from './tui.mjs';

const EMBLEM = [
  '╔═════════╗',
  '║  > _    ║',
  '║  /dev   ║',
  '║  git    ║',
  '║  build  ║',
  '╚═════════╝',
];

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function renderNeofetchSvg(profile, themeName = 'dark') {
  const login = profile?.login || 'user';
  const name = profile?.name?.trim();
  const website = profile?.websiteUrl?.trim()?.replace(/^https?:\/\//i, '').replace(/\/+$/, '');
  const since = profile?.createdAt ? String(profile.createdAt).slice(0, 4) : '';
  const repoCount = profile?.repositories?.totalCount;
  const followers = profile?.followers?.totalCount;

  const candidates = [
    name && name !== login ? ['Name', name] : null,
    profile?.bio ? ['Bio', profile.bio] : null,
    profile?.location ? ['Loc', profile.location] : null,
    profile?.company ? ['Org', profile.company] : null,
    website ? ['Web', website] : null,
    /^\d{4}$/.test(since) ? ['Since', since] : null,
    repoCount != null || followers != null
      ? ['Stats', `${formatNum(repoCount)} repos · ${formatNum(followers)} followers`]
      : null,
  ].filter(Boolean).slice(0, 4);

  const rightRows = [
    (y, theme) => `<text x="152" y="${y}" fill="${theme.accent}" font-weight="600">${escapeXml(truncate(`${login}@github`, 38))}</text>`,
    (y, theme) => `<text x="152" y="${y}" fill="${theme.frame}">${'─'.repeat(Math.min(36, login.length + 7))}</text>`,
    ...candidates.map(([label, value]) => (y, theme) =>
      `<text x="152" y="${y}"><tspan fill="${theme.text}" font-weight="600">${escapeXml(label)}</tspan><tspan fill="${theme.muted}">: ${escapeXml(truncate(value, 28))}</tspan></text>`,
    ),
  ];

  const rows = [];
  for (let i = 0; i < 6; i++) {
    rows.push((y, theme) =>
      `<text x="34" y="${y}" fill="${theme.accent}" font-weight="600">${EMBLEM[i]}</text>` +
      (rightRows[i] ? rightRows[i](y, theme) : ''),
    );
  }
  rows.push((y, theme) => {
    const blocks = theme.palette.map((c) => `<tspan fill="${c}">███</tspan>`).join(' ');
    return `<text x="152" y="${y}">${blocks}</text>`;
  });

  return renderTuiCard({
    width: 520,
    title: 'Neofetch',
    desc: `${login}@github profile summary`,
    themeName,
    rows,
    minRows: 7,
  });
}

export function computeStats(profile, repos) {
  const cc = profile?.contributionsCollection;
  const stars = (repos ?? []).reduce((sum, r) => sum + (Number(r?.stargazerCount) || 0), 0);
  return {
    totalContributions: cc?.contributionCalendar?.totalContributions ?? 0,
    commits: cc?.totalCommitContributions ?? 0,
    prs: cc?.totalPullRequestContributions ?? 0,
    issues: cc?.totalIssueContributions ?? 0,
    stars,
    repos: profile?.repositories?.totalCount ?? (repos?.length ?? 0),
    followers: profile?.followers?.totalCount ?? 0,
  };
}

export function renderStatsSvg(stats, themeName = 'dark') {
  const entries = [
    ['◆', 'Contributions (1y)', stats.totalContributions],
    ['●', 'Commits (1y)', stats.commits],
    ['⎇', 'Pull Requests (1y)', stats.prs],
    ['◎', 'Issues (1y)', stats.issues],
    ['★', 'Stars Earned', stats.stars],
    ['▤', 'Repositories', stats.repos],
    ['◈', 'Followers', stats.followers],
  ];

  const desc = entries.map(([, label, val]) => `${label}: ${formatNum(val)}`).join(', ');
  const rows = entries.map(([glyph, label, val]) => (y, theme) =>
    `<text x="34" y="${y}"><tspan fill="${theme.accent}">${glyph}</tspan><tspan fill="${theme.text}">  ${escapeXml(label)}</tspan></text>` +
    `<text x="482" y="${y}" text-anchor="end" fill="${theme.text}" font-weight="600">${escapeXml(formatNum(val))}</text>`,
  );

  return renderTuiCard({
    width: 520,
    title: 'GitHub Stats',
    desc,
    themeName,
    rows,
    minRows: 7,
  });
}

export function computeCodingSchedule(commitDates, calendar = null, utcOffsetHours = 8) {
  const windows = [
    { key: 'morning', label: 'Morning 06-12', count: 0, color: '#d29922' },
    { key: 'afternoon', label: 'Afternoon 12-18', count: 0, color: '#3fb950' },
    { key: 'evening', label: 'Evening 18-24', count: 0, color: '#58a6ff' },
    { key: 'night', label: 'Night 00-06', count: 0, color: '#bc8cff' },
  ];
  const commitDays = new Array(7).fill(0);
  const offsetMs = utcOffsetHours * 3_600_000;

  let totalCommits = 0;
  for (const raw of commitDates ?? []) {
    const ms = Date.parse(raw);
    if (Number.isNaN(ms)) continue;
    const shifted = new Date(ms + offsetMs);
    const hour = shifted.getUTCHours();
    commitDays[shifted.getUTCDay()] += 1;
    totalCommits += 1;

    if (hour >= 6 && hour < 12) windows[0].count += 1;
    else if (hour >= 12 && hour < 18) windows[1].count += 1;
    else if (hour >= 18) windows[2].count += 1;
    else windows[3].count += 1;
  }

  const buckets = windows.map((w) => ({
    ...w,
    pct: totalCommits > 0 ? (w.count / totalCommits) * 100 : 0,
  }));

  const peakWindow = totalCommits > 0
    ? buckets.reduce((best, cur) => (cur.count > best.count ? cur : best), buckets[0])
    : null;

  const calDays = new Array(7).fill(0);
  let hasCal = false;
  for (const week of calendar?.weeks ?? []) {
    for (const day of week?.contributionDays ?? []) {
      const wd = day?.weekday;
      const cnt = Number(day?.contributionCount) || 0;
      if (wd >= 0 && wd <= 6 && cnt > 0) {
        calDays[wd] += cnt;
        hasCal = true;
      }
    }
  }

  const dayTotals = hasCal ? calDays : commitDays;
  const maxDayCount = Math.max(...dayTotals);
  const busiestDay = maxDayCount > 0 ? WEEKDAYS[dayTotals.indexOf(maxDayCount)] : null;

  return { buckets, totalCommits, peakWindow, busiestDay, utcOffsetHours };
}

export function renderScheduleSvg(schedule, themeName = 'dark') {
  const offset = schedule?.utcOffsetHours ?? 8;
  const tz = `UTC${offset >= 0 ? `+${offset}` : offset}`;

  if (!schedule || schedule.totalCommits === 0) {
    return renderTuiCard({
      width: 520,
      title: 'Coding Schedule',
      desc: 'No recent commits yet',
      themeName,
      rows: [(y, theme) => `<text x="34" y="${y}" fill="${theme.muted}">No recent commits yet</text>`],
      minRows: 7,
    });
  }

  const peakLabel = schedule.peakWindow ? `${schedule.peakWindow.label} (${tz})` : '—';
  const busiest = schedule.busiestDay ?? '—';
  const desc = `Peak coding window: ${peakLabel}. Busiest day: ${busiest}.`;

  const rows = [
    ...schedule.buckets.map((b) => (y, theme) =>
      `<text x="34" y="${y}" fill="${theme.text}" font-weight="600">${escapeXml(b.label)}</text>` +
      renderBlockBar(b.pct, 22, b.color, theme.track, 172, y) +
      `<text x="482" y="${y}" text-anchor="end" fill="${theme.muted}">${escapeXml(formatPct(b.pct))}</text>`,
    ),
    (y, theme) => `<text x="34" y="${y}" fill="${theme.frame}" textLength="448" lengthAdjust="spacingAndGlyphs">${'─'.repeat(53)}</text>`,
    (y, theme) =>
      `<text x="34" y="${y}" fill="${theme.muted}">Peak window</text>` +
      `<text x="482" y="${y}" text-anchor="end" fill="${theme.text}" font-weight="600">${escapeXml(peakLabel)}</text>`,
    (y, theme) =>
      `<text x="34" y="${y}" fill="${theme.muted}">Busiest day</text>` +
      `<text x="482" y="${y}" text-anchor="end" fill="${theme.text}" font-weight="600">${escapeXml(busiest)}</text>`,
  ];

  return renderTuiCard({
    width: 520,
    title: 'Coding Schedule',
    desc,
    themeName,
    rows,
    minRows: 7,
  });
}

export function selectPublicRepos(profile, limit = 4) {
  const isPublic = (r) => Boolean(r && r.name && r.isPrivate === false);
  const pinned = (profile?.pinnedItems?.nodes ?? []).filter(isPublic);
  if (pinned.length > 0) {
    return { mode: 'pinned', repos: pinned.slice(0, limit) };
  }
  const recent = (profile?.recentPublicRepos?.nodes ?? []).filter(isPublic);
  return { mode: 'recent', repos: recent.slice(0, limit) };
}

export function renderReposSvg(selection, themeName = 'dark') {
  const mode = selection?.mode === 'pinned' ? 'pinned' : 'recent';
  const repos = selection?.repos ?? [];
  const title = mode === 'pinned' ? 'Pinned Repositories' : 'Recent Public Repositories';

  const rows = [
    (y, theme) =>
      `<text x="34" y="${y}" fill="${theme.muted}">Repository</text>` +
      `<text x="260" y="${y}" fill="${theme.muted}">Description</text>` +
      `<text x="770" y="${y}" fill="${theme.muted}">Language</text>` +
      `<text x="1014" y="${y}" text-anchor="end" fill="${theme.muted}">Stars</text>`,
    (y, theme) => `<text x="34" y="${y}" fill="${theme.frame}" textLength="980" lengthAdjust="spacingAndGlyphs">${'─'.repeat(116)}</text>`,
  ];

  if (repos.length === 0) {
    rows.push((y, theme) => `<text x="34" y="${y}" fill="${theme.muted}">No public repositories yet</text>`);
  } else {
    for (const repo of repos) {
      rows.push((y, theme) => {
        const descText = repo.description ? truncate(repo.description, 54) : '—';
        const langMarkup = repo.primaryLanguage?.name
          ? `<text x="770" y="${y}"><tspan fill="${safeColor(repo.primaryLanguage.color)}">● </tspan><tspan fill="${theme.text}">${escapeXml(truncate(repo.primaryLanguage.name, 16))}</tspan></text>`
          : `<text x="770" y="${y}" fill="${theme.muted}">—</text>`;
        return (
          `<text x="34" y="${y}" fill="${theme.accent}" font-weight="600">${escapeXml(truncate(repo.name, 24))}</text>` +
          `<text x="260" y="${y}" fill="${theme.muted}">${escapeXml(descText)}</text>` +
          langMarkup +
          `<text x="1014" y="${y}" text-anchor="end" fill="${theme.muted}">★ ${escapeXml(formatNum(repo.stargazerCount))}</text>`
        );
      });
    }
  }

  const desc = repos.length === 0
    ? 'No public repositories yet'
    : repos.map((r) => `${r.name} (${formatNum(r.stargazerCount)} stars)`).join(', ');

  return renderTuiCard({
    width: 1056,
    title,
    desc,
    themeName,
    rows,
    minRows: 6,
  });
}

const HEADER_WORDMARK = [
  " _ __ ___    (_)  __ _ (_) _ __ (_)  ___ | || |  ___ ",
  "| '_ ` _ \\   | | / _` || || '__|| | / _ \\| || | / _ \\",
  "| | | | | |  | || (_| || || |   | ||  __/| || ||  __/",
  "|_| |_| |_| _/ | \\__,_||_||_|   |_| \\___||_||_| \\___|",
  "           |__/                                      ",
];

export function renderHeaderSvg(themeName = 'dark') {
  const theme = THEMES[themeName];
  if (!theme) {
    throw new Error(`Unknown theme: ${themeName}`);
  }

  const width = 1056;
  const height = 246;
  const okGreen = themeName === 'light' ? '#1a7f37' : '#3fb950';
  const coffeeAmber = themeName === 'light' ? '#9a6700' : '#d29922';
  const sideYs = [50, 72, 94, 116, 138, 160, 182, 204];

  const wordmarkLines = HEADER_WORDMARK.map(
    (line, idx) => `<text x="472" y="${72 + idx * 22}" fill="${theme.accent}" font-weight="600">${escapeXml(line)}</text>`,
  );

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="title desc">`,
    `  <title id="title">mjairielle terminal header</title>`,
    `  <desc id="desc">Animated ASCII coding terminal and steaming coffee mug beside the mjairielle nameplate</desc>`,
    `  <style>`,
    `    .steam { animation: steam-rise 2.8s cubic-bezier(0.77, 0, 0.175, 1) infinite; }`,
    `    .s1 { animation-delay: 0s; }`,
    `    .s2 { animation-delay: -0.95s; }`,
    `    .s3 { animation-delay: -1.9s; }`,
    `    .cursor { animation: cursor-blink 1.1s steps(1, end) infinite; }`,
    `    .ok-dot { animation: ok-pulse 2.4s cubic-bezier(0.77, 0, 0.175, 1) infinite; }`,
    `    @keyframes steam-rise {`,
    `      0% { opacity: 0; transform: translateY(6px); }`,
    `      35% { opacity: 0.85; }`,
    `      100% { opacity: 0; transform: translateY(-18px); }`,
    `    }`,
    `    @keyframes cursor-blink {`,
    `      0%, 49% { opacity: 1; }`,
    `      50%, 100% { opacity: 0; }`,
    `    }`,
    `    @keyframes ok-pulse {`,
    `      0%, 100% { opacity: 1; }`,
    `      50% { opacity: 0.45; }`,
    `    }`,
    `    @media (prefers-reduced-motion: reduce) {`,
    `      .steam { animation: none; opacity: 0.5; transform: none; }`,
    `      .cursor { animation: none; opacity: 0.9; }`,
    `      .ok-dot { animation: none; opacity: 1; }`,
    `    }`,
    `  </style>`,
    `  <rect width="${width}" height="${height}" rx="6" fill="${theme.bg}"/>`,
    `  <g font-family="${FONT_STACK}" font-size="14" xml:space="preserve">`,
    `    <text x="16" y="28" fill="${theme.frame}">┌─</text><text x="42" y="28" fill="${theme.title}" font-weight="600">mjairielle@github:~</text><text x="212" y="28" fill="${theme.frame}" textLength="816" lengthAdjust="spacingAndGlyphs">${'─'.repeat(94)}</text><text x="1030" y="28" fill="${theme.frame}">┐</text>`,
    ...sideYs.map((y) => `    <text x="16" y="${y}" fill="${theme.frame}">│</text><text x="1030" y="${y}" fill="${theme.frame}">│</text>`),
    `    <text x="46" y="72" fill="${theme.frame}">┌──────────────────────────┐</text>`,
    `    <text x="46" y="94" fill="${theme.frame}">│</text><text x="64" y="94" fill="${theme.accent}">$ whoami</text><text x="272.8" y="94" fill="${theme.frame}">│</text>`,
    `    <text x="46" y="116" fill="${theme.frame}">│</text><text x="64" y="116" fill="${theme.text}" font-weight="600">mjairielle</text><text x="272.8" y="116" fill="${theme.frame}">│</text>`,
    `    <text x="46" y="138" fill="${theme.frame}">│</text><text x="64" y="138"><tspan class="ok-dot" fill="${okGreen}">●</tspan> <tspan fill="${theme.muted}">ready to build</tspan></text><text x="272.8" y="138" fill="${theme.frame}">│</text>`,
    `    <text x="46" y="160" fill="${theme.frame}">│</text><text x="64" y="160" fill="${theme.accent}">&gt;</text><text class="cursor" x="80" y="160" fill="${theme.accent}">█</text><text x="272.8" y="160" fill="${theme.frame}">│</text>`,
    `    <text x="46" y="182" fill="${theme.frame}">└───────────┬──┬───────────┘</text>`,
    `    <text x="46" y="204" fill="${theme.frame}">        ════╧══╧════</text>`,
    `    <text class="steam s1" x="326" y="102" fill="${theme.muted}">(</text>`,
    `    <text class="steam s2" x="344" y="100" fill="${theme.muted}">)</text>`,
    `    <text class="steam s3" x="362" y="103" fill="${theme.muted}">(</text>`,
    `    <text x="308" y="116" fill="${theme.frame}">╭─────────╮</text>`,
    `    <text x="308" y="138"><tspan fill="${theme.frame}">│</tspan><tspan fill="${coffeeAmber}"> ▓▓▓▓▓▓▓ </tspan><tspan fill="${theme.frame}">├╮</tspan></text>`,
    `    <text x="308" y="160"><tspan fill="${theme.frame}">│</tspan><tspan fill="${theme.muted}">  coffee </tspan><tspan fill="${theme.frame}">├╯</tspan></text>`,
    `    <text x="308" y="182" fill="${theme.frame}">╰─────────╯</text>`,
    `    <text x="308" y="204" fill="${theme.frame}">═══════════</text>`,
    ...wordmarkLines.map((line) => `    ${line}`),
    `    <text x="472" y="198" fill="${theme.muted}">&gt; building software, tinkering in the terminal</text>`,
    `    <text x="16" y="226" fill="${theme.frame}">└</text><text x="24.4" y="226" fill="${theme.frame}" textLength="1005.6" lengthAdjust="spacingAndGlyphs">${'─'.repeat(119)}</text><text x="1030" y="226" fill="${theme.frame}">┘</text>`,
    `  </g>`,
    `</svg>`,
    '',
  ].join('\n');
}
