// Cloudflare Worker: connects the shop's cart to SUMIT.
//
// The SUMIT API key must stay secret, so the website cannot call SUMIT
// directly. The shop sends the cart here; this worker looks up the real
// prices, asks SUMIT for a payment page, and returns its address.
//
// Secrets to set in Cloudflare (Settings → Variables and Secrets):
//   SUMIT_COMPANY_ID  — the company number from SUMIT
//   SUMIT_API_KEY     — the private API key from SUMIT (type: Secret)
// Optional, to keep every order in a Google Sheet (see orders-sheet/README.md):
//   ORDERS_SHEET_URL   — the Web app address of the sheet's Apps Script
//   ORDERS_SHEET_TOKEN — the secret code that setup() printed (type: Secret)
//
// Routes:
//   POST /checkout  { items: [{ id, qty }], shipping: 'delivery' | 'pickup',
//                     customer: { name, phone, email, city, address } }  (city/address only for delivery)
//                   → { redirectUrl }
//   GET  /verify?id=<OG-PaymentID>&order=<orderId from /checkout>
//                   → { valid, amount, id }
//
// The game "נגמרו הטוקנים" (/game/) keeps one global record in Workers KV.
// It needs a KV namespace bound to this worker as GAME_KV (see README.md).
// Without it the game still works, just without the global record.
//   GET  /game/record → { enabled, record: { score, name, at } | null }
//   POST /game/start  → { t, sig }   a signed start time, sent back with a record
//   POST /game/record { name, score, start: { t, sig } } → { ok, record }

const SITE = 'https://ayeletsapirshtein.com';
const ALLOWED_ORIGINS = [SITE, 'https://www.ayeletsapirshtein.com', 'https://ayelets.github.io'];

// Prices are taken from here only — never from the browser. Keep in sync with shop/shop.js.
const PRODUCTS = {
  book:     { name: 'הספר "באגים בהייטק"',                 price: 98 },
  tote:     { name: 'תיק טוקן',                           price: 80 },
  stickers: { name: 'דף מדבקות "באגים בהייטק"',           price: 25 },
  card:     { name: 'כרטיס ברכה לפטופ מנצנץ',             price: 25 },
  // Hidden 1 ש״ח item for testing payments (/shop/?test) — remove after testing
  test:     { name: 'בדיקת תשלום',                         price: 1 },
};

// Black Friday sale, site-wide: 20% off every product until the end of November 2026 (Israel time).
// After that date the full prices come back by themselves. Keep in sync with shop/shop.js.
const SALE = { pct: 20, end: Date.parse('2026-12-01T00:00:00+02:00') };

// Home delivery fee in shekels. Self pickup is free.
const SHIPPING_PRICE = 35;

const SUMIT_API = 'https://api.sumit.co.il';

export default {
  async fetch(request, env, ctx) {
    const origin = request.headers.get('Origin') || '';
    const cors = {
      'Access-Control-Allow-Origin': ALLOWED_ORIGINS.includes(origin) ? origin : SITE,
      'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Vary': 'Origin',
    };
    const reply = (body, status = 200) =>
      new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8' } });

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

    const url = new URL(request.url);
    try {
      if (url.pathname === '/checkout' && request.method === 'POST') {
        if (origin && !ALLOWED_ORIGINS.includes(origin)) return reply({ error: 'forbidden' }, 403);
        return reply(await checkout(await request.json(), env, ctx));
      }
      if (url.pathname === '/verify' && request.method === 'GET') {
        return reply(await verify(url.searchParams.get('id'), url.searchParams.get('order'), env, ctx));
      }
      if (url.pathname === '/game/record' && request.method === 'GET') {
        return reply(await gameRecord(env));
      }
      if (url.pathname === '/game/start' && request.method === 'POST') {
        if (origin && !ALLOWED_ORIGINS.includes(origin)) return reply({ error: 'forbidden' }, 403);
        return reply(await gameStart(env));
      }
      if (url.pathname === '/game/record' && request.method === 'POST') {
        if (origin && !ALLOWED_ORIGINS.includes(origin)) return reply({ error: 'forbidden' }, 403);
        return reply(await gameSubmit(await request.json(), env));
      }
      return reply({ error: 'not found' }, 404);
    } catch (err) {
      if (err instanceof UserError) return reply({ error: err.message }, 400);
      console.error(err);
      if (url.pathname.startsWith('/game/')) return reply({ error: 'השיא העולמי לא זמין כרגע. נסו שוב.' }, 502);
      return reply({ error: 'לא ניתן לפתוח את דף התשלום כרגע. נסו שוב מאוחר יותר או צרו קשר.' }, 502);
    }
  },
};

class UserError extends Error {}

async function checkout(body, env, ctx) {
  const c = body && body.customer || {};
  const customer = {
    name: clean(c.name), phone: clean(c.phone), email: clean(c.email),
    city: clean(c.city), address: clean(c.address),
  };
  const delivery = body.shipping !== 'pickup';
  if (!customer.name || !customer.phone || !customer.email) throw new UserError('יש למלא שם, טלפון ואימייל.');
  if (delivery && (!customer.city || !customer.address)) throw new UserError('למשלוח יש למלא עיר וכתובת.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customer.email)) throw new UserError('כתובת האימייל לא תקינה.');

  const lines = Array.isArray(body.items) ? body.items : [];
  const items = [];
  const summary = [];
  let total = 0;
  for (const line of lines) {
    const p = PRODUCTS[line && line.id];
    const qty = Math.floor(Number(line && line.qty));
    if (!p) continue;
    if (!(qty >= 1 && qty <= 20)) throw new UserError('כמות לא תקינה בעגלה.');
    const sale = Date.now() < SALE.end && line.id !== 'test';
    const price = sale ? Math.round(p.price * (100 - SALE.pct) / 100) /* whole shekels */ : p.price;
    const name = sale ? p.name + ' (בלאק פריידי ' + SALE.pct + '% הנחה, מחיר מקורי ' + p.price + ' ש״ח)' : p.name;
    items.push({ Item: { Name: name, ExternalIdentifier: line.id }, Quantity: qty, UnitPrice: price, Currency: 'ILS' });
    summary.push(name + ' × ' + qty);
    total += price * qty;
  }
  if (!items.length) throw new UserError('העגלה ריקה.');
  if (delivery && SHIPPING_PRICE > 0) {
    items.push({ Item: { Name: 'משלוח', ExternalIdentifier: 'shipping' }, Quantity: 1, UnitPrice: SHIPPING_PRICE, Currency: 'ILS' });
    total += SHIPPING_PRICE;
  }

  const orderId = 'AS-' + Date.now().toString(36).toUpperCase() + '-' + Math.random().toString(36).slice(2, 6).toUpperCase();
  const data = await sumit('/billing/payments/beginredirect/', {
    Customer: {
      Name: customer.name,
      Phone: customer.phone,
      EmailAddress: customer.email,
      City: delivery ? customer.city : null,
      Address: delivery ? customer.address : null,
    },
    Items: items,
    ExternalIdentifier: orderId,
    DocumentDescription: delivery ? 'משלוח לכתובת: ' + customer.address + ', ' + customer.city : 'איסוף עצמי מתל אביב',
    RedirectURL: SITE + '/shop/thanks/',
    CancelRedirectURL: SITE + '/shop/',
    SendUpdateByEmailAddress: customer.email,
    DraftDocument: false,
  }, env);

  if (!data || !data.RedirectURL) throw new Error('SUMIT did not return RedirectURL');

  // A row "ממתין לתשלום" in the orders sheet; /verify marks it paid.
  saveToSheet(env, ctx, {
    action: 'new',
    orderId,
    name: customer.name,
    phone: customer.phone,
    email: customer.email,
    shipping: delivery ? 'משלוח' : 'איסוף עצמי',
    city: delivery ? customer.city : '',
    address: delivery ? customer.address : '',
    items: summary.join('\n'),
    total,
  });
  return { redirectUrl: data.RedirectURL, orderId };
}

async function verify(id, orderId, env, ctx) {
  const paymentId = Number(id);
  if (!paymentId) throw new UserError('missing payment id');
  const data = await sumit('/billing/payments/get/', { PaymentID: paymentId }, env);
  const p = data && data.Payment;
  const valid = Boolean(p && p.ValidPayment);
  if (valid) {
    saveToSheet(env, ctx, { action: 'paid', orderId: clean(orderId), paymentId: String(p.ID || paymentId), amount: p.Amount });
  }
  return { valid, amount: p ? p.Amount : null, id: p ? p.ID : paymentId };
}

// Sends the order to the Google Sheet in the background, so the buyer never waits for it
// and a problem with the sheet never blocks a payment.
function saveToSheet(env, ctx, data) {
  if (!env.ORDERS_SHEET_URL || !env.ORDERS_SHEET_TOKEN) return;
  const job = fetch(env.ORDERS_SHEET_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token: env.ORDERS_SHEET_TOKEN, ...data }),
  })
    .then((res) => res.text())
    .then((text) => { if (!text.includes('"ok":true')) console.error('orders sheet: ' + text.slice(0, 300)); })
    .catch((err) => console.error('orders sheet: ' + err));
  if (ctx && ctx.waitUntil) ctx.waitUntil(job);
}

async function sumit(path, body, env) {
  const companyId = Number(env.SUMIT_COMPANY_ID);
  if (!companyId || !env.SUMIT_API_KEY) throw new Error('SUMIT_COMPANY_ID / SUMIT_API_KEY are not set');
  const res = await fetch(SUMIT_API + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ Credentials: { CompanyID: companyId, APIKey: env.SUMIT_API_KEY }, ...body }),
  });
  const json = await res.json().catch(() => null);
  // Status: 0 / "Success" = OK, 1 = business error, 2 = technical error
  const ok = json && (json.Status === 0 || json.Status === 'Success');
  if (!res.ok || !ok) {
    const msg = json && (json.UserErrorMessage || json.TechnicalErrorDetails);
    if (json && (json.Status === 1 || json.Status === 'BusinessError') && msg) throw new UserError(msg);
    throw new Error('SUMIT error: ' + (msg || 'HTTP ' + res.status));
  }
  return json.Data;
}

// ---- Game: one global record ----

const GAME_MAX_SECONDS = 2 * 60 * 60;

async function gameRecord(env) {
  if (!env.GAME_KV) return { enabled: false, record: null };
  return { enabled: true, record: await env.GAME_KV.get('record', 'json') };
}

// A start time signed by the worker. A record is accepted only if at least that many
// seconds really passed since the game started, so nobody can post a made-up score in one request.
async function gameStart(env) {
  if (!env.GAME_KV) throw new UserError('השיא העולמי עוד לא מחובר');
  const t = Date.now();
  return { t, sig: await gameSign(env, t) };
}

async function gameSubmit(body, env) {
  if (!env.GAME_KV) throw new UserError('השיא העולמי עוד לא מחובר');
  const score = Number(body && body.score);
  if (!Number.isInteger(score) || score < 1 || score > GAME_MAX_SECONDS) throw new UserError('תוצאה לא תקינה');
  const name = String(body && body.name || '')
    .replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 20);
  if (!name) throw new UserError('צריך לכתוב שם');
  const start = body && body.start || {};
  const t = Number(start.t);
  if (!t || typeof start.sig !== 'string' || start.sig !== await gameSign(env, t)) throw new UserError('המשחק לא אומת');
  const elapsed = (Date.now() - t) / 1000;
  if (elapsed < score - 2 || elapsed > GAME_MAX_SECONDS + 3600) throw new UserError('המשחק לא אומת');

  const current = await env.GAME_KV.get('record', 'json');
  if (current && score <= current.score) return { ok: false, record: current };
  const record = { score, name, at: new Date().toISOString() };
  await env.GAME_KV.put('record', JSON.stringify(record));
  return { ok: true, record };
}

// HMAC of the start time, with a random key the worker creates once and keeps in GAME_KV.
// It has nothing to do with the shop or SUMIT.
async function gameSign(env, t) {
  let secret = await env.GAME_KV.get('secret');
  if (!secret) {
    secret = [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, '0')).join('');
    await env.GAME_KV.put('secret', secret);
  }
  const enc = new TextEncoder();
  const k = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode('start:' + t)));
  return [...sig].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function clean(v) { return String(v == null ? '' : v).trim().slice(0, 200); }
