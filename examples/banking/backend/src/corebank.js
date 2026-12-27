const BASE = process.env.CORE_BANK_URL;

async function call(path, body) {
  const res = await fetch(BASE + path, { method: body ? 'POST' : 'GET', body: body && JSON.stringify(body) });
  if (!res.ok) throw new Error(`Core bank answered ${res.status}`);
  return res.json();
}

export const coreBank = {
  move: (id, from, to, amount) => call('/moves', { id, from, to, amount }),
  accounts: (customer) => call(`/customers/${customer}/accounts`),
};
