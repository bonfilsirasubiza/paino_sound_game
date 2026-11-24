# Deploy & Release Checklist — ISHEMA Piano Beatz

This is a static, dependency-free web app. "Deploying" = copying the folder to
any static host.

## 1. Serve locally

```bash
py -3 -m http.server 8000      # from the project root
# open http://localhost:8000/
```

ES modules require `http://` (not `file://`).

## 2. Pre-flight (must pass)

```bash
# Charts valid for all 15 songs × 4 difficulties (0 console errors):
node tools/validate_charts.mjs "http://127.0.0.1:8000/index.html"

# Full autoplay regression:
node tools/headless_test.mjs "http://127.0.0.1:8000/index.html" --wait 5000 \
  --eval "import('/tools/selftest_autoplay.js').then(m=>m.run())"

# No external network at runtime:
node tools/headless_test.mjs "http://127.0.0.1:8000/index.html" --wait 5000 \
  --eval "import('/tools/selftest_net.js').then(m=>m.run())"
```

## 3. Replace placeholders (BLOCKERS)

- [ ] `js/config.js` → `partnerEmail` set to the real inbox, and
      `partnerEmailIsPlaceholder: false`.
- [ ] `js/config.js` → `store.android` / `store.ios` set once published.
- [ ] `js/i18n.js` Kinyarwanda proof-read (see `NEEDS_REVIEW_RW.md`).
- [ ] `js/artists.js` → real, licensed artist names/bios (or keep in-house).

## 4. Regenerate assets (after any icon/art change)

```bash
node tools/make_icons.mjs          # PWA + store icons, feature graphic
node tools/screenshots.mjs          # store screenshots (needs the local server)
```

## 5. Bump the version (so users see the update toast)

1. `js/config.js` → `version`.
2. `sw.js` → `CACHE_VERSION` (and add/remove files in `PRECACHE` if the file
   list changed).
3. `manifest.webmanifest` unchanged unless name/icons change.

## 6. Deploy

Copy the whole folder (excluding `.git`) to the host, e.g.:

- **Any static host** (Netlify / Vercel / GitHub Pages / Nginx / S3+CloudFront).
- **HTTPS is required** for the service worker / PWA install (`localhost` is the
  only exception).
- Set long cache headers for `/icons/*` and `/store/*`; rely on the service
  worker for the app shell.

## 7. Verify after deploy

- [ ] Loads at the public URL; no console errors.
- [ ] Installable (browser shows the install prompt); launches fullscreen.
- [ ] Works in **offline** (DevTools → Network → Offline, reload).
- [ ] `selftest_net.js` reports **no external requests**.
- [ ] Privacy policy is reachable and linked from the store listing.
- [ ] Update toast appears when `CACHE_VERSION` changes.

## 8. Store packaging (Android)

Wrap the PWA as a Trusted Web Activity (Bubblewrap) or WebView, or host as a
PWA on Play via TWA. Assets: `store/icon-512.png`,
`store/feature-graphic-1024x500.png`, `screenshots/*`, and copy in
`store/store-listing.md`.
