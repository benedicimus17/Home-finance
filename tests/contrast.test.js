import test from 'node:test';
import assert from 'node:assert/strict';

function hexToRgb(hex) {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function relativeLuminance(hex) {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(fg, bg) {
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  const bright = Math.max(l1, l2);
  const dark = Math.min(l1, l2);
  return (bright + 0.05) / (dark + 0.05);
}

const PAIRS = [
  // Hero dark background #1A1816
  ['hero-ink on hero-bg', '#F6F3EC', '#1A1816'],
  ['hero-cents on hero-bg', '#C4BDB3', '#1A1816'],
  ['hero-muted on hero-bg', '#B0A79C', '#1A1816'],
  ['status-green-hero on hero-bg', '#52DB9D', '#1A1816'],
  ['status-green-cents on hero-bg', '#A6D9BF', '#1A1816'],
  ['status-yellow-hero on hero-bg', '#F2B84B', '#1A1816'],
  ['status-yellow-cents on hero-bg', '#E6C482', '#1A1816'],
  ['status-red-hero on hero-bg', '#F57C73', '#1A1816'],
  ['status-red-cents on hero-bg', '#F2A59E', '#1A1816'],

  // Oat parchment sheet #EFEBE2
  ['oat-ink on oat-bg', '#231F1D', '#EFEBE2'],
  ['oat-muted on oat-bg', '#574F47', '#EFEBE2'],
  ['ok-text on oat-bg', '#1F6B48', '#EFEBE2'],
  ['danger-text on oat-bg', '#B42318', '#EFEBE2'],
  ['danger-text on overdue card', '#B42318', '#FCF0EE'],
  ['danger-badge on danger-bg', '#9F1D14', '#FADBD8'],
  ['warn-text on warn-bg', '#7A4B04', '#F5E2BC'],
  ['oat-ink on sand button', '#231F1D', '#E4DED1'],
  ['hero-ink on espresso button', '#F6F3EC', '#231F1D'],
  ['white on overdue Pay button', '#FFFFFF', '#B42318']
];

test('Refinement #7: Every text & cents color pair meets WCAG AA >= 4.5:1', () => {
  for (const [name, fg, bg] of PAIRS) {
    const ratio = contrastRatio(fg, bg);
    assert.ok(ratio >= 4.5, `${name} (${fg} on ${bg}) has contrast ${ratio.toFixed(2)}:1 < 4.5:1`);
  }
});
