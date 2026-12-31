// ---------------------------------------------------------------------------
// Sharing: Web Share API first, then direct share links.
//   WhatsApp -> wa.me deep link
//   Instagram / TikTok -> no web share intent exists, so we copy the link and
//                         tell the user to paste it in their story/bio.
// All client-side; nothing is uploaded.
// ---------------------------------------------------------------------------

import { CONFIG } from './config.js';

function shareUrl() {
  return CONFIG.shareBaseUrl;
}

// Time limits so a browser that never answers cannot leave the button stuck.
const COPY_TIMEOUT_MS = 900;
const NATIVE_SHARE_TIMEOUT_MS = 1500;

/** Resolve with the promise's value, or {ok:false, method:'timeout'} when it takes too long. */
function withTimeout(promise, ms) {
  return new Promise((resolve) => {
    let done = false;
    const finish = (value) => { if (done) return; done = true; clearTimeout(timer); resolve(value); };
    const timer = setTimeout(() => finish({ ok: false, method: 'timeout' }), ms);
    Promise.resolve(promise).then(finish, (e) => finish({ ok: false, method: 'error', error: e }));
  });
}

export function canNativeShare() {
  return typeof navigator !== 'undefined' && typeof navigator.share === 'function';
}

/** Attempt the native share sheet. Resolves {ok, method}. */
export async function shareNative({ title, text } = {}) {
  if (!canNativeShare()) return { ok: false, method: 'unavailable' };
  try {
    await navigator.share({ title: title || CONFIG.appName, text: text || '', url: shareUrl() });
    return { ok: true, method: 'native' };
  } catch (e) {
    if (e && e.name === 'AbortError') return { ok: false, method: 'cancelled' };
    return { ok: false, method: 'error' };
  }
}

/**
 * Share with the native share sheet when it works. If the sheet is missing,
 * fails, is cancelled, or stays pending, copy the link instead and say so.
 * The copy starts at once, while the tap still counts as a user action, so
 * the clipboard call works on phones too.
 */
export async function shareOrCopy({ title, text } = {}) {
  const message = text || '';
  if (!canNativeShare()) {
    const copied = await copyLink(message);
    return { ...copied, via: 'copy', native: 'unavailable' };
  }
  const copyPromise = copyLink(message).catch(() => ({ ok: false, method: 'clipboard' }));
  const native = await withTimeout(shareNative({ title, text: message }), NATIVE_SHARE_TIMEOUT_MS);
  if (native.ok) return { ok: true, method: 'native', via: 'native' };
  const copied = await copyPromise;
  return { ...copied, via: 'copy', native: native.method };
}

/** Open WhatsApp with a pre-filled message. */
export function whatsappShare(text) {
  const url = 'https://wa.me/?text=' + encodeURIComponent((text || CONFIG.appName) + ' ' + shareUrl());
  try { window.open(url, '_blank', 'noopener'); return { ok: true, method: 'whatsapp' }; }
  catch (e) { return { ok: false, method: 'whatsapp' }; }
}

/** Copy the link to the clipboard (fallback for Instagram / TikTok). */
export async function copyLink(extraText = '') {
  const link = extraText ? extraText + ' ' + shareUrl() : shareUrl();
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      const r = await withTimeout(
        Promise.resolve(navigator.clipboard.writeText(link)).then(() => ({ ok: true })),
        COPY_TIMEOUT_MS
      );
      if (r.ok) return { ok: true, method: 'clipboard', link };
    }
  } catch (e) { /* fall through to legacy path */ }
  let ta = null;
  try {
    ta = document.createElement('textarea');
    ta.value = link;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '0';
    ta.style.left = '-9999px';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    try { ta.setSelectionRange(0, link.length); } catch (e) { /* not supported */ }
    document.execCommand('copy');
    return { ok: true, method: 'clipboard-legacy', link };
  } catch (e) {
    return { ok: false, method: 'clipboard', link };
  } finally {
    if (ta && ta.parentNode) ta.parentNode.removeChild(ta);
  }
}

/** Result-specific share text. */
export function resultShareText(results, i18nT) {
  const song = results && results.song ? results.song.title : '';
  const stars = results && results.stars ? results.stars : 0;
  const score = results && results.score ? results.score : 0;
  const starStr = '\u2605'.repeat(stars);
  const t = i18nT || ((k) => k);
  return t('shareResultText', { song, stars: starStr, score });
}
