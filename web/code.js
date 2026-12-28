// Colours for code. The library is fetched the first time a page shows some; without it, code stays plain.
let lib; const load = () => (lib ??= import('/vendor/highlight.min.js').then((m) => m.default).catch(() => null));

/** One HTML string per line of a file, or null when the language isn't known. */
export async function colourLines(lines, file) {
  const hl = await load(), name = file.split('/').pop().toLowerCase(), lang = /^(gnu)?makefile$/.test(name) ? 'makefile' : name.includes('.') ? name.split('.').pop() : '';
  if (!hl || !lang || !hl.getLanguage(lang)) return null;
  // A comment or string can run over several lines, so its colour is closed at each line end and opened again.
  const open = [];
  const out = hl.highlight(lines.join('\n'), { language: lang, ignoreIllegals: true }).value.split('\n').map((l) => {
    const start = open.join(''); for (const [t] of l.matchAll(/<span[^>]*>|<\/span>/g)) if (t === '</span>') open.pop(); else open.push(t);
    return start + l + '</span>'.repeat(open.length);
  });
  return out.length === lines.length ? out : null;
}
/** Code blocks in a page or an answer, when they name their language. */
export async function colourBlocks(root) {
  const blocks = [...root.querySelectorAll('pre > code[class*="language-"]')]; if (!blocks.length) return;
  const hl = await load(); if (!hl) return;
  for (const b of blocks) { const lang = /language-(\S+)/.exec(b.className)[1]; if (hl.getLanguage(lang)) b.innerHTML = hl.highlight(b.textContent, { language: lang, ignoreIllegals: true }).value; }
}
