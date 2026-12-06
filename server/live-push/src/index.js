// Ratb live-push: starts the iPhone prayer countdown (a Live Activity) 20 minutes before each
// prayer, and ends it a few minutes after the prayer comes in, using Apple push notifications.
//
// Runs on Cloudflare Workers. Each iPhone gets one Durable Object (keyed by its push-to-start token)
// that keeps its coming prayer times and wakes itself with an alarm when the next push is due.
//
// What the app sends: a push token, and for the next 7 days the prayer times with their names and the
// alert text, already in the user's language. No location, no account, nothing else.
//
// Routes (all POST with JSON, header x-ratb-key must match APP_KEY):
//   /register    { device, env, lead, after, next, now, rtl, prayers: [{ at, name, title, body }] }
//   /unregister  { device }
//   /activity    { device, token, end, env }  token of a countdown that has started
// GET /health

const MAX_PRAYERS = 60;
const MAX_DAYS = 9;

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === 'GET' && url.pathname === '/health') return json({ ok: true });
    if (req.method !== 'POST') return json({ error: 'not found' }, 404);
    if (!env.APP_KEY || req.headers.get('x-ratb-key') !== env.APP_KEY) return json({ error: 'forbidden' }, 403);
    let body;
    try {
      body = await req.json();
    } catch (e) {
      return json({ error: 'bad json' }, 400);
    }
    const route = url.pathname;
    if (!['/register', '/unregister', '/activity'].includes(route)) return json({ error: 'not found' }, 404);
    const err = validate(route, body);
    if (err) return json({ error: err }, 400);
    const key = route === '/activity' && !body.device ? body.token : body.device;
    const stub = env.DEVICES.get(env.DEVICES.idFromName(key));
    return stub.fetch('https://device' + route, { method: 'POST', body: JSON.stringify(body) });
  },
};

const isToken = (s) => typeof s === 'string' && /^[0-9a-f]{32,400}$/i.test(s);
const isStr = (s, n) => typeof s === 'string' && s.length <= n;

export function validate(route, b, now = Date.now() / 1000) {
  if (!b || typeof b !== 'object') return 'body';
  if (route === '/unregister') return isToken(b.device) ? null : 'device';
  if (route === '/activity') {
    if (b.device && !isToken(b.device)) return 'device';
    if (!isToken(b.token)) return 'token';
    if (typeof b.end !== 'number' || b.end < now - 86400 || b.end > now + 86400) return 'end';
    return null;
  }
  if (!isToken(b.device)) return 'device';
  if (!['production', 'sandbox'].includes(b.env)) return 'env';
  if (typeof b.lead !== 'number' || b.lead < 60 || b.lead > 7200) return 'lead';
  if (b.after !== undefined && (typeof b.after !== 'number' || b.after < 0 || b.after > 3600)) return 'after';
  if (!isStr(b.next, 40) || !isStr(b.now, 60) || typeof b.rtl !== 'boolean') return 'labels';
  if (!Array.isArray(b.prayers) || b.prayers.length > MAX_PRAYERS) return 'prayers';
  for (const p of b.prayers) {
    if (!p || typeof p.at !== 'number' || p.at < now - 86400 || p.at > now + MAX_DAYS * 86400) return 'prayer time';
    if (!isStr(p.name, 40) || !isStr(p.title, 100) || (p.body !== undefined && !isStr(p.body, 100))) return 'prayer text';
  }
  return null;
}

// One iPhone: its prayer times, which countdowns were already started, and the tokens of the
// countdowns that are showing (so they can be ended).
export class Device {
  constructor(state, env) {
    this.state = state;
    this.env = env;
  }

  async fetch(req) {
    const route = new URL(req.url).pathname;
    const b = await req.json();
    const s = this.state.storage;
    if (route === '/unregister') {
      await s.deleteAll();
      await s.deleteAlarm();
      return json({ ok: true });
    }
    if (route === '/register') {
      const old = (await s.get('d')) || {};
      const sent = old.sent || {};
      const d = {
        device: b.device, env: b.env, lead: b.lead, after: b.after ?? 300, next: b.next, now: b.now, rtl: b.rtl,
        prayers: b.prayers.slice().sort((x, y) => x.at - y.at), sent, acts: old.acts || [],
      };
      await s.put('d', d);
      await this.plan(d);
      return json({ ok: true, prayers: d.prayers.length });
    }
    if (route === '/activity') {
      const d = (await s.get('d')) || { device: b.device || '', env: b.env || 'production', prayers: [], sent: {}, acts: [] };
      d.acts = (d.acts || []).filter((a) => a.token !== b.token);
      d.acts.push({ token: b.token, end: b.end, env: b.env || d.env || 'production' });
      await s.put('d', d);
      await this.plan(d);
      return json({ ok: true });
    }
    return json({ error: 'not found' }, 404);
  }

  async alarm() {
    const s = this.state.storage;
    const d = await s.get('d');
    if (!d) return;
    const now = Date.now() / 1000;
    let retry = false;
    // Countdowns that are due to start.
    for (const p of d.prayers) {
      if (d.sent[p.at] || p.at - d.lead > now + 30) continue;
      d.sent[p.at] = 1;
      if (p.at <= now + 60) continue; // missed (phone was off the schedule); skip it
      const r = await send(this.env, d.env, d.device, startPayload(d, p, now), p.at);
      if (r.gone) { await s.deleteAll(); await s.deleteAlarm(); return; }
      if (r.retry) { delete d.sent[p.at]; retry = true; }
    }
    // Countdowns that have had their few minutes after the prayer.
    const keep = [];
    for (const a of d.acts || []) {
      if (a.end > now + 5) { keep.push(a); continue; }
      const p = d.prayers.find((x) => Math.abs(x.at + d.after - a.end) < 2) || { at: a.end - (d.after ?? 300), name: '' };
      const r = await send(this.env, a.env, a.token, endPayload(d, p, now), 0);
      if (r.retry && a.end > now - 3600) keep.push(a);
    }
    d.acts = keep;
    // Forget prayers more than an hour old.
    d.prayers = d.prayers.filter((p) => p.at > now - 3600);
    for (const k of Object.keys(d.sent)) if (+k < now - 3600) delete d.sent[k];
    await s.put('d', d);
    await this.plan(d, retry ? now + 60 : null);
  }

  // Sets the alarm for the next start or end that's due.
  async plan(d, soon = null) {
    const times = [];
    for (const p of d.prayers) if (!d.sent[p.at] && p.at > Date.now() / 1000 + 60) times.push(p.at - d.lead);
    for (const a of d.acts || []) times.push(a.end);
    if (soon) times.push(soon);
    const s = this.state.storage;
    if (!times.length) { await s.deleteAlarm(); return; }
    await s.setAlarm(Math.max(Date.now() + 1000, Math.min(...times) * 1000));
  }
}

export function contentState(d, p) {
  return { times: [p.at], names: [p.name], next: d.next || 'Next', rtl: !!d.rtl, now: d.now || '' };
}

export function startPayload(d, p, now) {
  return {
    aps: {
      timestamp: Math.floor(now),
      event: 'start',
      'attributes-type': 'PrayerCountdownAttributes',
      attributes: { place: '' },
      'content-state': contentState(d, p),
      'stale-date': p.at + (d.after ?? 300),
      'input-push-token': 1, // iOS 18+: wakes the app to hand over this countdown's token, so we can end it
      alert: { title: p.title, body: p.body || '' },
    },
  };
}

export function endPayload(d, p, now) {
  return {
    aps: {
      timestamp: Math.floor(now),
      event: 'end',
      'content-state': contentState(d, p),
      'dismissal-date': Math.floor(now),
    },
  };
}

// Sends one Live Activity push. { ok } | { retry } (try again later) | { gone } (token no longer valid).
export async function send(env, apnsEnv, token, payload, expiresAt) {
  const host = apnsEnv === 'sandbox' ? 'api.sandbox.push.apple.com' : 'api.push.apple.com';
  let res;
  try {
    res = await fetch(`https://${host}/3/device/${token}`, {
      method: 'POST',
      headers: {
        authorization: `bearer ${await jwt(env)}`,
        'apns-push-type': 'liveactivity',
        'apns-topic': `${env.BUNDLE_ID}.push-type.liveactivity`,
        'apns-priority': '10',
        'apns-expiration': String(Math.floor(expiresAt || 0)),
        'content-type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
  } catch (e) {
    console.log('apns fetch failed', String(e));
    return { retry: true };
  }
  if (res.ok) return { ok: true };
  const reason = await res.text().catch(() => '');
  console.log('apns', res.status, reason);
  if (res.status === 410 || (res.status === 400 && /BadDeviceToken|DeviceTokenNotForTopic/.test(reason))) return { gone: true };
  if (res.status === 429 || res.status >= 500) return { retry: true };
  return { ok: false };
}

// Apple's provider token: an ES256 JWT, reused for 40 minutes (Apple allows up to 60).
let cached = { token: '', at: 0 };
export async function jwt(env, now = Date.now()) {
  if (cached.token && now - cached.at < 40 * 60 * 1000) return cached.token;
  const pem = env.APNS_KEY.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const enc = (o) => b64url(new TextEncoder().encode(JSON.stringify(o)));
  const head = enc({ alg: 'ES256', kid: env.APNS_KEY_ID });
  const claims = enc({ iss: env.APNS_TEAM_ID, iat: Math.floor(now / 1000) });
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(`${head}.${claims}`));
  cached = { token: `${head}.${claims}.${b64url(new Uint8Array(sig))}`, at: now };
  return cached.token;
}

function b64url(bytes) {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function json(o, status = 200) {
  return new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } });
}
