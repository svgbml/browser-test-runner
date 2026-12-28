#!/usr/bin/env node
// Finds which tools were never tried in Firefox, in Safari's engine or at phone size, and fills those gaps.
// By hand: node check.js --help. On GitHub the workflow "Test tools" runs it.
const crypto = require('node:crypto');
const { execFileSync, execSync } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { claims } = require('./readme.js');
const { seed, look } = require('./page-tests.js');

const TESTS = 2; // raise this when the tests change: every tool is then tested again
const TARGETS = {
  chrome: { engine: 'chromium', name: 'Chromium' },
  firefox: { engine: 'firefox', name: 'Firefox' },
  safari: { engine: 'webkit', name: 'WebKit' },
  android: { engine: 'chromium', device: 'Pixel 7', name: 'Pixel 7' },
  iphone: { engine: 'webkit', device: 'iPhone 15', name: 'iPhone 15' },
};
const IDS = Object.keys(TARGETS);
// Safari and Firefox are compared with Chromium on the same size of screen, because the tools were made in Chromium.
const COMPARE = { firefox: 'chrome', safari: 'chrome', iphone: 'android' };
const LEVEL = { open: 'fail', script: 'fail', quiet: 'warn', step: 'fail', empty: 'fail', memory: 'fail', blank: 'fail', covered: 'warn', wide: 'warn', missing: 'warn', picture: 'warn', zoom: 'tip' };
const VIEWS = JSON.parse(fs.readFileSync(path.join(__dirname, 'views.json'), 'utf8')); // screens of tools without screenshots.json
const TYPES = { html: 'text/html', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', json: 'application/json', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', woff2: 'font/woff2', wasm: 'application/wasm', webmanifest: 'application/manifest+json' };

/* ---------- which tools ---------- */

async function get(url, optional) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(60000) });
      if (optional && r.status === 404) return null;
      if (!r.ok) throw new Error(`${url} gives error ${r.status}`);
      return Buffer.from(await r.arrayBuffer());
    } catch (e) { if (i === 2) throw e; await new Promise((ok) => setTimeout(ok, 1000 * (i + 1))); }
  }
}

// The screens for the README pictures are also the screens worth testing.
function viewsFrom(config) {
  const views = [{ name: 'start', steps: [] }], seen = new Set(['[]']);
  for (const s of config?.views || config?.shots || []) {
    const steps = s.steps || config.steps || [], key = JSON.stringify(steps);
    if ((s.page || config.page) !== config.page || seen.has(key)) continue;
    seen.add(key); views.push({ name: s.name, steps });
  }
  return views;
}
const parse = (bytes) => { try { return JSON.parse(bytes.toString('utf8')); } catch { return null; } };
const hash = (...parts) => parts.reduce((h, p) => h.update(p).update('\0'), crypto.createHash('sha256')).digest('hex').slice(0, 16);

async function fromPortal(address, folder, only) {
  const list = JSON.parse(await get(address)), owner = new URL(address).host.split('.')[0];
  const wanted = [...list.tools].filter((t) => (t.web || t.release === 'html') && (!only || only.includes(t.repo)));
  const tools = [];
  await pool(wanted, 6, async (t) => {
    const raw = `https://raw.githubusercontent.com/${owner}/${t.repo}/`, tool = { repo: t.repo, name: typeof t.name === 'string' ? { nl: t.name, en: t.name } : t.name };
    tools.push(tool);
    try {
      const [readme, shots] = await Promise.all([get(`${raw}HEAD/README.md`, true), get(`${raw}HEAD/screenshots.json`, true)]);
      tool.claims = readme ? claims(readme.toString('utf8')) : {};
      const config = VIEWS[t.repo] ? { views: VIEWS[t.repo] } : shots && parse(shots);
      tool.views = viewsFrom(config);
      if (t.web) {
        tool.url = t.demo || t.web; tool.internet = true;
        // Any change in the repository can change a website, so the newest commit is its version.
        const head = execFileSync('git', ['ls-remote', `https://github.com/${owner}/${t.repo}`, 'HEAD'], { encoding: 'utf8', timeout: 60000 }).slice(0, 40);
        tool.version = head.slice(0, 7); tool.key = hash(head, JSON.stringify(tool.views));
      } else {
        const file = path.join(folder, t.repo, t.file), bytes = await get(`https://github.com/${owner}/${t.repo}/releases/latest/download/${t.file}`);
        fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, bytes);
        tool.url = pathToFileURL(file).href;
        tool.version = bytes.toString('utf8').match(/\bversion: ?['"](\d+\.\d+\.\d+)['"]/)?.[1] || ''; tool.key = hash(bytes, JSON.stringify(tool.views));
      }
    } catch (e) { tool.error = e.message.slice(0, 200); tool.views ||= []; }
  });
  return tools.sort((a, b) => wanted.findIndex((t) => t.repo === a.repo) - wanted.findIndex((t) => t.repo === b.repo));
}

// A page, folder or address on the command line.
function fromArgument(arg) {
  if (/^https?:/.test(arg)) { const name = new URL(arg).pathname.split('/').filter(Boolean).pop() || new URL(arg).host; return { repo: name, name: { nl: name, en: name }, claims: {}, views: viewsFrom(null), url: arg, internet: true, version: '', key: hash(arg, String(Date.now())) }; }
  if (!fs.existsSync(arg)) throw new Error(`"${arg}" does not exist.`);
  const full = path.resolve(arg), folder = fs.statSync(full).isDirectory(), at = (f) => path.join(full, f);
  let page = full, config = null, readme = '';
  if (folder) {
    if (fs.existsSync(at('screenshots.json'))) { config = parse(fs.readFileSync(at('screenshots.json'))); if (!config?.page) throw new Error(`screenshots.json in ${arg} is not valid or has no "page".`); }
    if (config?.build) execSync(config.build, { cwd: full, stdio: ['ignore', 'ignore', 'inherit'] });
    page = at(config?.page || 'index.html');
    if (!fs.existsSync(page)) throw new Error(`No ${path.basename(page)} in ${arg}.`);
    if (fs.existsSync(at('README.md'))) readme = fs.readFileSync(at('README.md'), 'utf8');
  }
  const name = folder ? path.basename(full) : path.basename(full).replace(/\.html?$/i, ''), bytes = fs.readFileSync(page), views = viewsFrom(config);
  return { repo: name, name: { nl: name, en: name }, claims: claims(readme), views, url: pathToFileURL(page).href, root: folder ? path.dirname(page) : null, version: bytes.toString('utf8').match(/\bversion: ?['"](\d+\.\d+\.\d+)['"]/)?.[1] || '', key: hash(bytes, JSON.stringify(views)) };
}

/* ---------- the gaps ---------- */

// A gap is a browser in which this version of the tool was not tried by this program. What the README says is shown
// next to it, but does not close the gap: such a line is often about an older version.
function gapsOf(tool, before) {
  const old = before?.tools?.find((t) => t.repo === tool.repo);
  if (tool.error) return [];
  if (!old || before.tests !== TESTS || old.key !== tool.key) return [...IDS];
  return IDS.filter((id) => !old.runs[id] || old.runs[id].state === 'stopped');
}

/* ---------- one tool in one browser ---------- */

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function pool(items, size, work) { const queue = [...items]; await Promise.all(Array.from({ length: size }, async () => { while (queue.length) await work(queue.shift()); })); }

// The steps of readme-screenshots, but with a real click or tap where a person would do that.
async function doStep(page, step, phone, note) {
  if (step.run) return page.evaluate(`(async () => { ${step.run} })()`);
  if (typeof step.wait === 'number') return wait(step.wait);
  const text = step.clickText || step.skip, selector = step.click || step.type || step.wait; // "skip" is for a tour that may or may not appear
  if (!text && !selector) throw new Error(`unknown step ${JSON.stringify(step)}`);
  const place = text ? page.locator('button:visible, a:visible, [role=button]:visible').filter({ hasText: new RegExp(`^\\s*${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`) }).first() : page.locator(selector).first();
  const label = text ? `"${text}"` : selector;
  if (step.skip) { try { await place.waitFor({ timeout: 3000 }); } catch { return; } }
  if (step.type) return place.fill(step.text, { timeout: 10000 });
  if (step.wait) return place.waitFor({ timeout: 20000 }).catch(() => { throw new Error(`${label} did not appear`); });
  await place.waitFor({ state: 'attached', timeout: 10000 }).catch(() => { throw new Error(`${label} is not on the page`); });
  try { await (phone ? place.tap({ timeout: 15000 }) : place.click({ timeout: 15000 })); } catch (e) {
    const above = e.message.match(/<([a-z0-9-]+[^>]*?)>.*intercepts pointer events/)?.[1];
    // The click itself went through, but the program was busy for a long time afterwards. That is slow, not covered.
    if (!above && /performing (click|tap) action/.test(e.message)) return;
    note('covered', above ? `${label} (${above.slice(0, 60)})` : label);
    await place.evaluate((b) => b.click()); // go on, to see the rest
  }
  await wait(300);
}

async function settle(page) {
  await page.evaluate(() => Promise.race([document.fonts.ready.then(() => 0), new Promise((ok) => setTimeout(ok, 3000))])).catch(() => {});
  let last = '';
  for (let i = 0; i < 16; i++) { const now = hash(await page.screenshot({ type: 'jpeg', quality: 30, animations: 'disabled', timeout: 15000 })); if (now === last) return; last = now; await wait(250); }
}

async function testOne(browser, device, tool, id) {
  const phone = !!device, problems = [], looks = {}, shots = {};
  const context = await browser.newContext({ ...(device || { viewport: { width: 1280, height: 800 } }), locale: 'nl-NL', timezoneId: 'Europe/Amsterdam', reducedMotion: 'reduce', colorScheme: 'light' });
  // A downloaded tool has to work without internet, and should not ask GitHub for updates during a test.
  if (!tool.internet) await context.route(/^(https?|wss?):/, (r) => r.abort());
  await context.addInitScript(seed);
  let where = '';
  const note = (kind, detail = '') => {
    const d = String(detail).split('\n')[0].slice(0, 220), same = problems.find((p) => p.kind === kind && p.detail === d);
    if (same) { if (!same.views.includes(where)) same.views.push(where); } else problems.push({ kind, detail: d, views: [where] });
  };
  const open = async () => {
    const page = await context.newPage();
    page.on('pageerror', (e) => note('script', e.message || String(e)));
    page.on('dialog', (d) => d.dismiss().catch(() => {}));
    try {
      const r = await page.goto(tool.url, { waitUntil: 'load', timeout: 45000 });
      if (r && r.status() >= 400) throw new Error(`error ${r.status()}`);
    } catch (e) { note('open', e.message.replace(/^page\.goto: /, '')); await page.close(); return null; }
    if (tool.internet) await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {}); // a website may still be fetching what it shows
    await wait(300);
    return page;
  };
  try {
    for (const view of tool.views) {
      where = view.name;
      const page = await open();
      if (!page) break;
      try {
        for (const step of view.steps) await doStep(page, step, phone, note);
      } catch (e) { note('step', e.message.replace(/^\w+\.\w+: /, '')); }
      await settle(page);
      const seen = await page.evaluate(look, { phone });
      if (!seen.letters) note('empty');
      if (seen.wide) note('wide', `${seen.wide} px${seen.widest ? `, ${seen.widest}` : ''}`);
      if (id === 'iphone' && seen.zoom.length) note('zoom', seen.zoom.slice(0, 5).join(', '));
      looks[view.name] = seen;
      shots[view.name] = await page.screenshot({ type: 'jpeg', quality: 60, scale: 'css', animations: 'disabled' });
      await page.close();
    }
    // Does the browser keep a choice after closing? The language button is in almost every tool, so that is the choice.
    where = 'start';
    if (!problems.some((p) => p.kind === 'open')) {
      const page = await open(), lang = () => page.evaluate(() => document.documentElement.lang);
      if (page) {
        const was = await lang();
        if (await page.locator('button#lang').count() === 1) {
          await page.locator('#lang').evaluate((b) => b.click());
          const now = await lang();
          if (now !== was) {
            let kept = false;
            // Chromium sometimes reads its storage too early on a page opened from disk; that passes, a real loss does not.
            for (let i = 0; i < 8 && !kept; i++) { await page.reload(); await wait(300 + 200 * i); kept = await lang() === now; }
            if (!kept) note('memory', `${now} > ${await lang()}`);
          }
        }
        await page.close();
      }
    }
  } finally { await context.close().catch(() => {}); }
  return { problems, looks, shots };
}

// Safari or Firefox next to Chromium: is a button or heading gone, is a drawing empty or clearly different?
function compare(run, base, phone) {
  for (const [view, a] of Object.entries(run.looks)) {
    const b = base.looks[view], add = (kind, detail) => { const same = run.problems.find((p) => p.kind === kind && p.detail === detail); if (same) same.views.push(view); else run.problems.push({ kind, detail, views: [view] }); };
    if (!b || run.problems.some((p) => p.kind === 'step' && p.views.includes(view)) || base.problems.some((p) => p.kind === 'step' && p.views.includes(view))) continue;
    const gone = b.names.filter((n) => !a.names.includes(n));
    if (gone.length) add('missing', gone.slice(0, 6).join(' | '));
    b.canvases.forEach((c, i) => {
      const own = a.canvases.length === b.canvases.length ? a.canvases[i] : a.canvases.find((x) => x.name === c.name);
      if (!own || c.empty) return;
      if (own.empty) return add('blank', c.name);
      if (phone || Math.abs(own.shape / c.shape - 1) > 0.02) return; // another size is another drawing
      const off = own.cells.reduce((s, v, k) => s + Math.abs(v - c.cells[k]), 0) / own.cells.length;
      if (off > 10) add('picture', c.name);
    });
  }
  // An error that Chromium does not give, while everything on the screen is there, is worth a look but breaks nothing visible.
  const visible = run.problems.some((p) => ['open', 'step', 'empty', 'blank', 'missing'].includes(p.kind));
  if (!visible) for (const p of run.problems) if (p.kind === 'script') p.kind = 'quiet';
}

const stateOf = (problems) => problems.some((p) => LEVEL[p.kind] === 'fail') ? 'fail' : problems.some((p) => LEVEL[p.kind] === 'warn') ? 'warn' : 'ok';

async function runAll(tools, todo, { jobs, say, shotsFolder, engines }) {
  const playwright = require('playwright'), browsers = {}, versions = {};
  const need = new Set(engines);
  for (const e of need) {
    try { browsers[e] = await playwright[e].launch(); versions[e] = browsers[e].version(); } catch (x) { browsers[e] = null; say(`${e} does not start: ${x.message.split('\n')[0]}`); }
  }
  const list = tools.filter((t) => todo.get(t.repo)?.length && !t.error);
  let done = 0;
  await pool(list, jobs, async (tool) => {
    const ids = todo.get(tool.repo), raw = {};
    // The browser to compare with goes along, also when it was no gap itself.
    const all = IDS.filter((id) => ids.includes(id) || ids.some((x) => COMPARE[x] === id));
    for (const id of all) {
      const { engine, device } = TARGETS[id];
      if (!browsers[engine]) continue;
      try { raw[id] = await testOne(browsers[engine], device && playwright.devices[device], tool, id); } catch (e) {
        if (!browsers[engine].isConnected()) browsers[engine] = await playwright[engine].launch().catch(() => null);
        raw[id] = { stopped: e.message.split('\n')[0].slice(0, 220) };
      }
    }
    for (const id of all) if (COMPARE[id] && raw[id]?.looks && raw[COMPARE[id]]?.looks) compare(raw[id], raw[COMPARE[id]], id === 'iphone');
    for (const id of all) {
      const r = raw[id]; if (!r) continue;
      if (r.stopped) { tool.runs[id] = { state: 'stopped', at: new Date().toISOString(), problems: [], why: r.stopped }; continue; }
      const run = tool.runs[id] = { state: stateOf(r.problems), at: new Date().toISOString(), browser: versions[TARGETS[id].engine], problems: r.problems.map((p) => ({ level: LEVEL[p.kind], ...p })) };
      const bad = r.problems.find((p) => LEVEL[p.kind] !== 'tip');
      const view = r.shots[bad?.views[0]] ? bad.views[0] : Object.keys(r.shots).at(-1);
      if (shotsFolder && view) { run.shot = `shots/${tool.repo}-${id}.jpg`; run.shotView = view; fs.mkdirSync(path.join(shotsFolder, 'shots'), { recursive: true }); fs.writeFileSync(path.join(shotsFolder, run.shot), r.shots[view]); }
    }
    say(`${String(++done).padStart(3)}/${list.length} ${tool.repo.padEnd(32)} ${all.map((id) => `${id}:${tool.runs[id]?.state || '-'}`).join(' ')}`);
  });
  await Promise.all(Object.values(browsers).map((b) => b?.close()));
  return versions;
}

/* ---------- command line ---------- */

const HELP = `node check.js [page, folder or address]...   test your own pages
node check.js --portal <tools.json>          test every tool in a portal like svgbml.github.io

  --gaps              only show what was never tested, without testing
  --previous <file>   earlier results; only what changed since then is tested
  --all               test everything, also what was tested before
  --only <a,b>        only these repositories
  --in <a,b>          only these browsers: ${IDS.join(', ')}
  --out <file>        write the results here, for the page (Browser-Test-Runner.html)
  --jobs <n>          how many tools at the same time (default: half the processor cores)

Exit code: 0 no problems, 1 at least one problem, 2 something could not be tested.`;

async function main(argv) {
  const opt = {}, pages = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (['--gaps', '--all', '--help'].includes(a)) opt[a.slice(2)] = true;
    else if (['--portal', '--previous', '--only', '--in', '--out', '--jobs'].includes(a)) { opt[a.slice(2)] = argv[++i]; if (argv[i] === undefined) throw new Error(`${a} needs a value.`); }
    else if (a.startsWith('--')) throw new Error(`Unknown option ${a}.\n\n${HELP}`);
    else pages.push(a);
  }
  if (opt.help || (!pages.length && !opt.portal)) { console.log(HELP); return opt.help ? 0 : 2; }
  const only = opt.only?.split(','), chosen = opt.in ? opt.in.split(',') : IDS;
  const odd = chosen.find((id) => !IDS.includes(id)); if (odd) throw new Error(`Unknown browser "${odd}". Choose from ${IDS.join(', ')}.`);
  const before = opt.previous && fs.existsSync(opt.previous) ? parse(fs.readFileSync(opt.previous)) : null;
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'browser-test-'));
  try {
    const tools = [...pages.map(fromArgument), ...(opt.portal ? await fromPortal(opt.portal, folder, only) : [])];
    const todo = new Map();
    for (const t of tools) {
      const gaps = gapsOf(t, before), old = before?.tools?.find((x) => x.repo === t.repo);
      // Tested before, but an older version: the page shows that until the new test is there.
      t.runs = {}; for (const [id, r] of Object.entries(old?.runs || {})) t.runs[id] = gaps.includes(id) ? { ...r, older: r.older || old.version || '?' } : r;
      todo.set(t.repo, (opt.all ? IDS : gaps).filter((id) => chosen.includes(id)));
      if (t.error) console.log(`${t.repo}: ${t.error}`);
    }
    const count = [...todo.values()].reduce((n, l) => n + l.length, 0);
    console.log(`${tools.length} tools, ${count} combinations of tool and browser to test`);
    if (opt.gaps) { for (const [repo, l] of todo) if (l.length) console.log(`  ${repo.padEnd(32)} ${l.join(' ')}`); return 0; }
    const engines = new Set([...todo.values()].flat().flatMap((id) => [id, COMPARE[id]]).filter(Boolean).map((id) => TARGETS[id].engine));
    const versions = await runAll(tools, todo, { jobs: Number(opt.jobs) || Math.max(1, Math.floor(os.availableParallelism() / 2)), say: console.log, shotsFolder: opt.out && path.dirname(path.resolve(opt.out)), engines });
    const result = { format: 1, tests: TESTS, at: new Date().toISOString(), browsers: { ...before?.browsers, ...versions },
      tools: tools.map(({ repo, name, version, key, claims: c, runs, error, url, internet }) => ({ repo, name, version, key, claims: c || {}, runs, ...(error ? { error } : {}), ...(internet ? { url } : {}) })) };
    if (opt.out) { fs.mkdirSync(path.dirname(path.resolve(opt.out)), { recursive: true }); fs.writeFileSync(opt.out, JSON.stringify(result)); }
    for (const t of result.tools) for (const id of IDS) for (const p of t.runs[id]?.older ? [] : t.runs[id]?.problems || []) if (p.level !== 'tip') console.log(`${p.level.toUpperCase()} ${t.repo} ${id} ${p.kind} [${p.views}] ${p.detail}`);
    const states = result.tools.flatMap((t) => chosen.map((id) => t.error ? 'stopped' : t.runs[id]?.older ? 'stopped' : t.runs[id]?.state || 'stopped'));
    return states.includes('stopped') ? 2 : states.includes('fail') ? 1 : 0;
  } finally { fs.rmSync(folder, { recursive: true, force: true }); }
}

module.exports = { TARGETS, IDS, LEVEL, TESTS, viewsFrom, gapsOf, compare, stateOf, fromArgument, main };
if (require.main === module) main(process.argv.slice(2)).then((code) => { process.exitCode = code; }, (e) => { console.error(e.message); process.exitCode = 2; });
