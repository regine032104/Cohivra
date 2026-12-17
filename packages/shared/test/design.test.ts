import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ACCENTS, brand, palette, priorityColors, searchWorkspace, seed, statusColors } from '../src/index';

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map(i => {
    const n = parseInt(hex.slice(i, i + 2), 16) / 255;
    return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function readable(fg: string, bg: string) {
  const a = luminance(fg), b = luminance(bg);
  const ratio = (Math.max(a,b) + 0.05) / (Math.min(a,b) + 0.05);
  assert.ok(ratio >= 4.5, `${fg} on ${bg} has contrast ${ratio}`);
}

test('shared interface text, statuses and actions meet normal text contrast', () => {
  readable(brand.onCharcoal, brand.charcoal);
  readable(brand.caption, brand.charcoal);
  for (const pair of [...Object.values(statusColors), ...Object.values(priorityColors)]) readable(pair.ink, pair.bg);
  for (const mode of ['light','dark'] as const) {
    const c = palette[mode];
    for (const bg of [c.surface, c.canvas, c.sunken]) {
      readable(c.ink, bg);
      readable(c.muted, bg);
    }
    readable(c.danger, c.dangerSoft);
    readable(c.signal, c.signalSoft);
    for (const accent of Object.values(ACCENTS)) {
      const a = accent[mode];
      readable(a.accentInk, a.accent);
      readable(a.accent, a.accentSoft);
      readable(a.accent, c.canvas);
    }
  }
});

test('web and mobile title search distinguish task, QA, meeting and minutes without duplicate ticket pages', () => {
  const data = seed(new Date(2026,11,18));
  const title = 'Find me';
  data.tasks = [{ ...data.tasks[0], title, type: 'bug' }, { ...data.tasks[1], title, type: 'task' }];
  data.meetings = [{ ...data.meetings[0], title }];
  data.pages = [{ ...data.pages[0], title, kind: 'ticket' }, { ...data.pages[1], title, kind: 'mom' }];
  assert.deepEqual(searchWorkspace(data, '  FIND ME ').map(r => r.label), ['QA ticket','Task','Meeting','Meeting minutes']);
  assert.deepEqual(searchWorkspace(data, 'impossible-title-439'), []);
});
