// Calls from the browser app to the backend.
export const signIn = (email, password) => post('/api/sign-in', { email, password });
export const transfer = (from, to, amount) => post('/api/transfers', { from, to, amount });
export const accounts = () => fetch('/api/accounts').then((r) => r.json());

async function post(url, body) {
  const res = await fetch(url, { method: 'POST', body: JSON.stringify(body) });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}
