'use strict';
// The screen. check.js makes the results; this page only shows them.
const IDS = ['chrome', 'firefox', 'safari', 'android', 'iphone'];
const CLAIM = { chrome: 'chromium', firefox: 'firefox', safari: 'safari', android: 'phone', iphone: 'phone' };
const FILTERS = ['all', 'fail', 'warn', 'gap'];
let result = null, message = ['loading'], filter = 'all', fromWeb = false;
const opened = new Set(), pictures = new Map(); // address of a picture > its blob address, or null when it is not there

const valid = (r) => r?.format === 1 && Array.isArray(r.tools) && !Number.isNaN(Date.parse(r.at)) && r.tools.every((x) => typeof x.repo === 'string' && x.runs && typeof x.runs === 'object');
const date = (d) => new Date(d).toLocaleDateString(lang === 'nl' ? 'nl-NL' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
const many = (key, n) => t(`${key}_${n === 1 ? 1 : 'n'}`, { n: num(n) });
const outside = (href, text) => el('a', { href, target: '_blank', rel: 'noreferrer' }, text);
const github = (repo, rest = '') => `https://github.com/svgbml/${encodeURIComponent(repo)}${rest}`;
const nameOf = (x) => x.name?.[lang] || x.repo;
const stateOf = (tool, id) => { const r = tool.runs[id]; return !r || r.state === 'stopped' || r.older ? 'gap' : r.state; };
const has = (tool, state) => IDS.some((id) => stateOf(tool, id) === state);
const count = (state) => result.tools.reduce((n, x) => n + IDS.filter((id) => stateOf(x, id) === state).length, 0);

const MARKS = {
  ok: '<circle cx="10" cy="10" r="8"/><path class="in" d="M6 10.5l2.7 2.7L14 7.6"/>',
  warn: '<path d="M10 1.8 19 18H1z"/><path class="in" d="M10 7.5v4.8M10 14.6v.8"/>',
  fail: '<rect x="2" y="2" width="16" height="16"/><path class="in" d="M6.5 6.5l7 7m0-7l-7 7"/>',
  gap: '<rect class="none" x="3" y="3" width="14" height="14"/>',
};
const DEVICES = { wide: '<rect x="2" y="4" width="36" height="24" rx="2"/><path d="M2 10h36M6 7h.1M9 7h.1"/>', tall: '<rect x="12" y="2" width="16" height="27" rx="3"/><path d="M18 25.5h4"/>' };
function svg(body, box, className) { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', box); s.setAttribute('class', className); s.setAttribute('aria-hidden', 'true'); s.innerHTML = body; return s; }
const mark = (state) => svg(MARKS[state], '0 0 20 20', `mark ${state}`);

function problem(p) {
  return el('li', {}, el('b', {}, t(`p_${p.kind}`)), ...(p.detail ? [' ', el('code', {}, p.detail)] : []), ' ', el('span', { className: 'dim' }, t('screens', { list: p.views.join(', ') })));
}

async function picture(img, address) {
  if (!pictures.has(address)) {
    pictures.set(address, null);
    try {
      const r = await fetch(TOOL.connect[0] + address, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(20000) });
      if (r.ok) pictures.set(address, URL.createObjectURL(await r.blob()));
    } catch { pictures.delete(address); }
  }
  const src = pictures.get(address);
  if (src) { img.src = src; img.closest('figure').hidden = false; }
}

function details(tool) {
  const parts = IDS.map((id) => {
    const r = tool.runs[id], state = stateOf(tool, id), said = tool.claims?.[CLAIM[id]];
    const box = el('section', { className: `browser ${id === 'android' || id === 'iphone' ? 'tall' : ''}` }, el('h4', {}, mark(state), t(`b_${id}`)));
    if (!r) box.append(el('p', {}, t('never')));
    else if (r.state === 'stopped') box.append(el('p', {}, t('stopped')), el('code', {}, r.why || ''));
    else {
      if (r.older) box.append(el('p', {}, t('older', { v: r.older })));
      const real = r.problems.filter((p) => p.level !== 'tip'), tips = r.problems.filter((p) => p.level === 'tip');
      if (real.length) box.append(el('ul', {}, ...real.map(problem))); else box.append(el('p', {}, t('fine')));
      if (tips.length) box.append(el('ul', { className: 'tips' }, ...tips.map(problem)));
      box.append(el('p', { className: 'dim small' }, t('testedOn', { date: date(r.at), v: r.browser || '?' })));
    }
    if (said) box.append(el('p', { className: 'dim small' }, t(said.says === 'yes' ? 'readmeYes' : 'readmeNo'), ' ', outside(github(tool.repo, `/blob/HEAD/README.md?plain=1#L${said.line}`), t('line', { n: said.line }))));
    if (r?.shot && fromWeb) {
      const img = el('img', { alt: t('shot', { browser: t(`b_${id}`), view: r.shotView }) }), figure = el('figure', { hidden: true }, img);
      box.append(figure); picture(img, r.shot);
    }
    return box;
  });
  return el('div', { className: 'details' }, ...parts);
}

function render() { // called at the start and after a change of language
  $('start').hidden = !!result;
  $('work').hidden = !result;
  $('status').textContent = message ? t(...message) : '';
  $('workflow').href = `https://github.com/svgbml/${TOOL.id}/actions/workflows/test-tools.yml`;
  $('tests').replaceChildren(...TEXT[lang].testList.map((x) => el('li', {}, x)));
  $('filters').ariaLabel = t('filters');
  if (!result) return;
  const gaps = count('gap'), broken = result.tools.filter((x) => has(x, 'fail')).length, odd = result.tools.filter((x) => has(x, 'warn')).length;
  $('verdict').textContent = [gaps ? many('v_gap', gaps) : t('v_nogap'), broken ? many('v_fail', broken) : odd ? many('v_warn', odd) : t('v_nofail')].join(' ');
  $('when').textContent = t('when', { date: date(result.at), tools: num(result.tools.length) });
  $('filters').replaceChildren(...FILTERS.map((f) => {
    const n = f === 'all' ? result.tools.length : result.tools.filter((x) => has(x, f)).length;
    const b = el('button', { type: 'button' }, ...(f === 'all' ? [] : [mark(f)]), el('span', {}, t(`f_${f}`)), el('b', {}, num(n)));
    b.setAttribute('aria-pressed', filter === f);
    b.onclick = () => { filter = f; render(); $('filters').children[FILTERS.indexOf(f)].focus(); };
    return b;
  }));
  $('heads').replaceChildren(el('th', { scope: 'col' }, t('tool')), ...IDS.map((id) => el('th', { scope: 'col' }, svg(DEVICES[id === 'android' || id === 'iphone' ? 'tall' : 'wide'], '0 0 40 32', 'device'), el('span', {}, t(`b_${id}`)))));
  const q = $('query').value.trim().toLowerCase(), rank = (x) => has(x, 'fail') ? 0 : has(x, 'warn') ? 1 : has(x, 'gap') ? 2 : 3;
  const list = result.tools.filter((x) => (filter === 'all' || has(x, filter)) && `${x.repo} ${x.name?.nl} ${x.name?.en}`.toLowerCase().includes(q)).sort((a, b) => rank(a) - rank(b) || nameOf(a).localeCompare(nameOf(b)));
  $('none').hidden = list.length > 0;
  $('grid').hidden = !list.length;
  $('rows').replaceChildren(...list.flatMap((x) => {
    const more = el('button', { type: 'button', className: 'name' }, el('span', {}, nameOf(x)), el('small', {}, x.error ? t('unreachable') : x.version));
    more.setAttribute('aria-expanded', opened.has(x.repo));
    more.dataset.repo = x.repo;
    more.onclick = () => { if (!opened.delete(x.repo)) opened.add(x.repo); render(); [...document.querySelectorAll('.name')].find((b) => b.dataset.repo === x.repo).focus(); };
    const row = el('tr', {}, el('th', { scope: 'row' }, more), ...IDS.map((id) => {
      const s = stateOf(x, id), n = x.runs[id]?.older ? t('s_older') : t(`s_${s}`);
      return el('td', { title: `${t(`b_${id}`)}: ${n}` }, mark(s), el('span', { className: 'unseen' }, n));
    }));
    return opened.has(x.repo) ? [row, el('tr', { className: 'open' }, el('td', { colSpan: IDS.length + 1 }, details(x)))] : [row];
  }));
  $('legend').replaceChildren(...Object.keys(MARKS).map((s) => el('li', {}, mark(s), t(`l_${s}`))));
}

function show(data, note, web = false) {
  if (valid(data)) { result = data; message = note; fromWeb = web; opened.clear(); } else message = ['bad', { name: note?.[1]?.name || 'results.json' }];
  render();
}
async function load() {
  message = ['loading'];
  render();
  try {
    const r = await fetch(`${TOOL.connect[0]}results.json`, { cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error(r.status);
    const data = await r.json();
    if (!result) show(data, null, true); // a file opened in the meantime stays
  } catch { if (!result) { message = ['failed']; render(); } }
}
$('retry').onclick = load;
$('example').onclick = () => show(Example, ['isExample']);
$('query').oninput = () => render();
$('save').onclick = () => download(t('outFile'), Kit.toCsv([['c_tool', 'c_version', 'c_browser', 'c_state', 'c_problem', 'c_detail', 'c_screens'].map((k) => t(k)),
  ...result.tools.flatMap((x) => IDS.flatMap((id) => {
    const start = [x.repo, x.version, t(`b_${id}`), t(`s_${stateOf(x, id)}`)], list = stateOf(x, id) === 'gap' ? [] : x.runs[id].problems;
    return list.length ? list.map((p) => [...start, t(`p_${p.kind}`), p.detail, p.views.join(', ')]) : [[...start, '', '', '']];
  }))], lang));
onFiles(async ([file]) => { let data = null; try { data = JSON.parse(await readText(file)); } catch { /* show() says so */ } show(data, ['opened', { name: file.name }]); });
start();
load();
