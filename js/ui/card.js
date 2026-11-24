// ---------------------------------------------------------------------------
// Shared interactive card (Home, Isomero, Shop, ...).
// Pointer spotlight, gentle 3D tilt, press ripple, hover lift, focus ring,
// idle icon micro-animation, pop-in badges, optional progress ring, long-press
// quick actions, haptics. CSS lives in css/ishema-ui.css (.icard ...).
// ---------------------------------------------------------------------------

import { prefersReducedMotion } from '../motion.js';
import { getMoodColor } from '../emotion.js';

function h(tag, props = {}, children = []) {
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
  (Array.isArray(children) ? children : [children]).forEach((c) => {
    if (c == null) return;
    e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  });
  return e;
}

function tick() { if (navigator.vibrate) { try { navigator.vibrate(8); } catch (e) {} } }

// A tiny set of inline SVG icons (original, joint-free). Each has an idle anim.
export const ICONS = {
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

  const card = h('button', {
    type: 'button',
    class: `icard icard-${variant} ${className}`.trim(),
    style: { '--i': String(index) },
    'data-mood': mood || ''
  });
  card.style.animationDelay = (index * 60) + 'ms';

  const glow = h('span', { class: 'icard-glow' });
  card.appendChild(glow);

  if (icon) {
    const ic = h('span', { class: 'icard-icon', html: iconSVG(icon) });
    card.appendChild(ic);
  }
  const body = h('span', { class: 'icard-body' });
  if (title != null) body.appendChild(h('span', { class: 'icard-title', text: title }));
  if (subtitle != null) body.appendChild(h('span', { class: 'icard-sub', text: subtitle }));
  card.appendChild(body);

  if (ring && ring.value != null) {
    const pct = Math.max(0, Math.min(100, ring.value));
    const r = 15, c = 2 * Math.PI * r;
    card.appendChild(h('span', {
      class: 'icard-ring',
      html: `<svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="${r}" class="ring-bg"/>` +
        `<circle cx="18" cy="18" r="${r}" class="ring-fg" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${(c * (1 - pct / 100)).toFixed(1)}"/></svg>`
    }));
  }
  if (badge != null && badge !== '') {
    card.appendChild(h('span', { class: 'icard-badge pop', text: String(badge) }));
  }
  (Array.isArray(children) ? children : [children]).forEach((c) => { if (c) card.appendChild(c); });

  // ---- spotlight + gentle tilt ----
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
      card.appendChild(h('span', { class: 'icard-mood-stripe' }));
    }
  }

  // ---- press ripple + haptic ----
  card.addEventListener('pointerdown', (e) => {
    card.classList.add('pressing');
    tick();
    if (!prefersReducedMotion()) {
      const rp = h('span', { class: 'icard-ripple' });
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

  // ---- long-press quick actions ----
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

// Quick-action sheet used by long-press. Uses the global #sheet overlay.
export function openQuickActions(anchor, actions) {
  const sheet = document.getElementById('sheet');
  if (!sheet) return;
  const box = h('div', { class: 'sheet-box quick-actions' });
  box.appendChild(h('div', { class: 'sheet-handle' }));
  actions.forEach((a) => {
    box.appendChild(h('button', {
      class: 'btn qa-btn', text: a.label,
      onClick: () => { closeQuickActions(); a.onClick && a.onClick(); }
    }));
  });
  box.appendChild(h('button', { class: 'btn danger qa-btn', text: (anchor && anchor.dataset.cancel) || 'Close', onClick: closeQuickActions }));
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

// Count-up helper for badges (pop-in).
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
