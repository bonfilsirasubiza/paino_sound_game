import { C } from './tokens.js';
import * as i18n from './i18n.js';
import * as storage from './storage.js';
import * as library from './library.js';
import * as audio from './audio.js';
import * as editor from './editor.js';
import * as input from './input.js';
import * as progress from './progress.js';
import * as share from './share.js';
import * as artists from './artists.js';
import { purchase } from './purchase.js';
import { ads } from './ads.js';
import { CONFIG, COIN_PACKS, PAYMENT_METHODS } from './config.js';
import { createMascot } from './mascot.js';
import { setMood, getMood, moodFromResults, PLAYER_MOODS, MOOD_META, getMoodColor, moodLabelKey, mascotMoodFor, recommendProfile } from './emotion.js';
import { pop, countUp, setReducedMotion, prefersReducedMotion } from './motion.js';
import * as appearance from './appearance.js';
import { ACCENTS, ACCENT_SETS, TEXT_SIZES, MODE_BG } from './appearance.js';
import { ensureReadable } from './contrast.js';
import { travelTimeFor } from './render.js';

let settings = null;
let callbacks = {};
let root = null;
let dom = {};
let filter = { tab: 'all', genre: 'all', query: '', sort: 'default' };
let selectedSong = null;
let homeIndex = 0;
let currentPlaylist = null;
let toastTimer = null;
let currentScreen = 'menu-main';
let importTimingSong = null;
let importTimingReq = 0;

const SHELL_TITLES = {
  'menu-main': 'appName',
  'menu-library': 'navLibrary',
  'menu-import': 'import',
  'menu-editor': 'editor',
  'menu-settings': 'navSettings',
  'menu-calibration': 'calibration',
  'menu-howtoplay': 'howToPlay',
  'menu-shop': 'navShop',
  'menu-roadmap': 'roadmap',
  'menu-leaderboard': 'navLeaderboard',
  'menu-artist': 'artist',
  'menu-team': 'team',
  'menu-privacy': 'privacyPolicy',
  'menu-achievements': 'achievements',
  'menu-profile': 'navProfile',
  'menu-daily': 'dailyReward',
  'menu-stats': 'stats'
};

const NAV_ITEMS = [
  { id: 'menu-main', key: 'navHome', icon: 'home', go: () => goMain() },
  { id: 'menu-library', key: 'navLibrary', icon: 'library', go: () => goLibrary() },
  { id: 'menu-achievements', key: 'navAchievements', icon: 'trophy', go: () => goAchievements() },
  { id: 'menu-profile', key: 'navProfile', icon: 'user', go: () => goProfile() },
  { id: 'menu-more', key: 'navMore', icon: 'more', go: () => openMoreSheet() }
];

const TOP_LINKS = [
  { id: 'menu-library', key: 'navMusic', icon: 'library', go: () => goLibrary() },
  { id: 'menu-shop', key: 'navShop', icon: 'shop', go: () => goShop() },
  { id: 'menu-leaderboard', key: 'navLeaderboard', icon: 'trophy', go: () => goLeaderboard() },
  { id: 'menu-settings', key: 'navSettings', icon: 'gear', go: () => goSettings() }
];

const PRIMARY_SCREENS = ['menu-main', 'menu-library', 'menu-achievements', 'menu-profile', 'menu-shop', 'menu-leaderboard', 'menu-settings', 'menu-daily'];

function el(tag, props = {}, children = []) {
  const e = document.createElement(tag);
  for (const k in props) {
    if (k === 'class') e.className = props[k];
    else if (k === 'style' && typeof props[k] === 'object') Object.assign(e.style, props[k]);
    else if (k === 'text') e.textContent = props[k];
    else if (k === 'html') e.innerHTML = props[k];
    else if (k.startsWith('on') && typeof props[k] === 'function') e.addEventListener(k.slice(2).toLowerCase(), props[k]);
    else if (k === 'dataset') Object.assign(e.dataset, props[k]);
    else if (props[k] === true) e.setAttribute(k, '');
    else if (props[k] !== false && props[k] != null) e.setAttribute(k, props[k]);
  }
  const kids = Array.isArray(children) ? children : [children];
  for (const c of kids) {
    if (c == null) continue;
    if (typeof c === 'string') e.appendChild(document.createTextNode(c));
    else e.appendChild(c);
  }
  return e;
}

function clear(e) { while (e.firstChild) e.removeChild(e.firstChild); }

function buildShell() {
  const back = el('button', { type: 'button', class: 'tb-btn tb-back', html: ICONS.back, 'aria-label': i18n.t('back'), onClick: () => {
    if (currentScreen === 'menu-editor') { editor.close(); showScreen('menu-library'); refreshLibrary(); return; }
    goMain();
  } });
  const logo = el('button', {
    type: 'button', class: 'tb-logo', 'aria-label': i18n.t('gameTitle'),
    onClick: () => goMain()
  }, [
    el('span', { class: 'tb-logo-mark', html: ICONS.library, 'aria-hidden': 'true' }),
    el('span', { class: 'tb-logo-div', 'aria-hidden': 'true' }),
    el('span', { class: 'tb-logo-text' }, [
      el('span', { class: 'tb-logo-name', text: 'ISHEMA' }),
      el('span', { class: 'tb-logo-tag', text: i18n.t('tagline') })
    ])
  ]);
  const title = el('div', { class: 'tb-title' });
  const links = el('nav', { class: 'tb-links', 'aria-label': i18n.t('mainNav') });
  const linkBtns = TOP_LINKS.map((item) => {
    const label = el('span', { class: 'tb-link-label', text: i18n.t(item.key) });
    const button = el('button', {
      type: 'button', class: 'tb-link', dataset: { screen: item.id }, title: i18n.t(item.key), onClick: item.go
    }, [el('span', { class: 'tb-link-icon', html: ICONS[item.icon], 'aria-hidden': 'true' }), label]);
    links.appendChild(button);
    return { item, button, label };
  });
  const bar = el('header', { id: 'app-topbar', class: 'app-topbar' }, [back, logo, title, links]);
  root.insertBefore(bar, root.firstChild);

  const nav = el('nav', { id: 'app-bottomnav', class: 'app-bottomnav', 'aria-label': i18n.t('mainNav') });
  const buttons = NAV_ITEMS.map((item) => {
    const label = el('span', { class: 'bn-label' });
    const button = el('button', {
      type: 'button',
      class: 'bottom-nav-btn',
      dataset: { screen: item.id },
      onClick: item.go
    }, [el('span', { class: 'bn-icon', html: ICONS[item.icon], 'aria-hidden': 'true' }), label]);
    nav.appendChild(button);
    return { item, button, label };
  });
  root.appendChild(nav);

  dom.topbar = bar;
  dom.topbarBack = back;
  dom.topbarLogo = logo;
  dom.topbarTitle = title;
  dom.topLinks = linkBtns;
  dom.bottomnav = nav;
  dom.navButtons = buttons;
}

function syncShell(id) {
  currentScreen = id;
  const shelled = Object.prototype.hasOwnProperty.call(SHELL_TITLES, id);
  const navIds = NAV_ITEMS.map((n) => n.id);
  const primary = PRIMARY_SCREENS.includes(id);
  dom.topbar.hidden = !shelled;
  dom.bottomnav.hidden = !navIds.includes(id);
  document.body.dataset.shell = shelled ? 'on' : 'off';
  document.body.dataset.bottombar = navIds.includes(id) ? 'on' : 'off';
  document.body.dataset.primary = primary ? 'on' : 'off';
  dom.topbarBack.hidden = !shelled || primary;
  dom.topbarBack.setAttribute('aria-label', i18n.t('back'));
  dom.topbarLogo.hidden = !shelled || !primary;
  dom.topbarLogo.classList.toggle('active', id === 'menu-main');
  dom.topbarTitle.hidden = !shelled || primary;
  dom.topbarTitle.textContent = (!shelled || primary) ? '' : i18n.t(SHELL_TITLES[id]);
  dom.topLinks.forEach(({ item, button, label }) => {
    const text = i18n.t(item.key);
    label.textContent = text;
    button.title = text;
    const active = id === item.id;
    button.classList.toggle('active', active);
    if (active) button.setAttribute('aria-current', 'page'); else button.removeAttribute('aria-current');
  });
  dom.navButtons.forEach(({ item, button, label }) => {
    const text = i18n.t(item.key);
    label.textContent = text;
    button.classList.toggle('active', id === item.id);
    button.setAttribute('aria-label', text);
    if (id === item.id) button.setAttribute('aria-current', 'page'); else button.removeAttribute('aria-current');
  });
}

function isOnline() { return typeof navigator === 'undefined' || navigator.onLine !== false; }

function syncOnlineStatus() {
  document.querySelectorAll('.hp-status').forEach((node) => {
    const on = isOnline();
    node.classList.toggle('is-online', on);
    node.classList.toggle('is-offline', !on);
    const lab = node.querySelector('.hp-status-label');
    if (lab) lab.textContent = i18n.t(on ? 'online' : 'offline');
  });
  document.querySelectorAll('.hp-avatar-wrap').forEach((node) => {
    node.classList.toggle('is-online', isOnline());
    node.classList.toggle('is-offline', !isOnline());
  });
}


function stateView(kind, titleKey, bodyKey, action) {
  const view = el('div', { class: 'state-view state-' + kind });
  view.appendChild(el('div', { class: 'state-icon', html: kind === 'error' ? ICONS.warning : ICONS.library }));
  view.appendChild(el('div', { class: 'state-title', text: i18n.t(titleKey) }));
  if (bodyKey) view.appendChild(el('div', { class: 'state-body', text: i18n.t(bodyKey) }));
  if (action) view.appendChild(el('button', { class: 'btn small', text: i18n.t(action.labelKey), onClick: action.onClick }));
  return view;
}

// ---------------------------------------------------------------------------
// Shared interactive card (Home, Isomero, Shop, ...).
// Pointer spotlight, gentle 3D tilt, press ripple, hover lift, focus ring,
// idle icon micro-animation, pop-in badges, optional progress ring, long-press
// quick actions, haptics. CSS lives in css/ishema-ui.css (.icard ...).
// ---------------------------------------------------------------------------

function tick() { if (navigator.vibrate) { try { navigator.vibrate(8); } catch (e) {} } }

export const ICONS = {
  home:    '<svg viewBox="0 0 24 24" class="ic"><path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/></svg>',
  back:    '<svg viewBox="0 0 24 24" class="ic"><path d="M20 12H4"/><path d="M11 5l-7 7 7 7"/></svg>',
  warning: '<svg viewBox="0 0 24 24" class="ic"><path d="M12 3l10 18H2Z"/><path d="M12 9v5M12 17h.01"/></svg>',
  library: '<svg viewBox="0 0 24 24" class="ic ic-note"><path d="M9 18V6l10-2v12"/><circle cx="6" cy="18" r="3"/><circle cx="16" cy="16" r="3"/></svg>',
  shop:    '<svg viewBox="0 0 24 24" class="ic ic-bounce"><path d="M4 7h16l-1.5 12H5.5L4 7Z"/><path d="M8 7a4 4 0 0 1 8 0"/></svg>',
  trophy:  '<svg viewBox="0 0 24 24" class="ic ic-shine"><path d="M7 4h10v4a5 5 0 0 1-10 0V4Z"/><path d="M7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3M10 18h4M9 20h6"/></svg>',
  reward:  '<svg viewBox="0 0 24 24" class="ic ic-flame"><path d="M12 3c2 4 4 5 4 9a4 4 0 0 1-8 0c0-4 2-5 4-9Z"/><path d="M12 21a4 4 0 0 0 4-4"/></svg>',
  achieve: '<svg viewBox="0 0 24 24" class="ic ic-spin"><circle cx="12" cy="12" r="8"/><path d="M12 8l1.4 2.9 3 .4-2.2 2.1.6 3-2.8-1.5-2.8 1.5.6-3-2.2-2.1 3-.4Z"/></svg>',
  gear:    '<svg viewBox="0 0 24 24" class="ic ic-turn"><circle cx="12" cy="12" r="3.2"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/></svg>',
  more:    '<svg viewBox="0 0 24 24" class="ic"><circle cx="6" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="18" cy="12" r="1.6"/></svg>',
  flame:   '<svg viewBox="0 0 24 24" class="ic ic-flame"><path d="M12 3c2 4 4 5 4 9a4 4 0 0 1-8 0c0-4 2-5 4-9Z"/></svg>',
  star:    '<svg viewBox="0 0 24 24" class="ic ic-spin"><path d="M12 3l2.6 5.6 6.1.7-4.5 4.1 1.2 6L12 16.9 6.6 19.4l1.2-6L3.3 9.3l6.1-.7Z"/></svg>',
  play:    '<svg viewBox="0 0 24 24" class="ic"><path d="M8 5l11 7-11 7Z"/></svg>',
  heart:   '<svg viewBox="0 0 24 24" class="ic ic-bounce"><path d="M12 20s-7-4.4-7-9.3A3.7 3.7 0 0 1 12 8a3.7 3.7 0 0 1 7 2.7C19 15.6 12 20 12 20Z"/></svg>',
  user:    '<svg viewBox="0 0 24 24" class="ic"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/></svg>'
};

// Inline icons for the Library page and the selected-song controls.
// They inherit colour and stroke from CSS (.lib-ico svg, .lib-head-ico svg).
const LIB_ICO = {
  note: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18V6l10-2v12"/><circle cx="6" cy="18" r="3"/><circle cx="16" cy="16" r="3"/></svg>',
  search: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/></svg>',
  grid: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1.6"/><rect x="14" y="3" width="7" height="7" rx="1.6"/><rect x="3" y="14" width="7" height="7" rx="1.6"/><rect x="14" y="14" width="7" height="7" rx="1.6"/></svg>',
  sort: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4v16M8 4L4.5 7.5M8 4l3.5 3.5M16 20V4M16 20l-3.5-3.5M16 20l3.5-3.5"/></svg>',
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5l11 7-11 7Z" fill="currentColor" stroke="none"/></svg>',
  easy: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="14" width="4" height="6" rx="1" fill="currentColor" stroke="none"/><rect x="10" y="10" width="4" height="10" rx="1" fill="currentColor" stroke="none"/><rect x="16" y="5" width="4" height="15" rx="1" fill="currentColor" stroke="none"/></svg>',
  normal: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12h3l2-6 3 12 3-14 3 16 2-8h4"/></svg>',
  hard: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 2L5 13h6l-1 9 8-12h-6Z" fill="currentColor" stroke="none"/></svg>',
  expert: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 18L2 7l5.5 4L12 4l4.5 7L22 7l-2 11Z" fill="currentColor" stroke="none"/></svg>',
  headphones: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="13" width="4.5" height="7" rx="2"/><rect x="16.5" y="13" width="4.5" height="7" rx="2"/></svg>',
  target: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none"/></svg>',
  pencil: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1-5L16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 2Z"/><path d="M14.5 5.5l3 3"/></svg>',
  chart: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="13" width="4" height="7" rx="1" fill="currentColor" stroke="none"/><rect x="10" y="8" width="4" height="12" rx="1" fill="currentColor" stroke="none"/><rect x="16" y="4" width="4" height="16" rx="1" fill="currentColor" stroke="none"/><path d="M3 20h18"/></svg>',
  share: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="6" cy="12" r="2.4"/><circle cx="17" cy="6" r="2.4"/><circle cx="17" cy="18" r="2.4"/><path d="M8.2 10.8l6.6-3.6M8.2 13.2l6.6 3.6"/></svg>',
  heart: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7-4.4-7-9.3A3.7 3.7 0 0 1 12 8a3.7 3.7 0 0 1 7 2.7C19 15.6 12 20 12 20Z"/></svg>',
  import: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 20h14"/></svg>'
};

// Import icon for the Home pill (draws its own stroke so it needs no lib CSS).
const HOME_IMPORT_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 20h14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

export function iconSVG(name) { return ICONS[name] || ICONS.more; }

const CROWN_SVG = '<svg viewBox="0 0 64 44" aria-hidden="true"><defs><linearGradient id="ishemaCrown" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="rgb(108,194,255)"/><stop offset="1" stop-color="rgb(7,85,232)"/></linearGradient></defs><path d="M8 34 L4 13 L19 23 L32 4 L45 23 L60 13 L56 34 Z" fill="url(#ishemaCrown)" stroke="rgb(10,63,196)" stroke-width="2.4" stroke-linejoin="round"/><circle cx="4" cy="12" r="4.4" fill="rgb(108,194,255)" stroke="rgb(10,63,196)" stroke-width="1.6"/><circle cx="32" cy="4" r="5" fill="rgb(108,194,255)" stroke="rgb(10,63,196)" stroke-width="1.6"/><circle cx="60" cy="12" r="4.4" fill="rgb(108,194,255)" stroke="rgb(10,63,196)" stroke-width="1.6"/><rect x="8" y="33" width="48" height="6" rx="3" fill="rgb(7,85,232)"/></svg>';
const BULB_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2v.1h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3Z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>';

// Pointer tilt for a card: sets --rx / --ry / --sx / --sy (read by css/ui-3d.css).
function attachTilt(node) {
  let rect = null;
  const onMove = (e) => {
    if (prefersReducedMotion() || document.body.classList.contains('reduce-fx')) return;
    if (!rect) rect = node.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    if (px < 0 || px > 1 || py < 0 || py > 1) return;
    node.style.setProperty('--sx', (px * 100) + '%');
    node.style.setProperty('--sy', (py * 100) + '%');
    node.style.setProperty('--ry', ((px - 0.5) * 5).toFixed(2) + 'deg');
    node.style.setProperty('--rx', ((0.5 - py) * 5).toFixed(2) + 'deg');
  };
  const reset = () => {
    rect = null;
    node.style.setProperty('--rx', '0deg');
    node.style.setProperty('--ry', '0deg');
    node.classList.remove('pressing');
  };
  node.addEventListener('pointermove', onMove);
  node.addEventListener('pointerenter', (e) => { rect = node.getBoundingClientRect(); onMove(e); });
  node.addEventListener('pointerleave', reset);
  node.addEventListener('pointercancel', reset);
  return { reset, getRect: () => rect || node.getBoundingClientRect() };
}

// ---------------------------------------------------------------------------
// createCard({ variant, icon, title, subtitle, badge, ring, mood, onClick,
//              onLongPress, quickActions, index, className, children })
// ---------------------------------------------------------------------------
export function createCard(opts = {}) {
  const {
    variant = 'tile', icon, title, subtitle, badge, ring,
    mood, onClick, onLongPress, quickActions = [], index = 0, className = '', children = []
  } = opts;

  const card = el('button', {
    type: 'button',
    class: `icard icard-${variant} ${className}`.trim(),
    style: { '--i': String(index) },
    'data-mood': mood || ''
  });
  card.style.animationDelay = (index * 60) + 'ms';

  const glow = el('span', { class: 'icard-glow' });
  card.appendChild(glow);

  if (icon) {
    const ic = el('span', { class: 'icard-icon', html: iconSVG(icon) });
    card.appendChild(ic);
  }
  const body = el('span', { class: 'icard-body' });
  if (title != null) body.appendChild(el('span', { class: 'icard-title', text: title }));
  if (subtitle != null) body.appendChild(el('span', { class: 'icard-sub', text: subtitle }));
  card.appendChild(body);

  if (ring && ring.value != null) {
    const pct = Math.max(0, Math.min(100, ring.value));
    const r = 15, c = 2 * Math.PI * r;
    card.appendChild(el('span', {
      class: 'icard-ring',
      html: `<svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="${r}" class="ring-bg"/>` +
        `<circle cx="18" cy="18" r="${r}" class="ring-fg" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${(c * (1 - pct / 100)).toFixed(1)}"/></svg>`
    }));
  }
  if (badge != null && badge !== '') {
    card.appendChild(el('span', { class: 'icard-badge pop', text: String(badge) }));
  }
  (Array.isArray(children) ? children : [children]).forEach((c) => { if (c) card.appendChild(c); });

  const tilt = attachTilt(card);

  if (mood) {
    const col = getMoodColor(mood);
    if (col) {
      card.style.setProperty('--icard-mood', col);
      card.appendChild(el('span', { class: 'icard-mood-stripe' }));
    }
  }

  card.addEventListener('pointerdown', (e) => {
    card.classList.add('pressing');
    tick();
    if (!prefersReducedMotion()) {
      const rp = el('span', { class: 'icard-ripple' });
      const r = tilt.getRect();
      if (r) {
        rp.style.left = (e.clientX - r.left) + 'px';
        rp.style.top = (e.clientY - r.top) + 'px';
      }
      card.appendChild(rp);
      setTimeout(() => rp.remove(), 620);
    }
  });
  const up = () => card.classList.remove('pressing');
  card.addEventListener('pointerup', up);
  card.addEventListener('pointercancel', up);

  if (onLongPress || quickActions.length) {
    let lp = 0;
    card.addEventListener('pointerdown', () => {
      lp = setTimeout(() => {
        card.classList.add('lp-fired');
        tick();
        if (onLongPress) onLongPress(card);
        else openQuickActions(card, quickActions);
      }, 480);
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => card.addEventListener(ev, () => clearTimeout(lp)));
  }

  if (onClick) {
    card.addEventListener('click', (e) => {
      if (card.classList.contains('lp-fired')) { card.classList.remove('lp-fired'); return; }
      onClick(e);
    });
  }
  return card;
}

export function openQuickActions(anchor, actions) {
  const sheet = document.getElementById('sheet');
  if (!sheet) return;
  const box = el('div', { class: 'sheet-box quick-actions' });
  box.appendChild(el('div', { class: 'sheet-handle' }));
  actions.forEach((a) => {
    box.appendChild(el('button', {
      class: 'btn qa-btn', text: a.label,
      onClick: () => { closeQuickActions(); a.onClick && a.onClick(); }
    }));
  });
  box.appendChild(el('button', { class: 'btn danger qa-btn', text: (anchor && anchor.dataset.cancel) || i18n.t('close'), onClick: closeQuickActions }));
  const close = (e) => { if (e.target === sheet) closeQuickActions(); };
  sheet.innerHTML = '';
  sheet.classList.remove('profile-sheet');
  sheet.appendChild(box);
  sheet.classList.add('active');
  sheet.addEventListener('click', close);
}
export function closeQuickActions() {
  const sheet = document.getElementById('sheet');
  if (sheet) { sheet.classList.remove('active', 'profile-sheet'); sheet.innerHTML = ''; }
}

export function animateBadge(node, to) {
  if (!node) return;
  node.textContent = '0';
  node.classList.remove('pop'); void node.offsetWidth; node.classList.add('pop');
  const dur = 600, start = performance.now();
  const step = (t) => {
    const k = Math.min(1, (t - start) / dur);
    node.textContent = String(Math.round(to * (1 - Math.pow(1 - k, 3))));
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

export function init(opts) {
  settings = opts.settings;
  callbacks = opts;
  root = document.getElementById('ui-root');
  dom = {
    main: document.getElementById('menu-main'),
    library: document.getElementById('menu-library'),
    import: document.getElementById('menu-import'),
    editor: document.getElementById('menu-editor'),
    settings: document.getElementById('menu-settings'),
    calibration: document.getElementById('menu-calibration'),
    howtoplay: document.getElementById('menu-howtoplay'),
    shop: document.getElementById('menu-shop'),
    roadmap: document.getElementById('menu-roadmap'),
    leaderboard: document.getElementById('menu-leaderboard'),
    artist: document.getElementById('menu-artist'),
    team: document.getElementById('menu-team'),
    privacy: document.getElementById('menu-privacy'),
    achievements: document.getElementById('menu-achievements'),
    profile: document.getElementById('menu-profile'),
    daily: document.getElementById('menu-daily'),
    stats: document.getElementById('menu-stats'),
    hud: document.getElementById('hud'),
    pause: document.getElementById('pause-menu'),
    results: document.getElementById('results'),
    loading: document.getElementById('loading'),
    toast: document.getElementById('toast'),
    sheet: document.getElementById('sheet'),
    updateToast: document.getElementById('update-toast')
  };
  input.setBindings(settings.bindings || undefined);
  window.__ishemaBindings = input.getBindings();
  buildShell();
  syncShell('menu-main');
  window.addEventListener('online', syncOnlineStatus);
  window.addEventListener('offline', syncOnlineStatus);
  buildMain();
  buildLibrary();
  buildImport();
  buildEditorShell();
  buildSettings();
  buildCalibration();
  buildHowToPlay();
  buildPause();
  buildResults();
  buildHud();
  buildShop();
  buildRoadmap();
  buildLeaderboard();
  buildArtist();
  buildPrivacy();
  buildAchievements();
  buildDailyReward();
  buildStats();
  window.addEventListener('i18n:change', () => {
    buildMain(); buildLibrary(); buildImport(); buildSettings(); buildCalibration(); buildHowToPlay(); buildPause(); buildResults();
    buildShop(); buildRoadmap(); buildLeaderboard(); buildArtist(); buildPrivacy(); buildAchievements(); buildDailyReward(); buildStats();
    syncShell(currentScreen);
    if (callbacks.onLanguageChange) callbacks.onLanguageChange();
  });
}

export function setSettings(s) {
  settings = s;
  input.setBindings(settings.bindings);
  window.__ishemaBindings = input.getBindings();
}

export function getSettings() { return settings; }

export function showScreen(id) {
  document.querySelectorAll('.screen').forEach((s) => s.classList.remove('active'));
  const target = dom[id] || document.getElementById(id);
  if (target) target.classList.add('active');
  document.body.classList.toggle('playing', id === 'hud');
  syncShell(id);
  if (id !== 'menu-editor' && editor.isOpen()) editor.close();
}

export function showToast(msg, ms = 2200) {
  dom.toast.textContent = msg;
  dom.toast.classList.add('active');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => dom.toast.classList.remove('active'), ms);
}

let loadUi = null;

// Loading overlay. showLoading(false) hides it. showLoading(true, opts) shows
// a panel with a label and a progress bar (opts.label, opts.progress 0..1).
// With opts.error it shows the message and a Retry button (opts.onRetry).
export function showLoading(on, opts = {}) {
  const box = dom.loading;
  if (!box) return;
  if (!on) {
    box.classList.remove('active');
    clear(box);
    loadUi = null;
    return;
  }
  box.classList.add('active');
  if (!loadUi || loadUi.box !== box) {
    clear(box);
    const label = el('div', { class: 'load-label' });
    const bar = el('div', { class: 'load-bar', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': '0' });
    const fill = el('div', { class: 'load-fill' });
    bar.appendChild(fill);
    const pct = el('div', { class: 'load-pct' });
    const msg = el('div', { class: 'load-error', hidden: true });
    const btn = el('button', { type: 'button', class: 'btn primary load-retry', text: i18n.t('retry'), hidden: true });
    const panel = el('div', { class: 'load-box', role: 'status', 'aria-live': 'polite' }, [label, bar, pct, msg, btn]);
    box.appendChild(panel);
    loadUi = { box, panel, label, bar, fill, pct, msg, btn };
  }
  if (opts.label != null) loadUi.label.textContent = opts.label;
  else if (!loadUi.label.textContent) loadUi.label.textContent = i18n.t('loading');
  const pctVal = Math.round(Math.max(0, Math.min(1, Number(opts.progress) || 0)) * 100);
  if (opts.progress != null) {
    loadUi.fill.style.width = pctVal + '%';
    loadUi.pct.textContent = pctVal + '%';
    loadUi.bar.setAttribute('aria-valuenow', String(pctVal));
  }
  const error = !!opts.error;
  loadUi.panel.classList.toggle('is-error', error);
  loadUi.bar.hidden = error;
  loadUi.pct.hidden = error;
  loadUi.msg.hidden = !error;
  loadUi.btn.hidden = !error;
  if (error) {
    loadUi.msg.textContent = String(opts.error);
    loadUi.btn.onclick = typeof opts.onRetry === 'function' ? opts.onRetry : null;
  } else {
    loadUi.btn.onclick = null;
  }
}

/* ============ MAIN MENU (HOME) ============ */
function levelRing(pct) {
  const r = 11, c = 2 * Math.PI * r;
  return el('span', {
    class: 'lvl-ring',
    html: `<svg viewBox="0 0 26 26"><circle cx="13" cy="13" r="${r}" class="rbg"/>` +
      `<circle cx="13" cy="13" r="${r}" class="rfg" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${(c * (1 - (pct || 0) / 100)).toFixed(1)}"/></svg>`
  });
}

function setPlayerMood(id) {
  progress.setMood(id);
  const col = getMoodColor(id), col2 = getMoodColor(id, true);
  if (document.body) {
    document.body.setAttribute('data-mood', id || '');
    if (col) { document.body.style.setProperty('--mood-color', col); document.body.style.setProperty('--mood-strong', ensureReadable(col, MODE_BG[appearance.resolvedMode()] || MODE_BG.ijoro, 3.1)); }
    if (col2) document.body.style.setProperty('--mood-color2', col2);
  }
  setMood(mascotMoodFor(id));
  buildMain();
}

function openMoodSheet() {
  const sheet = dom.sheet;
  if (!sheet) return;
  const box = el('div', { class: 'sheet-box' });
  box.appendChild(el('div', { class: 'sheet-handle' }));
  box.appendChild(el('div', { class: 'sheet-title', text: i18n.t('moodQuestion'), style: { marginBottom: '0.6rem' } }));
  const row = el('div', { class: 'mood-row' });
  PLAYER_MOODS.forEach((id) => {
    const meta = MOOD_META[id];
    const opt = el('button', {
      class: 'mood-opt' + (progress.getMood() === id ? ' active' : ''),
      style: { '--mood': meta.color, '--mood2': meta.color2 },
      onClick: () => { closeSheet(); setPlayerMood(id); showToast(i18n.t(meta.i18n)); }
    });
    opt.appendChild(el('span', { html: moodFaceSVG(id) }));
    opt.appendChild(el('span', { text: i18n.t(meta.i18n) }));
    row.appendChild(opt);
  });
  box.appendChild(row);
  box.appendChild(el('div', { style: { fontSize: 'var(--fs-caption)', color: 'var(--ink-dim)', margin: '0.6rem 0' }, text: i18n.t('moodPrivacy') }));
  if (progress.getMood()) {
    box.appendChild(el('button', { class: 'btn', text: i18n.t('moodSkip'), onClick: () => { closeSheet(); setPlayerMood(null); } }));
  }
  openSheet(box);
}

// Friendly SVG faces for each mood (original).
function moodFaceSVG(id) {
  const stroke = 'var(--mood, currentColor)';
  const common = `width="26" height="26" viewBox="0 0 26 26" fill="none" stroke="${stroke}" stroke-width="2" stroke-linecap="round"`;
  const eyes = '<circle cx="9.5" cy="11" r="1.4" fill="' + stroke + '" stroke="none"/><circle cx="16.5" cy="11" r="1.4" fill="' + stroke + '" stroke="none"/>';
  const mouth = {
    nezerewe: '<path d="M8 15c1.8 3 8.2 3 10 0"/>',
    ituje: '<path d="M9 16h8"/>',
    imbaraga: '<path d="M8 15c1 2.6 9 2.6 10 0"/><path d="M6 6l2 2M20 6l-2 2"/>',
    nitonze: '<path d="M9.5 16c1 1.4 6 1.4 7 0"/>',
    mbabaye: '<path d="M8.5 17.5c1.8-2.6 7.2-2.6 9 0"/>'
  }[id] || '';
  return `<svg ${common}>${eyes}${mouth}</svg>`;
}

function openSheet(box) {
  dom.sheet.innerHTML = '';
  dom.sheet.classList.remove('profile-sheet');
  dom.sheet.appendChild(box);
  dom.sheet.classList.add('active');
  if (!dom.sheet.__wired) {
    dom.sheet.addEventListener('click', (e) => { if (e.target === dom.sheet) closeSheet(); });
    dom.sheet.__wired = true;
  }
}

async function bestFor(song) {
  const grades = ['expert', 'hard', 'normal', 'easy'];
  let best = null;
  for (const d of grades) {
    const b = await storage.getBestScore(song.id, d);
    if (b && (!best || b.score > best.score)) best = b;
  }
  return best;
}

function starsText(n) { let s = ''; for (let i = 0; i < 5; i++) s += i < n ? '\u2605' : '\u2606'; return s; }

function homeSong() {
  const lib = library.getLibrary();
  if (!lib.length) return null;
  const last = progress.getLastSong && progress.getLastSong();
  const idx = homeIndex % lib.length;
  return selectedSong || (last && library.getSongById(last)) || lib[idx] || lib[0];
}

const DEFAULT_AVATAR = 'assets/avatar-default.svg';

// Profile picture with the default avatar as fallback (never a bare letter).
function avatarImg(acc) {
  const img = el('img', { src: (acc && acc.avatar) || DEFAULT_AVATAR, alt: '' });
  img.addEventListener('error', () => {
    if (!(img.getAttribute('src') || '').endsWith(DEFAULT_AVATAR)) img.src = DEFAULT_AVATAR;
  });
  return img;
}

// Small equalizer bars that pulse at the song's beat speed.
function eqBars(bpm) {
  const bars = el('span', { class: 'eq-bars', 'aria-hidden': 'true' });
  const beat = bpm && bpm > 0 ? 60 / bpm : 0.5;
  bars.style.setProperty('--beat', Math.max(0.25, Math.min(1.2, beat)).toFixed(2) + 's');
  for (let i = 0; i < 5; i++) {
    const b = el('i');
    b.style.setProperty('--k', String(i));
    bars.appendChild(b);
  }
  return bars;
}

// Tapping the avatar opens the player's card: name, online status, level and best score.
async function openProfileCard() {
  const acc = progress.getAccount() || {};
  const playerName = acc.name || i18n.t('defaultPlayerName');
  const li = progress.getLevelInfo();
  const online = isOnline();
  let best = 0;
  try {
    const top = await progress.getLocalLeaderboard(1);
    best = top.length ? (top[0].score || 0) : 0;
  } catch (e) { best = 0; }
  const box = el('div', { class: 'sheet-box profile-card' });
  box.appendChild(el('div', { class: 'sheet-handle' }));
  const head = el('div', { class: 'pc-head' });
  const av = el('span', { class: 'pc-avatar' });
  av.appendChild(avatarImg(acc));
  head.appendChild(av);
  const meta = el('div', { class: 'pc-meta' });
  meta.appendChild(el('div', { class: 'pc-name', text: playerName }));
  const st = el('span', { class: 'hp-status' + (online ? ' is-online' : ' is-offline') });
  st.appendChild(el('span', { class: 'hp-dot', 'aria-hidden': 'true' }));
  st.appendChild(el('span', { class: 'hp-status-label', text: i18n.t(online ? 'online' : 'offline') }));
  meta.appendChild(st);
  head.appendChild(meta);
  box.appendChild(head);
  const rows = el('div', { class: 'pc-rows' });
  const row = (label, value) => {
    const r = el('div', { class: 'pc-row' });
    r.appendChild(el('span', { class: 'pc-label', text: label }));
    r.appendChild(el('b', { class: 'pc-value', text: String(value) }));
    return r;
  };
  rows.appendChild(row(i18n.t('level'), 'L' + li.level + ' \u00b7 ' + li.rank));
  rows.appendChild(row(i18n.t('bestScore'), best));
  box.appendChild(rows);
  const actions = el('div', { class: 'pc-actions' });
  actions.appendChild(el('button', { type: 'button', class: 'btn primary', text: i18n.t('viewProfile'), onClick: () => { closeSheet(); goProfile(); } }));
  actions.appendChild(el('button', { type: 'button', class: 'btn', text: i18n.t('close'), onClick: closeSheet }));
  box.appendChild(actions);
  openSheet(box);
  dom.sheet.classList.add('profile-sheet');
}

function resizeProfilePhoto(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const size = 160;
        const cv = document.createElement('canvas');
        cv.width = size;
        cv.height = size;
        const c2 = cv.getContext('2d');
        const s = Math.min(img.width, img.height) || 1;
        c2.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size);
        URL.revokeObjectURL(url);
        resolve(cv.toDataURL('image/jpeg', 0.82));
      } catch (e) { URL.revokeObjectURL(url); reject(e); }
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('image')); };
    img.src = url;
  });
}

// Board photo for the playing board: keep the full picture, limit the longest
// side so the image stays small enough to store on the device.
function resizeBoardPhoto(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const maxSide = 1100;
        const sc = Math.min(1, maxSide / Math.max(img.width, img.height) || 1);
        const cv = document.createElement('canvas');
        cv.width = Math.max(1, Math.round(img.width * sc));
        cv.height = Math.max(1, Math.round(img.height * sc));
        const c2 = cv.getContext('2d');
        c2.drawImage(img, 0, 0, cv.width, cv.height);
        URL.revokeObjectURL(url);
        resolve(cv.toDataURL('image/jpeg', 0.82));
      } catch (e) { URL.revokeObjectURL(url); reject(e); }
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('image')); };
    img.src = url;
  });
}

// Online image link for the profile picture. The same circle avatar is shown on
// Home, Library and Profile, so the link applies to those three places.
function avatarLinkRow() {
  const acc = progress.getAccount() || {};
  const current = /^https?:\/\//i.test(acc.avatar || '') ? acc.avatar : '';
  const row = el('div', { class: 'row avatar-link-row', style: { marginTop: '0.4rem', flexWrap: 'wrap' } });
  const input = el('input', {
    type: 'url', class: 'grow', value: current, placeholder: i18n.t('avatarUrlPlaceholder'),
    'aria-label': i18n.t('avatarUrl'), inputmode: 'url', autocomplete: 'off'
  });
  const apply = () => {
    const ok = progress.setAccountAvatarUrl(input.value);
    if (!ok) { showToast(i18n.t('avatarUrlInvalid')); return; }
    rebuildPlayerViews();
    if (currentScreen === 'menu-settings') buildSettings();
    showToast(i18n.t('photoSaved'));
  };
  row.appendChild(input);
  row.appendChild(el('button', { type: 'button', class: 'btn small', text: i18n.t('avatarUrlApply'), onClick: apply }));
  return row;
}

// Rebuild every screen that shows the player avatar.
function rebuildPlayerViews() {
  buildMain();
  buildLibrary();
  if (currentScreen === 'menu-profile') buildProfile();
}

function buildMain() {
  const pm = progress.getMood();
  setMood(pm ? mascotMoodFor(pm) : 'idle');
  if (document.body) {
    document.body.setAttribute('data-mood', pm || '');
    if (pm) { const mc = getMoodColor(pm); document.body.style.setProperty('--mood-color', mc); document.body.style.setProperty('--mood-color2', getMoodColor(pm, true)); document.body.style.setProperty('--mood-strong', ensureReadable(mc, MODE_BG[appearance.resolvedMode()] || MODE_BG.ijoro, 3.1)); }
  }
  clear(dom.main);
  const home = el('div', { class: 'home' });
  // drifting music notes behind the Home content (decorative)
  const homeNotes = el('div', { class: 'home-notes', 'aria-hidden': 'true' });
  ['\u266A', '\u266B', '\u266A'].forEach((ch, i) => homeNotes.appendChild(el('span', { class: 'home-note n' + i, text: ch })));
  home.appendChild(homeNotes);

  const song = homeSong();
  const acc = progress.getAccount() || {};
  const playerName = acc.name || i18n.t('defaultPlayerName');
  const li = progress.getLevelInfo();

  // ---- player: big avatar with crown and blue ring, real online status ----
  const player = el('div', { class: 'home-player' });
  player.style.setProperty('--i', '0');
  const avatarWrap = el('button', {
    type: 'button', class: 'hp-avatar-wrap' + (isOnline() ? ' is-online' : ''),
    title: i18n.t('viewProfile'), 'aria-label': i18n.t('viewProfile'),
    onClick: () => openProfileCard()
  });
  avatarWrap.appendChild(el('span', { class: 'hp-crown', html: CROWN_SVG, 'aria-hidden': 'true' }));
  const avatar = el('span', { class: 'hp-avatar' });
  avatar.appendChild(avatarImg(acc));
  avatarWrap.appendChild(avatar);
  avatarWrap.appendChild(el('span', { class: 'hp-level', text: 'L' + li.level }));
  avatarWrap.appendChild(el('span', { class: 'hp-online-dot', 'aria-hidden': 'true' }));
  player.appendChild(avatarWrap);
  player.appendChild(el('span', { class: 'hp-name', text: playerName }));
  const pStatus = el('span', { class: 'hp-status' + (isOnline() ? ' is-online' : ' is-offline') });
  pStatus.appendChild(el('span', { class: 'hp-dot', 'aria-hidden': 'true' }));
  pStatus.appendChild(el('span', { class: 'hp-status-label', text: i18n.t(isOnline() ? 'online' : 'offline') }));
  player.appendChild(pStatus);
  home.appendChild(player);

  // Empty library: show a clear message and an import button (no demo song).
  if (!song) {
    const emptyCard = el('div', { class: 'center-card icard' });
    emptyCard.appendChild(stateView('empty', 'stateEmptyTitle', 'noSongs', { labelKey: 'importShort', onClick: () => goImport() }));
    home.appendChild(emptyCard);
    dom.main.appendChild(home);
    return;
  }

  // ---- song card: title, verified mark, favourite, artist and BPM, stars, best score ----
  const cc = el('div', { class: 'center-card icard' });
  cc.style.setProperty('--i', '1');
  // spinning record (decorative)
  cc.appendChild(el('span', { class: 'cc-record', 'aria-hidden': 'true' }));
  const favBtn = el('button', {
    type: 'button', class: 'cc-fav' + (song.favorite ? ' on' : ''),
    'aria-label': i18n.t(song.favorite ? 'removeFavorite' : 'addFavorite'),
    'aria-pressed': song.favorite ? 'true' : 'false',
    html: ICONS.heart,
    onClick: async (e) => {
      e.stopPropagation();
      const fav = await library.toggleFavorite(song);
      favBtn.classList.toggle('on', !!fav);
      favBtn.setAttribute('aria-pressed', fav ? 'true' : 'false');
      favBtn.setAttribute('aria-label', i18n.t(fav ? 'removeFavorite' : 'addFavorite'));
      showToast(i18n.t(fav ? 'addedToFavorites' : 'removedFromFavorites'));
    }
  });
  cc.appendChild(favBtn);
  const titleRow = el('div', { class: 'cc-title-row' });
  titleRow.appendChild(el('div', { class: 'cc-title', text: song.title }));
  if (song.verified === true) {
    titleRow.appendChild(el('span', { class: 'cc-verified', title: i18n.t('verified'), 'aria-label': i18n.t('verified'), text: '✓' }));
  }
  cc.appendChild(titleRow);
  cc.appendChild(el('div', { class: 'cc-artist', text: song.artist + (song.bpm ? '  •  ' + Math.round(song.bpm) + ' BPM' : '') }));

  const stats = el('div', { class: 'cc-stats' });
  const starsEl = el('span', { class: 'cc-stars', text: '☆☆☆☆☆', 'aria-hidden': 'true' });
  stats.appendChild(starsEl);
  stats.appendChild(el('span', { class: 'cc-div', 'aria-hidden': 'true' }));
  const bestEl = el('span', { class: 'cc-best', text: i18n.t('bestScore') + ': 0' });
  stats.appendChild(bestEl);
  cc.appendChild(stats);

  // real local rating: the player rates the song, saved per song
  const ratingRow = el('div', { class: 'cc-rating' });
  ratingRow.appendChild(el('span', { class: 'cc-rating-label', text: i18n.t('yourRating') + ':' }));
  const ratingStars = [];
  const paintRating = () => {
    const r = progress.getSongRating(song.id);
    ratingStars.forEach((b, i) => {
      b.textContent = i < r ? '★' : '☆';
      b.classList.toggle('on', i < r);
      b.setAttribute('aria-pressed', i < r ? 'true' : 'false');
    });
  };
  for (let i = 1; i <= 5; i++) {
    const starBtn = el('button', {
      type: 'button', class: 'cc-star', text: '☆', 'aria-label': i18n.t('rateSong', { n: i }),
      onClick: () => { progress.setSongRating(song.id, i); paintRating(); }
    });
    ratingStars.push(starBtn);
    ratingRow.appendChild(starBtn);
  }
  paintRating();
  cc.appendChild(ratingRow);
  cc.appendChild(el('span', { class: 'cc-waves', 'aria-hidden': 'true' }));

  // swipe the card to change the featured song
  (function swipe(el2) {
    let sx = 0, sy = 0, active = false;
    el2.addEventListener('pointerdown', (e) => { sx = e.clientX; sy = e.clientY; active = true; });
    el2.addEventListener('pointerup', (e) => {
      if (!active) return; active = false;
      const dx = e.clientX - sx, dy = e.clientY - sy;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
        homeIndex += dx < 0 ? 1 : -1;
        if (homeIndex < 0) homeIndex = 0;
        selectedSong = null;
        library.stopPreview();
        buildMain();
      }
    });
  })(cc);
  home.appendChild(cc);

  // async: best stars and score for this song
  bestFor(song).then((b) => {
    if (b) { starsEl.textContent = starsText(b.stars || 0); bestEl.textContent = i18n.t('bestScore') + ': ' + b.score; }
  });
  showQuickActionsFor(avatarWrap, song);

  // ---- big blue Start button and hint ----
  const tangira = el('button', { class: 'tangira-btn', onClick: () => startSelected(song) }, [
    el('span', { class: 'tangira-ico', html: ICONS.play, 'aria-hidden': 'true' }),
    el('span', { text: i18n.t('homeTangira') })
  ]);
  tangira.style.setProperty('--i', '2');
  home.appendChild(tangira);
  const hint = el('div', { class: 'home-hint' });
  hint.style.setProperty('--i', '3');
  hint.appendChild(eqBars(song.bpm));
  hint.appendChild(el('span', { class: 'hh-ico', html: BULB_SVG, 'aria-hidden': 'true' }));
  hint.appendChild(el('span', { text: i18n.t('homeHint') }));
  home.appendChild(hint);

  // Import shortcut in the Home style, shown when music is already saved.
  // The empty card above asks to import only when the library has no song.
  const homeImport = el('button', {
    type: 'button', id: 'home-import', class: 'home-import-btn',
    onClick: () => goImport()
  }, [
    el('span', { class: 'hi-ico', html: HOME_IMPORT_SVG, 'aria-hidden': 'true' }),
    el('span', { text: i18n.t('importShort') })
  ]);
  homeImport.style.setProperty('--i', '4');
  home.appendChild(homeImport);

  dom.main.appendChild(home);
}

function showQuickActionsFor(anchor, song) {
  anchor.dataset.cancel = i18n.t('close');
  let lp = 0;
  anchor.addEventListener('pointerdown', () => {
    lp = setTimeout(() => openQuickActions(anchor, [
      { label: '\u2605 ' + i18n.t('favorite'), onClick: async () => { await library.toggleFavorite(song); showToast(i18n.t('saved')); } },
      { label: '\u25B6 ' + i18n.t('practice'), onClick: () => startSelected(song) },
      { label: '\u270E ' + i18n.t('openInEditor'), onClick: () => { if (callbacks.openEditor) callbacks.openEditor(song); } }
    ]), 480);
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => anchor.addEventListener(ev, () => clearTimeout(lp)));
}

function openMoreSheet() {
  const box = el('div', { class: 'sheet-box' });
  box.appendChild(el('div', { class: 'sheet-handle' }));
  box.appendChild(el('div', { class: 'sheet-title', text: i18n.t('more'), style: { marginBottom: '0.6rem' } }));

  // real local player data: coins and streak
  const ret = progress.getRetention ? (progress.getRetention() || {}) : {};
  const streak = ret.streak || ret.currentStreak || 0;
  const statsRow = el('div', { class: 'more-stats' });
  statsRow.appendChild(el('span', { class: 'chip' }, ['◉ ' + progress.getCoins()]));
  statsRow.appendChild(el('span', { class: 'chip' }, ['🔥 ' + streak]));
  box.appendChild(statsRow);

  const optRow = el('div', { class: 'more-row' });
  const pm = progress.getMood();
  optRow.appendChild(el('button', { class: 'btn small', onClick: () => { closeSheet(); openMoodSheet(); } }, [
    el('span', { class: 'mood-dot', 'aria-hidden': 'true' }),
    el('span', { text: pm ? i18n.t(moodLabelKey(pm)) : i18n.t('moodQuestion') })
  ]));
  optRow.appendChild(el('button', {
    class: 'btn small',
    text: (settings.musicVolume > 0 ? '🔊' : '🔇') + ' ' + i18n.t('musicVolume'),
    onClick: (e) => {
      settings.musicVolume = settings.musicVolume > 0 ? 0 : 0.8;
      audio.setMusicVolume(settings.musicVolume);
      e.currentTarget.textContent = (settings.musicVolume > 0 ? '🔊' : '🔇') + ' ' + i18n.t('musicVolume');
      save();
    }
  }));
  box.appendChild(optRow);

  // game mode
  const modeRow = el('div', { class: 'row between more-mode' });
  modeRow.appendChild(el('span', { text: i18n.t('gameMode') }));
  const seg = el('div', { class: 'seg' });
  const modeBtns = [];
  [['lives', i18n.t('modeLives')], ['classic', i18n.t('modeClassic')]].forEach(([id, label]) => {
    const b = el('button', {
      class: settings.gameMode === id ? 'active' : '', text: label,
      onClick: () => {
        settings.gameMode = id; save();
        modeBtns.forEach((x) => x.classList.toggle('active', x === b));
      }
    });
    modeBtns.push(b);
    seg.appendChild(b);
  });
  modeRow.appendChild(seg);
  box.appendChild(modeRow);

  const grid = el('div', { class: 'more-grid' });
  const mk = (label, fn) => el('button', { class: 'btn', text: label, onClick: () => { closeSheet(); fn(); } });
  grid.appendChild(mk(i18n.t('achievements'), () => goAchievements()));
  grid.appendChild(mk(i18n.t('editor'), () => { callbacks.openEditorPicker && callbacks.openEditorPicker(); }));
  grid.appendChild(mk(i18n.t('import'), () => goImport()));
  grid.appendChild(mk(i18n.t('roadmap'), () => { buildRoadmap(); showScreen('menu-roadmap'); }));
  grid.appendChild(mk(i18n.t('howToPlay'), () => showScreen('menu-howtoplay')));
  grid.appendChild(mk(i18n.t('artistPartner'), () => { buildArtist(); showScreen('menu-artist'); }));
  grid.appendChild(mk(i18n.t('team'), () => { buildTeam(); showScreen('menu-team'); }));
  grid.appendChild(mk(i18n.t('calibration'), () => { buildCalibration(); showScreen('menu-calibration'); }));
  grid.appendChild(mk(i18n.t('favorites'), () => { filter.tab = 'favorites'; showScreen('menu-library'); refreshLibrary(); }));
  grid.appendChild(mk(i18n.t('stats'), () => goStats()));
  grid.appendChild(mk(i18n.t('privacyPolicy'), () => { buildPrivacy(); showScreen('menu-privacy'); }));
  grid.appendChild(mk(i18n.t('credits'), openCreditsSheet));
  box.appendChild(grid);
  openSheet(box);
}

function openCreditsSheet() {
  const box = el('div', { class: 'sheet-box' });
  box.appendChild(el('div', { class: 'sheet-handle' }));
  box.appendChild(el('div', { class: 'sheet-title', text: i18n.t('credits'), style: { marginBottom: '0.6rem' } }));
  box.appendChild(el('div', { style: { fontSize: 'var(--fs-small)', color: 'var(--ink-dim)', lineHeight: '1.6' }, text: i18n.t('fontsCredit') }));
  box.appendChild(el('div', { style: { fontSize: 'var(--fs-small)', color: 'var(--ink-dim)', lineHeight: '1.6', marginTop: '0.4rem' }, text: i18n.t('imagesCredit') }));
  box.appendChild(el('div', { style: { fontSize: 'var(--fs-small)', color: 'var(--ink-dim)', lineHeight: '1.6', marginTop: '0.4rem' }, text: 'ISHEMA Piano Beatz \u00b7 ' + CONFIG.appName }));
  openSheet(box);
}

/* ============ ISOMERO (LIBRARY) ============ */
const LIB_TABS = [
  ['all', 'all'],
  ['featuredArtists', 'tabFeaturedArtists'],
  ['rwandan', 'tabRwandan'],
  ['other', 'tabOther'],
  ['favorites', 'tabFavorites']
];
const DIFF_KEYS = ['easy', 'normal', 'hard', 'expert'];

function tabSongs(tab) {
  const base = library.filterSongs({ tab: tab === 'featuredArtists' ? 'all' : tab, genre: filter.genre, query: filter.query });
  if (tab === 'featuredArtists') return base.filter((s) => !!artists.getArtistCard(s.artist));
  return base;
}

// Library tab buttons are built once; refresh their counts + active state every
// time the song list is re-rendered (search, genre, favourites, late library load).
let libTabEls = [];

function updateLibTabCounts() {
  libTabEls.forEach(({ id, button, cnt }) => {
    cnt.textContent = String(tabSongs(id).length);
    const active = filter.tab === id;
    button.classList.toggle('active', active);
    button.setAttribute('aria-selected', active ? 'true' : 'false');
  });
}

function libIcon(name, cls) {
  return el('span', { class: 'lib-ico ' + (cls || ''), html: LIB_ICO[name] || '', 'aria-hidden': 'true' });
}

// Player block used by the Library header and the Profile screen (real account,
// level and online status; the same markup and look as the Home page).
function playerBlock() {
  const acc = progress.getAccount() || {};
  const playerName = acc.name || i18n.t('defaultPlayerName');
  const li = progress.getLevelInfo();
  const online = isOnline();
  const player = el('div', { class: 'home-player' });
  const avatarWrap = el('button', {
    type: 'button', class: 'hp-avatar-wrap' + (online ? ' is-online' : ' is-offline'),
    title: i18n.t('viewProfile'), 'aria-label': i18n.t('viewProfile'),
    onClick: () => openProfileCard()
  });
  avatarWrap.appendChild(el('span', { class: 'hp-crown', html: CROWN_SVG, 'aria-hidden': 'true' }));
  const avatar = el('span', { class: 'hp-avatar' });
  avatar.appendChild(avatarImg(acc));
  avatarWrap.appendChild(avatar);
  avatarWrap.appendChild(el('span', { class: 'hp-level', text: 'L' + li.level }));
  avatarWrap.appendChild(el('span', { class: 'hp-online-dot', 'aria-hidden': 'true' }));
  player.appendChild(avatarWrap);
  player.appendChild(el('span', { class: 'hp-name', text: playerName }));
  const status = el('span', { class: 'hp-status' + (online ? ' is-online' : ' is-offline') });
  status.appendChild(el('span', { class: 'hp-dot', 'aria-hidden': 'true' }));
  status.appendChild(el('span', { class: 'hp-status-label', text: i18n.t(online ? 'online' : 'offline') }));
  player.appendChild(status);
  return player;
}

function buildLibrary() {
  clear(dom.library);
  const wrap = el('div', { class: 'isomero lib' });

  // floating blue music notes behind the profile (decorative)
  const notes = el('div', { class: 'lib-notes', 'aria-hidden': 'true' });
  ['\u266A', '\u266B', '\u266A', '\u266B'].forEach((ch, i) => notes.appendChild(el('span', { class: 'lib-note n' + i, text: ch })));
  wrap.appendChild(notes);

  // profile: avatar with ring, crown, level pill, status dot, name, Online pill
  const profile = el('section', { class: 'lib-profile', 'aria-label': i18n.t('defaultPlayerName') });
  profile.appendChild(playerBlock());
  wrap.appendChild(profile);

  const panel = el('section', { class: 'lib-panel' });

  // head row: round note icon, Library title, search, All Genres, Sort
  const head = el('div', { class: 'isomero-head lib-head' });
  head.appendChild(el('span', { class: 'lib-head-ico', html: LIB_ICO.note, 'aria-hidden': 'true' }));
  head.appendChild(el('h2', { class: 'lib-title', text: i18n.t('library') }));
  // Short Import menu in the Library header, styled like the rest of Library.
  head.appendChild(el('button', {
    type: 'button', id: 'lib-import', class: 'lib-import-btn',
    onClick: () => goImport()
  }, [
    libIcon('import', 'lib-import-ico'),
    el('span', { text: i18n.t('importShort') })
  ]));

  const searchRow = el('div', { class: 'isomero-searchrow lib-searchrow' });
  const searchWrap = el('label', { class: 'lib-search' });
  searchWrap.appendChild(libIcon('search', 'lib-search-ico'));
  searchWrap.appendChild(el('input', {
    type: 'search', class: 'lib-search-input', placeholder: i18n.t('search'), value: filter.query,
    'aria-label': i18n.t('search'),
    onInput: (e) => { filter.query = e.target.value; if (dom.libScroll) dom.libScroll.scrollTop = 0; renderSongGrid(); }
  }));
  searchRow.appendChild(searchWrap);

  const genreWrap = el('label', { class: 'lib-select lib-genre' });
  genreWrap.appendChild(libIcon('grid', 'lib-select-ico'));
  const genreSel = el('select', { 'aria-label': i18n.t('allGenres'), onChange: (e) => { filter.genre = e.target.value; if (dom.libScroll) dom.libScroll.scrollTop = 0; renderSongGrid(); } });
  genreSel.appendChild(el('option', { value: 'all', text: i18n.t('allGenres') }));
  library.GENRES.forEach((g) => { const o = el('option', { value: g, text: g }); if (filter.genre === g) o.selected = true; genreSel.appendChild(o); });
  genreWrap.appendChild(genreSel);
  searchRow.appendChild(genreWrap);

  const sortWrap = el('label', { class: 'lib-select lib-sort' });
  sortWrap.appendChild(libIcon('sort', 'lib-select-ico'));
  const sortSel = el('select', { 'aria-label': i18n.t('sortBy'), onChange: (e) => { filter.sort = e.target.value; if (dom.libScroll) dom.libScroll.scrollTop = 0; renderSongGrid(); } });
  [['default', i18n.t('sortBy')], ['title', i18n.t('sortTitle')], ['bpm', i18n.t('sortBpm')], ['new', i18n.t('sortNew')], ['energy', i18n.t('energy')]].forEach(([v, l]) => {
    const o = el('option', { value: v, text: l }); if (filter.sort === v) o.selected = true; sortSel.appendChild(o);
  });
  sortWrap.appendChild(sortSel);
  searchRow.appendChild(sortWrap);
  head.appendChild(searchRow);
  panel.appendChild(head);

  // compact pill tabs with live counts; only this row scrolls sideways
  const tabs = el('div', { class: 'isomero-tabs lib-tabs', role: 'tablist', 'aria-label': i18n.t('library') });
  libTabEls = [];
  LIB_TABS.forEach(([id, key]) => {
    const t = el('button', {
      type: 'button', role: 'tab', class: 'isomero-tab lib-tab' + (filter.tab === id ? ' active' : ''),
      'aria-selected': filter.tab === id ? 'true' : 'false',
      onClick: () => { filter.tab = id; if (dom.libScroll) dom.libScroll.scrollTop = 0; renderSongGrid(); }
    });
    t.appendChild(el('span', { class: 'lib-tab-label', text: i18n.t(key) }));
    const cnt = el('span', { class: 'cnt', text: String(tabSongs(id).length) });
    t.appendChild(cnt);
    libTabEls.push({ id, button: t, cnt });
    tabs.appendChild(t);
  });
  panel.appendChild(tabs);

  // song rows scroll inside the white panel
  const scroll = el('div', { class: 'isomero-scroll lib-scroll' });
  dom.songGrid = el('div', { class: 'isomero-grid lib-list' });
  scroll.appendChild(dom.songGrid);
  dom.libScroll = scroll;
  panel.appendChild(scroll);

  // selected-song controls sit below the panel, on the blue waves
  dom.detailBar = el('div', { class: 'isomero-bar lib-controls' });

  wrap.appendChild(panel);
  wrap.appendChild(dom.detailBar);
  dom.library.appendChild(wrap);
  renderSongGrid();
}

function energyLevel(bpm) {
  if (!bpm) return 2;
  if (bpm < 100) return 1;
  if (bpm < 130) return 2;
  return 3;
}

function recommendSongs(profile, n = 6) {
  const lib = library.getLibrary();
  const scored = lib.map((s) => {
    const bpm = s.bpm || 120;
    let score = 0;
    if (bpm >= profile.minBpm && bpm <= profile.maxBpm) score += 3;
    const e = energyLevel(bpm);
    if (profile.energy === 'low' && e === 1) score += 2;
    if (profile.energy === 'high' && e === 3) score += 2;
    if (profile.energy === 'med' && e === 2) score += 2;
    if (profile.sort === 'soothe' && s.isRwandan) score += 1;
    if (profile.sort === 'fast' && bpm > 130) score += 1;
    if (s.favorite) score += 1;
    return { s, score };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, n).map((x) => x.s);
}

function coverFor(song) {
  if (song && song.cover) {
    return el('div', { class: 'song-cover' }, [el('img', { src: song.cover, alt: '' })]);
  }
  const letter = ((song && song.title) || '?').trim().charAt(0).toUpperCase();
  return el('div', { class: 'song-cover', text: letter, style: { background: coverGrad(song && song.title) } });
}

function coverGrad(seed) {
  let h = 0;
  for (let i = 0; i < (seed || '').length; i++) h = (h * 31 + seed.charCodeAt(i)) % 360;
  return `linear-gradient(135deg, hsl(${h},55%,32%), hsl(${(h + 60) % 360},60%,18%))`;
}
function coverColor(seed) {
  let h = 0;
  for (let i = 0; i < (seed || '').length; i++) h = (h * 31 + seed.charCodeAt(i)) % 360;
  return `hsl(${h},60%,52%)`;
}

function genreIcon(g) {
  return { Afrobeat: '\uD83E\uDD41', Gakondo: '\uD83E\uDE98', 'Hip hop': '\uD83C\uDFA4', Gospel: '\u271D\uFE0F', Traditional: '\uD83E\uDD41', Other: '\uD83C\uDFB5' }[g] || '\uD83C\uDFB5';
}

function applySort(arr, sort, profile) {
  const a = arr.slice();
  if (sort === 'title') a.sort((x, y) => (x.title || '').localeCompare(y.title || ''));
  else if (sort === 'bpm') a.sort((x, y) => (x.bpm || 0) - (y.bpm || 0));
  else if (sort === 'energy') a.sort((x, y) => energyLevel(y.bpm) - energyLevel(x.bpm));
  else if (sort === 'new') a.reverse();
  else if (profile && profile.energy === 'low') a.sort((x, y) => (x.bpm || 0) - (y.bpm || 0));
  return a;
}

function buildSongRow(song, i) {
  const unlocked = progress.isSongUnlocked(song);
  const selected = !!(selectedSong && selectedSong.id === song.id);
  const row = el('div', {
    class: 'lib-row' + (selected ? ' selected' : '') + (unlocked ? '' : ' locked'),
    role: 'button', tabindex: '0',
    'aria-pressed': selected ? 'true' : 'false',
    'aria-label': song.title + ' \u2014 ' + song.artist,
    dataset: { songId: song.id }
  });
  row.style.setProperty('--i', String(i));

  // rounded artwork (real cover image when the song has one)
  const art = el('div', { class: 'lib-art', style: { background: coverGrad(song.title) } });
  if (song.cover) art.appendChild(el('img', { src: song.cover, alt: '' }));
  else art.appendChild(el('span', { class: 'lib-art-letter', text: (song.title || '?').trim().charAt(0).toUpperCase() }));
  if (song.isRwandan) art.appendChild(el('span', { class: 'lib-art-rw', text: 'RW' }));
  if (!unlocked) art.appendChild(el('span', { class: 'lib-art-lock', text: '\u25C9 ' + (song.unlockPrice || 0) }));
  row.appendChild(art);

  // title + artist
  const info = el('div', { class: 'lib-info' });
  info.appendChild(el('div', { class: 'lib-row-title', text: song.title }));
  info.appendChild(el('div', { class: 'lib-row-artist', text: song.artist }));
  row.appendChild(info);

  // BPM with note icon
  const bpm = el('div', { class: 'lib-bpm', title: i18n.t('bpm') });
  bpm.appendChild(libIcon('note', 'lib-bpm-ico'));
  bpm.appendChild(el('span', { class: 'lib-bpm-val', text: (song.bpm ? Math.round(song.bpm) : '--') + ' BPM' }));
  row.appendChild(bpm);

  // gold star earned the first time this song was completed
  if (progress.hasGoldStar(song.id)) {
    row.appendChild(el('span', { class: 'lib-gold-star', text: '\u2605', title: i18n.t('goldStar'), 'aria-label': i18n.t('goldStar') }));
  }

  // 5-star player rating (saved per song, real data)
  const stars = el('div', { class: 'lib-stars', role: 'group', 'aria-label': i18n.t('yourRating') });
  const starBtns = [];
  const paint = () => {
    const r = progress.getSongRating(song.id);
    starBtns.forEach((b, idx) => {
      const on = idx < r;
      b.textContent = on ? '\u2605' : '\u2606';
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  };
  for (let n = 1; n <= 5; n++) {
    const star = el('button', {
      type: 'button', class: 'lib-star', text: '\u2606',
      'aria-label': i18n.t('rateSong', { n }),
      onClick: (e) => { e.stopPropagation(); progress.setSongRating(song.id, n); paint(); }
    });
    starBtns.push(star);
    stars.appendChild(star);
  }
  paint();
  row.appendChild(stars);

  // round heart button (favourites)
  const heart = el('button', {
    type: 'button', class: 'lib-heart' + (song.favorite ? ' on' : ''), html: LIB_ICO.heart,
    'aria-label': i18n.t(song.favorite ? 'removeFavorite' : 'addFavorite'),
    'aria-pressed': song.favorite ? 'true' : 'false',
    onClick: async (e) => {
      e.stopPropagation();
      const fav = await library.toggleFavorite(song);
      heart.classList.toggle('on', !!fav);
      heart.setAttribute('aria-pressed', fav ? 'true' : 'false');
      heart.setAttribute('aria-label', i18n.t(fav ? 'removeFavorite' : 'addFavorite'));
      if (fav) pop(heart, 'pop', 400);
      updateLibTabCounts();
    }
  });
  row.appendChild(heart);

  // glossy blue Play pill: selects the song and starts it with the chosen difficulty
  const play = el('button', {
    type: 'button', class: 'lib-play',
    'aria-label': (unlocked ? i18n.t('play') : i18n.t('unlock')) + ': ' + song.title,
    onClick: (e) => {
      e.stopPropagation();
      if (!unlocked) { tryUnlockSong(song); return; }
      selectSong(song);
      startSelected(song);
    }
  }, [
    libIcon('play', 'lib-play-ico'),
    el('span', { class: 'lib-play-txt', text: unlocked ? i18n.t('play') : i18n.t('unlock') })
  ]);
  row.appendChild(play);

  const activate = () => {
    if (row.classList.contains('lp-fired')) { row.classList.remove('lp-fired'); return; }
    if (!unlocked) { tryUnlockSong(song); return; }
    selectSong(song);
  };
  row.addEventListener('click', (e) => { if (e.target.closest('button')) return; activate(); });
  row.addEventListener('keydown', (e) => {
    if (e.target !== row) return;
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); activate(); }
  });
  attachCardQuickActions(row, song);
  return row;
}

function renderSongGrid() {
  if (!dom.songGrid) return;
  updateLibTabCounts();
  clear(dom.songGrid);
  const profile = recommendProfile(progress.getMood());
  let songs = tabSongs(filter.tab);
  songs = applySort(songs, filter.sort, profile);

  // Keep the selected song visible. If it is filtered out, select the first row.
  selectedSong = selectedSong ? (songs.find((s) => s.id === selectedSong.id) || songs[0] || null) : (songs[0] || null);

  if (!songs.length) {
    // Ask to import only when the whole library has no music. When music is
    // saved but the search or tab has no match, show a plain no-results note.
    const hasMusic = library.getLibrary().length > 0;
    dom.songGrid.appendChild(hasMusic
      ? stateView('empty', 'stateEmptyTitle', 'noResults')
      : stateView('empty', 'stateEmptyTitle', 'noSongs', { labelKey: 'importShort', onClick: () => goImport() }));
    renderDetailBar(null);
    return;
  }
  songs.forEach((song, i) => dom.songGrid.appendChild(buildSongRow(song, i)));
  renderDetailBar(selectedSong);
}

function attachCardQuickActions(card, song) {
  card.dataset.cancel = i18n.t('close');
  let lp = 0;
  card.addEventListener('pointerdown', () => {
    lp = setTimeout(() => openQuickActions(card, [
      { label: '\u270E ' + i18n.t('openInEditor'), onClick: () => { if (callbacks.openEditor) callbacks.openEditor(song); } },
      { label: '\uD83D\uDD0D ' + i18n.t('analyze'), onClick: () => analyzeSong(song) },
      { label: '\u2699 ' + i18n.t('timingEdit'), onClick: () => goImport(song) },
      { label: song.isRwandan ? '\uD83C\uDF0D ' + i18n.t('untagRwanda') : '\uD83C\uDF0D ' + i18n.t('tagRwanda'), onClick: async () => { await library.setRwandan(song, !song.isRwandan); renderSongGrid(); } },
      { label: '\u21AA ' + i18n.t('share'), onClick: () => shareSong(song) }
    ]), 500);
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => card.addEventListener(ev, () => clearTimeout(lp)));
}

async function expertUnlocked(song) {
  const b = await storage.getBestScore(song.id, 'hard');
  return !!(b && (b.stars || 0) >= 3);
}

function selectSong(song) {
  library.stopPreview();
  selectedSong = song;
  renderSongGrid();
  // previewSong stops itself after 10 s with its own token, so it can never
  // stop the game music later.
  library.previewSong(song).catch(() => {});
}

function renderDetailBar(song) {
  if (!dom.detailBar) return;
  clear(dom.detailBar);
  if (!song) {
    dom.detailBar.appendChild(el('div', { class: 'lib-controls-empty', text: i18n.t('selectSongHint') }));
    return;
  }
  dom.detailBar.style.setProperty('--song', coverColor(song.title));
  const unlocked = progress.isSongUnlocked(song);
  if (!settings.difficulty) settings.difficulty = 'normal';

  // which song the controls below apply to
  const now = el('div', { class: 'lib-now' });
  now.appendChild(el('span', { class: 'lib-now-label', text: i18n.t('selectedSong') + ':' }));
  now.appendChild(el('span', { class: 'lib-now-title', text: song.title }));
  now.appendChild(el('span', { class: 'lib-now-bpm', text: song.bpm ? Math.round(song.bpm) + ' BPM' : '' }));
  now.appendChild(eqBars(song.bpm));
  dom.detailBar.appendChild(now);

  // difficulty pills; the selected one is solid blue
  const diffs = el('div', { class: 'lib-diffs', role: 'group', 'aria-label': i18n.t('difficulty') });
  const diffBtns = {};
  DIFF_KEYS.forEach((d) => {
    const on = settings.difficulty === d;
    const b = el('button', {
      type: 'button', class: 'lib-diff lib-diff-' + d + (on ? ' active' : ''),
      'aria-pressed': on ? 'true' : 'false',
      onClick: () => {
        settings.difficulty = d; save();
        DIFF_KEYS.forEach((k) => {
          const sel = k === d;
          diffBtns[k].classList.toggle('active', sel);
          diffBtns[k].setAttribute('aria-pressed', sel ? 'true' : 'false');
        });
      }
    }, [libIcon(d, 'lib-diff-ico'), el('span', { text: i18n.t(d) })]);
    diffBtns[d] = b;
    diffs.appendChild(b);
  });
  dom.detailBar.appendChild(diffs);
  expertUnlocked(song).then((ok) => { if (ok && diffBtns.expert) diffBtns.expert.classList.add('is-unlocked'); });

  // actions: Start (or Unlock), Preview, Practice
  const actions = el('div', { class: 'lib-actions' });
  if (unlocked) {
    actions.appendChild(el('button', { type: 'button', class: 'lib-start', onClick: () => startSelected(song) }, [
      libIcon('play', 'lib-start-ico'), el('span', { text: i18n.t('start') })
    ]));
  } else {
    actions.appendChild(el('button', { type: 'button', class: 'lib-start lib-start-lock', onClick: () => tryUnlockSong(song) }, [
      el('span', { text: '\u25C9 ' + i18n.t('unlock') + ' (' + (song.unlockPrice || 0) + ')' })
    ]));
  }
  const pv = el('button', { type: 'button', class: 'lib-act lib-preview', 'aria-pressed': 'false' }, [
    libIcon('headphones', 'lib-act-ico'), el('span', { text: i18n.t('preview') })
  ]);
  const setPv = (on) => { pv.classList.toggle('on', on); pv.setAttribute('aria-pressed', on ? 'true' : 'false'); };
  pv.addEventListener('click', async () => {
    if (library.isPreviewing(song)) { library.stopPreview(); setPv(false); return; }
    const ok = await library.previewSong(song);
    setPv(!!ok);
    if (ok) setTimeout(() => { if (!library.isPreviewing(song) && pv.isConnected) setPv(false); }, 10200);
  });
  actions.appendChild(pv);
  actions.appendChild(el('button', { type: 'button', class: 'lib-act lib-practice', onClick: () => { settings.noFail = true; save(); startSelected(song); } }, [
    libIcon('target', 'lib-act-ico'), el('span', { text: i18n.t('practice') })
  ]));
  dom.detailBar.appendChild(actions);

  // tools: editor + auto-chart
  const tools = el('div', { class: 'lib-tools' });
  tools.appendChild(el('button', { type: 'button', class: 'lib-tool lib-editor', onClick: () => { if (callbacks.openEditor) callbacks.openEditor(song); } }, [
    libIcon('pencil', 'lib-tool-ico'), el('span', { text: i18n.t('openInEditor') })
  ]));
  tools.appendChild(el('button', { type: 'button', class: 'lib-tool lib-analyze', title: i18n.t('autoChart'), onClick: () => analyzeSong(song) }, [
    libIcon('chart', 'lib-tool-ico'), el('span', { text: i18n.t('analyze') })
  ]));
  // Title and artist editing, and delete, for imported songs.
  tools.appendChild(el('button', { type: 'button', class: 'lib-tool lib-rename', id: 'lib-rename', onClick: () => openRenameSheet(song) }, [
    el('span', { text: '\u270E ' + i18n.t('editInfo') })
  ]));
  tools.appendChild(el('button', { type: 'button', class: 'lib-tool lib-delete', id: 'lib-delete', onClick: async () => {
    if (!confirm(i18n.t('confirmDelete'))) return;
    library.stopPreview();
    const was = selectedSong && selectedSong.id === song.id;
    await library.deleteSong(song);
    if (was) selectedSong = null;
    await refreshLibrary();
    showToast(i18n.t('deleted'));
  } }, [
    el('span', { text: '\uD83D\uDDD1 ' + i18n.t('deleteSong') })
  ]));
  dom.detailBar.appendChild(tools);

  // footer row: 3-star goal + best score on the left, Share on the right
  const foot = el('div', { class: 'lib-foot' });
  const goal = el('div', { class: 'lib-goal' });
  goal.appendChild(el('span', { class: 'lib-goal-star', text: '\u2605', 'aria-hidden': 'true' }));
  goal.appendChild(el('span', { class: 'lib-goal-txt', text: i18n.t('goalThreeStar') }));
  goal.appendChild(el('span', { class: 'lib-goal-sep', text: '\u2014', 'aria-hidden': 'true' }));
  const bestWrap = el('span', { class: 'lib-goal-best' });
  bestWrap.appendChild(document.createTextNode(i18n.t('yourBest') + ': '));
  const bestScore = el('b', { text: '0' });
  bestWrap.appendChild(bestScore);
  goal.appendChild(bestWrap);
  foot.appendChild(goal);
  foot.appendChild(el('button', { type: 'button', class: 'lib-share', onClick: () => shareSong(song) }, [
    libIcon('share', 'lib-share-ico'), el('span', { text: i18n.t('share') })
  ]));
  dom.detailBar.appendChild(foot);

  bestFor(song).then((b) => { if (bestScore.isConnected) bestScore.textContent = String(b && b.score ? b.score : 0); });
}

// Edit the title and artist of an imported song. Saved on the device.
function openRenameSheet(song) {
  const box = el('div', { class: 'sheet-box' });
  box.appendChild(el('div', { class: 'sheet-handle' }));
  box.appendChild(el('div', { class: 'sheet-title', text: i18n.t('editInfo'), style: { marginBottom: '0.6rem' } }));
  const titleIn = el('input', { type: 'text', class: 'grow', value: song.title || '', maxlength: '120', placeholder: i18n.t('title'), 'aria-label': i18n.t('title') });
  const artistIn = el('input', { type: 'text', class: 'grow', value: song.artist || '', maxlength: '120', placeholder: i18n.t('artist'), 'aria-label': i18n.t('artist') });
  const f1 = el('label', { class: 'field' });
  f1.appendChild(el('span', { text: i18n.t('title') }));
  f1.appendChild(titleIn);
  const f2 = el('label', { class: 'field' });
  f2.appendChild(el('span', { text: i18n.t('artist') }));
  f2.appendChild(artistIn);
  box.appendChild(f1);
  box.appendChild(f2);
  const row = el('div', { class: 'row', style: { marginTop: '0.8rem', justifyContent: 'flex-end' } });
  row.appendChild(el('button', { type: 'button', class: 'btn', text: i18n.t('close'), onClick: closeSheet }));
  row.appendChild(el('button', { type: 'button', class: 'btn primary', id: 'lib-rename-save', text: i18n.t('save'), onClick: async () => {
    const title = String(titleIn.value || '').trim();
    if (!title) { showToast(i18n.t('titleRequired')); return; }
    try {
      await library.renameSong(song, title, artistIn.value);
      selectedSong = library.getSongById(song.id) || song;
      closeSheet();
      await refreshLibrary();
      showToast(i18n.t('saved'));
    } catch (e) { showToast(i18n.t('invalidFile')); }
  } }));
  box.appendChild(row);
  openSheet(box);
}

async function analyzeSong(song) {
  showLoading(true);
  showToast(i18n.t('analyzing'));
  const buf = await library.getSongBuffer(song);
  if (buf) {
    const analyzer = await import('./analyzer.js');
    const res = await analyzer.analyzeBuffer(buf, { seed: (song.title || '').length + 5 });
    await library.saveCharts(song, res.charts);
    song.bpm = res.bpm; song.offset = res.offset;
    showToast(i18n.t('analyzeDone'));
    renderSongGrid();
  } else {
    showToast(i18n.t('noChart'));
  }
  showLoading(false);
}

async function startSelected(song) {
  library.stopPreview();
  if (callbacks.startGame) callbacks.startGame({ song, difficulty: settings.difficulty, playlist: null });
}

function playRandom() {
  const song = library.randomRwandanSong();
  if (!song) { showToast(i18n.t('noSongs')); return; }
  startSelected(song);
}

function playAll() {
  const songs = library.filterSongs({ tab: filter.tab, genre: filter.genre, query: filter.query });
  if (!songs.length) { showToast(i18n.t('noSongs')); return; }
  const playlist = library.makePlaylist(songs, { shuffle: !!settings.shuffle });
  if (callbacks.startGame) callbacks.startGame({ song: playlist[0], difficulty: settings.difficulty, playlist, index: 0 });
}

/* ============ IMPORT ============ */
function buildImport(timingSong) {
  if (timingSong !== undefined) importTimingSong = timingSong;
  clear(dom.import);
  const panel = el('div', { class: 'panel', style: { maxWidth: '560px' } });
  const header = el('div', { class: 'screen-header' });
  header.appendChild(el('button', { class: 'btn small', text: '\u2190 ' + i18n.t('back'), onClick: () => { showScreen('menu-library'); refreshLibrary(); } }));
  header.appendChild(el('h2', { text: i18n.t('importTitle') }));
  panel.appendChild(header);

  const hero = el('div', { class: 'import-hero' });
  hero.appendChild(el('div', { class: 'import-hero-icon', text: '\uD83C\uDFB5' }));
  const heroTxt = el('div', { class: 'import-hero-txt' });
  heroTxt.appendChild(el('div', { class: 'import-hero-title', text: i18n.t('importHeroTitle') }));
  heroTxt.appendChild(el('div', { class: 'import-hero-sub', text: i18n.t('importHeroSub') }));
  hero.appendChild(heroTxt);
  panel.appendChild(hero);

  panel.appendChild(el('div', { class: 'notice', text: i18n.t('notice') }));

  const fileInput = el('input', {
    type: 'file', id: 'imp-files', multiple: true, accept: 'audio/*,video/*',
    style: { display: 'none' }
  });
  fileInput.setAttribute('webkitdirectory', '');
  fileInput.setAttribute('directory', '');
  fileInput.addEventListener('change', (e) => doImport(e.target.files, rwCheck.checked, anCheck.checked));
  panel.appendChild(fileInput);

  const drop = el('div', { class: 'drop-zone import-drop' });
  drop.appendChild(el('div', { class: 'import-drop-icon', text: '\u2B07' }));
  drop.appendChild(el('div', { class: 'import-drop-title', text: i18n.t('importDropTitle') }));
  drop.appendChild(el('div', { class: 'import-drop-hint', text: i18n.t('importFormats') }));
  ['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('drag'); }));
  ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('drag'); }));
  drop.addEventListener('drop', (e) => {
    const files = e.dataTransfer.files;
    if (files && files.length) doImport(files, rwCheck.checked, anCheck.checked);
  });
  drop.addEventListener('click', () => fileInput.click());
  panel.appendChild(drop);

  panel.appendChild(el('button', {
    class: 'btn import-cta',
    text: '\uD83D\uDCC1 ' + i18n.t('chooseFolder'),
    onClick: () => fileInput.click()
  }));

  // Single audio or video upload: detect BPM and first beat, then let the
  // player correct them. This input accepts one file (no folder attribute).
  const singleInput = el('input', {
    type: 'file', id: 'imp-file',
    accept: 'audio/*,video/*,.mp3,.wav,.ogg,.m4a,.flac,.aac,.opus,.mp4,.m4v,.mov,.webm,.ogv',
    style: { display: 'none' }
  });
  singleInput.addEventListener('change', async (e) => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    await doImport([f], rwCheck.checked, anCheck.checked);
    singleInput.value = '';
  });
  panel.appendChild(singleInput);
  panel.appendChild(el('button', {
    type: 'button', id: 'imp-upload-one', class: 'btn primary import-cta',
    text: '\u2B06 ' + i18n.t('uploadFile'),
    onClick: () => singleInput.click()
  }));
  panel.appendChild(el('div', { class: 'muted upload-hint', text: i18n.t('uploadHint') }));

  const opts = el('div', { class: 'import-opts' });
  opts.appendChild(el('div', { class: 'import-opts-title', text: i18n.t('importOptsTitle') }));
  const rwLabel = el('label', { class: 'import-opt' });
  const rwCheck = el('input', { type: 'checkbox', id: 'imp-rw' });
  rwCheck.checked = true;
  rwLabel.appendChild(rwCheck);
  rwLabel.appendChild(el('span', { text: i18n.t('tagFolderRwanda') }));
  opts.appendChild(rwLabel);

  const anLabel = el('label', { class: 'import-opt' });
  const anCheck = el('input', { type: 'checkbox', id: 'imp-an' });
  anCheck.checked = true;
  anLabel.appendChild(anCheck);
  anLabel.appendChild(el('span', { text: i18n.t('analyze') }));
  opts.appendChild(anLabel);
  panel.appendChild(opts);

  dom.importProgress = el('div', { style: { display: 'none', marginTop: '1rem' } });
  dom.importProgress.appendChild(el('div', { class: 'progress' }, [el('div')]));
  dom.importProgressText = el('div', { style: { fontSize: '0.85rem', marginTop: '0.4rem', opacity: '0.8' } });
  dom.importProgress.appendChild(dom.importProgressText);
  panel.appendChild(dom.importProgress);

  dom.importFailures = el('div', { class: 'fail-list', style: { marginTop: '0.8rem' } });
  panel.appendChild(dom.importFailures);

  dom.importTiming = el('div', { class: 'timing-card', id: 'imp-timing', style: { display: 'none' } });
  panel.appendChild(dom.importTiming);
  if (importTimingSong) renderImportTiming(importTimingSong);

  dom.import.appendChild(panel);
}

// Show detected BPM + first beat for a song and let the player correct them.
function renderImportTiming(song) {
  const box = dom.importTiming;
  if (!box) return;
  // Each render gets a new token, so a late beat-time load for an old song is dropped.
  const reqId = ++importTimingReq;
  clear(box);
  if (!song) { box.style.display = 'none'; return; }
  box.style.display = 'block';
  box.appendChild(el('div', { class: 'timing-title', text: i18n.t('timingTitle') }));
  box.appendChild(el('div', { class: 'muted', text: i18n.t('editing') + ': ' + (song.title || '') + (song.artist ? ' \u2022 ' + song.artist : '') }));
  const bpmVal = Number(song.bpm) > 0 ? Number(song.bpm) : null;
  const msVal = Number.isFinite(Number(song.offset)) ? Math.round(Number(song.offset) * 1000) : null;
  const detected = bpmVal !== null
    ? el('div', { class: 'timing-detected', id: 'imp-timing-detected', text: i18n.t('timingDetected', { bpm: bpmVal.toFixed(1), ms: msVal == null ? '?' : msVal }) })
    : el('div', { class: 'timing-detected warn', id: 'imp-timing-detected', text: i18n.t('timingNone') });
  box.appendChild(detected);

  const row = el('div', { class: 'timing-row' });
  const bpmField = el('label', { class: 'field' });
  bpmField.appendChild(el('span', { text: i18n.t('bpm') }));
  const bpmIn = el('input', {
    type: 'number', id: 'imp-timing-bpm', min: '1', max: '400', step: '0.01', placeholder: 'BPM',
    value: bpmVal !== null ? String(+bpmVal.toFixed(2)) : ''
  });
  bpmField.appendChild(bpmIn);
  row.appendChild(bpmField);
  const offField = el('label', { class: 'field' });
  offField.appendChild(el('span', { text: i18n.t('firstBeatMs') }));
  const offIn = el('input', {
    type: 'number', id: 'imp-timing-offset', step: '1', placeholder: 'ms',
    value: msVal !== null ? String(msVal) : ''
  });
  offField.appendChild(offIn);
  row.appendChild(offField);
  box.appendChild(row);

  // Every beat time is stored in the chart and can be corrected by hand.
  const beatList = Array.isArray(song.beats)
    ? song.beats
    : (song.charts && song.charts.expert && Array.isArray(song.charts.expert.beats) ? song.charts.expert.beats : []);
  const beatInfo = el('div', { class: 'muted timing-beats-info', id: 'imp-beats-info', text: i18n.t('beatsDetected', { n: beatList.length }) });
  const beatsField = el('label', { class: 'field beats-field' });
  beatsField.appendChild(el('span', { text: i18n.t('beatsLabel') }));
  const beatsIn = el('textarea', { id: 'imp-beats', class: 'beats-edit', rows: '3', spellcheck: 'false', placeholder: '0.500, 1.000, 1.500' });
  beatsIn.value = beatList.map((t) => (+t).toFixed(3)).join(', ');
  // Demo and older imported songs keep their beat times on the chart; load them on demand.
  if (!beatList.length) {
    library.getSongCharts(song).then((charts) => {
      if (reqId !== importTimingReq || !beatsIn.isConnected) return;
      const anyChart = charts && (charts.normal || charts.easy || charts.hard || charts.expert);
      const list = anyChart && Array.isArray(anyChart.beats) ? anyChart.beats : [];
      if (!list.length || beatsIn.value.trim()) return;
      beatsIn.value = list.map((t) => (+t).toFixed(3)).join(', ');
      beatInfo.textContent = i18n.t('beatsDetected', { n: list.length });
    }).catch(() => {});
  }
  beatsField.appendChild(beatsIn);
  box.appendChild(beatsField);
  box.appendChild(beatInfo);
  box.appendChild(el('div', { class: 'muted timing-beats-hint', text: i18n.t('beatsHint') }));

  const status = el('div', { class: 'muted timing-status', id: 'imp-timing-status', text: '' });
  const saveBeatsBtn = el('button', {
    type: 'button', class: 'btn', id: 'imp-beats-save', text: i18n.t('saveBeats'),
    onClick: async () => {
      const parts = String(beatsIn.value || '').split(/[\s,;]+/).filter(Boolean);
      const times = parts.map((p) => Number(p));
      const valid = times.length >= 2 && times.every((n) => Number.isFinite(n) && n >= 0)
        && times.every((n, i) => i === 0 || n > times[i - 1]);
      if (!valid) {
        status.textContent = i18n.t('beatsInvalid');
        showToast(i18n.t('beatsInvalid'));
        return;
      }
      saveBeatsBtn.disabled = true;
      try {
        await library.setSongBeats(song, times);
        await refreshLibrary();
        const fresh = library.getSongById(song.id) || song;
        importTimingSong = fresh;
        beatInfo.textContent = i18n.t('beatsDetected', { n: times.length });
        status.textContent = i18n.t('beatsSaved');
        showToast(i18n.t('beatsSaved'));
      } catch (err) {
        status.textContent = i18n.t('beatsInvalid');
        showToast(i18n.t('beatsInvalid'));
      }
      saveBeatsBtn.disabled = false;
    }
  });
  box.appendChild(saveBeatsBtn);
  const apply = el('button', {
    type: 'button', class: 'btn primary', id: 'imp-timing-apply', text: i18n.t('timingApply'),
    onClick: async () => {
      const bpmNum = Number(bpmIn.value);
      const offNum = Number(offIn.value);
      if (!bpmIn.value.trim() || !offIn.value.trim() || !Number.isFinite(bpmNum) || bpmNum <= 0 || !Number.isFinite(offNum)) {
        status.textContent = i18n.t('timingInvalid');
        showToast(i18n.t('timingInvalid'));
        return;
      }
      apply.disabled = true;
      apply.textContent = i18n.t('analyzing');
      status.textContent = '';
      try {
        await library.setSongTiming(song, bpmNum, offNum / 1000);
        await refreshLibrary();
        const fresh = library.getSongById(song.id) || song;
        importTimingSong = fresh;
        bpmIn.value = String(+Number(fresh.bpm).toFixed(2));
        offIn.value = String(Math.round((Number(fresh.offset) || 0) * 1000));
        const freshBeats = Array.isArray(fresh.beats) ? fresh.beats : [];
        beatsIn.value = freshBeats.map((t) => (+t).toFixed(3)).join(', ');
        beatInfo.textContent = i18n.t('beatsDetected', { n: freshBeats.length });
        detected.textContent = i18n.t('timingDetected', { bpm: Number(fresh.bpm).toFixed(1), ms: Math.round((Number(fresh.offset) || 0) * 1000) });
        detected.className = 'timing-detected';
        status.textContent = i18n.t('timingApplied');
        showToast(i18n.t('timingApplied'));
      } catch (err) {
        status.textContent = i18n.t('timingInvalid');
        showToast(i18n.t('timingInvalid'));
      }
      apply.disabled = false;
      apply.textContent = i18n.t('timingApply');
    }
  });
  box.appendChild(apply);
  box.appendChild(status);
}

async function doImport(files, tagRwandan, autoAnalyze) {
  const arr = Array.from(files);
  if (!arr.length) return;
  audio.unlock();
  dom.importProgress.style.display = 'block';
  dom.importFailures.textContent = '';
  const bar = dom.importProgress.querySelector('.progress > div');
  const res = await library.importFiles(arr, {
    tagRwandan,
    autoAnalyze,
    onProgress: (n, total, name) => {
      const pct = total ? (n / total) * 100 : 0;
      bar.style.width = pct + '%';
      dom.importProgressText.textContent = i18n.t('importingProgress', { n, total }) + '  ' + (name || '');
    }
  });
  dom.importProgressText.textContent = i18n.t('importDone') + ` (${res.added.length})`;
  if (res.failures.length) {
    dom.importFailures.appendChild(el('div', { text: i18n.t('importFailed') }));
    const reasons = {
      unsupported: i18n.t('importUnsupported'),
      decode: i18n.t('importDecodeFail'),
      storage: i18n.t('importStorageFull'),
      error: i18n.t('importError')
    };
    res.failures.forEach((f) => dom.importFailures.appendChild(el('div', { text: '\u2022 ' + f.name + ' \u2014 ' + (reasons[f.reason] || reasons.error) })));
  }
  await refreshLibrary();
  showToast(i18n.t('importDone'));
  // Show detected BPM + first beat for the last added song so timing can be
  // checked and corrected right away.
  if (res.added.length) {
    const added = res.added[res.added.length - 1];
    const libSong = library.getSongById(added.id) || added;
    importTimingSong = libSong;
    if (dom.importTiming) {
      renderImportTiming(libSong);
      // Bring the detected BPM / first-beat panel into view right away.
      const box = dom.importTiming;
      requestAnimationFrame(() => { try { box.scrollIntoView({ block: 'center' }); } catch (e) {} });
    }
  }
  return res;
}

/* ============ EDITOR SHELL ============ */
function buildEditorShell() {
  clear(dom.editor);
  const top = el('div', { class: 'ed-bar' });
  top.appendChild(el('button', { class: 'btn small', text: '\u2190 ' + i18n.t('back'), onClick: () => { editor.close(); showScreen('menu-library'); refreshLibrary(); } }));
  dom.edTitle = el('span', { class: 'ed-title', style: { fontWeight: '700' }, text: i18n.t('editor') });
  top.appendChild(dom.edTitle);
  top.appendChild(el('div', { class: 'grow' }));
  dom.edInfo = el('span', { class: 'ed-info' });
  top.appendChild(dom.edInfo);
  dom.editor.appendChild(top);

  const bottom = el('div', { class: 'ed-bar bottom' });
  bottom.appendChild(el('button', { class: 'btn small', id: 'ed-play', text: '\u25B6 ' + i18n.t('playPause'), onClick: () => editor.togglePlay() }));
  bottom.appendChild(el('button', { class: 'btn small', id: 'ed-rec', text: '\u25CF ' + i18n.t('record'), onClick: (e) => {
    const v = editor.getView();
    if (v) { v.recording = !v.recording; e.target.classList.toggle('active', v.recording); if (v.recording && !v.playing) editor.play(); }
  } }));
  const snapSel = el('select', { id: 'ed-snap', onChange: (e) => { const v = editor.getView(); if (v) v.snap = parseFloat(e.target.value); } });
  [[1, '1/1'], [0.5, '1/2'], [0.25, '1/4'], [0.125, '1/8']].forEach(([val, label]) => {
    snapSel.appendChild(el('option', { value: String(val), text: i18n.t('snap') + ' ' + label }));
  });
  bottom.appendChild(snapSel);
  const bpmIn = el('input', { type: 'number', id: 'ed-bpm', style: { width: '80px' }, placeholder: 'BPM', title: i18n.t('bpm'), onChange: (e) => { const v = editor.getView(); if (v) v.bpm = parseFloat(e.target.value) || 120; } });
  bottom.appendChild(bpmIn);
  const offIn = el('input', { type: 'number', id: 'ed-off', style: { width: '90px' }, placeholder: 'offset ms', title: i18n.t('offset'), onChange: (e) => { const v = editor.getView(); if (v) v.offset = (parseFloat(e.target.value) || 0) / 1000; } });
  bottom.appendChild(offIn);
  bottom.appendChild(el('div', { class: 'grow' }));
  bottom.appendChild(el('button', { class: 'btn small', id: 'ed-export', text: i18n.t('exportChart'), onClick: () => exportEditorChart() }));
  bottom.appendChild(el('button', { class: 'btn small', id: 'ed-save', text: i18n.t('saveToLibrary'), onClick: () => saveEditorChart() }));
  bottom.appendChild(el('button', { class: 'btn small', id: 'ed-import', text: 'Import .chart', onClick: () => importChartFile() }));
  dom.editor.appendChild(bottom);

  const hidden = el('input', { type: 'file', id: 'ed-chart-file', accept: '.chart,.json', style: { display: 'none' } });
  hidden.addEventListener('change', async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    const text = await f.text();
    try {
      const { parseChartFile } = await import('./chart.js');
      let chart;
      if (f.name.toLowerCase().endsWith('.json')) chart = JSON.parse(text);
      else chart = parseChartFile(text, { title: editor.getView() ? editor.getView().title : '' });
      editor.loadChart(chart);
      showToast(i18n.t('saved'));
    } catch (err) { showToast(i18n.t('invalidFile')); }
  });
  dom.editor.appendChild(hidden);
}

function exportEditorChart() {
  const json = editor.exportChartJSON();
  if (!json) return;
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const v = editor.getView();
  a.href = url;
  a.download = ((v && v.title) || 'chart') + '.chart.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

async function saveEditorChart() {
  const chart = editor.getChart();
  const song = editor.getView() && callbacks.currentEditorSong;
  if (!chart || !callbacks.currentEditorSong) { showToast(i18n.t('noChart')); return; }
  const sid = callbacks.currentEditorSong;
  const libSong = library.getSongById(sid);
  if (libSong) {
    const charts = libSong.charts || {};
    charts[settings.difficulty] = { bpm: chart.bpm, offset: chart.offset, notes: chart.notes };
    await library.saveCharts(libSong, charts);
  }
  showToast(i18n.t('savedSuccessful'));
}

function importChartFile() {
  const inp = document.getElementById('ed-chart-file');
  if (inp) inp.click();
}

/* ============ SETTINGS ============ */
function buildSettings() {
  clear(dom.settings);
  const panel = el('div', { class: 'panel', style: { maxWidth: '640px' } });
  const header = el('div', { class: 'screen-header' });
  header.appendChild(el('button', { class: 'btn small', text: '\u2190 ' + i18n.t('back'), onClick: () => { showScreen('menu-main'); } }));
  header.appendChild(el('h2', { text: i18n.t('settings') }));
  panel.appendChild(header);

  const wrap = el('div', { class: 'col' });

  wrap.appendChild(el('div', { class: 'muted', style: { marginBottom: '0.4rem' }, text: i18n.t('neonNote') }));
  wrap.appendChild(rangeField(i18n.t('musicVolume'), settings.musicVolume, 0, 1, 0.05, (v) => { settings.musicVolume = v; audio.setMusicVolume(v); save(); }, true));
  wrap.appendChild(rangeField(i18n.t('effectsVolume'), settings.sfxVolume, 0, 1, 0.05, (v) => { settings.sfxVolume = v; audio.setSfxVolume(v); save(); }, true));
  wrap.appendChild(rangeField(i18n.t('audioOffset'), settings.audioOffset, -200, 800, 5, (v) => { settings.audioOffset = v; save(); }));
  wrap.appendChild(el('div', { class: 'muted', style: { marginTop: '-0.2rem', fontSize: 'var(--fs-caption)' }, text: i18n.t('audioOffsetHint') }));

  wrap.appendChild(toggleField(i18n.t('noFail'), settings.noFail, (v) => { settings.noFail = v; save(); }));

  wrap.appendChild(toggleField(i18n.t('leftHanded'), settings.leftHanded, (v) => { settings.leftHanded = v; save(); }));
  wrap.appendChild(toggleField(i18n.t('showFPS'), settings.showFPS, (v) => { settings.showFPS = v; save(); }));
  wrap.appendChild(toggleField(i18n.t('reduceEffects'), settings.reduceEffects, (v) => { settings.reduceEffects = v; save(); }));

  const perfRow = el('div', { class: 'row between' });
  perfRow.appendChild(el('span', { text: i18n.t('performanceMode') }));
  const perfBtns = el('div', { class: 'row theme-btns' });
  [['auto', 'perfAuto'], ['high', 'perfHigh'], ['balanced', 'perfBalanced'], ['performance', 'perfPerformance']].forEach(([val, key]) => {
    perfBtns.appendChild(el('button', {
      class: 'btn small' + ((settings.performanceMode || 'auto') === val ? ' active' : ''), text: i18n.t(key), 'data-quality': val,
      onClick: () => { settings.performanceMode = val; document.body.dataset.ibQuality = val === 'auto' ? 'high' : val; if (callbacks.onQualityChange) callbacks.onQualityChange(val); save(); buildSettings(); }
    }));
  });
  perfRow.appendChild(perfBtns);
  wrap.appendChild(perfRow);

  wrap.appendChild(toggleField(i18n.t('screenShake'), settings.screenShake, (v) => { settings.screenShake = v; save(); }));

  // board color mode
  const themeRow = el('div', { class: 'row between' });
  themeRow.appendChild(el('span', { text: i18n.t('colorMode') }));
  const themeBtns = el('div', { class: 'row theme-btns' });
  [['neon', 'themeNeon'], ['rwanda', 'themeRwanda'], ['ocean', 'themeOcean'], ['sunset', 'themeSunset'], ['violet', 'themeViolet']].forEach(([val, key]) => {
    themeBtns.appendChild(el('button', {
      class: 'btn small theme-opt theme-' + val + (settings.theme === val ? ' active' : ''), text: i18n.t(key),
      onClick: () => { settings.theme = val; if (callbacks.onThemeChange) callbacks.onThemeChange(val); save(); buildSettings(); }
    }));
  });
  themeRow.appendChild(themeBtns);
  wrap.appendChild(themeRow);

  // board background colour (white / dark blue / theme default)
  const bgRow = el('div', { class: 'row between' });
  bgRow.appendChild(el('span', { text: i18n.t('boardBg') }));
  const bgBtns = el('div', { class: 'row theme-btns' });
  [['default', 'boardBgTheme'], ['white', 'boardBgWhite'], ['darkblue', 'boardBgDark']].forEach(([val, key]) => {
    bgBtns.appendChild(el('button', {
      class: 'btn small bg-opt bg-' + val + (settings.boardBg === val ? ' active' : ''), text: i18n.t(key),
      onClick: () => { settings.boardBg = val; if (callbacks.onBoardBgChange) callbacks.onBoardBgChange(val); save(); buildSettings(); }
    }));
  });
  bgRow.appendChild(bgBtns);
  wrap.appendChild(bgRow);

  // board photo shown inside the lane board while playing
  const bpRow = el('div', { class: 'row', style: { marginTop: '0.4rem', flexWrap: 'wrap' } });
  bpRow.appendChild(el('span', { text: i18n.t('boardPhoto') }));
  const bpInput = el('input', { type: 'file', accept: 'image/*', style: { display: 'none' } });
  bpInput.addEventListener('change', async (e) => {
    const f = e.target.files && e.target.files[0];
    bpInput.value = '';
    if (!f) return;
    try {
      const dataUrl = await resizeBoardPhoto(f);
      progress.setBoardPhoto(dataUrl);
      if (callbacks.onBoardPhotoChange) callbacks.onBoardPhotoChange(dataUrl);
      showToast(i18n.t('photoSaved'));
      buildSettings();
    } catch (err) { showToast(i18n.t('photoInvalid')); }
  });
  bpRow.appendChild(bpInput);
  bpRow.appendChild(el('button', { class: 'btn small', text: i18n.t('choosePhoto'), onClick: () => bpInput.click() }));
  if (progress.getBoardPhoto()) {
    bpRow.appendChild(el('button', {
      class: 'btn small', text: i18n.t('useDefaultPhoto'),
      onClick: () => {
        progress.setBoardPhoto(null);
        if (callbacks.onBoardPhotoChange) callbacks.onBoardPhotoChange(null);
        showToast(i18n.t('photoSaved'));
        buildSettings();
      }
    }));
  }
  wrap.appendChild(bpRow);



  // ---- appearance (personal look) ----
  wrap.appendChild(buildAppearancePanel());

  // key remap (4 neon lanes; the stored 5th binding stays for old settings)
  wrap.appendChild(el('div', { style: { marginTop: '0.5rem', fontWeight: '700' }, text: i18n.t('keyRemap') }));
  const bindings = input.getBindings();
  ['0', '1', '2', '3'].forEach((lane, i) => {
    const row = el('div', { class: 'row between' });
    row.appendChild(el('span', { text: i18n.t('keyLane') + ' ' + (i + 1) + '  ' }));
    const b = el('button', {
      class: 'btn small', text: input.keyLabel(bindings[i]),
      onClick: async () => {
        b.textContent = i18n.t('pressKey');
        const code = await input.waitForKey();
        const nb = input.getBindings();
        nb[i] = code;
        input.setBindings(nb);
        settings.bindings = nb;
        window.__ishemaBindings = nb;
        save();
        buildSettings();
      }
    });
    row.appendChild(b);
    wrap.appendChild(row);
  });

  // library export/import
  const libRow = el('div', { class: 'row', style: { marginTop: '0.6rem' } });
  libRow.appendChild(el('button', {
    class: 'btn small', text: i18n.t('exportLib'), onClick: async () => {
      const json = await library.exportLibraryJSON();
      downloadBlob(json, 'ishema_library.json');
      showToast(i18n.t('libraryExported'));
    }
  }));
  const impLib = el('input', { type: 'file', accept: '.json', style: { display: 'none' } });
  impLib.addEventListener('change', async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    try { await library.importLibraryJSON(await f.text()); showToast(i18n.t('libraryImported')); }
    catch { showToast(i18n.t('invalidFile')); }
  });
  libRow.appendChild(impLib);
  libRow.appendChild(el('button', { class: 'btn small', text: i18n.t('importLib'), onClick: () => impLib.click() }));
  libRow.appendChild(el('button', {
    class: 'btn small danger', text: i18n.t('reset'), onClick: async () => {
      if (confirm(i18n.t('confirmReset'))) {
        localStorage.removeItem('ishema_settings_v1');
        localStorage.removeItem('gap' + 'eti_settings_v1');
        location.reload();
      }
    }
  }));
  wrap.appendChild(libRow);

  // game mode (docs/02)
  const modeRow2 = el('div', { class: 'row between', style: { marginTop: '0.6rem' } });
  modeRow2.appendChild(el('span', { text: i18n.t('gameMode') }));
  const modeBtns = el('div', { class: 'row' });
  [['lives', i18n.t('modeLives')], ['classic', i18n.t('modeClassic')]].forEach(([id, label]) => {
    modeBtns.appendChild(el('button', {
      class: 'btn small' + (settings.gameMode === id ? ' active' : ''), text: label,
      onClick: () => { settings.gameMode = id; save(); buildSettings(); }
    }));
  });
  modeRow2.appendChild(modeBtns);
  wrap.appendChild(modeRow2);

  // Neon gameplay is fixed to 4 lanes and one active tile, so there is no
  // board-style switch here any more.

  // account (stub) + referral (Tumira inshuti)
  wrap.appendChild(el('div', { style: { marginTop: '0.8rem', fontWeight: '700' }, text: i18n.t('account') }));
  const acc = progress.getAccount();
  const accRow = el('div', { class: 'row', style: { marginTop: '0.3rem' } });
  const nameIn = el('input', { type: 'text', value: acc ? acc.name : '', maxlength: '24', class: 'grow', placeholder: i18n.t('playerName') });
  accRow.appendChild(nameIn);
  accRow.appendChild(el('button', {
    class: 'btn small', text: i18n.t('save'), onClick: () => { progress.setAccountName(nameIn.value); showToast(i18n.t('saved')); rebuildPlayerViews(); }
  }));
  wrap.appendChild(accRow);

  // profile picture (stored on the device; the default avatar is the fallback)
  const photoRow = el('div', { class: 'row', style: { marginTop: '0.4rem', flexWrap: 'wrap' } });
  photoRow.appendChild(el('span', { text: i18n.t('profilePhoto') }));
  const photoInput = el('input', { type: 'file', accept: 'image/*', style: { display: 'none' } });
  photoInput.addEventListener('change', async (e) => {
    const f = e.target.files && e.target.files[0];
    photoInput.value = '';
    if (!f) return;
    try {
      const dataUrl = await resizeProfilePhoto(f);
      progress.setAccountAvatar(dataUrl);
      rebuildPlayerViews();
      showToast(i18n.t('photoSaved'));
      buildSettings();
    } catch (err) { showToast(i18n.t('photoInvalid')); }
  });
  photoRow.appendChild(photoInput);
  photoRow.appendChild(el('button', { class: 'btn small', text: i18n.t('choosePhoto'), onClick: () => photoInput.click() }));
  photoRow.appendChild(el('button', {
    class: 'btn small', text: i18n.t('useDefaultPhoto'),
    onClick: () => { progress.setAccountAvatar(null); rebuildPlayerViews(); showToast(i18n.t('photoSaved')); buildSettings(); }
  }));
  wrap.appendChild(photoRow);
  wrap.appendChild(avatarLinkRow());

  const refRow = el('div', { class: 'row', style: { marginTop: '0.4rem' } });
  refRow.appendChild(el('span', { style: { fontFamily: 'monospace', fontWeight: '800' }, text: progress.getMyReferralCode() }));
  refRow.appendChild(el('button', {
    class: 'btn small', text: i18n.t('copy'), onClick: async () => {
      try { await navigator.clipboard.writeText(progress.getMyReferralCode()); } catch (e) {}
      showToast(i18n.t('copied'));
    }
  }));
  wrap.appendChild(el('div', { style: { fontSize: '0.78rem', opacity: '0.7' }, text: i18n.t('referralHint', { n: CONFIG.referralReward }) }));
  wrap.appendChild(refRow);

  const redeemRow = el('div', { class: 'row', style: { marginTop: '0.3rem' } });
  const codeIn = el('input', { type: 'text', class: 'grow', placeholder: i18n.t('enterCode'), maxlength: '12' });
  redeemRow.appendChild(codeIn);
  redeemRow.appendChild(el('button', {
    class: 'btn small' + (progress.referralUsed() ? ' disabled' : ''), text: i18n.t('redeem'),
    onClick: () => {
      if (progress.referralUsed()) { showToast(i18n.t('referralAlready')); return; }
      const r = progress.redeemReferral(codeIn.value);
      if (r.ok) showToast('\u25C9 +' + r.reward + ' ' + i18n.t('coins'));
      else showToast(i18n.t('referralInvalid'));
      buildSettings();
    }
  }));
  wrap.appendChild(redeemRow);

  // privacy + about
  const aboutRow = el('div', { class: 'row', style: { marginTop: '0.8rem' } });
  aboutRow.appendChild(el('button', { class: 'btn small', text: '\uD83D\uDD12 ' + i18n.t('privacyPolicy'), onClick: () => { buildPrivacy(); showScreen('menu-privacy'); } }));
  aboutRow.appendChild(el('button', { class: 'btn small', text: i18n.t('roadmap'), onClick: () => { buildRoadmap(); showScreen('menu-roadmap'); } }));
  wrap.appendChild(aboutRow);
  wrap.appendChild(el('div', { class: 'app-version', text: CONFIG.appName + ' v' + CONFIG.version + (progress.isVip() ? ' \u2022 VIP' : '') }));

  panel.appendChild(wrap);
  dom.settings.appendChild(panel);
}

function boardTravelLabel() {
  return travelTimeFor(settings.difficulty || 'normal', settings.noteSpeed || 2).toFixed(1);
}

function applyLook() {
  appearance.apply(settings.appearance);
  setReducedMotion(!!(settings.reduceEffects || settings.appearance.reduceMotion));
  save();
}

function buildAppearancePanel() {
  const box = el('div', { class: 'col', style: { marginTop: '0.6rem' } });
  box.appendChild(el('div', { style: { fontWeight: '700' }, text: i18n.t('appearance') }));

  const modeRow = el('div', { class: 'row between' });
  modeRow.appendChild(el('span', { text: i18n.t('uiTheme') }));
  const modeBtns = el('div', { class: 'row' });
  [['auto', 'modeAuto'], ['ijoro', 'modeIjoro'], ['umucyo', 'modeUmucyo']].forEach(([v, k]) => {
    modeBtns.appendChild(el('button', {
      class: 'btn small' + (settings.appearance.mode === v ? ' active' : ''), text: i18n.t(k),
      onClick: () => { settings.appearance.mode = v; applyLook(); buildSettings(); }
    }));
  });
  modeRow.appendChild(modeBtns);
  box.appendChild(modeRow);

  const setRow = el('div', { class: 'row between' });
  setRow.appendChild(el('span', { text: i18n.t('accentSet') }));
  const setBtns = el('div', { class: 'row theme-btns' });
  ACCENT_SETS.forEach((set) => {
    setBtns.appendChild(el('button', {
      class: 'btn small' + ((settings.appearance.accentSet || 'classic') === set.id ? ' active' : ''), text: i18n.t(set.labelKey),
      onClick: () => { settings.appearance.accentSet = set.id; applyLook(); buildSettings(); }
    }));
  });
  setRow.appendChild(setBtns);
  box.appendChild(setRow);

  const accRow = el('div', { class: 'col' });
  accRow.appendChild(el('span', { style: { fontSize: 'var(--fs-small)' }, text: i18n.t('accent') }));
  const sw = el('div', { class: 'swatches' });
  ACCENTS.forEach((a) => {
    sw.appendChild(el('button', {
      class: 'swatch' + (settings.appearance.accent === a.id ? ' active' : ''), style: { background: appearance.accentColor(a.id) }, title: i18n.t(a.labelKey),
      onClick: () => { settings.appearance.accent = a.id; applyLook(); buildSettings(); }
    }));
  });
  accRow.appendChild(sw);
  box.appendChild(accRow);

  const tsRow = el('div', { class: 'row between' });
  tsRow.appendChild(el('span', { text: i18n.t('textSize') }));
  const tsBtns = el('div', { class: 'textsize-row' });
  [['A-', 90], ['A', 100], ['A+', 120]].forEach(([lab, val]) => {
    tsBtns.appendChild(el('button', {
      class: 'btn small' + (settings.appearance.textSize === val ? ' active' : ''), text: lab,
      onClick: () => { settings.appearance.textSize = val; applyLook(); buildSettings(); }
    }));
  });
  tsRow.appendChild(tsBtns);
  box.appendChild(tsRow);
  box.appendChild(el('div', { style: { fontSize: 'var(--fs-caption)', color: 'var(--ink-dim)' }, text: i18n.t('travelTime', { s: boardTravelLabel() }) }));

  box.appendChild(toggleField(i18n.t('colorblindPalette'), settings.appearance.colorblind, (v) => { settings.appearance.colorblind = v; applyLook(); }));
  box.appendChild(toggleField(i18n.t('highContrast'), settings.appearance.highContrast, (v) => { settings.appearance.highContrast = v; applyLook(); }));
  box.appendChild(toggleField(i18n.t('reduceEffects'), settings.appearance.reduceMotion, (v) => { settings.appearance.reduceMotion = v; applyLook(); }));
  box.appendChild(toggleField(i18n.t('dyslexiaFont'), settings.appearance.dyslexic, (v) => { settings.appearance.dyslexic = v; applyLook(); }));

  const moodRow = el('div', { class: 'row', style: { marginTop: '0.3rem' } });
  moodRow.appendChild(el('button', {
    class: 'btn small', text: '\uD83D\uDE0A ' + i18n.t('moodChange'),
    onClick: () => { showScreen('menu-main'); setTimeout(openMoodSheet, 80); }
  }));
  box.appendChild(moodRow);
  box.appendChild(el('div', { style: { fontSize: 'var(--fs-caption)', color: 'var(--ink-dim)', lineHeight: '1.5' }, text: i18n.t('moodPrivacy') }));
  return box;
}

function rangeField(label, value, min, max, step, onChange, isFloat) {
  const row = el('label', { class: 'field' });
  const top = el('div', { class: 'row between' });
  top.appendChild(el('span', { text: label }));
  const val = el('span', { text: isFloat ? Math.round(value * 100) + '%' : value, style: { fontFamily: 'monospace' } });
  top.appendChild(val);
  row.appendChild(top);
  const inp = el('input', {
    type: 'range', min: String(min), max: String(max), step: String(step), value: String(value),
    onInput: (e) => {
      const v = parseFloat(e.target.value);
      val.textContent = isFloat ? Math.round(v * 100) + '%' : v;
      onChange(v);
    }
  });
  row.appendChild(inp);
  return row;
}

function toggleField(label, value, onChange) {
  const row = el('label', { class: 'row between', style: { cursor: 'pointer' } });
  row.appendChild(el('span', { text: label }));
  const inp = el('input', { type: 'checkbox', onChange: (e) => onChange(e.target.checked) });
  inp.checked = !!value;
  row.appendChild(inp);
  return row;
}

function save() {
  if (callbacks.saveSettings) callbacks.saveSettings(settings);
  else storage.saveSettings(settings);
}

function downloadBlob(text, filename) {
  const blob = new Blob([text], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/* ============ CALIBRATION ============ */
let calState = null;
function buildCalibration() {
  clear(dom.calibration);
  const panel = el('div', { class: 'panel', style: { maxWidth: '520px', textAlign: 'center' } });
  const header = el('div', { class: 'screen-header' });
  header.appendChild(el('button', { class: 'btn small', text: '\u2190 ' + i18n.t('back'), onClick: () => { stopMetronome(); showScreen('menu-settings'); } }));
  header.appendChild(el('h2', { text: i18n.t('calibration') }));
  panel.appendChild(header);
  panel.appendChild(el('p', { style: { opacity: '0.8', marginBottom: '0.8rem' }, text: i18n.t('tapHint') }));

  const dots = el('div', { class: 'beat-dots' });
  for (let i = 0; i < 4; i++) dots.appendChild(el('div', { class: 'beat-dot' }));
  panel.appendChild(dots);

  const pad = el('div', { class: 'tap-pad', text: i18n.t('tapBeat') });
  panel.appendChild(pad);
  dom.calResult = el('div', { style: { marginTop: '0.8rem', fontFamily: 'monospace' } });
  panel.appendChild(dom.calResult);

  panel.appendChild(el('button', {
    class: 'btn', style: { marginTop: '0.8rem' }, text: '\u25B6 ' + i18n.t('auto'),
    onClick: () => startMetronome()
  }));

  panel.appendChild(rangeField(i18n.t('calibrationOffset'), settings.calibrationOffset || 0, -200, 200, 5, (v) => {
    settings.calibrationOffset = v; save();
    if (dom.calResult) dom.calResult.textContent = i18n.t('calibrationOffset') + ': ' + v + ' ms';
  }));

  panel.appendChild(el('button', { class: 'btn primary', style: { marginTop: '0.8rem' }, text: i18n.t('done'), onClick: () => { stopMetronome(); showScreen('menu-main'); } }));

  // tap handling
  let taps = [];
  const onTap = () => {
    if (!calState || !calState.running) { startMetronome(); }
    const t = audio.getContext().currentTime;
    taps.push(t);
    pad.classList.add('flash');
    setTimeout(() => pad.classList.remove('flash'), 80);
    evaluateTaps(taps);
  };
  pad.addEventListener('pointerdown', onTap);

  dom.calibration.appendChild(panel);
  updateCalResult();
}

function updateCalResult() {
  if (dom.calResult) dom.calResult.textContent = i18n.t('calibrationOffset') + ': ' + (settings.calibrationOffset || 0) + ' ms';
}

function startMetronome() {
  const ctx = audio.getContext();
  audio.unlock();
  const bpm = 100;
  const beat = 60 / bpm;
  calState = { running: true, bpm, beat, start: ctx.currentTime + 0.3, beatIndex: 0, timers: [], dots: [] };
  const dots = dom.calibration.querySelectorAll('.beat-dot');
  for (let i = 0; i < 16; i++) {
    const when = calState.start + i * beat;
    const id = setTimeout(() => {
      audio.playCountBeep(i % 4 === 0);
      dots.forEach((d, di) => d.classList.toggle('on', di === (i % 4)));
    }, Math.max(0, (when - ctx.currentTime) * 1000));
    calState.timers.push(id);
  }
  const endId = setTimeout(() => { stopMetronome(); }, (calState.start - ctx.currentTime + 16 * beat) * 1000 + 200);
  calState.timers.push(endId);
  if (dom.calResult) dom.calResult.textContent = i18n.t('tapHint');
}

function stopMetronome() {
  if (calState) { calState.timers.forEach(clearTimeout); calState.running = false; }
}

function evaluateTaps(taps) {
  if (!calState) return;
  if (taps.length < 3) return;
  const beat = calState.beat;
  const start = calState.start;
  const deltas = [];
  for (const t of taps) {
    const rel = t - start;
    if (rel < 0) continue;
    const nearest = Math.round(rel / beat) * beat + start;
    deltas.push(t - nearest);
  }
  if (deltas.length < 3) return;
  const avg = deltas.reduce((a, b) => a + b, 0) / deltas.length;
  const ms = Math.round(-avg * 1000);
  // smooth into current
  settings.calibrationOffset = Math.round(((settings.calibrationOffset || 0) * (deltas.length) + ms) / (deltas.length + 1));
  save();
  if (dom.calResult) dom.calResult.textContent = i18n.t('calibrationOffset') + ': ' + settings.calibrationOffset + ' ms  (avg ' + (avg * 1000).toFixed(1) + ' ms)';
}

/* ============ HOW TO PLAY ============ */
function buildHowToPlay() {
  clear(dom.howtoplay);
  const panel = el('div', { class: 'panel', style: { maxWidth: '620px' } });
  const header = el('div', { class: 'screen-header' });
  header.appendChild(el('button', { class: 'btn small', text: '\u2190 ' + i18n.t('back'), onClick: () => showScreen('menu-main') }));
  header.appendChild(el('h2', { text: i18n.t('howToPlayTitle') }));
  panel.appendChild(header);
  const ul = el('ul', { class: 'help-list' });
  const items = i18n.t('howText');
  (Array.isArray(items) ? items : [items]).forEach((txt) => ul.appendChild(el('li', { text: txt })));
  panel.appendChild(ul);
  dom.howtoplay.appendChild(panel);
}

/* ============ PAUSE ============ */
function buildPause() {
  clear(dom.pause);
  const panel = el('div', { class: 'overlay-panel' });
  panel.appendChild(el('h2', { style: { marginBottom: '1rem' }, text: i18n.t('pause') }));
  panel.appendChild(el('div', { class: 'muted', style: { marginBottom: '0.7rem', textAlign: 'center' }, text: i18n.t('neonNote') }));
  const col = el('div', { class: 'col' });
  col.appendChild(el('button', { class: 'btn primary', text: i18n.t('resume'), onClick: () => callbacks.onResume && callbacks.onResume() }));
  col.appendChild(el('button', { class: 'btn', text: i18n.t('restart'), onClick: () => callbacks.onRestart && callbacks.onRestart() }));
  col.appendChild(el('button', { class: 'btn', text: i18n.t('leaderboard'), onClick: () => { buildLeaderboard('pause-menu'); showScreen('menu-leaderboard'); } }));
  col.appendChild(el('button', { class: 'btn', text: i18n.t('settings'), onClick: () => { callbacks.onPauseSettings && callbacks.onPauseSettings(); showScreen('menu-settings'); } }));
  col.appendChild(el('button', { class: 'btn danger', text: i18n.t('quit'), onClick: () => callbacks.onQuit && callbacks.onQuit() }));
  panel.appendChild(col);
  dom.pause.appendChild(panel);
}

/* ============ RESULTS ============ */
function buildResults() {
  clear(dom.results);
  dom.resultsPanel = el('div', { class: 'panel results-panel', style: { maxWidth: '520px' } });
  dom.results.appendChild(dom.resultsPanel);
}

function celebrate(panel, fail) {
  if (fail || !panel || document.body.classList.contains('reduce-fx')) return;
  const burst = el('div', { class: 'result-confetti' });
  burst.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 18; i++) {
    const bit = el('i');
    bit.style.setProperty('--x', (4 + i * 5.4) + '%');
    bit.style.setProperty('--d', (1100 + (i % 5) * 190) + 'ms');
    bit.style.setProperty('--r', (i * 47) + 'deg');
    burst.appendChild(bit);
  }
  panel.appendChild(burst);
  setTimeout(() => burst.remove(), 2100);
}

export function showResults(results, info = {}) {
  clear(dom.resultsPanel);
  dom.resultsPanel.classList.toggle('result-fail', !!results.fail);
  dom.resultsPanel.classList.toggle('result-win', !results.fail);
  const title = results.fail ? i18n.t(results.gameMode === 'lives' ? 'gameOver' : 'failed') : i18n.t('completed');
  dom.resultsPanel.appendChild(el('h2', { style: { textAlign: 'center', marginBottom: '0.5rem' }, text: title }));
  dom.resultsPanel.appendChild(el('div', { style: { textAlign: 'center', opacity: '0.75', marginBottom: '0.6rem' }, text: (results.song ? results.song.title : '') + '  •  ' + i18n.t(results.difficulty) }));
  dom.resultsPanel.appendChild(el('div', { class: 'result-note', text: i18n.t(results.fail ? 'mascotTryAgain' : 'mascotNice') }));
  celebrate(dom.resultsPanel, !!results.fail);
  if (info.firstStar) {
    const gold = el('div', { class: 'gold-star-pop' });
    gold.appendChild(el('span', { class: 'gold-star-ico', text: '\u2605', 'aria-hidden': 'true' }));
    gold.appendChild(el('span', { text: i18n.t('goldStarEarned') }));
    dom.resultsPanel.appendChild(gold);
  }

  // mascot reacts to the grade
  const moodInfo = moodFromResults(results);
  setMood(moodInfo.mood);
  const mascot = createMascot({ size: 76 });
  mascot.setMood(moodInfo.mood);
  dom.resultsPanel.appendChild(mascot.el);
  setTimeout(() => mascot.say(i18n.t(moodInfo.line)), 300);

  const grades = { S: C.hex22d3ee, A: C.hex22c55e, B: C.hexa855f7, C: C.hexf59e0b, D: C.hexf97316, F: C.hexef4444 };
  const gradeEl = el('div', { class: 'grade-big', style: { color: grades[results.grade] || C.hexffffff }, text: results.grade });
  dom.resultsPanel.appendChild(gradeEl);
  pop(gradeEl, 'pop', 400);
  let starStr = '';
  for (let i = 0; i < 5; i++) starStr += i < results.stars ? '\u2605' : '\u2606';
  dom.resultsPanel.appendChild(el('div', { class: 'stars', style: { color: C.hexf9e300 }, text: starStr }));
  if (results.level) dom.resultsPanel.appendChild(el('div', { class: 'mode-tag', text: i18n.t('level') + ' ' + results.level }));
  if (info.leveledUp) dom.resultsPanel.appendChild(el('div', { class: 'newbest', text: i18n.t('levelUp', { n: info.nextLevel }) }));
  else if (info.maxed) dom.resultsPanel.appendChild(el('div', { class: 'mode-tag', text: i18n.t('maxLevel') }));
  if (info.isBest) dom.resultsPanel.appendChild(el('div', { class: 'newbest', text: '\u2b50 ' + i18n.t('newBest') }));
  if (info.coinsEarned) {
    dom.resultsPanel.appendChild(el('div', { class: 'coin-earned', text: '\u25C9 +' + info.coinsEarned + ' ' + i18n.t('coins') }));
  }
  if (results.gameMode === 'classic') {
    dom.resultsPanel.appendChild(el('div', { class: 'mode-tag', text: i18n.t('modeClassic') }));
  } else if (results.gameMode === 'lives') {
    dom.resultsPanel.appendChild(el('div', { class: 'mode-tag', text: i18n.t('modeLives') + '  \u2665 ' + results.lives + '/' + results.livesMax }));
  }

  const grid = el('div', { class: 'results-grid', style: { marginTop: '1rem' } });
  const item = (l, v) => el('div', { class: 'result-item' }, [el('div', { class: 'v', text: v }), el('div', { class: 'l', text: l })]);
  const scoreItem = el('div', { class: 'result-item' }, [el('div', { class: 'v' }), el('div', { class: 'l', text: i18n.t('score') })]);
  grid.appendChild(scoreItem);
  countUp(scoreItem.firstChild, results.score);
  grid.appendChild(item(i18n.t('accuracy'), results.accuracy.toFixed(1) + '%'));
  grid.appendChild(item(i18n.t('maxCombo'), String(results.maxCombo)));
  grid.appendChild(item(i18n.t('perfect'), String(results.perfect)));
  grid.appendChild(item(i18n.t('good'), String(results.good)));
  grid.appendChild(item(i18n.t('miss'), String(results.miss)));
  dom.resultsPanel.appendChild(grid);

  const btns = el('div', { class: 'row', style: { marginTop: '1.2rem', justifyContent: 'center' } });
  if (info.leveledUp) {
    // The completed song unlocked the next level: play the same song faster.
    btns.appendChild(el('button', { class: 'btn primary', text: i18n.t('nextLevel') + ' (' + i18n.t('level') + ' ' + info.nextLevel + ') \u2192', onClick: () => callbacks.onRetry && callbacks.onRetry() }));
  }
  btns.appendChild(el('button', { class: 'btn' + (info.leveledUp ? '' : ' primary'), text: i18n.t('retry'), onClick: () => callbacks.onRetry && callbacks.onRetry() }));
  if (info.hasPlaylist) btns.appendChild(el('button', { class: 'btn', text: i18n.t('next') + ' \u2192', onClick: () => callbacks.onNext && callbacks.onNext() }));
  btns.appendChild(el('button', { class: 'btn', text: i18n.t('leaderboard'), onClick: () => { buildLeaderboard('results'); showScreen('menu-leaderboard'); } }));
  btns.appendChild(el('button', { class: 'btn', text: i18n.t('menu'), onClick: () => callbacks.onMenu && callbacks.onMenu() }));
  dom.resultsPanel.appendChild(btns);

  // share row (docs/02 phase 3)
  const shareRow = el('div', { class: 'share-row' });
  shareRow.appendChild(el('button', {
    class: 'btn small share wa', text: '\uD83D\uDCAC ' + i18n.t('shareWhatsapp'),
    onClick: () => { share.whatsappShare(share.resultShareText(results, i18n.t)); showToast(i18n.t('shareOpened')); }
  }));
  shareRow.appendChild(el('button', {
    class: 'btn small', text: '\uD83D\uDCF7 ' + i18n.t('shareInstagram'),
    onClick: async () => { const r = await share.copyLink(share.resultShareText(results, i18n.t)); showToast(r.ok ? i18n.t('linkCopied') : i18n.t('shareFail')); }
  }));
  shareRow.appendChild(el('button', {
    class: 'btn small', text: '\uD83C\uDFB5 ' + i18n.t('shareTiktok'),
    onClick: async () => { const r = await share.copyLink(share.resultShareText(results, i18n.t)); showToast(r.ok ? i18n.t('linkCopied') : i18n.t('shareFail')); }
  }));
  if (share.canNativeShare()) {
    shareRow.appendChild(el('button', {
      class: 'btn small', text: '\u21AA ' + i18n.t('share'),
      onClick: () => share.shareNative({ text: share.resultShareText(results, i18n.t) })
    }));
  }
  dom.resultsPanel.appendChild(shareRow);
}

/* ============ SHOP (docs/05) ============ */
function buildShop() {
  clear(dom.shop);
  const panel = el('div', { class: 'panel', style: { maxWidth: '620px' } });
  const header = el('div', { class: 'screen-header' });
  header.appendChild(el('button', { class: 'btn small', text: '\u2190 ' + i18n.t('back'), onClick: () => showScreen('menu-main') }));
  header.appendChild(el('h2', { text: i18n.t('shop') }));
  header.appendChild(el('div', { class: 'grow' }));
  header.appendChild(el('span', { class: 'coin-pill static', text: '\u25C9 ' + progress.getCoins() }));
  panel.appendChild(header);
  panel.appendChild(el('div', { class: 'notice', text: i18n.t('mockPurchaseNotice') }));

  const grid = el('div', { class: 'pack-grid' });
  purchase.getProducts().forEach((p) => {
    const card = el('div', { class: 'pack-card surface-3d' });
    card.appendChild(el('div', { class: 'pack-coins', text: '\u25C9 ' + p.coins }));
    if (p.bonus) card.appendChild(el('div', { class: 'pack-bonus', text: '+' + p.bonus + ' ' + i18n.t('bonus') }));
    card.appendChild(el('div', { class: 'pack-price', text: p.priceRwf + ' RWF' }));
    card.appendChild(el('button', {
      class: 'btn primary', text: i18n.t('buy'),
      onClick: () => doPurchase(p.id)
    }));
    grid.appendChild(card);
  });
  panel.appendChild(grid);

  // Remove ads
  const ra = purchase.getRemoveAdsProduct();
  const raRow = el('div', { class: 'shop-row surface-3d' });
  raRow.appendChild(el('div', { class: 'grow' }, [
    el('div', { style: { fontWeight: '700' }, text: progress.adsRemoved() ? '\u2713 ' + i18n.t('adsRemoved') : i18n.t('removeAds') }),
    el('div', { style: { fontSize: '0.8rem', opacity: '0.7' }, text: i18n.t('removeAdsDesc') })
  ]));
  raRow.appendChild(el('div', { class: 'pack-price', text: ra.priceRwf + ' RWF' }));
  raRow.appendChild(el('button', {
    class: 'btn primary', text: i18n.t('buy'), onClick: () => doPurchase('remove_ads')
  }));
  panel.appendChild(raRow);

  // VIP membership (mock)
  const vip = purchase.getVipProduct();
  const vipRow = el('div', { class: 'shop-row vip surface-3d' });
  vipRow.appendChild(el('div', { class: 'grow' }, [
    el('div', { style: { fontWeight: '700' }, text: (progress.isVip() ? '\u2713 ' : '\u2B50 ') + i18n.t('vip') }),
    el('div', { style: { fontSize: '0.8rem', opacity: '0.7' }, text: i18n.t('vipDesc') })
  ]));
  vipRow.appendChild(el('div', { class: 'pack-price', text: vip.priceRwf + ' RWF' }));
  vipRow.appendChild(el('button', {
    class: 'btn primary', text: i18n.t('buyVip'), onClick: () => doPurchase('vip')
  }));
  panel.appendChild(vipRow);

  // Rewarded ad (mock, offline)
  const adRow = el('div', { class: 'shop-row surface-3d' });
  adRow.appendChild(el('div', { class: 'grow' }, [
    el('div', { style: { fontWeight: '700' }, text: '\u25B6 ' + i18n.t('watchAd') }),
    el('div', { style: { fontSize: '0.8rem', opacity: '0.7' }, text: '\u25C9 +' + CONFIG.rewardedAdCoins })
  ]));
  adRow.appendChild(el('button', { class: 'btn', text: i18n.t('watchAd'), onClick: () => doWatchAd() }));
  panel.appendChild(adRow);

  // Payment methods (mock, coming soon)
  panel.appendChild(el('div', { class: 'shop-sub', text: i18n.t('payMethods') }));
  const payRow = el('div', { class: 'row' });
  PAYMENT_METHODS.forEach((m) => {
    const b = el('button', {
      class: 'btn small pay-btn', disabled: true,
      text: m.icon + '  ' + i18n.t(m.labelKey) + '  \u2022  ' + i18n.t('comingSoon')
    });
    payRow.appendChild(b);
  });
  panel.appendChild(payRow);

  dom.shop.appendChild(panel);
}

async function doPurchase(productId) {
  const res = await purchase.purchase(productId, { method: 'mock' });
  if (!res.ok) { showToast(i18n.t('purchaseFail')); return; }
  if (res.coins) { progress.addCoins(res.coins); showToast('\u25C9 +' + res.coins + ' ' + i18n.t('coins')); }
  if (res.removeAds) { progress.markAdsRemoved(); showToast(i18n.t('adsRemoved')); }
  if (res.vip) { progress.setVip(true); showToast(i18n.t('vip')); }
  progress.recordEvent('purchase_mock', { productId });
  buildShop();
}

async function doWatchAd() {
  if (!ads.isAvailable()) { showToast(i18n.t('adUnavailable')); return; }
  const res = await ads.showRewarded();
  if (!res.ok) { showToast(res.reason === 'cooldown' ? i18n.t('adCooldown') : i18n.t('adUnavailable')); return; }
  progress.addCoins(res.amount);
  progress.recordEvent('rewarded_ad_mock', { amount: res.amount });
  showToast('\u25C9 +' + res.amount + ' ' + i18n.t('adReward'));
  buildShop();
}

/* ============ ROADMAP ("Vuba aha") ============ */
function buildRoadmap() {
  clear(dom.roadmap);
  const panel = el('div', { class: 'panel', style: { maxWidth: '640px' } });
  const header = el('div', { class: 'screen-header' });
  header.appendChild(el('button', { class: 'btn small', text: '\u2190 ' + i18n.t('back'), onClick: () => showScreen('menu-main') }));
  header.appendChild(el('h2', { text: i18n.t('roadmap') }));
  panel.appendChild(header);

  const items = i18n.t('roadmapItems');
  const ul = el('ul', { class: 'help-list surface-list' });
  (Array.isArray(items) ? items : [items]).forEach((txt) => ul.appendChild(el('li', { text: txt })));
  panel.appendChild(ul);

  // Sponsorship / artist-paid promotion (docs/06 section 6)
  panel.appendChild(el('div', { class: 'shop-sub', text: i18n.t('sponsorTitle') }));
  panel.appendChild(el('div', { class: 'notice', text: i18n.t('sponsorText') }));
  panel.appendChild(el('button', {
    class: 'btn', text: i18n.t('artistPartner'),
    onClick: () => { buildArtist(); showScreen('menu-artist'); }
  }));
  dom.roadmap.appendChild(panel);
}

/* ============ LEADERBOARD (local) ============ */
let leaderboardBack = 'menu-main';
async function buildLeaderboard(backTo = 'menu-main') {
  leaderboardBack = backTo;
  clear(dom.leaderboard);
  const panel = el('div', { class: 'panel', style: { maxWidth: '640px' } });
  const header = el('div', { class: 'screen-header' });
  header.appendChild(el('button', { class: 'btn small', text: '\u2190 ' + i18n.t('back'), onClick: () => showScreen(leaderboardBack) }));
  header.appendChild(el('h2', { text: i18n.t('leaderboard') }));
  panel.appendChild(header);
  panel.appendChild(el('div', { class: 'notice', text: i18n.t('leaderboardNotice') }));

  const rows = await progress.getLocalLeaderboard(20);
  if (!rows.length) {
    panel.appendChild(stateView('empty', 'stateEmptyTitle', 'leaderboardEmpty', { labelKey: 'play', onClick: () => goMain() }));
  } else {
    const table = el('div', { class: 'lb-table' });
    rows.forEach((r) => {
      const row = el('div', { class: 'lb-row surface-3d' + (r.rank <= 3 ? ' top' : '') });
      row.appendChild(el('div', { class: 'lb-rank', text: '#' + r.rank }));
      const mid = el('div', { class: 'lb-mid' });
      mid.appendChild(el('div', { class: 'lb-song', text: r.songTitle }));
      mid.appendChild(el('div', { class: 'lb-sub', text: r.name + '  •  ' + i18n.t(r.difficulty.toLowerCase()) }));
      row.appendChild(mid);
      row.appendChild(el('div', { class: 'lb-score', text: String(r.score) }));
      table.appendChild(row);
    });
    panel.appendChild(table);
  }
  dom.leaderboard.appendChild(panel);
}

/* ============ ARTIST CARD + PARTNER SHEET (docs/04) ============ */
function buildArtist() {
  clear(dom.artist);
  const panel = el('div', { class: 'panel', style: { maxWidth: '640px' } });
  const header = el('div', { class: 'screen-header' });
  header.appendChild(el('button', { class: 'btn small', text: '\u2190 ' + i18n.t('back'), onClick: () => showScreen('menu-main') }));
  header.appendChild(el('h2', { text: i18n.t('artistPartner') }));
  panel.appendChild(header);

  const info = el('div', { class: 'notice' });
  info.appendChild(el('p', { text: artists.PARTNER_INFO.pitchEn }));
  info.appendChild(el('div', { style: { marginTop: '0.5rem' }, text: i18n.t('revenueShare') + ': ' + artists.PARTNER_INFO.revenueShare }));
  panel.appendChild(info);

  const emailRow = el('div', { class: 'shop-row' });
  emailRow.appendChild(el('div', { class: 'grow' }, [
    el('div', { style: { fontWeight: '700' }, text: i18n.t('contactEmail') }),
    el('a', { class: 'email-link', href: 'mailto:' + artists.PARTNER_INFO.email, text: artists.PARTNER_INFO.email })
  ]));
  emailRow.appendChild(el('button', {
    class: 'btn small', text: '\u2398 ' + i18n.t('copy'),
    onClick: async () => {
      try { await navigator.clipboard.writeText(artists.PARTNER_INFO.email); } catch (e) {}
      showToast(i18n.t('copied'));
    }
  }));
  panel.appendChild(emailRow);
  if (artists.PARTNER_INFO.isPlaceholder) {
    panel.appendChild(el('div', { class: 'placeholder-warn', text: i18n.t('placeholderEmailWarn') }));
  }

  panel.appendChild(el('div', { class: 'shop-sub', text: i18n.t('bundledArtists') }));
  const cards = artists.getArtistCards();
  const grid = el('div', { class: 'artist-grid' });
  cards.forEach((c) => {
    const card = el('div', { class: 'artist-card surface-3d', style: { borderColor: c.color }, onClick: () => openArtistSheet(c) });
    card.appendChild(el('div', { class: 'artist-avatar', style: { background: c.color }, text: (c.name[0] || '?') }));
    card.appendChild(el('div', { class: 'artist-name', text: c.name }));
    card.appendChild(el('div', { class: 'artist-style', text: c.style }));
    card.appendChild(el('div', { class: 'artist-count', text: c.songCount + ' ' + i18n.t('songs') }));
    grid.appendChild(card);
  });
  panel.appendChild(grid);
  dom.artist.appendChild(panel);
}

function openArtistSheet(card) {
  clear(dom.sheet);
  const box = el('div', { class: 'sheet-box' });
  box.appendChild(el('div', { class: 'sheet-handle' }));
  const head = el('div', { class: 'artist-sheet-head' });
  head.appendChild(el('div', { class: 'artist-avatar big', style: { background: card.color }, text: (card.name[0] || '?') }));
  const hinfo = el('div');
  hinfo.appendChild(el('div', { class: 'sheet-title', text: card.name }));
  hinfo.appendChild(el('div', { class: 'artist-style', text: card.style }));
  head.appendChild(hinfo);
  box.appendChild(head);
  box.appendChild(el('p', { style: { opacity: '0.85' }, text: card.bio }));
  const ul = el('ul', { class: 'help-list' });
  card.songs.forEach((s) => ul.appendChild(el('li', { text: s.title + '  (' + s.genre + ', ' + s.bpm + ' BPM)' })));
  box.appendChild(ul);
  box.appendChild(el('button', { class: 'btn primary', text: i18n.t('close'), onClick: closeSheet }));
  clear(dom.sheet);
  dom.sheet.classList.remove('profile-sheet');
  dom.sheet.appendChild(box);
  dom.sheet.classList.add('active');
}

function closeSheet() {
  dom.sheet.classList.remove('active', 'profile-sheet');
  clear(dom.sheet);
}

/* ============ TEAM / ABOUT (Manager + Developer profiles) ============ */
const TEAM = [
  {
    roleKey: 'teamManager',
    name: 'Ishema Daniel',
    img: null,
    role: {
      en: 'Manager',
      rw: 'Umuyobozi'
    },
    bio: {
      en: 'Leads ISHEMA Piano Beatz — product direction, artist partnerships, releases and quality. Keeps the game true to Rwandan music and culture.',
      rw: 'Urujya umushinga wa ISHEMA Piano Beatz — igenamigambi, ubufatanye n\'abashyarira, no kohereza umukino. Yita ko umukino uhoranye na muzika n\'uko Rwanda buhindura.'
    },
    details: [
      { label: { en: 'Role', rw: 'Inshingano' }, value: { en: 'Manager', rw: 'Umuyobozi' } },
      { label: { en: 'Focus', rw: 'Igishushanyo' }, value: { en: 'Product, partnerships & releases', rw: 'Umukino, ubufatanye n\'ibikorwa' } }
    ]
  },
  {
    roleKey: 'teamDeveloper',
    name: 'Bonfils Developer',
    img: null,
    role: {
      en: 'Lead Developer & Founder',
      rw: 'Umukora Mukuru na Uwabyazeho'
    },
    bio: {
      en: 'Full-stack software developer and tech entrepreneur based in Huye City, Rwanda. Over 5 years of professional experience designing, building and shipping production mobile apps, games, AI-powered tools and web platforms for clients and own products. Founder and lead engineer of ISHEMA Piano Beatz — conceived the game, architected the whole stack (Web Audio, Canvas rendering, IndexedDB offline storage, AI chart analysis) and drives every release. Known for clean code, fast delivery and turning ideas into polished, user-loved products.',
      rw: 'Umukora w\'injyana yo mu buryo bwose (full-stack) uwagize isomo myinshi mu Rwanda, uva i Huye. Yashinzwe imyaka 5+ mu gukora porogaramu za telefone, imikino, ibicukubwose bikoresheje AI, n\'urubugamakuru. Uwabyazeho n\'umukora mukuru wa ISHEMA Piano Beatz — we ufite ubwenge bwo gukora uyu mukino ukoresheje Web Audio, Canvas, IndexedDB, n\'isengura ry\'imyanya koresheje AI. Umuntu ujuganya code nziza, akorera vuba, aryama ibikorwa bikomeye.'
    },
    details: [
      { label: { en: 'Role', rw: 'Inshingano' }, value: { en: 'Lead Developer & Founder', rw: 'Umukora Mukuru na Uwabyazeho' } },
      { label: { en: 'Title', rw: 'Izina' }, value: { en: 'Master: Mobile App Developer, Game Developer, AI Developer, Web Developer, Analyst Developer', rw: 'Umukora mukuru: Porogaramu za telefone, Imikino, AI, Urubugamakuru, Isesengura' } },
      { label: { en: 'Location', rw: 'Aho abyibone' }, value: { en: 'Huye City, Rwanda', rw: 'Umujyi wa Huye, Rwanda' } },
      { label: { en: 'Experience', rw: 'Uburambe' }, value: { en: '5+ years professional experience', rw: 'Imyaka 5+ y\'uburambe mu gukora' } },
      { label: { en: 'Skills', rw: 'Ubuhanga' }, value: { en: 'Mobile Apps (Android/iOS), Game Dev, AI/ML, Web Dev, UI/UX, Databases, APIs, Cloud, Technical Analysis', rw: 'Porogaramu za telefone, Imikino, AI/ML, Urubugamakuru, UI/UX, Ububikamakuru, API, Amabwiriza, Isesengura' } },
      { label: { en: 'Built', rw: 'Yakoze' }, value: { en: 'ISHEMA Piano Beatz (web rhythm game), mobile apps, AI tools, web platforms', rw: 'ISHEMA Piano Beatz, porogaramu za telefone, ibikoresha bya AI, urubugamakuru' } },
      { label: { en: 'Services', rw: 'Serivisi' }, value: { en: 'Mobile app development, game development, AI solutions, web development, software analysis', rw: 'Gukora porogaramu za telefone, imikino, AI, urubugamakuru, isesengura' } },
      { label: { en: 'Tel / WhatsApp', rw: 'Telefone / WhatsApp' }, value: { en: '0733223238', rw: '0733223238' }, link: 'tel:0733223238' },
      { label: { en: 'Email', rw: 'Imeyili' }, value: { en: 'bonfilsdeveloper@gmail.com', rw: 'bonfilsdeveloper@gmail.com' }, link: 'mailto:bonfilsdeveloper@gmail.com' },
      { label: { en: 'Instagram', rw: 'Instagram' }, value: { en: 'Nii bonfils', rw: 'Nii bonfils' } },
      { label: { en: 'Facebook', rw: 'Facebook' }, value: { en: 'Dimpoz ommy Master', rw: 'Dimpoz ommy Master' } }
    ]
  }
];

function buildTeam() {
  clear(dom.team);
  const panel = el('div', { class: 'panel', style: { maxWidth: '680px' } });
  const header = el('div', { class: 'screen-header' });
  header.appendChild(el('button', { class: 'btn small', text: '\u2190 ' + i18n.t('back'), onClick: () => showScreen('menu-main') }));
  header.appendChild(el('h2', { text: i18n.t('team') }));
  panel.appendChild(header);

  const lang = 'en';

  TEAM.forEach((p) => {
    const card = el('div', { class: 'team-card' });
    const top = el('div', { class: 'team-top' });
    const imgWrap = el('div', { class: 'team-avatar' });
    if (p.img) {
      imgWrap.appendChild(el('img', { src: p.img, alt: p.name, onError: () => { imgWrap.classList.add('team-avatar-fallback'); imgWrap.textContent = (p.name[0] || '?'); } }));
    } else {
      imgWrap.classList.add('team-avatar-fallback');
      imgWrap.textContent = (p.name[0] || '?');
    }
    top.appendChild(imgWrap);
    const info = el('div', { class: 'team-info' });
    info.appendChild(el('div', { class: 'team-name', text: p.name }));
    info.appendChild(el('div', { class: 'team-role', text: p.role[lang] }));
    top.appendChild(info);
    card.appendChild(top);
    card.appendChild(el('p', { class: 'team-bio', text: p.bio[lang] }));
    const list = el('div', { class: 'team-details' });
    p.details.forEach((d) => {
      const row = el('div', { class: 'team-row' });
      row.appendChild(el('span', { class: 'team-label', text: d.label[lang] }));
      if (d.link) row.appendChild(el('a', { class: 'team-value team-link', href: d.link, text: d.value[lang] }));
      else row.appendChild(el('span', { class: 'team-value', text: d.value[lang] }));
      list.appendChild(row);
    });
    card.appendChild(list);
    panel.appendChild(card);
  });

  panel.appendChild(el('div', {
    class: 'notice', style: { marginTop: '0.7rem' },
    text: lang === 'rw'
      ? 'Uyu mukino wakozwe n\'urwego rwa ISHEMA Piano Beatz. Murakoze gukina!'
      : 'ISHEMA Piano Beatz is built and run by the ISHEMA Piano Beatz team. Thanks for playing!'
  }));

  dom.team.appendChild(panel);
}

/* ============ PRIVACY POLICY (docs/07) ============ */function buildPrivacy() {
  clear(dom.privacy);
  const panel = el('div', { class: 'panel', style: { maxWidth: '680px' } });
  const header = el('div', { class: 'screen-header' });
  header.appendChild(el('button', { class: 'btn small', text: '\u2190 ' + i18n.t('back'), onClick: () => { buildSettings(); showScreen('menu-settings'); } }));
  header.appendChild(el('h2', { text: i18n.t('privacyPolicy') }));
  panel.appendChild(header);
  const body = el('div', { class: 'privacy-body' });
  const lines = PRIVACY_EN;
  lines.forEach((p) => body.appendChild(el('p', { text: p })));
  panel.appendChild(body);
  dom.privacy.appendChild(panel);
}

const PRIVACY_EN = [
  'ISHEMA Piano Beatz runs entirely on your device. It does not collect, transmit or sell personal data.',
  'No account is required. The optional account is a local guest profile stored only in your browser.',
  'Library, charts, scores, coins, unlocks and analytics counters are stored locally (localStorage and IndexedDB) and never uploaded.',
  'The app makes no network requests while you play. Songs are bundled or imported by you and stay on your device.',
  'In-app purchases shown in the Shop are mock/disabled in this build. No payment is taken and no payment data is handled.',
  'Removing the app or clearing browser data erases all locally stored progress.',
  'Contact: see the artist/partner page for the maintainer email.'
];

const PRIVACY_RW = [
  'ISHEMA Piano Beatz ikorera kuri telefone cyangwa mudasobwa yawe gusa. Nta makuru bwite ikusanya, iyohereza cyangwa igurisha.',
  'Nta konti isabwa. Konti ihari ni iy\u2019agateganyo (guest) ibikwa mu mushakisho wawe gusa.',
  'Isomero, ibyapa, amanota, uduceri, ibyafunguwe n\u2019ibarura byose bibikwa aha (localStorage na IndexedDB) kandi ntibyoherezwa ahandi.',
  'Porogaramu ntabwo ikora ubusabe bw\u2019urusobe mu gihe ukinisha. Indirimbo ziri muri porogaramu cyangwa uzazanye ziguma kuri mudasobwa yawe.',
  'Ubwishyu bugaragara mu Iduka ni ibigereranyo (mock) muri iyi verisiyo. Nta mafaranga yishyurwa kandi nta makuru y\u2019ubwishyu akoreshwa.',
  'Gusiba porogaramu cyangwa gusiba amakuru y\u2019umushakisho bisenya aho byose byari bibikiwe.',
  'Twandikire: reba urupapuro rw\u2019umuhanzi/umufatanyabikorwa ku imeyili.'
];

function screenPanel(maxWidth) {
  const panel = el('div', { class: 'panel', style: { maxWidth: maxWidth } });
  const header = el('div', { class: 'screen-header' });
  header.appendChild(el('button', { class: 'btn small', text: '\u2190 ' + i18n.t('back'), onClick: () => goMain() }));
  header.appendChild(el('h2', { text: i18n.t(currentScreen === 'menu-achievements' ? 'achievements' : currentScreen === 'menu-daily' ? 'dailyReward' : 'stats') }));
  panel.appendChild(header);
  return panel;
}

function buildAchievements() {
  clear(dom.achievements);
  const panel = screenPanel('680px');
  const ret = progress.getRetention();
  const li = progress.getLevelInfo();
  const defs = [
    ['achievementFirstRun', ret.totalRuns, 1],
    ['achievementTenRuns', ret.totalRuns, 10],
    ['achievementThreeDays', ret.daysPlayed, 3],
    ['achievementSevenDays', ret.day7 ? 1 : 0, 1],
    ['achievementLevelFive', li.level, 5],
    ['achievementRich', progress.getCoins(), 1000]
  ];
  const list = el('div', { class: 'achievement-list' });
  defs.forEach(([key, value, goal]) => {
    const pct = Math.min(1, value / goal);
    list.appendChild(el('div', { class: 'achievement-row surface-3d' + (pct >= 1 ? ' unlocked' : '') }, [
      el('div', { class: 'achievement-mark', text: pct >= 1 ? '\u2713' : '\u25CB' }),
      el('div', { class: 'grow' }, [
        el('div', { class: 'achievement-title', text: i18n.t(key) }),
        el('div', { class: 'achievement-goal', text: Math.min(value, goal) + ' / ' + goal })
      ]),
      levelRing(pct * 100)
    ]));
  });
  panel.appendChild(list);
  dom.achievements.appendChild(panel);
}

function buildDailyReward() {
  clear(dom.daily);
  const panel = screenPanel('620px');
  const ret = progress.getRetention();
  const streak = Math.max(ret.daysPlayed || 0, ret.currentStreak || 0);
  const today = new Date().toISOString().slice(0, 10);
  let claimed = false;
  try { claimed = localStorage.getItem('ishema_daily_claim_v1') === today; } catch {}
  panel.appendChild(el('p', { class: 'notice', text: i18n.t('dayStreak') + ': ' + streak }));
  const week = el('div', { class: 'reward-week' });
  for (let i = 1; i <= 7; i++) {
    week.appendChild(el('div', { class: 'reward-day' + (i <= Math.min(streak, 7) ? ' done' : '') }, [
      el('span', { class: 'reward-day-num', text: String(i) }),
      el('span', { class: 'reward-coin', text: '\u25C9 25' })
    ]));
  }
  panel.appendChild(week);
  panel.appendChild(el('button', {
    class: 'btn primary reward-claim',
    text: claimed ? i18n.t('alreadyClaimed') : i18n.t('claimReward'),
    disabled: claimed,
    onClick: () => {
      try { localStorage.setItem('ishema_daily_claim_v1', today); } catch {}
      progress.addCoins(25);
      showToast(i18n.t('rewardReceived'));
      buildDailyReward();
    }
  }));
  dom.daily.appendChild(panel);
}

async function buildStats() {
  clear(dom.stats);
  const panel = screenPanel('680px');
  const ret = progress.getRetention();
  const li = progress.getLevelInfo();
  const counts = progress.getAnalyticsCounts();
  const scores = await progress.getLocalLeaderboard(1);
  const metrics = [
    [i18n.t('runsCompleted'), ret.totalRuns],
    [i18n.t('daysPlayed'), ret.daysPlayed],
    [i18n.t('topScore'), scores.length ? scores[0].score : 0],
    [i18n.t('level'), li.level]
  ];
  const grid = el('div', { class: 'stat-grid' });
  metrics.forEach(([label, value]) => grid.appendChild(el('div', { class: 'stat-card surface-3d' }, [
    el('div', { class: 'stat-value', text: String(value) }),
    el('div', { class: 'stat-label', text: label })
  ])));
  panel.appendChild(grid);
  const entries = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 6);
  if (!entries.length) {
    panel.appendChild(stateView('empty', 'stateEmptyTitle', 'leaderboardEmpty'));
  } else {
    const max = Math.max(1, ...entries.map((e) => e[1]));
    const bars = el('div', { class: 'stat-bars' });
    entries.forEach(([name, value]) => {
      const row = el('div', { class: 'stat-bar' }, [
        el('div', { class: 'stat-bar-label', text: name }),
        el('div', { class: 'bar' }, [el('i', { style: { width: Math.max(4, Math.round(value / max * 100)) + '%' } })]),
        el('span', { text: String(value) })
      ]);
      bars.appendChild(row);
    });
    panel.appendChild(bars);
  }
  dom.stats.appendChild(panel);
}

/* ============ PROFILE (bottom navigation tab) ============ */
async function buildProfile() {
  if (!dom.profile) return;
  const scores = await progress.getLocalLeaderboard(1).catch(() => []);
  clear(dom.profile);
  const panel = el('div', { class: 'panel profile-panel', style: { maxWidth: '620px' } });
  const header = el('div', { class: 'screen-header' });
  header.appendChild(el('h2', { text: i18n.t('statsOverview') }));
  panel.appendChild(header);

  panel.appendChild(playerBlock());
  panel.appendChild(avatarLinkRow());

  const ret = progress.getRetention();
  const li = progress.getLevelInfo();
  const chips = el('div', { class: 'profile-chips' });
  chips.appendChild(el('span', { class: 'chip' }, ['\u25C9 ' + progress.getCoins() + ' ' + i18n.t('coins')]));
  const streak = Math.max(ret.daysPlayed || 0, ret.currentStreak || 0);
  chips.appendChild(el('span', { class: 'chip' }, ['\uD83D\uDD25 ' + streak + ' ' + i18n.t('dayStreak')]));
  panel.appendChild(chips);

  const metrics = [
    [i18n.t('level'), li.level],
    [i18n.t('runsCompleted'), ret.totalRuns || 0],
    [i18n.t('daysPlayed'), ret.daysPlayed || 0],
    [i18n.t('topScore'), scores.length ? scores[0].score : 0]
  ];
  const grid = el('div', { class: 'stat-grid' });
  metrics.forEach(([label, value]) => grid.appendChild(el('div', { class: 'stat-card surface-3d' }, [
    el('div', { class: 'stat-value', text: String(value) }),
    el('div', { class: 'stat-label', text: label })
  ])));
  panel.appendChild(grid);

  const actions = el('div', { class: 'profile-actions' });
  actions.appendChild(el('button', { type: 'button', class: 'btn', text: i18n.t('stats'), onClick: () => goStats() }));
  actions.appendChild(el('button', { type: 'button', class: 'btn', text: i18n.t('achievements'), onClick: () => goAchievements() }));
  actions.appendChild(el('button', { type: 'button', class: 'btn', text: i18n.t('dailyReward'), onClick: () => goDailyReward() }));
  actions.appendChild(el('button', { type: 'button', class: 'btn', text: i18n.t('settings'), onClick: () => goSettings() }));
  actions.appendChild(el('button', { type: 'button', class: 'btn primary', text: i18n.t('more'), onClick: () => openMoreSheet() }));
  panel.appendChild(actions);

  dom.profile.appendChild(panel);
}

/* ============ UPDATE TOAST (PWA) ============ */
export function showUpdateToast(onUpdate) {
  if (!dom.updateToast) return;
  clear(dom.updateToast);
  const box = el('div', { class: 'update-box' });
  box.appendChild(el('span', { text: i18n.t('updateAvailable') }));
  box.appendChild(el('button', { class: 'btn small primary', text: i18n.t('update'), onClick: () => { clear(dom.updateToast); dom.updateToast.classList.remove('active'); onUpdate && onUpdate(); } }));
  box.appendChild(el('button', { class: 'btn small', text: i18n.t('later'), onClick: () => { clear(dom.updateToast); dom.updateToast.classList.remove('active'); } }));
  dom.updateToast.appendChild(box);
  dom.updateToast.classList.add('active');
}

/* ============ song unlock / share helpers ============ */
function tryUnlockSong(song) {
  const price = song.unlockPrice || 0;
  const res = progress.unlockSong(song.id, price);
  if (res.ok) {
    showToast(i18n.t('unlocked'));
    renderSongGrid();
    updateLibTabCounts();
    const fresh = library.getSongById(song.id) || song;
    renderDetailBar(fresh);
  } else {
    showToast(i18n.t('notEnoughCoins'));
    buildShop();
    showScreen('menu-shop');
  }
}

async function shareSong(song) {
  const text = i18n.t('shareSongText', { song: song.title, artist: song.artist });
  let r;
  try {
    r = await share.shareOrCopy({ title: song.title, text });
  } catch (e) {
    r = { ok: false };
  }
  if (r.ok && r.method === 'native') return;
  if (r.ok) showToast(i18n.t('linkCopiedShare'), 3200);
  else showToast(i18n.t('shareFail'));
}

/* ============ HUD ============ */
function buildHud() {
  // One visible pause button on the board. Every other touch goes straight to
  // the canvas (see #hud.active pointer-events rules).
  clear(dom.hud);
  const btn = el('button', {
    type: 'button', id: 'hud-pause', class: 'hud-btn', 'aria-label': i18n.t('pauseGame'),
    html: '<svg viewBox="0 0 24 24" aria-hidden="true" width="22" height="22"><rect x="6" y="5" width="4" height="14" rx="1.2" fill="currentColor"/><rect x="14" y="5" width="4" height="14" rx="1.2" fill="currentColor"/></svg>',
    onClick: (e) => { e.stopPropagation(); if (callbacks.onPauseRequest) callbacks.onPauseRequest(); }
  });
  dom.hud.appendChild(btn);
}

/* ============ editor open ============ */
export function openEditor(song) {
  if (callbacks.currentEditorSong !== song.id) callbacks.currentEditorSong = song.id;
  callbacks.currentEditorSong = song.id;
  showScreen('menu-editor');
  const canvas = document.getElementById('gameCanvas');
  library.getSongCharts(song).then((charts) => {
    const chart = charts && charts[settings.difficulty] ? charts[settings.difficulty] : (charts ? charts.expert : null);
    editor.create({
      canvasEl: canvas,
      containerEl: dom.editor,
      song,
      chart: chart ? { ...chart, title: song.title, artist: song.artist } : null,
      onChange: () => {}
    });
    if (dom.edTitle) dom.edTitle.textContent = i18n.t('editing') + ': ' + song.title;
    const v = editor.getView();
    if (v) {
      const bpmIn = document.getElementById('ed-bpm'); if (bpmIn) bpmIn.value = Math.round(v.bpm);
      const offIn = document.getElementById('ed-off'); if (offIn) offIn.value = Math.round(v.offset * 1000);
      const snapSel = document.getElementById('ed-snap'); if (snapSel) snapSel.value = String(v.snap);
    }
  });
}

export function refreshLibrary() {
  return library.loadLibrary().then(() => {
    renderSongGrid();
    // Keep Home in step with the library: after an import, Home shows the
    // saved song and its Import button, never the empty-library prompt.
    buildMain();
    if (selectedSong) {
      const still = library.getSongById(selectedSong.id);
      if (still) { selectedSong = still; renderDetailBar(still); }
    }
  });
}

export function setPlaylist(pl) { currentPlaylist = pl; }
export function getCurrentPlaylist() { return currentPlaylist; }

export function getDom() { return dom; }
export function goMain() { library.stopPreview(); buildMain(); showScreen('menu-main'); }
export function goLibrary() { showScreen('menu-library'); refreshLibrary(); }
export function goHud() { showScreen('hud'); }
export function goPause() { showScreen('pause-menu'); }
export function goResults() { showScreen('results'); }
export function goShop() { buildShop(); showScreen('menu-shop'); }
export function goRoadmap() { buildRoadmap(); showScreen('menu-roadmap'); }
export function goLeaderboard() { buildLeaderboard(); showScreen('menu-leaderboard'); }
export function goArtist() { buildArtist(); showScreen('menu-artist'); }
export function goTeam() { buildTeam(); showScreen('menu-team'); }
export function goPrivacy() { buildPrivacy(); showScreen('menu-privacy'); }
export function goImport(song) { importTimingSong = song || null; buildImport(); showScreen('menu-import'); }
export function goSettings() { buildSettings(); showScreen('menu-settings'); }
export function goCalibration() { buildCalibration(); showScreen('menu-calibration'); }
export function goHowToPlay() { buildHowToPlay(); showScreen('menu-howtoplay'); }
export function goAchievements() { buildAchievements(); showScreen('menu-achievements'); }
export function goProfile() { showScreen('menu-profile'); buildProfile(); }
export function goDailyReward() { buildDailyReward(); showScreen('menu-daily'); }
export function goStats() { buildStats(); showScreen('menu-stats'); }
export function goMoodSheet() { openMoodSheet(); }
export function goMoreSheet() { openMoreSheet(); }
export function goCreditsSheet() { openCreditsSheet(); }
