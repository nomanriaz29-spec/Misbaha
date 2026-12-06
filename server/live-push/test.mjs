// Tests for the push server without Cloudflare: a fake Durable Object storage and a fake APNs.
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import worker, { Device, validate, startPayload, endPayload, jwt } from './src/index.js';

globalThis.crypto ??= webcrypto;
const { privateKey } = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const pkcs8 = Buffer.from(await crypto.subtle.exportKey('pkcs8', privateKey)).toString('base64');
const env = { APP_KEY: 'k', BUNDLE_ID: 'com.nomanriaz.misbaha', APNS_TEAM_ID: 'TEAM123456', APNS_KEY_ID: 'KEY1234567',
  APNS_KEY: `-----BEGIN PRIVATE KEY-----\n${pkcs8}\n-----END PRIVATE KEY-----` };

function fakeState() {
  const m = new Map(); let alarm = null;
  return { storage: {
    get: async (k) => structuredClone(m.get(k)), put: async (k, v) => { m.set(k, structuredClone(v)); },
    deleteAll: async () => m.clear(), setAlarm: async (t) => { alarm = t; }, deleteAlarm: async () => { alarm = null; },
    getAlarmValue: () => alarm, raw: m } };
}
const sent = [];
globalThis.fetch = async (url, init) => { sent.push({ url, headers: init.headers, body: JSON.parse(init.body) }); return new Response('', { status: 200 }); };

const now = Date.now() / 1000;
const dev = 'ab'.repeat(40);
const prayers = [{ at: now + 30 * 60, name: 'Asr', title: 'Asr in 20 minutes', body: '3:55 PM' },
  { at: now + 4 * 3600, name: 'Maghrib', title: 'Maghrib in 20 minutes', body: '5:32 PM' }];
const reg = { device: dev, env: 'production', lead: 1200, after: 300, next: 'Next', now: 'Time for salah', rtl: false, prayers };

// validation
assert.equal(validate('/register', reg), null);
assert.equal(validate('/register', { ...reg, device: 'xyz' }), 'device');
assert.equal(validate('/register', { ...reg, prayers: [{ at: now + 99 * 86400, name: 'x', title: 'y' }] }), 'prayer time');
assert.equal(validate('/activity', { device: dev, token: 'cd'.repeat(40), end: now + 600 }), null);

// router: key check and routing to the Durable Object
const st = fakeState(); const obj = new Device(st, env);
const ns = { idFromName: (n) => n, get: () => ({ fetch: (u, i) => obj.fetch(new Request(u, i)) }) };
const call = (path, body, key = 'k') => worker.fetch(new Request('https://x' + path, { method: 'POST', headers: { 'x-ratb-key': key }, body: JSON.stringify(body) }), { ...env, DEVICES: ns });
assert.equal((await call('/register', reg, 'wrong')).status, 403);
const r = await call('/register', reg);
assert.equal(r.status, 200);
// alarm set for Asr minus 20 minutes
assert.ok(Math.abs(st.storage.getAlarmValue() - (prayers[0].at - 1200) * 1000) < 2000);

// nothing due yet
await obj.alarm(); assert.equal(sent.length, 0);

// 20 minutes before Asr: one start push with the right shape
const realNow = Date.now; Date.now = () => (prayers[0].at - 1200 + 1) * 1000;
await obj.alarm();
assert.equal(sent.length, 1);
assert.match(sent[0].url, /api\.push\.apple\.com\/3\/device\/abab/);
assert.equal(sent[0].headers['apns-push-type'], 'liveactivity');
assert.equal(sent[0].headers['apns-topic'], 'com.nomanriaz.misbaha.push-type.liveactivity');
const aps = sent[0].body.aps;
assert.equal(aps.event, 'start');
assert.equal(aps['attributes-type'], 'PrayerCountdownAttributes');
assert.deepEqual(aps['content-state'], { times: [prayers[0].at], names: ['Asr'], next: 'Next', rtl: false, now: 'Time for salah' });
assert.equal(aps.alert.title, 'Asr in 20 minutes');
// not sent twice
await obj.alarm(); assert.equal(sent.length, 1);
// next alarm is Maghrib minus 20
assert.ok(Math.abs(st.storage.getAlarmValue() - (prayers[1].at - 1200) * 1000) < 2000);

// the phone reports the countdown's token; it gets ended 5 minutes after Asr
await call('/activity', { device: dev, token: 'cd'.repeat(40), end: prayers[0].at + 300, env: 'production' });
assert.ok(Math.abs(st.storage.getAlarmValue() - (prayers[0].at + 300) * 1000) < 2000);
Date.now = () => (prayers[0].at + 301) * 1000;
await obj.alarm();
assert.equal(sent.length, 2);
assert.match(sent[1].url, /\/3\/device\/cdcd/);
assert.equal(sent[1].body.aps.event, 'end');
assert.deepEqual(sent[1].body.aps['content-state'].names, ['Asr']);

// re-registering keeps the "already sent" marks
Date.now = realNow;
await call('/register', reg);
Date.now = () => (prayers[0].at - 1000) * 1000;
await obj.alarm(); assert.equal(sent.length, 2);
Date.now = realNow;

// a dead token wipes the device
globalThis.fetch = async () => new Response('{"reason":"BadDeviceToken"}', { status: 400 });
Date.now = () => (prayers[1].at - 1199) * 1000;
await obj.alarm();
assert.equal(st.storage.raw.size, 0);
Date.now = realNow;

// unregister
await call('/register', reg); await call('/unregister', { device: dev });
assert.equal(st.storage.raw.size, 0); assert.equal(st.storage.getAlarmValue(), null);

// JWT shape and signature
const tok = await jwt(env);
const [h, c, s] = tok.split('.');
assert.deepEqual(JSON.parse(Buffer.from(h, 'base64url')), { alg: 'ES256', kid: 'KEY1234567' });
assert.equal(JSON.parse(Buffer.from(c, 'base64url')).iss, 'TEAM123456');
const pub = await crypto.subtle.importKey('jwk', { ...(await crypto.subtle.exportKey('jwk', privateKey)), d: undefined, key_ops: ['verify'] }, { name: 'ECDSA', namedCurve: 'P-256' }, true, ['verify']);
assert.ok(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, Buffer.from(s, 'base64url'), new TextEncoder().encode(`${h}.${c}`)));
assert.equal(endPayload({ next: 'N', now: 'T', rtl: true }, { at: 1, name: 'Isha' }, 5).aps['dismissal-date'], 5);
assert.equal(startPayload({ next: 'N', now: 'T', rtl: true, after: 300 }, { at: 100, name: 'Isha', title: 't' }, 5).aps['stale-date'], 400);
console.log('live-push tests passed');
