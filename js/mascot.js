// "Ingoma" mascot: a friendly talking drum with a face. Pure DOM + CSS, no
// assets. Mood is expressed through a data-mood attribute styled in CSS.

import { getMood } from './emotion.js';

export function createMascot({ size = 96 } = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'mascot-wrap';

  const bubble = document.createElement('div');
  bubble.className = 'mascot-bubble';
  wrap.appendChild(bubble);

  const m = document.createElement('div');
  m.className = 'mascot';
  m.setAttribute('data-mood', getMood());
  m.style.setProperty('--mascot-size', size + 'px');
  m.innerHTML = [
    '<div class="mascot-drum">',
    '<span class="mascot-rim"></span>',
    '<span class="eye eye-l"></span>',
    '<span class="eye eye-r"></span>',
    '<span class="mouth"></span>',
    '<span class="shine"></span>',
    '</div>'
  ].join('');
  wrap.appendChild(m);

  let timer = 0;
  const api = {
    el: wrap,
    root: m,
    setMood(mood) { m.setAttribute('data-mood', mood); },
    say(text) {
      if (!text) { bubble.classList.remove('show'); return; }
      bubble.textContent = text;
      bubble.classList.add('show');
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => bubble.classList.remove('show'), 2600);
    }
  };
  return api;
}
