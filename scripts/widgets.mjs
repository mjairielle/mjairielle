import {
  escapeXml,
  formatNum,
  formatPct,
  renderBlockBar,
  renderTuiCard,
  safeColor,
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
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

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

export function computeHeatmapAndStreak(calendar) {
  const allWeeks = calendar?.weeks ?? [];
  const days = [];
  for (const week of allWeeks) {
    for (const day of week?.contributionDays ?? []) {
      days.push({
        date: day?.date ?? '',
        count: Number(day?.contributionCount) || 0,
        weekday: day?.weekday ?? 0,
      });
    }
  }

  const total = calendar?.totalContributions ?? days.reduce((s, d) => s + d.count, 0);

  let longestStreak = 0;
  let run = 0;
  for (const day of days) {
    if (day.count > 0) {
      run += 1;
      if (run > longestStreak) longestStreak = run;
    } else {
      run = 0;
    }
  }

  let currentStreak = 0;
  let idx = days.length - 1;
  if (idx >= 0 && days[idx].count === 0) {
    idx -= 1;
  }
  while (idx >= 0 && days[idx].count > 0) {
    currentStreak += 1;
    idx -= 1;
  }

  const recentWeeks = allWeeks.slice(-26);
  const maxCount = recentWeeks.reduce(
    (max, w) => (w?.contributionDays ?? []).reduce((m, d) => Math.max(m, Number(d?.contributionCount) || 0), max),
    0,
  );

  const weeks = recentWeeks.map((w) =>
    (w?.contributionDays ?? []).map((d) => {
      const count = Number(d?.contributionCount) || 0;
      const level = count === 0 || maxCount === 0 ? 0 : Math.min(4, Math.ceil((count / maxCount) * 4));
      return { date: d?.date ?? '', count, weekday: d?.weekday ?? 0, level };
    }),
  );

  return { total, currentStreak, longestStreak, weeks };
}

export function renderHeatmapSvg(data, themeName = 'dark') {
  const weeks = data?.weeks ?? [];
  if (weeks.length === 0) {
    return renderTuiCard({
      width: 1056,
      title: 'Contribution Activity (26w)',
      desc: 'No contribution data yet',
      themeName,
      rows: [(y, theme) => `<text x="34" y="${y}" fill="${theme.muted}">No contribution data yet</text>`],
      minRows: 10,
    });
  }

  const colStartX = 84;
  const colStep = 35;
  const dayLabels = { 1: 'Mon', 3: 'Wed', 5: 'Fri' };

  const monthRow = (y, theme) => {
    const parts = [];
    let prevMonth = -1;
    let lastLabelCol = -3;
    weeks.forEach((week, w) => {
      const firstDate = week[0]?.date;
      if (!firstDate) return;
      const ms = Date.parse(`${firstDate}T00:00:00Z`);
      if (Number.isNaN(ms)) return;
      const month = new Date(ms).getUTCMonth();
      if ((w === 0 || month !== prevMonth) && w - lastLabelCol >= 2) {
        parts.push(`<text x="${colStartX + w * colStep}" y="${y}" fill="${theme.muted}">${MONTHS[month]}</text>`);
        lastLabelCol = w;
      }
      prevMonth = month;
    });
    return parts.join('');
  };

  const dayRows = [];
  for (let wd = 0; wd < 7; wd++) {
    dayRows.push((y, theme) => {
      const label = dayLabels[wd]
        ? `<text x="34" y="${y}" fill="${theme.muted}">${dayLabels[wd]}</text>`
        : '';
      const cells = weeks.map((week, w) => {
        const day = week.find((d) => d.weekday === wd);
        if (!day) return '';
        const ch = day.level === 0 ? '░░' : '██';
        return `<text x="${colStartX + w * colStep}" y="${y}" fill="${theme.heat[day.level]}">${ch}</text>`;
      }).join('');
      return label + cells;
    });
  }

  const summaryText = `Total (1y): ${formatNum(data.total)}   │   Current streak: ${data.currentStreak}d   │   Longest streak: ${data.longestStreak}d`;
  const rows = [
    monthRow,
    ...dayRows,
    (y, theme) => `<text x="34" y="${y}" fill="${theme.frame}" textLength="980" lengthAdjust="spacingAndGlyphs">${'─'.repeat(116)}</text>`,
    (y, theme) =>
      `<text x="34" y="${y}" fill="${theme.text}">${escapeXml(summaryText)}</text>` +
      `<text x="1014" y="${y}" text-anchor="end"><tspan fill="${theme.muted}">Less </tspan>` +
      `<tspan fill="${theme.heat[0]}">░░</tspan> ` +
      `<tspan fill="${theme.heat[1]}">██</tspan> ` +
      `<tspan fill="${theme.heat[2]}">██</tspan> ` +
      `<tspan fill="${theme.heat[3]}">██</tspan> ` +
      `<tspan fill="${theme.heat[4]}">██</tspan>` +
      `<tspan fill="${theme.muted}"> More</tspan></text>`,
  ];

  return renderTuiCard({
    width: 1056,
    title: 'Contribution Activity (26w)',
    desc: `Total contributions (1y): ${formatNum(data.total)}, current streak ${data.currentStreak} days, longest streak ${data.longestStreak} days`,
    themeName,
    rows,
    minRows: 10,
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
