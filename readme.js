// Finds what a README says about testing: which browsers were tried, and which were not. Reads Dutch and English.
const WORDS = {
  chromium: /\b(chromium|chrome)\b/i,
  firefox: /\bfirefox\b/i,
  safari: /\b(safari|webkit)\b/i,
  phone: /\b(?:3[2-9]\d|4[0-3]\d) ?px\b|telefoonformaat|telefoon- en computerformaat|aanraakscherm|\b(?:op|in) een (?:echte )?telefoon\b|\bphone[- ]siz|\bon a (?:real )?phone\b/i,
};
const TEST = /\b(getest|gecontroleerd|geprobeerd|tested|checked|tried)\b/i;
const NOT = /\b(niet|nooit|geen|not|never)\b/i;

// One claim per browser: { says: 'yes' | 'no', line, text }. A browser that is not mentioned is left out.
function claims(markdown) {
  const found = {};
  let code = false, heading = '';
  markdown.split(/\r?\n/).forEach((raw, i) => {
    if (/^\s*(```|~~~)/.test(raw)) { code = !code; return; }
    if (code) return;
    const h = raw.match(/^#{1,6}\s+(.*)/);
    if (h) { heading = h[1]; return; }
    const line = raw.replace(/\]\([^)]*\)/g, ']').replace(/[*_`[\]]/g, '');
    // A full stop between a letter and a capital ends a sentence; ".fsa" and "v1.2" do not.
    for (const s of line.split(/(?<=[^\s.][.;!?])\s+(?=[A-Z\u00c0-\u00dc])/)) {
      if (!TEST.test(s) && !TEST.test(heading)) continue;
      for (const [name, re] of Object.entries(WORDS)) {
        const at = s.search(re);
        if (at < 0) continue;
        const before = s.slice(0, at), after = s.slice(at);
        // "Niet getest: Firefox", "not in Firefox", and "Firefox en Safari zijn niet getest".
        const no = NOT.test(before) || /\b(zijn|is|was|were|are)\s+(nog\s+)?(niet|not|never)\b/i.test(after) && !TEST.test(before)
          || (NOT.test(heading) && TEST.test(heading) && !/\bgecontroleerd in\b|\bchecked in\b/i.test(before));
        const says = no ? 'no' : 'yes';
        // "Tested at phone size, not on a real phone" says yes for the size. Between two browsers' lines the last one counts.
        if (name === 'phone' && found.phone?.says === 'yes') continue;
        found[name] = { says, line: i + 1, text: raw.trim().replace(/^[-*]\s+/, '').slice(0, 300) };
      }
    }
  });
  return found;
}
module.exports = { claims };
