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
      await navigator.clipboard.writeText(link);
      return { ok: true, method: 'clipboard', link };
    }
  } catch (e) { /* fall through to legacy path */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = link;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
    return { ok: true, method: 'clipboard-legacy', link };
  } catch (e) {
    return { ok: false, method: 'clipboard', link };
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
