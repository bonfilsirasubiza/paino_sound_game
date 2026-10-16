// ---------------------------------------------------------------------------
// AdProvider interface + a mock rewarded-ad implementation.
//
// The game never shows real ads. This stub lets the UI exercise the rewarded
// flow offline; a real SDK (AdMob / AppLovin) can replace MockAdProvider
// without touching the shop UI. No network calls are made here.
// ---------------------------------------------------------------------------

import { CONFIG } from './config.js';

/** Contract every ad provider must satisfy. */
export class AdProvider {
  /** @returns {boolean} whether rewarded ads can be shown here */
  isAvailable() { throw new Error('not implemented'); }
  /**
   * Show a rewarded ad.
   * @returns {Promise<{ok:boolean, reward:'coins', amount:number, mock:boolean}>}
   */
  async showRewarded() { throw new Error('not implemented'); }
}

/** Offline mock: resolves instantly with a fixed coin reward. */
export class MockAdProvider extends AdProvider {
  constructor() { super(); this._lastShown = 0; }
  isAvailable() { return true; }
  async showRewarded() {
    // simple client-side cooldown so the button cannot be spammed
    const now = Date.now();
    if (now - this._lastShown < 15000) {
      return { ok: false, reason: 'cooldown', mock: true, reward: 'coins', amount: 0 };
    }
    this._lastShown = now;
    await new Promise((r) => setTimeout(r, 500)); // simulated ad playback
    return { ok: true, reward: 'coins', amount: CONFIG.rewardedAdCoins, mock: true };
  }
}

export const ads = new MockAdProvider();
export default ads;
