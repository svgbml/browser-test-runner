'use strict';
// Invented tools and invented problems.
globalThis.Example = (() => {
  const at = '2026-12-28T06:00:00.000Z', ok = { state: 'ok', at, browser: '1.0', problems: [] };
  const run = (state, ...problems) => ({ state, at, browser: '1.0', problems });
  const no = (line) => Object.fromEntries(['firefox', 'safari'].map((b) => [b, { says: 'no', line, text: 'Getest in Chromium. Niet getest in Firefox en Safari.' }]));
  const blank = { level: 'fail', kind: 'blank', detail: '#plate', views: ['overview'] };
  return { format: 1, tests: 1, at, browsers: { chromium: '1.0', firefox: '1.0', webkit: '1.0' }, tools: [
    { repo: 'example-plate-viewer', name: { nl: 'Plaatkijker', en: 'Plate Viewer' }, version: '1.2.0', key: 'a', claims: no(41), runs: { chrome: ok, firefox: ok, safari: run('fail', blank), android: ok, iphone: run('fail', blank, { level: 'tip', kind: 'zoom', detail: '#query', views: ['start'] }) } },
    { repo: 'example-buffer-calculator', name: { nl: 'Bufferrekenaar', en: 'Buffer Calculator' }, version: '0.4.0', key: 'b', claims: { ...no(28), phone: { says: 'yes', line: 27, text: 'Getest op telefoonformaat.' } }, runs: { chrome: ok, firefox: ok, safari: ok, android: run('warn', { level: 'warn', kind: 'wide', detail: '86 px, #table', views: ['start', 'overview'] }), iphone: run('warn', { level: 'warn', kind: 'wide', detail: '105 px, #table', views: ['start', 'overview'] }) } },
    { repo: 'example-lab-timer', name: { nl: 'Labtimer', en: 'Lab Timer' }, version: '1.0.0', key: 'c', claims: {}, runs: { chrome: ok, firefox: ok, safari: ok, android: ok, iphone: ok } },
    { repo: 'example-gel-notes', name: { nl: 'Gelnotities', en: 'Gel Notes' }, version: '0.2.0', key: 'd', claims: no(12), runs: { chrome: ok, firefox: { ...ok, older: '0.1.0' }, android: ok } },
  ] };
})();
if (typeof module !== 'undefined') module.exports = globalThis.Example;
