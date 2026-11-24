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
  'menu-privacy': 'privacy',
  'menu-achievements': 'achievements',
  'menu-daily': 'dailyReward',
  'menu-stats': 'stats'
};

const NAV_ITEMS = [
  { id: 'menu-main', key: 'navHome', icon: 'home', go: () => goMain() },
  { id: 'menu-library', key: 'navLibrary', icon: 'library', go: () => goLibrary() },
  { id: 'menu-shop', key: 'navShop', icon: 'shop', go: () => goShop() },
  { id: 'menu-leaderboard', key: 'navLeaderboard', icon: 'trophy', go: () => goLeaderboard() },
  { id: 'menu-settings', key: 'navSettings', icon: 'gear', go: () => goSettings() }
];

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
  const back = el('button', { type: 'button', class: 'tb-btn tb-back', html: ICONS.back, 'aria-label': i18n.t('back'), onClick: () => goMain() });
  const title = el('div', { class: 'tb-title' });
  const more = el('button', { type: 'button', class: 'tb-btn tb-more', html: ICONS.more, 'aria-label': i18n.t('more'), onClick: () => goMoreSheet() });
  const bar = el('header', { id: 'app-topbar', class: 'app-topbar' }, [back, title, more]);
  root.insertBefore(bar, root.firstChild);

  const nav = el('nav', { id: 'app-bottomnav', class: 'app-bottomnav' });
  const buttons = NAV_ITEMS.map((item) => {
    const label = el('span', { class: 'bn-label' });
    const button = el('button', {
      type: 'button',
      class: 'bottom-nav-btn',
      dataset: { screen: item.id },
      onClick: item.go
    }, [el('span', { class: 'bn-icon', html: ICONS[item.icon] }), label]);
    nav.appendChild(button);
    return { item, button, label };
  });
  root.appendChild(nav);

  dom.topbar = bar;
  dom.topbarBack = back;
  dom.topbarTitle = title;
  dom.topbarMore = more;
  dom.bottomnav = nav;
  dom.navButtons = buttons;
}

function syncShell(id) {
  currentScreen = id;
  const shelled = Object.prototype.hasOwnProperty.call(SHELL_TITLES, id);
  const navIds = NAV_ITEMS.map((n) => n.id);
  dom.topbar.hidden = !shelled;
  dom.bottomnav.hidden = !navIds.includes(id);
  document.body.dataset.shell = shelled ? 'on' : 'off';
  dom.topbarTitle.textContent = shelled ? i18n.t(SHELL_TITLES[id]) : '';
  dom.topbarBack.hidden = id === 'menu-main' || navIds.includes(id);
  dom.topbarMore.hidden = id === 'menu-editor';
  dom.topbarBack.setAttribute('aria-label', i18n.t('back'));
  dom.topbarMore.setAttribute('aria-label', i18n.t('more'));
  dom.navButtons.forEach(({ item, button, label }) => {
    label.textContent = i18n.t(item.key);
    button.classList.toggle('active', id === item.id);
    button.setAttribute('aria-label', i18n.t(item.key));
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
  heart:   '<svg viewBox="0 0 24 24" class="ic ic-bounce"><path d="M12 20s-7-4.4-7-9.3A3.7 3.7 0 0 1 12 8a3.7 3.7 0 0 1 7 2.7C19 15.6 12 20 12 20Z"/></svg>'
};

export function iconSVG(name) { return ICONS[name] || ICONS.more; }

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

  let rect = null;
  const onMove = (e) => {
    if (prefersReducedMotion()) return;
    if (!rect) rect = card.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    card.style.setProperty('--sx', (px * 100) + '%');
    card.style.setProperty('--sy', (py * 100) + '%');
    card.style.setProperty('--ry', ((px - 0.5) * 5).toFixed(2) + 'deg');
    card.style.setProperty('--rx', ((0.5 - py) * 5).toFixed(2) + 'deg');
  };
  const reset = () => {
    rect = null;
    card.style.setProperty('--rx', '0deg');
    card.style.setProperty('--ry', '0deg');
    card.classList.remove('pressing');
  };
  card.addEventListener('pointermove', onMove);
  card.addEventListener('pointerenter', (e) => { rect = card.getBoundingClientRect(); onMove(e); });
  card.addEventListener('pointerleave', reset);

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
      if (rect) {
        rp.style.left = (e.clientX - rect.left) + 'px';
        rp.style.top = (e.clientY - rect.top) + 'px';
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
  box.appendChild(el('button', { class: 'btn danger qa-btn', text: (anchor && anchor.dataset.cancel) || 'Close', onClick: closeQuickActions }));
  const close = (e) => { if (e.target === sheet) closeQuickActions(); };
  sheet.innerHTML = '';
  sheet.appendChild(box);
  sheet.classList.add('active');
  sheet.addEventListener('click', close);
}
export function closeQuickActions() {
  const sheet = document.getElementById('sheet');
  if (sheet) { sheet.classList.remove('active'); sheet.innerHTML = ''; }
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

export function showLoading(on) {
  dom.loading.classList.toggle('active', !!on);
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
  const last = progress.getLastSong && progress.getLastSong();
  let idx = homeIndex % Math.max(1, lib.length);
  if (!lib.length) return library.demoSongs()[0];
  return selectedSong || (last && library.getSongById(last)) || lib[idx] || lib[0];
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

  // ---- top bar ----
  const top = el('div', { class: 'home-top' });
  const li = progress.getLevelInfo();
  const lvlChip = el('button', { class: 'chip', title: i18n.t('level'), onClick: () => showToast(li.rank + ' \u00b7 ' + li.into + '/' + li.need + ' XP') });
  lvlChip.appendChild(levelRing(li.pct));
  lvlChip.appendChild(el('span', { class: 'rank-badge', text: 'L' + li.level }));
  top.appendChild(lvlChip);

  const coinChip = el('button', { class: 'chip coin-badge', title: i18n.t('shop'), onClick: () => goShop() });
  coinChip.appendChild(el('span', { text: '\u25C9' }));
  const coinVal = el('span', { text: '0' });
  coinChip.appendChild(coinVal);
  countUp(coinVal, progress.getCoins());
  top.appendChild(coinChip);

  const ret = progress.getRetention ? (progress.getRetention() || {}) : {};
  const streak = ret.streak || ret.currentStreak || 0;
  top.appendChild(el('button', { class: 'chip flame-chip', title: i18n.t('dailyReward'), text: '\uD83D\uDD25 ' + streak, onClick: () => showToast(i18n.t('dailyReward')) }));

  top.appendChild(el('span', { class: 'grow' }));

  const moodChip = el('button', { class: 'chip mood-chip', onClick: () => openMoodSheet() });
  moodChip.appendChild(el('span', { class: 'mood-dot' }));
  moodChip.appendChild(el('span', { text: pm ? i18n.t(moodLabelKey(pm)) : i18n.t('moodQuestion') }));
  top.appendChild(moodChip);

  const mute = el('button', { class: 'chip', title: i18n.t('musicVolume'), text: (settings.musicVolume > 0 ? '\uD83D\uDD0A' : '\uD83D\uDD07'), onClick: (e) => {
    settings.musicVolume = settings.musicVolume > 0 ? 0 : 0.8;
    audio.setMusicVolume(settings.musicVolume);
    e.currentTarget.textContent = settings.musicVolume > 0 ? '\uD83D\uDD0A' : '\uD83D\uDD07';
    save();
  } });
  top.appendChild(mute);
  home.appendChild(top);

  // ---- wordmark ----
  const wm = el('div', { class: 'wordmark' });
  wm.appendChild(el('span', { class: 'wm-main', text: 'ISHEMA' }));
  wm.appendChild(el('span', { class: 'wm-sub', text: 'PIANO BEATZ' }));
  home.appendChild(wm);

  // ---- mascot (peeks beside the card) ----
  const mascot = createMascot({ size: 62 });
  mascot.setMood(pm ? mascotMoodFor(pm) : 'idle');
  const mWrap = el('div', { class: 'home-mascot' }, [mascot.el]);
  home.appendChild(mWrap);
  setTimeout(() => mascot.say(pm ? i18n.t(moodLabelKey(pm)) : i18n.t('mascotHi')), 400);

  // ---- center card ----
  const song = homeSong();
  const cc = el('div', { class: 'center-card icard' });
  const ccTop = el('div', { class: 'cc-top' });
  const cover = coverFor(song);
  cover.className = 'cc-cover' + (song.cover ? '' : '');
  ccTop.appendChild(cover);
  const info = el('div', { class: 'cc-info' });
  info.appendChild(el('div', { class: 'cc-title', text: song.title }));
  info.appendChild(el('div', { class: 'cc-artist', text: song.artist + (song.bpm ? '  \u2022  ' + Math.round(song.bpm) + ' BPM' : '') }));
  const stats = el('div', { class: 'cc-stats' });
  const starsEl = el('span', { class: 'cc-stars', text: '\u2606\u2606\u2606\u2606\u2606' });
  stats.appendChild(starsEl);
  stats.appendChild(el('span', { text: i18n.t('yourBest') + ': 0' }));
  info.appendChild(stats);
  const eq = el('div', { class: 'cc-eq' });
  for (let i = 0; i < 4; i++) eq.appendChild(el('span'));
  info.appendChild(eq);
  ccTop.appendChild(info);
  cc.appendChild(ccTop);

  // cover: tap = preview, swipe = change featured, long-press = quick actions
  cover.addEventListener('click', async () => {
    const ok = await library.previewSong(song);
    if (ok) showToast(i18n.t('preview'));
  });
  cover.addEventListener('contextmenu', (e) => e.preventDefault());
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

  const controls = el('div', { class: 'cc-controls' });
  const cont = el('button', { class: 'btn small', text: '\u21BB ' + i18n.t('continue'), onClick: () => startSelected(song) });
  controls.appendChild(cont);
  const seg = el('div', { class: 'seg' });
  [['lives', i18n.t('modeLives')], ['classic', i18n.t('modeClassic')]].forEach(([id, label]) => {
    seg.appendChild(el('button', { class: settings.gameMode === id ? 'active' : '', text: label, onClick: () => { settings.gameMode = id; save(); buildMain(); } }));
  });
  controls.appendChild(seg);
  cc.appendChild(controls);

  const daily = el('div', { class: 'cc-daily' });
  daily.appendChild(el('span', { text: '\uD83D\uDD25 ' + i18n.t('dailyChallenge') }));
  const barWrap = el('span', { class: 'bar' });
  const barFill = el('i');
  barWrap.appendChild(barFill);
  daily.appendChild(barWrap);
  cc.appendChild(daily);
  const dailyPct = Math.max(5, Math.min(100, Math.round((streak / 7) * 100)));
  requestAnimationFrame(() => { barFill.style.width = dailyPct + '%'; });

  const tips = ['goalThreeStar', 'practice', 'moodForYou'];
  cc.appendChild(el('div', { class: 'cc-tip', text: i18n.t('tipPrefix') + ': ' + i18n.t(tips[progress.getLevelInfo().level % tips.length]) }));

  const tangira = el('button', { class: 'tangira-btn', text: '\u25B6 ' + i18n.t('homeTangira'), onClick: () => startSelected(song) });
  cc.appendChild(tangira);
  home.appendChild(cc);

  // async: best stars/score for the cover song
  bestFor(song).then((b) => {
    if (b) { starsEl.textContent = starsText(b.stars || 0); stats.lastChild.textContent = i18n.t('yourBest') + ': ' + b.score; }
  });
  showQuickActionsFor(cover, song);

  // ---- feature grid (2 x 3) ----
  const grid = el('div', { class: 'home-grid' });
  const lib = library.getLibrary();
  grid.appendChild(createCard({ variant: 'home', icon: 'library', title: i18n.t('library'), subtitle: i18n.t('starsCollected', { n: 0 }), badge: String(lib.length), mood: 'ituje', index: 0, onClick: () => goLibrary() }));
  grid.appendChild(createCard({ variant: 'home', icon: 'shop', title: i18n.t('shop'), subtitle: i18n.t('dailyReward'), mood: 'nezerewe', index: 1, onClick: () => goShop() }));
  grid.appendChild(createCard({ variant: 'home', icon: 'trophy', title: i18n.t('leaderboard'), subtitle: li.rank, mood: 'nitonze', index: 2, onClick: () => goLeaderboard() }));
  grid.appendChild(createCard({ variant: 'home', icon: 'reward', title: i18n.t('dailyReward'), subtitle: i18n.t('dailyChallenge'), badge: streak ? String(streak) : '', mood: 'imbaraga', index: 3, onClick: () => goDailyReward() }));
  grid.appendChild(createCard({ variant: 'home', icon: 'achieve', title: i18n.t('achievements'), ring: { value: li.pct }, mood: 'nezerewe', index: 4, onClick: () => goAchievements() }));
  grid.appendChild(createCard({ variant: 'home', icon: 'gear', title: i18n.t('settings'), subtitle: li.rank, mood: 'ituje', index: 5, onClick: () => { buildSettings(); showScreen('menu-settings'); } }));
  home.appendChild(grid);

  // ---- footer ----
  const foot = el('div', { class: 'home-foot' });
  foot.appendChild(el('span', { text: CONFIG.appName + ' v' + CONFIG.version }));
  const footRight = el('div', { class: 'row' });
  footRight.appendChild(el('button', { class: 'chip', text: i18n.t('more') + ' \u22EF', onClick: openMoreSheet }));
  footRight.appendChild(el('button', { class: 'chip', text: i18n.t('credits'), onClick: openCreditsSheet }));
  foot.appendChild(footRight);
  home.appendChild(foot);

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
  const grid = el('div', { class: 'more-grid' });
  const mk = (label, fn) => el('button', { class: 'btn', text: label, onClick: () => { closeSheet(); fn(); } });
  grid.appendChild(mk(i18n.t('editor'), () => { callbacks.openEditorPicker && callbacks.openEditorPicker(); }));
  grid.appendChild(mk(i18n.t('import'), () => showScreen('menu-import')));
  grid.appendChild(mk(i18n.t('roadmap'), () => { buildRoadmap(); showScreen('menu-roadmap'); }));
  grid.appendChild(mk(i18n.t('howToPlay'), () => showScreen('menu-howtoplay')));
  grid.appendChild(mk(i18n.t('artistPartner'), () => { buildArtist(); showScreen('menu-artist'); }));
  grid.appendChild(mk(i18n.t('team'), () => { buildTeam(); showScreen('menu-team'); }));
  grid.appendChild(mk(i18n.t('calibration'), () => { buildCalibration(); showScreen('menu-calibration'); }));
  grid.appendChild(mk(i18n.t('favorites'), () => { filter.tab = 'favorites'; showScreen('menu-library'); refreshLibrary(); }));
  grid.appendChild(mk(i18n.t('stats'), () => goStats()));
  grid.appendChild(mk(i18n.t('privacyPolicy'), () => { buildPrivacy(); showScreen('menu-privacy'); }));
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

function tabSongs(tab) {
  if (tab === 'featuredArtists') {
    const lib = library.getLibrary();
    return lib.filter((s) => !!artists.getArtistCard(s.artist));
  }
  return library.filterSongs({ tab, genre: filter.genre, query: filter.query });
}

function buildLibrary() {
  clear(dom.library);
  const wrap = el('div', { class: 'isomero' });

  const head = el('div', { class: 'isomero-head' });
  head.appendChild(el('button', { class: 'btn small', text: '\u2190', title: i18n.t('back'), onClick: () => { library.stopPreview(); showScreen('menu-main'); } }));
  head.appendChild(el('h2', { text: i18n.t('library') }));
  head.appendChild(el('span', { class: 'grow' }));
  const moodName = progress.getMood();
  head.appendChild(el('button', { class: 'mood-chip', onClick: () => openMoodSheet() }, [
    el('span', { class: 'mood-dot' }),
    el('span', { text: moodName ? i18n.t(moodLabelKey(moodName)) : i18n.t('moodQuestion') })
  ]));
  wrap.appendChild(head);

  const searchRow = el('div', { class: 'isomero-searchrow' });
  searchRow.appendChild(el('input', {
    type: 'search', placeholder: i18n.t('search'), value: filter.query,
    onInput: (e) => { filter.query = e.target.value; renderSongGrid(); }
  }));
  const genreSel = el('select', { onChange: (e) => { filter.genre = e.target.value; renderSongGrid(); } });
  genreSel.appendChild(el('option', { value: 'all', text: i18n.t('allGenres') }));
  library.GENRES.forEach((g) => { const o = el('option', { value: g, text: g }); if (filter.genre === g) o.selected = true; genreSel.appendChild(o); });
  searchRow.appendChild(genreSel);
  const sortSel = el('select', { onChange: (e) => { filter.sort = e.target.value; renderSongGrid(); } });
  [['default', i18n.t('sortBy')], ['title', i18n.t('sortTitle')], ['bpm', i18n.t('sortBpm')], ['new', i18n.t('sortNew')], ['energy', i18n.t('energy')]].forEach(([v, l]) => {
    const o = el('option', { value: v, text: l }); if (filter.sort === v) o.selected = true; sortSel.appendChild(o);
  });
  searchRow.appendChild(sortSel);
  wrap.appendChild(searchRow);

  // tabs with animated underline + counts
  const tabs = el('div', { class: 'isomero-tabs' });
  LIB_TABS.forEach(([id, key]) => {
    const count = tabSongs(id).length;
    const t = el('button', { class: 'isomero-tab' + (filter.tab === id ? ' active' : ''), onClick: () => { filter.tab = id; buildLibrary(); } });
    t.appendChild(el('span', { text: i18n.t(key) }));
    t.appendChild(el('span', { class: 'cnt', text: String(count) }));
    tabs.appendChild(t);
  });
  wrap.appendChild(tabs);

  // "Made for your mood" row
  const featured = el('div', { class: 'featured-row' });
  featured.appendChild(el('span', { style: { alignSelf: 'center', fontSize: 'var(--fs-caption)', color: 'var(--ink-dim)', writingMode: 'vertical-rl', transform: 'rotate(180deg)' }, text: i18n.t('moodForYou') }));
  wrap.appendChild(featured);
  const profile = recommendProfile(progress.getMood());
  const rec = recommendSongs(profile, 6);
  rec.forEach((s) => {
    const c = el('button', { class: 'featured-card song-card icard', onClick: () => { selectSong(s); } });
    const cov = el('div', { class: 'fc-cover', style: { background: coverGrad(s.title) }, text: (s.title || '?').charAt(0).toUpperCase() });
    c.appendChild(cov);
    const body = el('div', { class: 'fc-body' });
    body.appendChild(el('div', { class: 'fc-t', text: s.title }));
    body.appendChild(el('div', { class: 'fc-a', text: s.artist }));
    c.appendChild(body);
    featured.appendChild(c);
  });

  const scroll = el('div', { class: 'isomero-scroll' });
  dom.songGrid = el('div', { class: 'isomero-grid' });
  scroll.appendChild(dom.songGrid);
  wrap.appendChild(scroll);

  dom.detailBar = el('div', { class: 'isomero-bar' });
  wrap.appendChild(dom.detailBar);

  dom.library.appendChild(wrap);
  renderSongGrid();
  renderDetailBar(selectedSong);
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

function renderSongGrid() {
  if (!dom.songGrid) return;
  clear(dom.songGrid);
  const profile = recommendProfile(progress.getMood());
  let songs = tabSongs(filter.tab);
  songs = applySort(songs, filter.sort, profile);
  if (!songs.length) {
    dom.songGrid.appendChild(stateView('empty', 'stateEmptyTitle', 'noSongs', { labelKey: 'navImport', onClick: () => goImport() }));
    return;
  }
  songs.forEach((song, i) => {
    const unlocked = progress.isSongUnlocked(song);
    const card = el('button', { type: 'button', class: 'scard song-card', style: { '--i': String(i), '--song': coverColor(song.title) } });
    if (selectedSong && selectedSong.id === song.id) card.classList.add('selected');

    const cov = el('div', { class: 'scard-cover', style: { background: coverGrad(song.title) } });
    cov.appendChild(el('div', { class: 'imigongo' }));
    cov.appendChild(el('div', { class: 'genre-ico', text: genreIcon(song.genre) }));
    card.appendChild(cov);

    if (song.isRwandan) card.appendChild(el('div', { class: 'rw-ribbon', text: 'RW' }));
    if (artists.getArtistCard(song.artist)) card.appendChild(el('div', { class: 'utegereje-chip', text: '\u2713 ' + i18n.t('ifiteChip') }));

    const heart = el('button', { class: 'heart-btn' + (song.favorite ? ' on' : ''), text: song.favorite ? '\u2665' : '\u2661', title: i18n.t('favorite'), onClick: async (e) => {
      e.stopPropagation();
      await library.toggleFavorite(song);
      heart.classList.toggle('on', song.favorite);
      heart.textContent = song.favorite ? '\u2665' : '\u2661';
      if (song.favorite) { heart.classList.add('on'); pop(heart, 'pop', 400); }
    } });
    card.appendChild(heart);

    if (!unlocked) card.appendChild(el('div', { class: 'lock-overlay', text: '\u25C9 ' + (song.unlockPrice || 0) }));

    const inRange = (song.bpm || 0) >= profile.minBpm && (song.bpm || 0) <= profile.maxBpm;
    if (inRange) card.appendChild(el('div', { class: 'mood-match', text: i18n.t('moodMatch') }));

    const body = el('div', { class: 'scard-body' });
    body.appendChild(el('div', { class: 'scard-t', text: song.title }));
    body.appendChild(el('div', { class: 'scard-a', text: song.artist }));
    const meta = el('div', { class: 'scard-meta' });
    meta.appendChild(el('span', { class: 'bpm-chip', text: (song.bpm ? Math.round(song.bpm) : '--') + ' BPM' }));
    const eb = el('span', { class: 'energy-bar' });
    const e = energyLevel(song.bpm);
    // emotion by song energy: calm / focused / energetic
    const songMood = e >= 3 ? 'imbaraga' : (e <= 1 ? 'ituje' : 'nitonze');
    card.dataset.mood = songMood;
    const moodCol = getMoodColor(songMood);
    if (moodCol) card.style.setProperty('--icard-mood', moodCol);
    for (let k = 0; k < 3; k++) eb.appendChild(el('i', { class: k < e ? 'on' : '' }));
    meta.appendChild(eb);
    const dd = el('span', { class: 'diff-dots' });
    ['e', 'h', 'n', 'z'].forEach((c) => dd.appendChild(el('i', { class: c + ' off' })));
    meta.appendChild(dd);
    body.appendChild(meta);
    const slots = el('div', { class: 'star-slots', text: '\u2606\u2606\u2606\u2606\u2606' });
    body.appendChild(slots);
    card.appendChild(body);

    card.addEventListener('click', () => { if (!unlocked) { tryUnlockSong(song); return; } selectSong(song); });
    attachCardQuickActions(card, song);

    dom.songGrid.appendChild(card);
    bestFor(song).then((b) => { if (b) slots.textContent = starsText(b.stars || 0); });
  });
}

function attachCardQuickActions(card, song) {
  card.dataset.cancel = i18n.t('close');
  let lp = 0;
  card.addEventListener('pointerdown', () => {
    lp = setTimeout(() => openQuickActions(card, [
      { label: '\u270E ' + i18n.t('openInEditor'), onClick: () => { if (callbacks.openEditor) callbacks.openEditor(song); } },
      { label: '\uD83D\uDD0D ' + i18n.t('analyze'), onClick: () => analyzeSong(song) },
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
  renderDetailBar(song);
  library.previewSong(song).catch(() => {});
  setTimeout(() => library.stopPreview(), 10000);
}

function renderDetailBar(song) {
  if (!dom.detailBar) return;
  clear(dom.detailBar);
  if (!song) {
    dom.detailBar.appendChild(el('div', { class: 'bar-song' }, [
      el('div', { class: 't', text: i18n.t('selectSongHint') }),
      el('div', { class: 's', text: i18n.t('moodForYou') + ': ' + i18n.t(moodLabelKey(progress.getMood() || 'nitonze')) })
    ]));
    return;
  }
  dom.detailBar.style.setProperty('--song', coverColor(song.title));
  const info = el('div', { class: 'bar-song' });
  info.appendChild(el('div', { class: 't', text: song.title }));
  info.appendChild(el('div', { class: 's', text: song.artist + (song.bpm ? '  \u2022  ' + Math.round(song.bpm) + ' BPM' : '') }));
  dom.detailBar.appendChild(info);

  const diffs = ['easy', 'normal', 'hard', 'expert'];
  if (!settings.difficulty) settings.difficulty = 'normal';
  const seg = el('div', { class: 'seg' });
  const expertBtn = el('button', {
    class: settings.difficulty === 'expert' ? 'active' : '',
    text: i18n.t('expert') + ' \uD83D\uDD12',
    onClick: () => { settings.difficulty = 'expert'; save(); renderDetailBar(song); }
  });
  diffs.forEach((d) => {
    if (d === 'expert') { seg.appendChild(expertBtn); return; }
    seg.appendChild(el('button', { class: settings.difficulty === d ? 'active' : '', text: i18n.t(d), onClick: () => { settings.difficulty = d; save(); renderDetailBar(song); } }));
  });
  dom.detailBar.appendChild(seg);
  expertUnlocked(song).then((ok) => { if (ok) { expertBtn.textContent = i18n.t('expert'); expertBtn.style.color = C.hexc084fc; } });

  if (progress.isSongUnlocked(song)) {
    dom.detailBar.appendChild(el('button', { class: 'btn primary start-pulse', text: '\u25B6 ' + i18n.t('start'), onClick: () => startSelected(song) }));
  } else {
    dom.detailBar.appendChild(el('button', { class: 'btn primary', text: '\u25C9 ' + i18n.t('unlock') + ' (' + (song.unlockPrice || 0) + ')', onClick: () => tryUnlockSong(song) }));
  }

  const pv = el('button', {
    class: 'btn small', text: '\uD83C\uDFA7 ' + i18n.t('preview'),
    onPointerdown: async () => { const ok = await library.previewSong(song); if (ok) pv.textContent = '\u25A0 ' + i18n.t('preview'); },
    onPointerup: () => { library.stopPreview(); pv.textContent = '\uD83C\uDFA7 ' + i18n.t('preview'); },
    onPointerleave: () => { library.stopPreview(); pv.textContent = '\uD83C\uDFA7 ' + i18n.t('preview'); }
  });
  dom.detailBar.appendChild(pv);
  dom.detailBar.appendChild(el('button', { class: 'btn small', text: '\uD83C\uDFB2 ' + i18n.t('practice'), onClick: () => { settings.noFail = true; save(); startSelected(song); } }));
  dom.detailBar.appendChild(el('button', { class: 'btn small', text: '\u270E ' + i18n.t('openInEditor'), onClick: () => { if (callbacks.openEditor) callbacks.openEditor(song); } }));
  dom.detailBar.appendChild(el('button', { class: 'btn small', text: '\uD83D\uDD0D ' + i18n.t('analyze'), title: i18n.t('autoChart'), onClick: () => analyzeSong(song) }));

  const goal = el('div', { class: 'goal-line' });
  goal.appendChild(el('span', { text: i18n.t('goalThreeStar') }));
  const best = el('b', { text: '\u2014 ' + i18n.t('yourBest') });
  goal.appendChild(best);
  dom.detailBar.appendChild(goal);
  bestFor(song).then((b) => { if (b) best.textContent = b.grade + '  ' + b.score + '  ' + starsText(b.stars || 0); });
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
    renderDetailBar(song);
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
function buildImport() {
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
    type: 'file', id: 'imp-files', multiple: true, accept: 'audio/*',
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
    class: 'btn primary import-cta',
    text: '\uD83D\uDCC1 ' + i18n.t('chooseFolder'),
    onClick: () => fileInput.click()
  }));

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

  dom.import.appendChild(panel);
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
    res.failures.forEach((f) => dom.importFailures.appendChild(el('div', { text: '\u2022 ' + f.name })));
  }
  await refreshLibrary();
  showToast(i18n.t('importDone'));
}

/* ============ EDITOR SHELL ============ */
function buildEditorShell() {
  clear(dom.editor);
  const top = el('div', { class: 'ed-bar' });
  top.appendChild(el('button', { class: 'btn small', text: '\u2190 ' + i18n.t('back'), onClick: () => { editor.close(); showScreen('menu-library'); refreshLibrary(); } }));
  dom.edTitle = el('span', { style: { fontWeight: '700' }, text: i18n.t('editor') });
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

  // tile speed (1..5, default 2). Maps to travel time on the board.
  wrap.appendChild(rangeField(i18n.t('tileSpeed'), settings.noteSpeed, 1, 5, 1, (v) => { settings.noteSpeed = v; save(); buildSettings(); }));
  wrap.appendChild(rangeField(i18n.t('musicVolume'), settings.musicVolume, 0, 1, 0.05, (v) => { settings.musicVolume = v; audio.setMusicVolume(v); save(); }, true));
  wrap.appendChild(rangeField(i18n.t('effectsVolume'), settings.sfxVolume, 0, 1, 0.05, (v) => { settings.sfxVolume = v; audio.setSfxVolume(v); save(); }, true));
  wrap.appendChild(rangeField(i18n.t('audioOffset'), settings.audioOffset, -300, 300, 5, (v) => { settings.audioOffset = v; save(); }));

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

  // language
  const langRow = el('div', { class: 'row between' });
  langRow.appendChild(el('span', { text: i18n.t('language') }));
  const langBtns = el('div', { class: 'row' });
  i18n.LANGS.forEach((L) => {
    langBtns.appendChild(el('button', {
      class: 'btn small' + (settings.language === L.code ? ' active' : ''), text: L.label,
      onClick: () => { settings.language = L.code; i18n.setLanguage(L.code); save(); }
    }));
  });
  langRow.appendChild(langBtns);
  wrap.appendChild(langRow);

  // ---- appearance (personal look) ----
  wrap.appendChild(buildAppearancePanel());

  // key remap
  wrap.appendChild(el('div', { style: { marginTop: '0.5rem', fontWeight: '700' }, text: i18n.t('keyRemap') }));
  const bindings = input.getBindings();
  ['0', '1', '2', '3', '4'].forEach((lane, i) => {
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

  // board style
  const boardStyleRow = el('div', { class: 'row between', style: { marginTop: '0.6rem' } });
  boardStyleRow.appendChild(el('span', { text: i18n.t('boardStyle') }));
  const boardStyleBtns = el('div', { class: 'row' });
  [['classic', i18n.t('boardStyleClassic')], ['tiles', i18n.t('boardStyleTiles')]].forEach(([id, label]) => {
    boardStyleBtns.appendChild(el('button', {
      class: 'btn small' + (settings.boardStyle === id ? ' active' : ''), text: label,
      onClick: () => { settings.boardStyle = id; save(); buildSettings(); }
    }));
  });
  boardStyleRow.appendChild(boardStyleBtns);
  wrap.appendChild(boardStyleRow);

  // account (stub) + referral (Tumira inshuti)
  wrap.appendChild(el('div', { style: { marginTop: '0.8rem', fontWeight: '700' }, text: i18n.t('account') }));
  const acc = progress.getAccount();
  const accRow = el('div', { class: 'row', style: { marginTop: '0.3rem' } });
  const nameIn = el('input', { type: 'text', value: acc ? acc.name : '', maxlength: '24', class: 'grow', placeholder: i18n.t('playerName') });
  accRow.appendChild(nameIn);
  accRow.appendChild(el('button', {
    class: 'btn small', text: i18n.t('save'), onClick: () => { progress.setAccountName(nameIn.value); showToast(i18n.t('saved')); }
  }));
  wrap.appendChild(accRow);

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
  const bindings = input.getBindings();
  const keys = el('p', { style: { marginTop: '0.8rem' } });
  keys.appendChild(el('span', { text: i18n.t('controls') + ': ' }));
  ['Green', 'Red', 'Yellow', 'Blue', 'Orange'].forEach((c, i) => {
    keys.appendChild(el('span', { class: 'kbd', text: input.keyLabel(bindings[i]) }));
    keys.appendChild(document.createTextNode(' ' + c + '  '));
  });
  keys.appendChild(el('span', { class: 'kbd', text: input.keyLabel(input.getStarKey()) }));
  keys.appendChild(document.createTextNode(' Star Power'));
  panel.appendChild(keys);
  dom.howtoplay.appendChild(panel);
}

/* ============ PAUSE ============ */
function buildPause() {
  clear(dom.pause);
  const panel = el('div', { class: 'overlay-panel' });
  panel.appendChild(el('h2', { style: { marginBottom: '1rem' }, text: i18n.t('pause') }));
  panel.appendChild(rangeField(i18n.t('tileSpeed'), settings.noteSpeed, 1, 5, 1, (v) => { settings.noteSpeed = v; save(); }));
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
  const title = results.fail ? i18n.t('failed') : i18n.t('completed');
  dom.resultsPanel.appendChild(el('h2', { style: { textAlign: 'center', marginBottom: '0.5rem' }, text: title }));
  dom.resultsPanel.appendChild(el('div', { style: { textAlign: 'center', opacity: '0.75', marginBottom: '0.6rem' }, text: (results.song ? results.song.title : '') + '  •  ' + i18n.t(results.difficulty) }));
  dom.resultsPanel.appendChild(el('div', { class: 'result-note', text: i18n.t(results.fail ? 'mascotTryAgain' : 'mascotNice') }));
  celebrate(dom.resultsPanel, !!results.fail);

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
  btns.appendChild(el('button', { class: 'btn primary', text: i18n.t('retry'), onClick: () => callbacks.onRetry && callbacks.onRetry() }));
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
  info.appendChild(el('p', { text: i18n.getCurrentLanguage() === 'rw' ? artists.PARTNER_INFO.pitchRw : artists.PARTNER_INFO.pitchEn }));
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
  dom.sheet.appendChild(box);
  dom.sheet.classList.add('active');
}

function closeSheet() {
  dom.sheet.classList.remove('active');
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

  const lang = i18n.getCurrentLanguage() === 'rw' ? 'rw' : 'en';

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
  const lines = i18n.getCurrentLanguage() === 'rw' ? PRIVACY_RW : PRIVACY_EN;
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
    renderDetailBar(song);
  } else {
    showToast(i18n.t('notEnoughCoins'));
    buildShop();
    showScreen('menu-shop');
  }
}

async function shareSong(song) {
  const text = i18n.t('shareSongText', { song: song.title, artist: song.artist });
  if (share.canNativeShare()) {
    const r = await share.shareNative({ title: song.title, text });
    if (r.ok) return;
  }
  const r = await share.copyLink(text);
  showToast(r.ok ? i18n.t('linkCopied') : i18n.t('shareFail'));
}

/* ============ HUD ============ */
function buildHud() {
  clear(dom.hud);
  const pauseBtn = el('button', { class: 'btn small hud-btn', text: '\u23F8', onClick: () => callbacks.onPauseRequest && callbacks.onPauseRequest() });
  dom.hud.appendChild(pauseBtn);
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
    if (selectedSong) {
      const still = library.getSongById(selectedSong.id);
      if (still) { selectedSong = still; renderDetailBar(still); }
    }
  });
}

export function setPlaylist(pl) { currentPlaylist = pl; }
export function getCurrentPlaylist() { return currentPlaylist; }

export function getDom() { return dom; }
export function goMain() { library.stopPreview(); showScreen('menu-main'); }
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
export function goImport() { buildImport(); showScreen('menu-import'); }
export function goSettings() { buildSettings(); showScreen('menu-settings'); }
export function goCalibration() { buildCalibration(); showScreen('menu-calibration'); }
export function goHowToPlay() { buildHowToPlay(); showScreen('menu-howtoplay'); }
export function goAchievements() { buildAchievements(); showScreen('menu-achievements'); }
export function goDailyReward() { buildDailyReward(); showScreen('menu-daily'); }
export function goStats() { buildStats(); showScreen('menu-stats'); }
export function goMoodSheet() { openMoodSheet(); }
export function goMoreSheet() { openMoreSheet(); }
export function goCreditsSheet() { openCreditsSheet(); }
