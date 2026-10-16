// ---------------------------------------------------------------------------
// PurchaseProvider interface + a mock implementation.
//
// The whole shop talks to the active provider through this interface, so a real
// MoMo / Airtel Money / Play Billing integration can be dropped in later
// WITHOUT touching the UI. The mock provider contains no payment code and no
// network calls: it resolves locally after a short delay.
// ---------------------------------------------------------------------------

import { COIN_PACKS, REMOVE_ADS_PRODUCT, VIP_PRODUCT, PAYMENT_METHODS } from './config.js';

/**
 * Contract every provider must satisfy.
 */
export class PurchaseProvider {
  /** @returns {boolean} whether a provider is available in this environment */
  isAvailable() { throw new Error('not implemented'); }

  /** @returns {Array<{id:string, kind:string, coins:number, priceRwf:number, labelKey:string}>} */
  getProducts() { throw new Error('not implemented'); }

  /**
   * Attempt to buy a product.
   * @param {string} productId
   * @param {{method?:string}} opts
   * @returns {Promise<{ok:boolean, coins?:number, removeAds?:boolean, method?:string, message?:string, mock?:boolean}>}
   */
  async purchase(productId, opts = {}) { throw new Error('not implemented'); }

  /** Payment methods offered (with a comingSoon flag where relevant). */
  getPaymentMethods() { return PAYMENT_METHODS; }
}

/**
 * Local, offline mock. Used everywhere in this build.
 * It never contacts the network and never charges anything.
 */
export class MockPurchaseProvider extends PurchaseProvider {
  constructor() {
    super();
    this._products = [
      ...COIN_PACKS.map((p) => ({
        id: p.id, kind: 'coins', coins: p.coins + (p.bonus || 0),
        baseCoins: p.coins, bonus: p.bonus || 0, priceRwf: p.priceRwf, labelKey: p.labelKey
      })),
      { id: REMOVE_ADS_PRODUCT.id, kind: 'removeAds', coins: 0, priceRwf: REMOVE_ADS_PRODUCT.priceRwf, labelKey: REMOVE_ADS_PRODUCT.labelKey },
      { id: VIP_PRODUCT.id, kind: 'vip', coins: 0, priceRwf: VIP_PRODUCT.priceRwf, labelKey: VIP_PRODUCT.labelKey }
    ];
  }

  isAvailable() { return true; }

  getProducts() { return this._products.filter((p) => p.kind === 'coins'); }

  getRemoveAdsProduct() { return this._products.find((p) => p.kind === 'removeAds'); }

  getVipProduct() { return this._products.find((p) => p.kind === 'vip'); }

  async purchase(productId, opts = {}) {
    const method = opts.method || 'mock';
    const methodDef = PAYMENT_METHODS.find((m) => m.id === method);
    if (methodDef && methodDef.comingSoon) {
      return { ok: false, method, comingSoon: true, message: 'comingSoon', mock: true };
    }
    const product = this._products.find((p) => p.id === productId);
    if (!product) return { ok: false, message: 'unknownProduct', mock: true };
    // Simulate a short local "processing" delay (no network).
    await new Promise((r) => setTimeout(r, 280));
    if (product.kind === 'removeAds') return { ok: true, removeAds: true, method, mock: true };
    if (product.kind === 'vip') return { ok: true, vip: true, method, mock: true };
    return { ok: true, coins: product.coins, method, productId, mock: true };
  }
}

// Active provider. Swap this line to plug in a real one later.
export const purchase = new MockPurchaseProvider();
export default purchase;
