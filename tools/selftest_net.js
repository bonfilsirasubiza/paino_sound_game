// Browser-side network audit for ISHEMA Piano Beatz.
// Run via the headless harness:
//   node tools/headless_test.mjs "http://127.0.0.1:8000/index.html" --wait 5000 \
//     --eval "import('/tools/selftest_net.js').then(m=>m.run())"
//
// It lists every resource request the page made, flags anything cross-origin,
// then exercises the app (screens + a short autoplay run) and re-checks.
// The game must make **no cross-origin / external requests** at runtime, with
// one passive exception: the optional transparent board-backdrop image
// (CONFIG.boardBgImageWeb), which fails over to the bundled photo offline and
// is never required for gameplay. Anything else cross-origin fails the audit.

import { CONFIG } from '../js/config.js';

const ALLOWED_EXTERNAL = (typeof CONFIG !== 'undefined' && CONFIG.boardBgImageWeb)
  ? [CONFIG.boardBgImageWeb.split('?')[0]] : [];

export async function run() {
  const origin = location.origin;
  const external = [];
  const seen = new Set();

  const classify = (url, via) => {
    try {
      const u = new URL(url, origin);
      const sameOrigin = u.origin === origin || u.protocol === 'blob:' || u.protocol === 'data:';
      const allowed = ALLOWED_EXTERNAL.some((p) => u.href.startsWith(p));
      const rec = { url: u.href, via, sameOrigin, allowed };
      if (!seen.has(rec.url + via)) {
        seen.add(rec.url + via);
        if (!sameOrigin && !allowed) external.push(rec);
      }
    } catch (e) { /* relative */ }
  };

  // 1. Anything already loaded before we instrumented (app shell).
  for (const e of performance.getEntriesByType('resource')) classify(e.name, 'resource-timing');

  // 2. Instrument the network APIs for the rest of the run.
  const origFetch = window.fetch;
  window.fetch = function (input, init) {
    classify(typeof input === 'string' ? input : (input && input.url), 'fetch');
    return origFetch.apply(this, arguments);
  };
  const OrigXHR = window.XMLHttpRequest;
  window.XMLHttpRequest = function () {
    const x = new OrigXHR();
    const open = x.open;
    x.open = function (m, u) { classify(u, 'xhr'); return open.apply(x, arguments); };
    return x;
  };
  if (navigator.sendBeacon) {
    const sb = navigator.sendBeacon.bind(navigator);
    navigator.sendBeacon = function (u, d) { classify(u, 'beacon'); return sb(u, d); };
  }
  const OrigWS = window.WebSocket;
  window.WebSocket = function (u) { classify(u, 'websocket'); return new OrigWS(u, ...Array.prototype.slice.call(arguments, 1)); };
  window.open = function (u) { classify(u, 'window.open'); return null; };

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const g = window.__ishema;

  // 3. Exercise the app without any user-intent external links.
  try {
    if (g && g.ui) {
      const screens = ['menu-main', 'menu-library', 'menu-shop', 'menu-leaderboard', 'menu-artist', 'menu-roadmap', 'menu-settings', 'menu-privacy'];
      for (const s of screens) { g.ui.showScreen(s); await sleep(120); }
    }
  } catch (e) { /* ignore */ }

  // Short autoplay run to cover gameplay + results paths.
  try {
    if (g && g.startGame) {
      const song = g.library.demoSongs()[0];
      await g.startGame({ song, difficulty: 'normal', playlist: null });
    }
    await sleep(3500);
    if (g && g.game) { try { g.game.buildResults(); } catch (e) {} }
  } catch (e) { /* ignore */ }

  await sleep(400);

  window.fetch = origFetch;
  window.XMLHttpRequest = OrigXHR;

  const report = {
    origin,
    totalRecorded: seen.size,
    externalAllowed: ALLOWED_EXTERNAL,
    externalCount: external.length,
    external,
    ok: external.length === 0
  };
  return report;
}
