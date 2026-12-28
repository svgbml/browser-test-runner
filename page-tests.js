// These functions run inside the page that is tested. They may not use anything from outside themselves.

// Before the page starts: "random" exercises become the same in every browser, so that their pictures can be compared.
function seed() {
  let s = 20261228;
  Math.random = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// What is on the screen now: names of controls and headings, the pictures the page drew, and whether it is wider than the window.
function look({ phone }) {
  const visible = (e) => e.checkVisibility ? e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) : e.getClientRects().length > 0;
  const path = (e) => { if (e.id) return `#${e.id}`; const c = [...e.classList].slice(0, 2).join('.'); const own = e.tagName.toLowerCase() + (c ? `.${c}` : ''); const up = e.parentElement?.closest('[id]'); return up ? `#${up.id} ${own}` : own; };
  // Names with a number in them (prices, dates, scores) may differ between two moments, so they do not count.
  const clean = (s) => s.replace(/\s+/g, ' ').trim().replace(/\d/g, '0').slice(0, 60);
  // Only Chromium counts the choices of a list as text of the label around it, and capitals from the style sheet differ too: read the text itself.
  const text = (e) => { const c = e.cloneNode(true); c.querySelectorAll('select,textarea,script,style,template,[hidden]').forEach((x) => x.remove()); return c.textContent; };
  const names = new Set();
  for (const e of document.querySelectorAll('h1,h2,h3,button,a[href],summary,label,[role=button],[role=tab]')) if (visible(e)) { const n = clean(text(e)) || clean(e.getAttribute('aria-label') || ''); if (n && !n.includes('0')) names.add(n); }

  const canvases = [];
  for (const c of document.querySelectorAll('canvas')) {
    if (!visible(c) || c.clientWidth < 40 || c.clientHeight < 40) continue;
    // First to at most 160 points, so that thin lines survive, then averaged here: browsers shrink pictures in different ways.
    const N = 160, small = document.createElement('canvas'); small.width = small.height = N;
    const x = small.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high';
    let data; try { x.drawImage(c, 0, 0, N, N); data = x.getImageData(0, 0, N, N).data; } catch { continue; } // a picture from another website may not be read
    const cells = Array(16 * 16 * 3).fill(0); let min = 255 * 4, max = 0;
    for (let i = 0, k = 0; i < data.length; i += 4, k++) {
      const a = data[i + 3] / 255, cell = (Math.floor(k / N / 10) * 16 + Math.floor((k % N) / 10)) * 3;
      for (let j = 0; j < 3; j++) cells[cell + j] += data[i + j] * a / 100;
      const v = data[i] + data[i + 1] + data[i + 2] + data[i + 3]; min = Math.min(min, v); max = Math.max(max, v);
    }
    canvases.push({ name: path(c), empty: max - min < 6, cells: cells.map(Math.round), shape: c.clientWidth / c.clientHeight });
  }

  const root = document.scrollingElement, wide = root.scrollWidth - document.documentElement.clientWidth;
  let widest = null;
  if (wide > 1) {
    let far = document.documentElement.clientWidth; // innerWidth grows along with a page that is too wide on a phone
    for (const e of document.body.querySelectorAll('*')) {
      const r = e.getBoundingClientRect(); if (!r.width || r.right <= far + 1 || !visible(e)) continue;
      // Something inside its own scrolling box does not make the page wide.
      let p = e.parentElement; while (p && p !== document.body && getComputedStyle(p).overflowX === 'visible') p = p.parentElement;
      if (p && p !== document.body && p !== document.documentElement) continue;
      far = r.right; widest = path(e);
    }
  }
  // An iPhone zooms in when you tap a field with letters under 16 px, and stays zoomed in.
  const zoom = phone ? [...document.querySelectorAll('input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file]):not([type=color]):not([type=button]):not([type=submit]),select,textarea')]
    .filter((e) => visible(e) && parseFloat(getComputedStyle(e).fontSize) < 16).map(path) : [];
  return { names: [...names], canvases, wide: wide > 1 ? wide : 0, widest, zoom: [...new Set(zoom)], letters: document.body.innerText.trim().length };
}
module.exports = { seed, look };
