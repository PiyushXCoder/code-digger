const meta = (n) => document.querySelector(`meta[name="${n}"]`).content;
export const token = meta('digger-token'), startId = meta('digger-start');
export async function api(method, name, data) {
  const query = method === 'GET' && data ? '?' + new URLSearchParams(Object.entries(data).filter(([, v]) => v != null)) : '';
  let res;
  try { res = await fetch(`/api/${name}${query}`, { method, headers: { 'x-digger-token': token, 'content-type': 'application/json' }, body: method === 'POST' ? JSON.stringify(data) : undefined }); }
  catch { throw Object.assign(new Error('Code Digger is not running.'), { offline: true }); }
  const v = await res.json();
  if (!res.ok) throw Object.assign(new Error(v.error), { offline: v.error === 'wrong token' });
  return v;
}
/** Small DOM builder. Text is always set as text, never as HTML. */
export function el(name, props = {}, ...kids) {
  const e = document.createElement(name);
  for (const [k, v] of Object.entries(props)) if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k in e && k !== 'list') e[k] = v; else if (v != null) e.setAttribute(k, v);
  e.append(...kids.flat().filter((k) => k != null && k !== false)); return e;
}
