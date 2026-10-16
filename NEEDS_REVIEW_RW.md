# Needs Review — Kinyarwanda & Open Questions

The Kinyarwanda strings added in this release were written by a non-native
speaker and **must be proof-read by a native Rwandan speaker before publishing**.
This file lists exactly what to check and the known open items.

## 1. Kinyarwanda strings to review (`js/i18n.js`, `rw` block)

New keys added this release — confirm tone, spelling and naturalness:

`coins, shop, leaderboard, artistPartner, roadmap, artistCard, share, unlock,
unlocked, songLocked, notEnoughCoins, buy, bonus, removeAds, removeAdsDesc,
adsRemoved, payMethods, payMomo, payAirtel, comingSoon, mockPurchaseNotice,
purchaseFail, packSmall, packMedium, packLarge, packHuge, modeLives,
modeClassic, modeLivesHint, modeClassicHint, gameMode, account, playerName,
copy, copied, referralHint, enterCode, redeem, referralAlready, referralInvalid,
privacyPolicy, contactEmail, revenueShare, bundledArtists, songs,
placeholderEmailWarn, shareSongText, shareResultText, shareWhatsapp,
shareInstagram, shareTiktok, shareOpened, linkCopied, shareFail, sponsorTitle,
sponsorText, leaderboardNotice, leaderboardEmpty, updateAvailable, update,
later, close, roadmapItems[]`.

Also review the privacy text in `js/ui.js`: `PRIVACY_RW`.

### Specific wording questions

- **"ISHEMA Piano Beatz"** as a title — confirm the brand reads well in
  Kinyarwanda contexts. ("Ishema" = pride/glory; "Piano Beatz" is kept in
  English.) **[NEEDS REVIEW]**
- The product was previously named **"INJYANA TILES"**; the word "injyana"
  (rhythm/melody) is now used only as an ordinary noun in taglines such as
  "Kina injyana Nyarwanda". **[NEEDS REVIEW]**
- **"Ubuzima"** chosen for the lives mode — confirm it reads naturally as
  "lives/health". **[NEEDS REVIEW]**
- **"Iduka"** for Shop, **"Uduceri"** for coins, **"Koporora"** for Copy —
  confirm colloquial usage. **[NEEDS REVIEW]**
- **"Tumira inshuti"** for referral — confirm it's the natural invite phrase.
- The mode hint uses "Ukubura"/"Kubuza" for miss — confirm.

## 2. Story / artist bios

`js/artists.js` `BIOS` and the demo artist names are **invented placeholders**.
Replace with real, licensed artists before launch. **[NEEDS REVIEW]**

## 3. Contact details

- `CONFIG.partnerEmail` = `abahanzi@example.com` (placeholder, flagged).
- `CONFIG.store.android` / `CONFIG.store.ios` are empty.
**[NEEDS REVIEW — must replace]**

## 4. Design decisions to confirm

- 5 lanes (not 4) — accepted deviation. Confirm with the plan owner.
- Rock-meter no longer fails the run — confirm this matches the intended
  Ubuzima/Classic design.
- Coin prices (RWF) and referral reward (30) are guesses — confirm with the
  business.

## 5. Legal

- `PRIVACY_POLICY.md` is a good-faith draft, not legal advice. Have it reviewed
  before publishing.
- `ARTIST_AGREEMENT_CHECKLIST.md` is a checklist, not a contract.
