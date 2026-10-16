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
import { setMood, getMood, moodFromResults } from './emotion.js';
import { pop, countUp } from './motion.js';

let settings = null;
let callbacks = {};
let root = null;
let dom = {};
let filter = { tab: 'all', genre: 'all', query: '' };
let selectedSong = null;
let currentPlaylist = null;
let toastTimer = null;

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
    privacy: document.getElementById('menu-privacy'),
    hud: document.getElementById('hud'),
    pause: document.getElementById('pause-menu'),
    results: document.getElementById('results'),
    loading: document.getElementById('loading'),
    toast: document.getElementById('toast'),
    sheet: document.getElementById('sheet'),
    updateToast: document.getElementById('update-toast')
  };
  input.setBindings(settings.bindings || undefined);
  window.__gapetiBindings = input.getBindings();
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
  window.addEventListener('i18n:change', () => {
    buildMain(); buildLibrary(); buildImport(); buildSettings(); buildCalibration(); buildHowToPlay(); buildPause(); buildResults();
    buildShop(); buildRoadmap(); buildLeaderboard(); buildArtist(); buildPrivacy();
    if (callbacks.onLanguageChange) callbacks.onLanguageChange();
  });
}

export function setSettings(s) {
  settings = s;
  input.setBindings(settings.bindings);
  window.__gapetiBindings = input.getBindings();
}

export function getSettings() { return settings; }

export function showScreen(id) {
  document.querySelectorAll('.screen').forEach((s) => s.classList.remove('active'));
  const target = dom[id] || document.getElementById(id);
  if (target) target.classList.add('active');
  document.body.classList.toggle('playing', id === 'hud');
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

/* ============ MAIN MENU ============ */
function buildMain() {
  clear(dom.main);
  const panel = el('div', { class: 'panel', style: { maxWidth: '460px', textAlign: 'center' } });
  const titleRow = el('div', { class: 'main-title-row' });
  titleRow.appendChild(el('div', { class: 'game-title', text: i18n.t('gameTitle') }));
  const coinPill = el('button', { class: 'coin-pill', title: i18n.t('shop'), onClick: () => { buildShop(); showScreen('menu-shop'); } });
  coinPill.appendChild(el('span', { class: 'coin-ico', text: '\u25C9' }));
  coinPill.appendChild(el('span', { text: String(progress.getCoins()) }));
  titleRow.appendChild(coinPill);
  panel.appendChild(titleRow);
  panel.appendChild(el('div', { class: 'game-sub', text: i18n.t('gameSubtitle') }));

  // mascot greets the player on the home screen
  const mascot = createMascot({ size: 84 });
  mascot.setMood('idle');
  panel.appendChild(mascot.el);
  setTimeout(() => mascot.say(i18n.t('mascotHi')), 350);

  // game mode (docs/02): Ubuzima lives vs Classic
  const modeRow = el('div', { class: 'mode-toggle' });
  [['lives', i18n.t('modeLives')], ['classic', i18n.t('modeClassic')]].forEach(([id, label]) => {
    modeRow.appendChild(el('button', {
      class: 'btn small' + (settings.gameMode === id ? ' active' : ''), text: label,
      onClick: () => { settings.gameMode = id; save(); buildMain(); }
    }));
  });
  panel.appendChild(modeRow);
  panel.appendChild(el('div', { class: 'mode-hint', text: settings.gameMode === 'classic' ? i18n.t('modeClassicHint') : i18n.t('modeLivesHint') }));

  // lane layout: Tiles (4 lanes, default) vs Guitar (5 lanes)
  const laneRow = el('div', { class: 'mode-toggle', style: { marginTop: '0.4rem' } });
  [['tiles', i18n.t('modeTiles')], ['guitar', i18n.t('modeGuitar')]].forEach(([id, label]) => {
    laneRow.appendChild(el('button', {
      class: 'btn small' + ((settings.laneMode || 'tiles') === id ? ' active' : ''), text: label,
      onClick: () => { settings.laneMode = id; save(); buildMain(); }
    }));
  });
  panel.appendChild(laneRow);
  panel.appendChild(el('div', { class: 'mode-hint', text: i18n.t('laneModeHint') }));

  const list = el('div', { class: 'menu-list', style: { margin: '0 auto' } });
  const mk = (label, fn) => el('button', { class: 'btn', onClick: fn, text: label });
  list.appendChild(mk(i18n.t('play'), () => { filter.tab = 'all'; showScreen('menu-library'); refreshLibrary(); }));
  list.appendChild(mk(i18n.t('rwandanMusic'), () => { filter.tab = 'rwandan'; showScreen('menu-library'); refreshLibrary(); }));
  list.appendChild(mk(i18n.t('shop'), () => { buildShop(); showScreen('menu-shop'); }));
  list.appendChild(mk(i18n.t('leaderboard'), () => { buildLeaderboard(); showScreen('menu-leaderboard'); }));
  list.appendChild(mk(i18n.t('artistPartner'), () => { buildArtist(); showScreen('menu-artist'); }));
  list.appendChild(mk(i18n.t('roadmap'), () => { buildRoadmap(); showScreen('menu-roadmap'); }));
  list.appendChild(mk(i18n.t('import'), () => showScreen('menu-import')));
  list.appendChild(mk(i18n.t('editor'), () => { callbacks.openEditorPicker && callbacks.openEditorPicker(); }));
  list.appendChild(mk(i18n.t('settings'), () => { buildSettings(); showScreen('menu-settings'); }));
  list.appendChild(mk(i18n.t('calibration'), () => { buildCalibration(); showScreen('menu-calibration'); }));
  list.appendChild(mk(i18n.t('howToPlay'), () => showScreen('menu-howtoplay')));
  panel.appendChild(list);
  dom.main.appendChild(panel);
}

/* ============ LIBRARY ============ */
function buildLibrary() {
  clear(dom.library);
  const panel = el('div', { class: 'panel', style: { height: '92vh', display: 'flex', flexDirection: 'column' } });
  const header = el('div', { class: 'screen-header' });
  header.appendChild(el('button', { class: 'btn small', text: '\u2190 ' + i18n.t('back'), onClick: () => { library.stopPreview(); showScreen('menu-main'); } }));
  header.appendChild(el('h2', { text: i18n.t('library') }));
  header.appendChild(el('div', { class: 'grow' }));
  panel.appendChild(header);

  const tabs = el('div', { class: 'tabs' });
  [['all', 'all'], ['rwandan', 'rwandanMusic'], ['other', 'other'], ['favorites', 'favorites']].forEach(([id, key]) => {
    const b = el('button', {
      class: 'btn small' + (filter.tab === id ? ' active' : ''),
      text: i18n.t(key),
      onClick: () => { filter.tab = id; buildLibrary(); }
    });
    tabs.appendChild(b);
  });
  panel.appendChild(tabs);

  // curated featured picks (songs/featured.json) - quick play
  const strip = el('div', { class: 'featured-strip' });
  panel.appendChild(strip);
  library.getFeatured().then((items) => {
    if (!items || !items.length) { strip.style.display = 'none'; return; }
    const songs = library.demoSongs();
    for (const it of items) {
      const song = songs.find((s) => s.id === it.id) || library.getLibrary().find((s) => s.id === it.id);
      if (!song) continue;
      const chip = el('button', {
        class: 'featured-chip',
        title: it.title,
        onClick: () => { if (callbacks.startGame) callbacks.startGame({ song, difficulty: settings.difficulty || 'normal' }); }
      });
      chip.appendChild(el('span', { class: 'fc-dot', style: { background: it.accent || '#888' } }));
      chip.appendChild(el('span', { class: 'fc-title', text: it.title }));
      strip.appendChild(chip);
    }
  });

  const controls = el('div', { class: 'row', style: { marginBottom: '0.5rem' } });
  const search = el('input', {
    type: 'search', placeholder: i18n.t('search'), class: 'grow',
    value: filter.query,
    onInput: (e) => { filter.query = e.target.value; renderSongGrid(); }
  });
  controls.appendChild(search);
  const genreSel = el('select', {
    onChange: (e) => { filter.genre = e.target.value; renderSongGrid(); }
  });
  genreSel.appendChild(el('option', { value: 'all', text: i18n.t('allGenres') }));
  library.GENRES.forEach((g) => {
    const o = el('option', { value: g, text: g });
    if (filter.genre === g) o.selected = true;
    genreSel.appendChild(o);
  });
  controls.appendChild(genreSel);
  panel.appendChild(controls);

  const actions = el('div', { class: 'row', style: { marginBottom: '0.4rem' } });
  actions.appendChild(el('button', { class: 'btn small', text: '\uD83C\uDFB2 ' + i18n.t('randomRwanda'), onClick: () => playRandom(true) }));
  actions.appendChild(el('button', { class: 'btn small', text: '\u25B6 ' + i18n.t('playAll'), onClick: () => playAll() }));
  actions.appendChild(el('div', { class: 'grow' }));
  actions.appendChild(el('button', { class: 'btn small', text: i18n.t('import'), onClick: () => showScreen('menu-import') }));
  panel.appendChild(actions);

  const scroll = el('div', { class: 'scroll-area', style: { flex: '1', minHeight: '0' } });
  dom.songGrid = el('div', { class: 'song-grid' });
  scroll.appendChild(dom.songGrid);
  panel.appendChild(scroll);

  dom.detailBar = el('div', { class: 'detail-bar', style: { display: 'none' } });
  panel.appendChild(dom.detailBar);

  dom.library.appendChild(panel);
  renderSongGrid();
}

function coverFor(song) {
  if (song.cover) {
    return el('div', { class: 'song-cover' }, [el('img', { src: song.cover, alt: '' })]);
  }
  const letter = (song.title || '?').trim().charAt(0).toUpperCase();
  return el('div', { class: 'song-cover', text: letter, style: { background: coverGrad(song.title) } });
}

function coverGrad(seed) {
  let h = 0;
  for (let i = 0; i < (seed || '').length; i++) h = (h * 31 + seed.charCodeAt(i)) % 360;
  return `linear-gradient(135deg, hsl(${h},55%,25%), hsl(${(h + 60) % 360},60%,15%))`;
}

function renderSongGrid() {
  if (!dom.songGrid) return;
  clear(dom.songGrid);
  const songs = library.filterSongs(filter);
  if (!songs.length) {
    dom.songGrid.appendChild(el('div', { class: 'notice', text: i18n.t('noSongs'), style: { gridColumn: '1 / -1' } }));
    return;
  }
  songs.forEach(async (song) => {
    const card = el('div', { class: 'song-card', tabindex: '0', onClick: () => selectSong(song) });
    if (selectedSong && selectedSong.id === song.id) card.classList.add('selected');
    card.appendChild(coverFor(song));
    if (song.isRwandan) card.appendChild(el('div', { class: 'badge rw', text: 'RW' }));
    if (song.favorite) card.appendChild(el('div', { class: 'badge fav', text: '\u2605' }));
    if (!progress.isSongUnlocked(song)) {
      card.classList.add('locked');
      card.appendChild(el('div', { class: 'badge lock', text: '\u25C9 ' + (song.unlockPrice || 0) }));
    }
    const meta = el('div', { class: 'song-meta' });
    meta.appendChild(el('div', { class: 't', text: song.title }));
    meta.appendChild(el('div', { class: 'a', text: song.artist }));
    const bpmTxt = song.bpm ? Math.round(song.bpm) + ' BPM' : '';
    meta.appendChild(el('div', { class: 'b' }, [el('span', { text: bpmTxt }), el('span', { text: song.genre || '' })]));
    card.appendChild(meta);
    const grades = ['expert', 'hard', 'normal', 'easy'];
    (async () => {
      let bestGrade = null, bestScore = 0;
      for (const d of grades) {
        const b = await storage.getBestScore(song.id, d);
        if (b && b.score > bestScore) { bestScore = b.score; bestGrade = b.grade; }
      }
      if (bestGrade) {
        card.appendChild(el('div', { class: 'badge grade', text: bestGrade + ' ' + bestScore }));
      }
    })();
    dom.songGrid.appendChild(card);
  });
}

function selectSong(song) {
  library.stopPreview();
  selectedSong = song;
  renderSongGrid();
  renderDetailBar(song);
}

function renderDetailBar(song) {
  clear(dom.detailBar);
  dom.detailBar.style.display = 'flex';
  const info = el('div', { class: 'col', style: { gap: '0.2rem', minWidth: '140px' } });
  info.appendChild(el('div', { style: { fontWeight: '800' }, text: song.title }));
  info.appendChild(el('div', { style: { fontSize: '0.8rem', opacity: '0.7' }, text: song.artist + (song.bpm ? '  •  ' + Math.round(song.bpm) + ' BPM' : '') }));
  dom.detailBar.appendChild(info);

  const diffWrap = el('div', { class: 'row' });
  const diffs = ['easy', 'normal', 'hard', 'expert'];
  if (!settings.difficulty) settings.difficulty = 'normal';
  diffs.forEach((d) => {
    diffWrap.appendChild(el('button', {
      class: 'btn small' + (settings.difficulty === d ? ' active' : ''),
      text: i18n.t(d),
      onClick: () => { settings.difficulty = d; renderDetailBar(song); }
    }));
  });
  dom.detailBar.appendChild(diffWrap);

  if (progress.isSongUnlocked(song)) {
    dom.detailBar.appendChild(el('button', {
      class: 'btn primary', text: '\u25B6 ' + i18n.t('start'),
      onClick: () => startSelected(song)
    }));
  } else {
    dom.detailBar.appendChild(el('button', {
      class: 'btn primary', text: '\u25C9 ' + i18n.t('unlock') + ' (' + (song.unlockPrice || 0) + ')',
      onClick: () => { tryUnlockSong(song); }
    }));
  }

  const previewBtn = el('button', {
    class: 'btn small', text: '\uD83C\uDFA7 ' + i18n.t('preview'),
    onPointerdown: async () => {
      const ok = await library.previewSong(song);
      if (ok) previewBtn.textContent = '\u25A0 ' + i18n.t('preview');
    },
    onPointerup: () => { library.stopPreview(); previewBtn.textContent = '\uD83C\uDFA7 ' + i18n.t('preview'); },
    onPointerleave: () => { library.stopPreview(); previewBtn.textContent = '\uD83C\uDFA7 ' + i18n.t('preview'); }
  });
  dom.detailBar.appendChild(previewBtn);

  dom.detailBar.appendChild(el('button', {
    class: 'btn small', text: (song.favorite ? '\u2605' : '\u2606'),
    title: i18n.t('favorite'),
    onClick: async () => { await library.toggleFavorite(song); renderSongGrid(); renderDetailBar(song); }
  }));
  dom.detailBar.appendChild(el('button', {
    class: 'btn small', text: song.isRwandan ? '\uD83C\uDF0D ' + i18n.t('untagRwanda') : '\uD83C\uDF0D ' + i18n.t('tagRwanda'),
    onClick: async () => { await library.setRwandan(song, !song.isRwandan); renderSongGrid(); renderDetailBar(song); }
  }));
  dom.detailBar.appendChild(el('button', {
    class: 'btn small', text: '\u270E ' + i18n.t('openInEditor'),
    onClick: () => { if (callbacks.openEditor) callbacks.openEditor(song); }
  }));
  dom.detailBar.appendChild(el('button', {
    class: 'btn small', text: '\uD83D\uDD0D ' + i18n.t('analyze'),
    onClick: () => analyzeSong(song)
  }));

  const artistCard = artists.getArtistCard(song.artist);
  if (artistCard) {
    dom.detailBar.appendChild(el('button', {
      class: 'btn small', text: '\uD83C\uDFB5 ' + i18n.t('artistCard'),
      onClick: () => openArtistSheet(artistCard)
    }));
  }
  dom.detailBar.appendChild(el('button', {
    class: 'btn small', text: '\u21AA ' + i18n.t('share'),
    onClick: () => shareSong(song)
  }));

  if (song.source !== 'demo') {
    const group = el('div', { style: { display: 'flex', gap: '0.25rem', alignItems: 'center' } });
    const bpmIn = el('input', { type: 'number', id: 'lib-bpm', style: { width: '72px' }, title: i18n.t('manualBPM') });
    bpmIn.value = String(Math.round(song.bpm || 120));
    const offIn = el('input', { type: 'number', id: 'lib-off', style: { width: '84px' }, title: i18n.t('manualOffset') });
    offIn.value = String(Math.round((song.offset || 0) * 1000));
    group.appendChild(bpmIn);
    group.appendChild(offIn);
    group.appendChild(el('button', {
      class: 'btn small', text: '\u21BB ' + i18n.t('applyAndRegen'),
      onClick: async () => {
        const bpm = parseFloat(bpmIn.value) || song.bpm || 120;
        const off = (parseFloat(offIn.value) || 0) / 1000;
        showLoading(true); showToast(i18n.t('analyzing'));
        await library.setSongTiming(song, bpm, off);
        showLoading(false); showToast(i18n.t('analyzeDone'));
        renderSongGrid(); renderDetailBar(song);
      }
    }));
    dom.detailBar.appendChild(group);
  }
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
  panel.appendChild(el('div', { class: 'notice', style: { marginBottom: '1rem' }, text: i18n.t('notice') }));

  const rwLabel = el('label', { class: 'row', style: { marginBottom: '0.6rem', cursor: 'pointer' } });
  const rwCheck = el('input', { type: 'checkbox', id: 'imp-rw' });
  rwCheck.checked = true;
  rwLabel.appendChild(rwCheck);
  rwLabel.appendChild(el('span', { text: i18n.t('tagFolderRwanda') }));
  panel.appendChild(rwLabel);

  const anLabel = el('label', { class: 'row', style: { marginBottom: '0.8rem', cursor: 'pointer' } });
  const anCheck = el('input', { type: 'checkbox', id: 'imp-an' });
  anCheck.checked = true;
  anLabel.appendChild(anCheck);
  anLabel.appendChild(el('span', { text: i18n.t('analyze') }));
  panel.appendChild(anLabel);

  const fileInput = el('input', {
    type: 'file', id: 'imp-files', multiple: true, accept: 'audio/*',
    style: { display: 'none' }
  });
  fileInput.setAttribute('webkitdirectory', '');
  fileInput.setAttribute('directory', '');
  fileInput.addEventListener('change', (e) => doImport(e.target.files, rwCheck.checked, anCheck.checked));
  panel.appendChild(fileInput);

  panel.appendChild(el('button', {
    class: 'btn primary', style: { width: '100%', marginBottom: '0.8rem' },
    text: '\uD83D\uDCC1 ' + i18n.t('chooseFolder'),
    onClick: () => fileInput.click()
  }));

  const drop = el('div', { class: 'drop-zone', text: i18n.t('orDrop') });
  ['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('drag'); }));
  ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('drag'); }));
  drop.addEventListener('drop', (e) => {
    const files = e.dataTransfer.files;
    if (files && files.length) doImport(files, rwCheck.checked, anCheck.checked);
  });
  panel.appendChild(drop);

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

  // note speed
  wrap.appendChild(rangeField(i18n.t('noteSpeed'), settings.noteSpeed, 1, 10, 1, (v) => { settings.noteSpeed = v; save(); }));
  wrap.appendChild(rangeField(i18n.t('musicVolume'), settings.musicVolume, 0, 1, 0.05, (v) => { settings.musicVolume = v; audio.setMusicVolume(v); save(); }, true));
  wrap.appendChild(rangeField(i18n.t('effectsVolume'), settings.sfxVolume, 0, 1, 0.05, (v) => { settings.sfxVolume = v; audio.setSfxVolume(v); save(); }, true));
  wrap.appendChild(rangeField(i18n.t('audioOffset'), settings.audioOffset, -300, 300, 5, (v) => { settings.audioOffset = v; save(); }));

  wrap.appendChild(toggleField(i18n.t('noFail'), settings.noFail, (v) => { settings.noFail = v; save(); }));
  wrap.appendChild(toggleField(i18n.t('leftHanded'), settings.leftHanded, (v) => { settings.leftHanded = v; save(); }));
  wrap.appendChild(toggleField(i18n.t('showFPS'), settings.showFPS, (v) => { settings.showFPS = v; save(); }));
  wrap.appendChild(toggleField(i18n.t('reduceEffects'), settings.reduceEffects, (v) => { settings.reduceEffects = v; save(); }));
  wrap.appendChild(toggleField(i18n.t('screenShake'), settings.screenShake, (v) => { settings.screenShake = v; save(); }));

  // theme
  const themeRow = el('div', { class: 'row between' });
  themeRow.appendChild(el('span', { text: i18n.t('theme') }));
  const themeBtns = el('div', { class: 'row' });
  [['neon', i18n.t('themeNeon')], ['rwanda', i18n.t('themeRwanda')]].forEach(([val, label]) => {
    themeBtns.appendChild(el('button', {
      class: 'btn small' + (settings.theme === val ? ' active' : ''), text: label,
      onClick: () => { settings.theme = val; if (callbacks.onThemeChange) callbacks.onThemeChange(val); save(); buildSettings(); }
    }));
  });
  themeRow.appendChild(themeBtns);
  wrap.appendChild(themeRow);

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
        window.__gapetiBindings = nb;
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
        localStorage.removeItem('gapeti_settings_v1');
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
  dom.resultsPanel = el('div', { class: 'panel', style: { maxWidth: '520px' } });
  dom.results.appendChild(dom.resultsPanel);
}

export function showResults(results, info = {}) {
  clear(dom.resultsPanel);
  const title = results.fail ? i18n.t('failed') : i18n.t('completed');
  dom.resultsPanel.appendChild(el('h2', { style: { textAlign: 'center', marginBottom: '0.5rem' }, text: title }));
  dom.resultsPanel.appendChild(el('div', { style: { textAlign: 'center', opacity: '0.75', marginBottom: '0.6rem' }, text: (results.song ? results.song.title : '') + '  •  ' + i18n.t(results.difficulty) }));

  // mascot reacts to the grade
  const moodInfo = moodFromResults(results);
  setMood(moodInfo.mood);
  const mascot = createMascot({ size: 76 });
  mascot.setMood(moodInfo.mood);
  dom.resultsPanel.appendChild(mascot.el);
  setTimeout(() => mascot.say(i18n.t(moodInfo.line)), 300);

  const grades = { S: '#22d3ee', A: '#22c55e', B: '#a855f7', C: '#f59e0b', D: '#f97316', F: '#ef4444' };
  const gradeEl = el('div', { class: 'grade-big', style: { color: grades[results.grade] || '#fff' }, text: results.grade });
  dom.resultsPanel.appendChild(gradeEl);
  pop(gradeEl, 'pop', 400);
  let starStr = '';
  for (let i = 0; i < 5; i++) starStr += i < results.stars ? '\u2605' : '\u2606';
  dom.resultsPanel.appendChild(el('div', { class: 'stars', style: { color: '#f9e300' }, text: starStr }));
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
    const card = el('div', { class: 'pack-card' });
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
  const raRow = el('div', { class: 'shop-row' });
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
  const vipRow = el('div', { class: 'shop-row vip' });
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
  const adRow = el('div', { class: 'shop-row' });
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
  const ul = el('ul', { class: 'help-list' });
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
    panel.appendChild(el('div', { class: 'notice', text: i18n.t('leaderboardEmpty') }));
  } else {
    const table = el('div', { class: 'lb-table' });
    rows.forEach((r) => {
      const row = el('div', { class: 'lb-row' + (r.rank <= 3 ? ' top' : '') });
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
    const card = el('div', { class: 'artist-card', style: { borderColor: c.color }, onClick: () => openArtistSheet(c) });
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

/* ============ PRIVACY POLICY (docs/07) ============ */
function buildPrivacy() {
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
export function goPrivacy() { buildPrivacy(); showScreen('menu-privacy'); }
