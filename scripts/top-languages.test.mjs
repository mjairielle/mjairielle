import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { aggregateLanguages, escapeXml, renderSvg } from './top-languages.mjs';

const makeRepo = (edges) => ({
  languages: {
    edges: edges.map(([name, size, color = '#3178c6']) => ({
      size,
      node: { name, color },
    })),
  },
});

describe('aggregateLanguages', () => {
  it('sums across repos, keeps top 6, and rolls remainder into Other', () => {
    const repos = [
      makeRepo([
        ['TypeScript', 400, '#3178c6'],
        ['Python', 200, '#3572A5'],
        ['Go', 100, '#00ADD8'],
      ]),
      makeRepo([
        ['TypeScript', 100, '#999999'],
        ['JavaScript', 150, '#f1e05a'],
        ['Shell', 50, '#89e051'],
        ['CSS', 40, '#663399'],
        ['HTML', 30, '#e34c26'],
        ['Makefile', 30, '#427819'],
      ]),
    ];

    const result = aggregateLanguages(repos);
    assert.equal(result.length, 7);
    assert.deepEqual(
      result.map((r) => [r.name, r.bytes, r.color]),
      [
        ['TypeScript', 500, '#3178c6'],
        ['Python', 200, '#3572A5'],
        ['JavaScript', 150, '#f1e05a'],
        ['Go', 100, '#00ADD8'],
        ['Shell', 50, '#89e051'],
        ['CSS', 40, '#663399'],
        ['Other', 60, '#8b949e'],
      ],
    );
    const totalPct = result.reduce((sum, r) => sum + r.pct, 0);
    assert.ok(Math.abs(totalPct - 100) < 1e-9);
  });

  it('omits Other when there are 6 or fewer languages', () => {
    const repos = [
      makeRepo([
        ['TypeScript', 60],
        ['Python', 40],
      ]),
    ];

    const result = aggregateLanguages(repos);
    assert.equal(result.length, 2);
    assert.equal(result.some((r) => r.name === 'Other'), false);
  });

  it('breaks byte ties deterministically and ignores invalid sizes/empty repos', () => {
    const repos = [
      makeRepo([
        ['Zig', 100, '#ec915c'],
        ['Ada', 100, '#02f88c'],
        ['Zero', 0, '#000000'],
        ['Negative', -50, '#000000'],
      ]),
    ];

    const result = aggregateLanguages(repos);
    assert.deepEqual(result.map((r) => r.name), ['Ada', 'Zig']);
    assert.deepEqual(aggregateLanguages([]), []);
    assert.deepEqual(aggregateLanguages([makeRepo([['Empty', 0]])]), []);
  });
});

describe('renderSvg', () => {
  it('renders light and dark TUI cards with bars, stipple for tiny slices, and <0.1%', () => {
    const items = [
      { name: 'TypeScript', bytes: 9896, color: '#3178c6', pct: 98.96 },
      { name: 'Shell', bytes: 100, color: '#89e051', pct: 1.0 },
      { name: 'Tiny', bytes: 4, color: '#663399', pct: 0.04 },
    ];

    const light = renderSvg(items, 'light');
    const dark = renderSvg(items, 'dark');

    for (const [svg, bg, text] of [
      [light, '#ffffff', '#1f2328'],
      [dark, '#0d1117', '#e6edf3'],
    ]) {
      assert.ok(svg.startsWith('<svg '));
      assert.ok(svg.trimEnd().endsWith('</svg>'));
      assert.ok(svg.includes(`fill="${bg}"`));
      assert.ok(svg.includes(`fill="${text}"`));
      assert.ok(svg.includes('role="img"'));
      assert.ok(svg.includes('<title id="title">Top Languages</title>'));
      assert.ok(svg.includes('<desc id="desc">'));
      for (const ch of ['┌', '┐', '│', '└', '┘', '█', '░', '▒']) {
        assert.ok(svg.includes(ch));
      }
      assert.ok(svg.includes('99.0%'));
      assert.ok(svg.includes('1.0%'));
      assert.ok(svg.includes('&lt;0.1%'));
      assert.equal(svg.includes('NaN'), false);
      assert.equal(svg.includes('undefined'), false);
    }
  });

  it('escapes XML special characters and sanitizes invalid colors', () => {
    const items = [
      { name: 'C++', bytes: 50, color: '#f34b7d', pct: 50 },
      { name: 'F#', bytes: 25, color: '#b845fc', pct: 25 },
      { name: 'A&B<script>"\'', bytes: 25, color: 'red" onclick="alert(1)', pct: 25 },
    ];

    const svg = renderSvg(items, 'dark');
    assert.ok(svg.includes('C++'));
    assert.ok(svg.includes('F#'));
    assert.ok(svg.includes('A&amp;B&lt;script&gt;&quot;&apos;'));
    assert.equal(svg.includes('<script>'), false);
    assert.equal(svg.includes('onclick='), false);
    assert.ok(svg.includes('fill="#8b949e"'));
    assert.equal(escapeXml('&<>"\''), '&amp;&lt;&gt;&quot;&apos;');
  });

  it('renders a clean empty state without NaN', () => {
    const svg = renderSvg([], 'light');
    assert.ok(svg.includes('No language data yet'));
    assert.equal(svg.includes('NaN'), false);
    assert.equal(svg.includes('undefined'), false);
  });
});
