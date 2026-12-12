/* =====================================================================
   ChordBook phone notifications (Web Push) — add-on for the Cloudflare Worker
   ---------------------------------------------------------------------
   HOW TO ADD (full Sinhala steps: cloudflare/PUSH-SETUP-si.md)
   1. In your Worker code, find the line:   export default {
      and change it to:                     const chordbookApp = {
   2. Paste this whole file at the very END of the Worker code.
   3. Settings > Variables and Secrets: add
        VAPID_PUBLIC   (text)    the "Public key" from push-keys.html
        VAPID_PRIVATE  (secret)  the "Private key (JWK)" from push-keys.html
        VAPID_SUB      (text)    mailto: and your email, for example mailto:you@example.com
   4. Settings > Bindings: add a KV namespace binding named  PUSH_KV
   5. Deploy.

   What it adds (everything else still goes to your existing code):
     GET  /push/key            -> the public key, so phones can turn notifications on
     POST /push/sub            -> a phone saves its notification address  {id, sub}
     POST /push/unsub          -> a phone removes it                      {id}
     POST /owner/push          -> owner only: wake picked phones or everyone
                                  {token, to:[phone ids]}  or  {token, all:true, from:0}
   The push itself carries no text. When a phone wakes up, the app's service
   worker reads the message from /paycfg (cfg.ann or cfg.urg, which the owner
   boxes already save) and shows it as a notification.
   The owner token is checked by asking your existing code's /owner/live.

   Owner messages (v34): your existing code keeps only its own settings, so the
   urgent message (cfg.urg) and the premium message (cfg.ann) are kept here in
   PUSH_KV under "msgs" and added to /paycfg and /owner/live answers:
     POST /owner/paycfg  -> goes to your code as before; when it says OK, the
                            urg / ann in the saved settings are kept here too
                            (a key set to null removes that message)
     /paycfg, /owner/live -> your code's answer, with urg / ann added
   ===================================================================== */

const PUSH_CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};
const pushJson = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { 'Content-Type': 'application/json', ...PUSH_CORS } });
const PUSH_BATCH = 40; // Cloudflare free plan allows about 50 outside calls per request

const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const b64uStr = s => b64u(new TextEncoder().encode(s));

async function vapidJWT(env, aud) {
  const key = await crypto.subtle.importKey('jwk', JSON.parse(env.VAPID_PRIVATE), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const head = b64uStr(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
  const body = b64uStr(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: env.VAPID_SUB || 'mailto:owner@example.com' }));
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(head + '.' + body));
  return head + '.' + body + '.' + b64u(sig);
}

async function pushOne(env, sub, jwts) {
  const aud = new URL(sub.endpoint).origin;
  if (!jwts[aud]) jwts[aud] = await vapidJWT(env, aud);
  const r = await fetch(sub.endpoint, {
    method: 'POST',
    headers: { TTL: '86400', Urgency: 'high', 'Content-Length': '0', Authorization: `vapid t=${jwts[aud]}, k=${env.VAPID_PUBLIC}` },
  });
  return r.status; // 201 = sent; 404 / 410 = this phone turned notifications off
}

const loadSubs = async env => (await env.PUSH_KV.get('subs', 'json')) || {};
const saveSubs = (env, subs) => env.PUSH_KV.put('subs', JSON.stringify(subs));

async function isOwnerToken(token, request, env, ctx) {
  if (!token) return false;
  const u = new URL(request.url);
  const r = await chordbookApp.fetch(new Request(u.origin + '/owner/live', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token }),
  }), env, ctx);
  if (!r.ok) return false;
  const d = await r.json().catch(() => ({ error: 1 }));
  return !d.error && d.ok !== false;
}

async function handlePush(request, env, ctx, path) {
  if (!env.PUSH_KV || !env.VAPID_PUBLIC || !env.VAPID_PRIVATE) return pushJson({ error: 'PUSH_NOT_SET_UP' }, 501);
  if (path === '/push/key') return pushJson({ key: env.VAPID_PUBLIC });
  const body = await request.json().catch(() => ({}));

  if (path === '/push/sub') {
    const id = String(body.id || '').slice(0, 80), sub = body.sub;
    if (!id || !sub || typeof sub.endpoint !== 'string' || !/^https:\/\//.test(sub.endpoint)) return pushJson({ error: 'bad request' }, 400);
    const subs = await loadSubs(env);
    subs[id] = { endpoint: sub.endpoint, at: Date.now() };
    await saveSubs(env, subs);
    return pushJson({ ok: true });
  }
  if (path === '/push/unsub') {
    const subs = await loadSubs(env);
    if (subs[body.id]) { delete subs[body.id]; await saveSubs(env, subs); }
    return pushJson({ ok: true });
  }
  if (path === '/owner/push') {
    if (!(await isOwnerToken(body.token, request, env, ctx))) return pushJson({ error: 'wrong password' }, 401);
    const subs = await loadSubs(env);
    let ids, next = null;
    if (body.all) {
      const all = Object.keys(subs), from = Math.max(0, body.from | 0);
      ids = all.slice(from, from + PUSH_BATCH);
      if (from + PUSH_BATCH < all.length) next = from + PUSH_BATCH;
    } else ids = (Array.isArray(body.to) ? body.to : []).slice(0, PUSH_BATCH);
    const jwts = {};
    let sent = 0, gone = 0, none = 0;
    await Promise.all(ids.map(async id => {
      const s = subs[id];
      if (!s) { none++; return; }
      try {
        const st = await pushOne(env, s, jwts);
        if (st === 404 || st === 410) { delete subs[id]; gone++; } else if (st < 300) sent++;
      } catch (e) {}
    }));
    if (gone) await saveSubs(env, subs);
    return pushJson({ ok: true, sent, gone, none, next, total: Object.keys(subs).length });
  }
  return pushJson({ error: 'not found' }, 404);
}

// ---- owner messages (urgent message to everyone, premium message) ----
const MSG_KEYS = ['urg', 'ann'];
const loadMsgs = async env => (env.PUSH_KV && await env.PUSH_KV.get('msgs', 'json')) || {};
const cleanMsg = m => (m && typeof m === 'object' && m.id) ? {
  id: String(m.id).slice(0, 40), t: String(m.t || '').slice(0, 120), b: String(m.b || '').slice(0, 1200),
  at: Number(m.at) || Date.now(), ...(Array.isArray(m.to) ? { to: m.to.slice(0, 2000).map(x => String(x).slice(0, 20)) } : {}),
} : null;

// Premium settings your code does not keep (MP3 play, Record, recordings limit, Features switches, owner photo,
// Made by / intro switches) are kept here too, so they stay as the owner saved them.
const PREMX_BOOL = ['mp3', 'rec', 'recs', 'maker', 'intro'];
const loadPremX = async env => (env.PUSH_KV && await env.PUSH_KV.get('premx', 'json')) || null;
function cleanPremX(pc) {
  const x = {};
  for (const k of PREMX_BOOL) if (k in pc) x[k] = !!pc[k];
  if ('freeRecs' in pc) { const n = Math.round(+pc.freeRecs); x.freeRecs = isFinite(n) ? Math.max(0, Math.min(10, n)) : 2; }
  if (pc.off && typeof pc.off === 'object') {
    const off = {};
    for (const [k, v] of Object.entries(pc.off).slice(0, 60)) if (/^[a-z0-9_]{1,20}$/i.test(k) && v && typeof v === 'object') off[k] = { f: !!v.f, p: !!v.p };
    x.off = off;
  }
  if (typeof pc.pic === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(pc.pic) && pc.pic.length < 400000) x.pic = pc.pic;
  return x;
}

// rebuild a JSON answer from your code with extra fields (keeps its status and headers)
async function withFields(res, add) {
  if (!res.ok) return res;
  let d;
  try { d = await res.clone().json(); } catch (e) { return res; }
  if (!d || typeof d !== 'object' || d.error) return res;
  add(d);
  const h = new Headers(res.headers);
  h.delete('content-length');
  h.set('Content-Type', 'application/json');
  return new Response(JSON.stringify(d), { status: res.status, headers: h });
}

async function handleMsgs(request, env, ctx, path) {
  if (path === '/owner/paycfg' && request.method === 'POST') {
    const raw = await request.text();
    const res = await chordbookApp.fetch(new Request(request.url, { method: 'POST', headers: request.headers, body: raw }), env, ctx);
    if (!res.ok) return res;
    let ok = false;
    try { const d = await res.clone().json(); ok = !!d && !d.error && d.ok !== false; } catch (e) { ok = true; }
    let body = {};
    try { body = JSON.parse(raw); } catch (e) {}
    const cfg = body && body.cfg;
    if (ok && cfg && typeof cfg === 'object' && MSG_KEYS.some(k => k in cfg)) {
      const msgs = await loadMsgs(env);
      for (const k of MSG_KEYS) if (k in cfg) { const m = cleanMsg(cfg[k]); if (m) msgs[k] = m; else delete msgs[k]; }
      await env.PUSH_KV.put('msgs', JSON.stringify(msgs));
    }
    if (ok && cfg && typeof cfg === 'object' && cfg.prem && typeof cfg.prem === 'object') await env.PUSH_KV.put('premx', JSON.stringify(cleanPremX(cfg.prem)));
    return res;
  }
  const res = await chordbookApp.fetch(request, env, ctx);
  const [msgs, px] = await Promise.all([loadMsgs(env), loadPremX(env)]);
  if (!MSG_KEYS.some(k => msgs[k]) && !px) return res;
  const addTo = c => {
    for (const k of MSG_KEYS) if (msgs[k]) c[k] = msgs[k];
    if (px) c.prem = Object.assign({}, c.prem || {}, px);
  };
  if (path === '/paycfg') return withFields(res, addTo);
  return withFields(res, d => { if (d.pay && typeof d.pay === 'object') addTo(d.pay); });
}

export default {
  async fetch(request, env, ctx) {
    const path = new URL(request.url).pathname;
    if (path.startsWith('/push/') || path === '/owner/push') {
      if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: PUSH_CORS });
      try { return await handlePush(request, env, ctx, path); }
      catch (e) { return pushJson({ error: String(e && e.message || e) }, 500); }
    }
    if (env.PUSH_KV && request.method !== 'OPTIONS' && (path === '/owner/paycfg' || path === '/paycfg' || path === '/owner/live')) {
      try { return await handleMsgs(request, env, ctx, path); }
      catch (e) { return pushJson({ error: String(e && e.message || e) }, 500); }
    }
    return chordbookApp.fetch(request, env, ctx);
  },
  // keeps a scheduled (cron) job working if your existing code has one
  ...(chordbookApp.scheduled ? { scheduled: (ev, env, ctx) => chordbookApp.scheduled(ev, env, ctx) } : {}),
};
