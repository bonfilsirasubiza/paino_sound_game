# 05 — Monetization

> **This release takes no money.** Everything in the Shop is a **local mock**:
> no payment SDK, no network, no card/PIN data. The provider interface is ready
> so a real integration can be dropped in later.

## Provider architecture

`js/purchase.js` defines `PurchaseProvider` (interface) and
`MockPurchaseProvider` (active). The UI (`js/ui.js` `buildShop`, `doPurchase`)
only ever talks to the active provider, so swapping in a real one does **not**
touch the UI.

```
PurchaseProvider
  isAvailable()
  getProducts()
  purchase(productId, {method})
  getPaymentMethods()
MockPurchaseProvider  → resolves locally after a 280 ms delay
purchase (singleton)  → the active provider
```

## Products (`js/config.js`)

Coin packs (`COIN_PACKS`) — display prices in RWF:

| id | coins | bonus | price (RWF) |
| --- | --- | --- | --- |
| coins_50 | 50 | — | 500 |
| coins_150 | 150 | +10 | 1 200 |
| coins_400 | 400 | +40 | 2 500 |
| coins_900 | 900 | +120 | 5 000 |

Remove Ads (`REMOVE_ADS_PRODUCT`) — one-off, 3 000 RWF.

Payment methods shown disabled as **“Vuba aha / Coming soon”**
(`PAYMENT_METHODS`): **MTN MoMo**, **Airtel Money**.

## Coins economy

- Coins are earned by playing (`js/progress.js` `grantRunReward`), by the
  **referral** program (doc 06), and — later — from packs.
- **Spending**: unlocking songs with a non-zero `unlockPrice` (`unlockSong`).
  The first three demos are free; the rest cost 120–250 coins.
- Coins, unlocks, ads-removed and VIP are stored **locally**
  (`injyana_progress_v1`).

## What a real integration must do

1. Implement `PurchaseProvider` with the store/MoMo SDK.
2. Replace the `purchase` singleton export in `js/purchase.js`.
3. Flip the relevant `comingSoon: false` in `PAYMENT_METHODS`.
4. Verify purchases app-side and call `progress.addCoins` /
   `progress.markAdsRemoved`.
5. Keep prices/PII out of the repo; never log payment data.

The Shop shows the notice `mockPurchaseNotice` making the mock status explicit
to users.
