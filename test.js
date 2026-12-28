// node --test. The browser tests need Playwright with Chromium; Firefox and WebKit are tried too when they are installed.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync, spawnSync } = require('node:child_process');
const { claims } = require('./readme.js');
const check = require('./check.js');
const TOOL = require('./tool.js');
require('./kit-text.js'); require('./kit.js'); require('./text.js'); require('./example.js');

const says = (text) => Object.fromEntries(Object.entries(claims(text)).map(([k, v]) => [k, v.says]));

test('reads what a README says about browsers', () => {
  assert.deepEqual(says('- Getest in Chromium, op computer- en telefoonformaat. Niet getest in Firefox en Safari.'), { chromium: 'yes', phone: 'yes', firefox: 'no', safari: 'no' });
  assert.deepEqual(says('Getest in Chromium; niet in Firefox en Safari.'), { chromium: 'yes', firefox: 'no', safari: 'no' });
  assert.deepEqual(says('## Waarop het is getest\n- Chromium. Firefox en Safari zijn niet getest, en ook geen echte `.gel`-bestanden.'), { chromium: 'yes', firefox: 'no', safari: 'no' });
  assert.deepEqual(says('## Niet getest\n- Firefox en Safari. Gecontroleerd in Chromium, op 1280 en 390 px breed.'), { firefox: 'no', safari: 'no', chromium: 'yes', phone: 'yes' });
  assert.deepEqual(says('Getest met voorbeelden, niet in Firefox of Safari.'), { firefox: 'no', safari: 'no' });
  assert.deepEqual(says('Tested in Firefox and Safari. Not tested on a phone.'), { firefox: 'yes', safari: 'yes', phone: 'no' });
});
test('text about something else is no claim', () => {
  assert.deepEqual(says('Chrome en Edge vervangen het bestand zelf. Firefox downloadt het.'), {});
  assert.deepEqual(says('```\ngetest in Firefox\n```'), {});
  assert.deepEqual(says('Werkt ook op een telefoon.'), {});
});
test('a claim has the line it is on', () => assert.equal(claims('# X\n\nGetest in Firefox.').firefox.line, 3));

test('only what changed or was never tested is a gap', () => {
  const tool = { repo: 'a', key: 'k1' }, runs = Object.fromEntries(check.IDS.map((id) => [id, { state: 'ok' }]));
  const before = (key, r = runs, tests = check.TESTS) => ({ tests, tools: [{ repo: 'a', key, runs: r }] });
  assert.deepEqual(check.gapsOf(tool, null), check.IDS);
  assert.deepEqual(check.gapsOf(tool, before('k1')), []);
  assert.deepEqual(check.gapsOf(tool, before('k0')), check.IDS);
  assert.deepEqual(check.gapsOf(tool, before('k1', runs, 0)), check.IDS);
  assert.deepEqual(check.gapsOf(tool, before('k1', { ...runs, safari: { state: 'stopped' }, iphone: undefined })), ['safari', 'iphone']);
});
test('README pictures become screens, each once', () => {
  const v = check.viewsFrom({ page: 'a', shots: [{ name: 'one', steps: [{ click: '#x' }] }, { name: 'two', steps: [{ click: '#x' }] }, { name: 'other', page: 'b' }] });
  assert.deepEqual(v.map((x) => x.name), ['start', 'one']);
});
test('compares with Chromium', () => {
  const cell = (v) => Array(768).fill(v), look = (names, canvases) => ({ looks: { start: { names, canvases } }, problems: [] });
  const base = look(['Openen', 'Opslaan'], [{ name: '#a', empty: false, shape: 2, cells: cell(100) }, { name: '#b', empty: false, shape: 2, cells: cell(100) }]);
  const run = look(['Openen'], [{ name: '#a', empty: true, shape: 2, cells: cell(0) }, { name: '#b', empty: false, shape: 2, cells: cell(150) }]);
  check.compare(run, base);
  assert.deepEqual(run.problems.map((p) => [p.kind, p.detail]), [['missing', 'Opslaan'], ['blank', '#a'], ['picture', '#b']]);
  const same = look(['Openen', 'Opslaan'], [{ name: '#a', empty: false, shape: 2, cells: cell(103) }, { name: '#b', empty: false, shape: 2, cells: cell(100) }]);
  check.compare(same, base);
  assert.deepEqual(same.problems, []);
  // An error alone is worth a look; an error with something missing goes wrong.
  const error = () => ({ kind: 'script', detail: 'x', views: ['start'] });
  same.problems = [error()]; check.compare(same, base); assert.equal(check.stateOf(same.problems), 'warn');
  const broken = look(['Openen'], base.looks.start.canvases); broken.problems = [error()]; check.compare(broken, base); assert.equal(check.stateOf(broken.problems), 'fail');
});

const playwright = (() => { try { return require('playwright'); } catch { return null; } })();
const has = (engine) => !!playwright && fs.existsSync(playwright[engine].executablePath());
const ids = check.IDS.filter((id) => has(check.TARGETS[id].engine));
test('finds every fault, and none on a clean page', { skip: !ids.length && 'no Playwright browser' }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'btr-')), out = path.join(dir, 'results.json'), pages = path.join(dir, 'pages');
  // The clean and the faulty page each get one extra screen: a click on "Voorbeeld".
  for (const name of ['clean', 'faults']) { fs.mkdirSync(path.join(pages, name), { recursive: true }); fs.copyFileSync(path.join(__dirname, 'test-pages', `${name}.html`), path.join(pages, name, 'index.html')); fs.writeFileSync(path.join(pages, name, 'screenshots.json'), JSON.stringify({ page: 'index.html', shots: [{ name: 'example', steps: [{ click: '#example' }] }] })); }
  try {
    const r = spawnSync(process.execPath, ['check.js', path.join(pages, 'clean'), path.join(pages, 'faults'), '--in', ids.join(), '--out', out], { cwd: __dirname, encoding: 'utf8' });
    assert.equal(r.status, 1, r.stdout + r.stderr);
    const [clean, faults] = JSON.parse(fs.readFileSync(out, 'utf8')).tools;
    for (const id of ids) {
      assert.deepEqual(clean.runs[id].problems, [], `clean in ${id}`);
      const kinds = faults.runs[id].problems.map((p) => p.kind).sort();
      assert.deepEqual(kinds, ['covered', 'memory', ['chrome', 'android'].includes(id) ? 'script' : 'quiet', 'wide', ...(id === 'iphone' ? ['zoom'] : [])].sort(), `faults in ${id}`);
      assert.match(faults.runs[id].problems.find((p) => p.kind === 'wide').detail, /div\.wide/);
      assert.ok(fs.existsSync(path.join(dir, faults.runs[id].shot)));
    }
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('Dutch and English have the same texts', () => {
  assert.deepEqual(Object.keys(TEXT.nl).sort(), Object.keys(TEXT.en).sort());
  for (const k of Object.keys(TEXT.nl)) assert.deepEqual([...String(TEXT.nl[k]).matchAll(/\{\w+\}/g)].map(String).sort(), [...String(TEXT.en[k]).matchAll(/\{\w+\}/g)].map(String).sort(), k);
  for (const kind of Object.keys(check.LEVEL)) assert.ok(TEXT.nl[`p_${kind}`], kind);
});
test('the example is a valid result', () => {
  assert.equal(Example.format, 1);
  for (const t of Example.tools) for (const id of Object.keys(t.runs)) { assert.ok(check.IDS.includes(id)); if (t.runs[id].state !== 'stopped') assert.equal(t.runs[id].state, check.stateOf(t.runs[id].problems), `${t.repo} ${id}`); }
});
test('the page has every id the shared parts need', () => {
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  for (const id of ['theme', 'lang', 'limits', 'network', 'files', 'hint', 'help', 'about', 'clear', 'status', 'update', 'updateText', 'updateInstall', 'updateLater', 'updates', 'updateAuto', 'updateCheck', 'updatePage', 'updateState']) assert.match(html, new RegExp(`id="${id}"`), id);
  for (const [, key] of html.matchAll(/data-t="(\w+)"/g)) assert.ok(TEXT.nl[key] ?? KIT_TEXT.nl[key], key);
});
test('builds one file that only connects to its own addresses', () => {
  execFileSync(process.execPath, ['build.js'], { cwd: __dirname });
  const html = fs.readFileSync(path.join(__dirname, 'dist', TOOL.file), 'utf8');
  assert.doesNotMatch(html, /<script src|<link rel="stylesheet"/);
  assert.match(html, /connect-src https:\/\/raw\.githubusercontent\.com\/svgbml\/browser-test-runner\/program\/ https:\/\/raw\.githubusercontent\.com\/svgbml\/browser-test-runner\/results\/;/);
});
