// ---------------------------------------------------------------------------
// Global configuration for ISHEMA Piano Beatz.
// One place for contact details, economy tuning and external links so that a
// non-developer can edit them without touching game code.
// No secrets, no network calls: everything here is published with the app.
// ---------------------------------------------------------------------------

export const CONFIG = {
  appId: 'ishema-piano-beatz',
  appName: 'ISHEMA Piano Beatz',
  version: '2.9.0',

  // --- Artist partnership -------------------------------------------------
  // PLACEHOLDER: real artists / rights holders write to this address to have
  // their music featured. Replace before publishing (see DEPLOY.md).
  partnerEmail: 'abahanzi@example.com', // TODO: replace with the real inbox
  partnerEmailIsPlaceholder: true,

  // --- Referral ("Tumira inshuti") ---------------------------------------
  referralReward: 30,          // coins granted when a friend's code is entered
  referralCodePrefix: 'INJ',

  // --- Ads (mock rewarded) -----------------------------------------------
  rewardedAdCoins: 25,         // coins granted by the mock rewarded ad

  // --- Economy ------------------------------------------------------------
  startingCoins: 0,
  coinsPerStar: 10,            // base reward when a run ends
  coinsPerPerfect: 1,          // bonus per Perfect note (capped)
  coinRewardCap: 120,

  // --- Sharing / store links ---------------------------------------------
  // Resolved at runtime from the current page; safe placeholder for tests.
  get shareBaseUrl() {
    try {
      return location.origin + location.pathname;
    } catch (e) {
      return 'https://ishema.example.com/';
    }
  },
  store: {
    android: '',               // Play Store URL once published
    ios: ''                    // App Store URL once published
  },

  // --- Board scenery ------------------------------------------------------
  // A CC0 photo drawn faintly behind the lanes while playing (local, offline).
  // A faint online SVG accent is drawn on top of it when the network allows;
  // if either fails the board still renders with a procedural silhouette.
  // Local: assets/bg/person.jpg (CC0, credited in songs/credits.json).
  // Online accent: "Gclef.svg" by WarX, public domain (Wikimedia Commons), CORS OK.
  boardBgImage: 'assets/bg/board_player.jpg',
  boardBgImageOld: 'assets/bg/person.jpg',
  boardBgImageWeb: 'https://upload.wikimedia.org/wikipedia/commons/c/ce/Gclef.svg',
  boardBgOpacity: 0.32,
  allowBoardBgNetwork: true,

  // --- Network ------------------------------------------------------------
  // The game must never call the network at runtime. Kept false and asserted
  // by tools/selftest_net.js.
  allowRuntimeNetwork: false,

  // Optional score server endpoint (for example 'https://example.com/api/scores').
  // Leave empty to keep scores on the device only. When set, finished runs are
  // posted in the background and retried later if the server is unavailable
  // (see js/score-sync.js).
  scoreApiUrl: ''
};

// Coin packs shown in the Shop. Prices are display-only for the mock provider.
export const COIN_PACKS = [
  { id: 'coins_50',  coins: 50,  priceRwf: 500,  bonus: 0,   labelKey: 'packSmall' },
  { id: 'coins_150', coins: 150, priceRwf: 1200, bonus: 10,  labelKey: 'packMedium' },
  { id: 'coins_400', coins: 400, priceRwf: 2500, bonus: 40,  labelKey: 'packLarge' },
  { id: 'coins_900', coins: 900, priceRwf: 5000, bonus: 120, labelKey: 'packHuge' }
];

// Removal of ads (one-off purchase).
export const REMOVE_ADS_PRODUCT = { id: 'remove_ads', priceRwf: 3000, labelKey: 'removeAds' };

// VIP membership (mock, display-only price).
export const VIP_PRODUCT = { id: 'vip', priceRwf: 9900, labelKey: 'vip' };

// Payment methods shown besides coin packs / Remove Ads. Clearly marked as
// "Vuba aha / Coming soon" and wired behind the PurchaseProvider interface.
export const PAYMENT_METHODS = [
  { id: 'momo',   labelKey: 'payMomo',   comingSoon: true, icon: 'M' },
  { id: 'airtel', labelKey: 'payAirtel', comingSoon: true, icon: 'A' }
];

export default CONFIG;
