// Keeps the app working without internet.
// 7.0.9.7-25: the app stays as it is on the phone until the person says Yes to an update (Elven, Dec 27). The owner's test version (preview) still takes the newest.
// Offline: uses the saved copy.
// v68.8: the same file runs for the published app and for the owner's test version (the preview folder); each keeps its own
// saved copy ('chordbook-…' and 'cbpv-…') and never removes the other's.
// build 7.0.9.7-43 (import lists in Stage Go Restore everywhere, My list top icons; 42: Song to chords: Creation bar finder, button row fix; 41: Store icon green, cards back into the Store button, Store closes on any other tap, Beta in Apps, My list part + colour, Set list most-used, right handle, dock tap fix; 40: Original key, band save fix, Save list, Sinhala switch fix, lyrics back arrow, metronome box, Store cards opening, band Original pill, small Auto scroll, mic Delete fix, My list colour + swipe picker, Scale name + piano underline, red Stop, BPM from a song, Coming soon, Powered by On / Off, steady Pro tag; 39: AI models with On / Off in Owner → AI: Tuner AI, Beat AI, AI Voice remove; downloaded AI models stay through updates; 38: Beginner sheet top, chords strip, favourites, no Easy Mode, YouTube icon, light mode text; 37: no badges under Options, first screen with Singer, most opened list open, Band Live stands out; 36: full check; 35: Privacy policy in About, owner can edit it; 34: AI Voice remove on the processor first; 33: YouTube button on every sheet, comments and replaced old functions taken out of the app file; before 32: the same Beginner chord-row rule in the PDF, Band Live and the editor; before 31: Beginner sheets show beat bar rows as plain chord columns; before 30: imports add only the parts a song is missing, Compare for the rest; before 29: voice search types first and waits for Search; results as you type in Lyrics and Band Live lyrics search; before 28: AI Voice remove: runtime 1.31.1, graphics chip first, music / voice downloads; before 27: the app picks Normal or Lite for each phone by itself; before 26: imported lists inside one Stage Go Restore folder; before 25: updates only on the person's Yes, the phone keeps its own copy and goes back by itself if a new one does not start, owner Updates place; before 24: imports into one Restore folder, Store opens on the first tap, owner-only AI Voice remove Beta, the AI model kept through updates; before: the next update list: duplicates always ask, delete asks about the other parts, who added it, one song in three places, Creation PDFs, owner Beta and Chord Rules; before: Band Live: Beginner sheets stay Beginner sheets on every phone; before: dock without Store and Learn; own My list list, kept off the backup, scan like Lyrics with parts marked; before: player music rows: every chord at its beat; before: sheet ▶ plays the MP3, music rows in 4 bars on the sheet, Voice slider, one tap sets a line in every chorus; before: Lyrics to chords: repeated parts placed by their music, voice told by its wavering pitch, words light on their first syllable; before: finds the chorus in the song, repeated parts share chords, Live chords button, chords stay over their words): same version, the offline copy refreshes
const VER = 'v709.7';
const PVSCOPE = /\/preview\/$/.test(new URL(self.registration.scope).pathname);
const CACHE = (PVSCOPE ? 'cbpv-' : 'chordbook-') + VER;
const FILES = ['./', './index.html', './manifest.json', './icon-180.png', './icon-192.png', './icon-512.png', './favicon-32.png', './icon-maskable-512.png', './js-logo.png', './js-badge.png', './qrcode.js', './font-notoserifsinhala.woff2', './font-abhayalibre.woff2', './font-yaldevi.woff2', './font-gemunulibre.woff2'];

self.addEventListener('install', e => {
  // 'reload' = skip the phone's browser cache, so a new version never saves an old copy
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(async () => { if (PVSCOPE) return; const p = await caches.open(PIN); if (!(await p.match('./index.html'))) { try { await pinFresh(); } catch (x) {} } }));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  // 7.0.9.7-39: the AI models the phone downloaded ('sg-ai-…') stay through app updates
  const mine = k => PVSCOPE ? k.startsWith('cbpv-') : !k.startsWith('cbpv-') && !k.startsWith('sg-ai');
  e.waitUntil(caches.keys().then(keys =>
    Promise.all(keys.filter(k => mine(k) && k !== CACHE && k !== PIN && k !== 'cb-meta').map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;
  if (!PVSCOPE && url.pathname.includes('/preview/')) return; // the test version is not this app's
  if (url.searchParams.has('u') || url.pathname.endsWith('version.json')) return; // update checks always ask the site itself
  if (/\/privacy(\.html)?$/.test(url.pathname)) return; // 7.0.9.7-35: the privacy policy page opens as its own page, not the app
  const isPage = e.request.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('.html');
  if (isPage && !PVSCOPE) {
    // 7.0.9.7-25 (Elven, Dec 27): the app stays on the version this phone has until the person says Yes to an update.
    // The page comes from the phone's own pinned copy, never straight from the site. If a new copy fails to start three
    // times in a row, the copy before it comes back by itself.
    e.respondWith((async () => {
      const pin = await caches.open(PIN);
      let saved = await pin.match('./index.html');
      if (!saved) { // the first time (or after Reset): from the site, and pinned
        try { const r = await fetch(url.href, { cache: 'no-store', credentials: 'same-origin' }); if (r.ok && /SG_BUILD=\d+/.test(await r.clone().text())) await pinPut(r.clone()); return r; }
        catch (err) { const c = await caches.open(CACHE); return (await c.match('./index.html')) || fetch(e.request); }
      }
      try {
        const m = await caches.open('cb-meta'), tries = +(await metaText(m, '/cb-boot-try')) || 0;
        if (tries >= 3) { const prev = await pin.match('./index.prev.html'); if (prev) { const bad = await pin.match('./index.html'); await pin.put('./index.html', prev.clone()); await pin.delete('./index.prev.html'); await m.put('/cb-rolled', new Response(String(Date.now()))); try { const t = await bad.text(); await m.put('/cb-bad-b', new Response((t.match(/SG_BUILD=(\d+)/) || [])[1] || '')); } catch (x) {} saved = prev; await m.put('/cb-boot-try', new Response('0')); } }
        await m.put('/cb-boot-try', new Response(String((+(await metaText(m, '/cb-boot-try')) || 0) + 1)));
      } catch (err) {}
      return saved;
    })());
    return;
  }
  if (isPage) {
    // network first (fresh, no browser cache). On a weak signal the saved copy opens after 2.5 s
    // (9 s when there is no saved copy yet), and the fresh page is still saved for next time when it arrives.
    // v58 speed: on a very slow (2G) line or with Data Saver on, the saved copy opens at once.
    const net = fetch(url.href, { cache: 'no-store', credentials: 'same-origin' }).then(async res => {
      if (res.ok) { const c = await caches.open(CACHE); await c.put('./index.html', res.clone()); }
      return res;
    });
    e.waitUntil(net.catch(() => {}));
    e.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const saved = (await cache.match('./index.html')) || (await cache.match(e.request, { ignoreSearch: true }));
      try {
        const cn = self.navigator && self.navigator.connection;
        if (saved && cn && (cn.saveData || /(^|-)2g$/.test(cn.effectiveType || ''))) return saved;
        const res = await Promise.race([net, new Promise((_, rej) => setTimeout(() => rej(new Error('slow')), saved ? 2500 : 9000))]);
        if (res.ok) return res.clone();
        throw new Error('HTTP ' + res.status);
      } catch (err) {
        return saved || fetch(e.request);
      }
    })());
    return;
  }
  // pictures and other files: saved copy first; a new ?v= number fetches the new picture
  e.respondWith(caches.open(CACHE).then(c => c.match(e.request)).then(hit => hit || fetch(e.request).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return res;
  }).catch(() => caches.open(CACHE).then(c => c.match(e.request, { ignoreSearch: true })))));
});
// ---- 7.0.9.7-25: the pinned copy of the app, and updates only on the person's Yes ----
const PIN = (PVSCOPE ? 'cbpv-' : 'chordbook-') + 'pin';
async function pinPut(res) { const c = await caches.open(PIN); const old = await c.match('./index.html'); if (old) await c.put('./index.prev.html', old); await c.put('./index.html', res); const m = await caches.open('cb-meta'); await m.put('/cb-boot-try', new Response('0')); }
async function pinFresh() { const r = await fetch('./index.html?u=' + Date.now(), { cache: 'no-store', credentials: 'same-origin' }); if (!r.ok) throw new Error('HTTP ' + r.status);
  const t = await r.clone().text(), b = +((t.match(/SG_BUILD=(\d+)/) || [])[1] || 0); if (!b) throw new Error('not the app'); await pinPut(new Response(t, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })); return b; }
self.addEventListener('message', e => {
  const d = e.data || {}, reply = o => { try { if (e.ports && e.ports[0]) e.ports[0].postMessage(o); } catch (x) {} };
  if (d.t === 'booted') e.waitUntil(caches.open('cb-meta').then(m => m.put('/cb-boot-try', new Response('0'))).then(() => reply({ ok: 1 })));
  else if (d.t === 'apply') e.waitUntil(pinFresh().then(b => reply({ ok: 1, b }), err => reply({ ok: 0, e: String(err && err.message || err) })));
  else if (d.t === 'back') e.waitUntil((async () => { const c = await caches.open(PIN), p = await c.match('./index.prev.html'); if (!p) return reply({ ok: 0 }); const cur = await c.match('./index.html'); await c.put('./index.html', p); if (cur) await c.put('./index.prev.html', cur); reply({ ok: 1 }); })());
  else if (d.t === 'pinned') e.waitUntil((async () => { const c = await caches.open(PIN), r = await c.match('./index.html'), p = await c.match('./index.prev.html'), m = await caches.open('cb-meta');
    const bOf = async x => x ? +(((await x.text()).match(/SG_BUILD=(\d+)/) || [])[1] || 0) : 0;
    reply({ ok: 1, b: await bOf(r), prev: await bOf(p), rolled: +(await metaText(m, '/cb-rolled')) || 0, bad: +(await metaText(m, '/cb-bad-b')) || 0 }); })());
});
// ---- Phone notifications ----
// The push carries no text. The phone asks the server for the owner's latest message
// (cfg.urg for everyone, cfg.ann for picked premium phones) and shows it.
// The app saves this phone's id and server in the 'cb-meta' cache.
const PUSH_SERVER = 'https://cordsbook.elvenart-pvt.workers.dev';
const annKey = id => { let h = 2166136261; for (const ch of String(id || '')) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0; return h.toString(36); };
const metaText = async (m, k) => { const r = await m.match(k); return r ? r.text() : ''; };
self.addEventListener('push', e => {
  e.waitUntil((async () => {
    let title = 'Stage Go', body = 'අලුත් පණිවිඩයක් තියෙනවා. App එක open කරන්න.', tag = 'cb-msg';
    try {
      const meta = await caches.open('cb-meta');
      const id = await metaText(meta, '/cb-id'), srv = (await metaText(meta, '/cb-server')) || PUSH_SERVER;
      const p = await (await fetch(srv + '/paycfg?id=' + encodeURIComponent(id), { cache: 'no-store' })).json();
      const seen = (await metaText(meta, '/cb-pushed')).split(',').filter(Boolean);
      const c = [];
      if (p.urg && p.urg.id) c.push(Object.assign({ k: 'urg' }, p.urg));
      if (p.reg && p.reg.id) c.push(Object.assign({ k: 'reg' }, p.reg)); // owner's phone only: a new registration
      if (p.ann && p.ann.id && p.paid && (!Array.isArray(p.ann.to) || p.ann.to.includes(annKey(id)))) c.push(Object.assign({ k: 'ann' }, p.ann));
      c.sort((a, b) => (b.at || 0) - (a.at || 0));
      const m = c.find(x => !seen.includes(x.id)) || c[0];
      if (m) {
        title = m.k === 'reg' ? '🆕 අලුත් registration එකක්' : (m.k === 'urg' ? '⚠️ ' : '⭐ ') + (m.t || 'Stage Go');
        body = m.k === 'reg' ? String(m.b || '') + ' register වුණා' : String(m.b || '').replace(/^\s*([-*•]|\d+[.)])\s*/gm, '• ').slice(0, 300);
        tag = m.id;
        await meta.put('/cb-pushed', new Response([m.id, ...seen.filter(x => x !== m.id)].slice(0, 10).join(',')));
        // keep it for the bell list in the app, and show the count on the app icon where the phone allows it
        let box = []; try { box = JSON.parse((await metaText(meta, '/cb-inbox')) || '[]'); } catch (e2) {}
        if (!box.some(x => x.id === m.id)) box.unshift({ id: m.id, k: m.k === 'urg' || m.k === 'reg' ? m.k : 'prem', t: m.t || '', b: m.b || '', at: m.at || Date.now() });
        await meta.put('/cb-inbox', new Response(JSON.stringify(box.slice(0, 30))));
        try { if (self.navigator.setAppBadge) await self.navigator.setAppBadge(box.length); } catch (e3) {}
      }
    } catch (err) {}
    await self.registration.showNotification(title, { body, tag, icon: './icon-192.png', badge: './icon-192.png', data: { url: './' } });
  })());
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of all) { if ('focus' in w) return w.focus(); }
    return self.clients.openWindow('./');
  })());
});
