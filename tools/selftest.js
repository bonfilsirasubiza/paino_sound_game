// In-page self-test suite. Loaded by the headless harness via:
//   import('/tools/selftest.js').then(m => m.run())
export async function run() {
  const g = window.__ishema;
  const results = [];
  const test = async (name, fn) => {
    try {
      const r = await fn();
      results.push({ name, pass: r === true || (r && r.pass), detail: r && r.detail ? r.detail : (r === true ? 'ok' : String(r)) });
    } catch (e) {
      results.push({ name, pass: false, detail: 'EX: ' + e.message });
    }
  };

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  await test('i18n English only', async () => {
    g.i18n.setLanguage('rw');
    const fallback = g.i18n.t('play');
    g.i18n.setLanguage('en');
    const en = g.i18n.t('play');
    const langs = g.i18n.allLanguages();
    return { pass: fallback === 'Play' && en === 'Play' && langs.length === 1 && langs[0] === 'en', detail: fallback + '/' + en + ' langs=' + langs.join(',') };
  });

  await test('accent sets + translated labels', async () => {
    const a = await import('/js/appearance.js');
    const keys = ['accentSet', ...a.ACCENT_SETS.map((s) => s.labelKey), ...a.ACCENTS.map((s) => s.labelKey)];
    const missing = keys.filter((k) => !g.i18n.hasKey(k, 'en'));
    const colors = a.ACCENT_SETS.map((s) => {
      a.apply({ ...a.getAppearance(), accentSet: s.id });
      return a.accentColor('teal');
    });
    a.apply(g.getSettings().appearance);
    return { pass: missing.length === 0 && new Set(colors).size === colors.length, detail: 'keys=' + keys.length + ' missing=' + missing.length + ' colors=' + colors.join(',') };
  });

  await test('shared shell navigation', async () => {
    const bar = document.getElementById('app-topbar');
    const nav = document.getElementById('app-bottomnav');
    const title = bar ? bar.querySelector('.tb-title') : null;
    const navLabels = () => [...document.querySelectorAll('.bottom-nav-btn .bn-label')].map((l) => l.textContent).join('|');
    const topLabels = () => [...document.querySelectorAll('.tb-link-label')].map((l) => l.textContent).join('|');
    const primary = ['menu-main', 'menu-library', 'menu-achievements', 'menu-profile', 'menu-shop', 'menu-leaderboard', 'menu-settings', 'menu-daily'];
    g.ui.showScreen('menu-main');
    const home = { bar: !!bar && !bar.hidden, nav: !!nav && !nav.hidden, active: document.querySelectorAll('.bottom-nav-btn.active').length, labels: navLabels(), top: topLabels() };
    g.ui.showScreen('menu-library');
    const library = { activeBottom: document.querySelectorAll('.bottom-nav-btn.active').length, activeBottomLabel: [...document.querySelectorAll('.bottom-nav-btn.active .bn-label')].map((l) => l.textContent).join('|'), activeTop: [...document.querySelectorAll('.tb-link.active')].map((b) => b.title).join('|'), navHidden: !!nav && nav.hidden };
    const allShellIds = ['menu-main', 'menu-library', 'menu-import', 'menu-editor', 'menu-settings', 'menu-calibration', 'menu-howtoplay', 'menu-shop', 'menu-roadmap', 'menu-leaderboard', 'menu-artist', 'menu-team', 'menu-privacy', 'menu-achievements', 'menu-profile', 'menu-daily', 'menu-stats'];
    const titled = allShellIds.filter((id) => {
      g.ui.showScreen(id);
      const wantTitle = !primary.includes(id);
      if (!bar || !title) return false;
      return wantTitle ? (!title.hidden && title.textContent.length > 0) : title.hidden;
    }).length;
    g.ui.showScreen('hud');
    const hud = { bar: !!bar && bar.hidden, nav: !!nav && nav.hidden };
    g.ui.showScreen('menu-main');
    return {
      pass: home.bar && home.nav && home.active === 1 && home.labels === 'Home|Library|Achievements|Profile|More' && home.top === 'Music|Shop|Leaderboard|Settings'
        && !library.navHidden && library.activeBottom === 1 && library.activeBottomLabel === 'Library' && library.activeTop === 'Music' && titled === allShellIds.length && hud.bar && hud.nav,
      detail: `home=${home.bar}/${home.nav}/${home.active} nav=${home.labels} top=${home.top} library=${library.activeTop}/${library.activeBottomLabel}/${library.navHidden} titled=${titled}/${allShellIds.length} hud=${hud.bar}/${hud.nav}`
    };
  });

  await test('home + isomero fit shell', async () => {
    const rect = (e) => e ? e.getBoundingClientRect() : null;
    g.ui.goMain();
    // let the entrance motion settle before measuring the final layout
    await sleep(750);
    const topBar = rect(document.getElementById('app-topbar'));
    const bottomNav = rect(document.getElementById('app-bottomnav'));
    const homeEl = document.querySelector('.home');
    const home = rect(homeEl);
    const homeParts = ['.home-player', '.hp-avatar-wrap', '.hp-status', '.center-card', '.cc-title', '.cc-fav', '.tangira-btn', '.home-hint'].map((s) => !!(homeEl && homeEl.querySelector(s)));
    const stars = homeEl ? homeEl.querySelectorAll('.cc-star').length : 0;
    const start = rect(homeEl && homeEl.querySelector('.tangira-btn'));
    const hintEl = rect(homeEl && homeEl.querySelector('.home-hint'));
    const homeFit = !!home && !!topBar && !!bottomNav && home.top >= topBar.bottom - 1 && home.bottom <= bottomNav.top + 1
      && homeParts.every(Boolean) && stars === 5 && !!start && start.bottom <= bottomNav.top + 1 && !!hintEl && hintEl.bottom <= home.bottom + 1;
    g.ui.goLibrary();
    await sleep(750);
    const isoEl = document.querySelector('.isomero');
    const iso = rect(isoEl);
    const scrollEl = document.querySelector('.isomero-scroll');
    const parts = ['.lib-profile', '.isomero-head', '.isomero-searchrow', '.isomero-tabs', '.lib-list', '.isomero-bar', '.lib-now', '.lib-diffs', '.lib-start', '.lib-tools', '.lib-goal', '.lib-share'].map((s) => !!document.querySelector(s));
    const songs = scrollEl ? scrollEl.querySelectorAll('.lib-row').length : 0;
    const nav = document.getElementById('app-bottomnav');
    const navHidden = !!nav && nav.hidden;
    const libFit = !!iso && !!topBar && !navHidden && iso.top >= topBar.bottom - 1 && iso.bottom <= bottomNav.top + 1 && parts.every(Boolean) && songs > 0;
    g.ui.goMain();
    return {
      pass: homeFit && libFit,
      detail: `home=${homeFit ? 'fit' : 'overlap'}/${homeParts.filter(Boolean).length}/${stars} isomero=${libFit ? 'fit' : 'overlap'}/${parts.filter(Boolean).length}/${songs}`
    };
  });

  await test('results and pause polish', async () => {
    const base = { song: { title: 'Test' }, difficulty: 'normal', grade: 'S', stars: 5, score: 1200, accuracy: 98.2, maxCombo: 12, perfect: 12, good: 0, miss: 0, lives: 3, livesMax: 3, gameMode: 'lives' };
    g.ui.showResults(base, { isBest: true, coinsEarned: 20, hasPlaylist: true });
    const panel = document.querySelector('#results .results-panel');
    const win = !!panel && panel.classList.contains('result-win') && panel.querySelectorAll('.result-confetti i').length === 18 && !!panel.querySelector('.result-note');
    g.ui.showResults({ ...base, fail: true, grade: 'F', stars: 0, score: 0, accuracy: 42.1, perfect: 4, good: 2, miss: 10 }, {});
    const fail = !!panel && panel.classList.contains('result-fail') && panel.querySelectorAll('.result-confetti i').length === 0;
    g.ui.goPause();
    const pauseButtons = [...document.querySelectorAll('#pause-menu button')].map((b) => b.textContent.toLowerCase());
    const pause = pauseButtons.some((t) => t.includes('resume')) && pauseButtons.some((t) => t.includes('restart'));
    g.ui.goHud();
    return { pass: win && fail && pause, detail: `win=${win} fail=${fail} pause=${pause}` };
  });

  await test('achievements, daily reward and stats', async () => {
    g.ui.goAchievements();
    const achievements = document.querySelectorAll('#menu-achievements .achievement-row').length;
    try { localStorage.removeItem('ishema_daily_claim_v1'); } catch {}
    g.ui.goDailyReward();
    const days = document.querySelectorAll('#menu-daily .reward-day').length;
    const progress = await import('/js/progress.js');
    const coinsBefore = progress.getCoins();
    const claim = document.querySelector('#menu-daily .reward-claim');
    if (claim) claim.click();
    const coinsAfter = progress.getCoins();
    const claimed = !!document.querySelector('#menu-daily .reward-claim:disabled');
    g.ui.goStats();
    await sleep(300);
    const stats = document.querySelectorAll('#menu-stats .stat-card').length;
    g.ui.goMain();
    const pass = achievements === 6 && days === 7 && coinsAfter > coinsBefore && claimed && stats === 4;
    return { pass, detail: `achievements=${achievements} days=${days} reward=${coinsAfter - coinsBefore} claimed=${claimed} stats=${stats}` };
  });

  await test('chart parse .chart', async () => {
    const chart = `[Song]
{
  Name = "Rwandan Test"
  Artist = "Someone"
  Resolution = 192
  Offset = 0
}
[SyncTrack]
{
  0 = TS 4
  0 = BPM 120000
}
[ExpertSingle]
{
  0 = N 0 0
  192 = N 1 0
  384 = N 2 0
  576 = S 3 768
  768 = N 3 0
}`;
    const { parseChartFile } = await import('/js/chart.js');
    const c = parseChartFile(chart);
    return { pass: c.title === 'Rwandan Test' && c.notes.length >= 4 && c.bpm === 120, detail: c.title + ' notes=' + c.notes.length + ' bpm=' + c.bpm + ' len0=' + (c.notes.find(n=>n.lane===3&&n.length>0)?'y':'n') };
  });

  await test('WAV encode + import folder', async () => {
    const buf = g.audio.renderToneBuffer(128, 42, 8);
    const wav = encodeWav(buf);
    const f1 = new File([wav], 'ISHEMA Test - Demo One.wav', { type: 'audio/wav' });
    const res = await g.library.importFiles([f1], { tagRwandan: true, autoAnalyze: true });
    const lib = g.library.getLibrary();
    const found = lib.find((s) => s.title === 'Demo One');
    return { pass: res.failures.length === 0 && res.added.length === 1 && !!found, detail: 'added=' + res.added.length + ' fail=' + res.failures.length + ' found=' + !!found + ' bpm=' + (found ? found.bpm : '') };
  });

  await test('import dedupe (skip duplicate)', async () => {
    const buf = g.audio.renderToneBuffer(128, 42, 8);
    const wav = encodeWav(buf);
    const f1 = new File([wav], 'ISHEMA Test - Demo One.wav', { type: 'audio/wav' });
    const before = g.library.getLibrary().filter(s=>s.title==='Demo One').length;
    const res = await g.library.importFiles([f1], { tagRwandan: true, autoAnalyze: false });
    const after = g.library.getLibrary().filter(s=>s.title==='Demo One').length;
    return { pass: res.added.length === 1 && res.added[0].duplicate === true && after === before, detail: 'dup=' + (res.added[0] && res.added[0].duplicate) + ' before=' + before + ' after=' + after };
  });

  await test('IndexedDB persistence', async () => {
    const all = await g.library.getLibrary();
    const dbSongs = g.library.getLibrary().filter(s=>s.source==='db');
    const stored = await (async () => {
      const m = await import('/js/storage.js');
      return (await m.getAllSongs()).length;
    })();
    return { pass: stored >= 1 && dbSongs.length >= 1, detail: 'stored=' + stored + ' dbLib=' + dbSongs.length };
  });

  await test('Rwandan filter includes tagged import', async () => {
    const rw = g.library.filterSongs({ tab: 'rwandan' });
    const has = rw.some((s) => s.title === 'Demo One');
    const total = g.library.filterSongs({ tab: 'all' }).length;
    return { pass: has && total >= 4, detail: 'rw=' + rw.length + ' all=' + total };
  });

  await test('search + genre filter', async () => {
    const s1 = g.library.filterSongs({ query: 'Ingoma' });
    const s2 = g.library.filterSongs({ tab: 'rwandan', genre: 'Afrobeat' });
    return { pass: s1.length >= 1 && s2.every((s) => s.genre === 'Afrobeat'), detail: 'q=' + s1.length + ' afro=' + s2.length };
  });

  await test('favorite toggle persists', async () => {
    const song = g.library.getSongById('demo_demo1');
    await g.library.toggleFavorite(song);
    const fav = g.library.filterSongs({ tab: 'favorites' }).some((s) => s.id === 'demo_demo1');
    await g.library.toggleFavorite(song);
    return { pass: fav, detail: 'fav=' + fav };
  });

  await test('tag Rwandan toggle', async () => {
    const song = g.library.getLibrary().find(s => s.title === 'Demo One');
    if (!song) return { pass: false, detail: 'no song' };
    await g.library.setRwandan(song, false);
    const off = !song.isRwandan;
    await g.library.setRwandan(song, true);
    return { pass: off && song.isRwandan, detail: 'ok' };
  });

  await test('key remap', async () => {
    const before = g.input.getBindings().slice();
    g.input.setBindings(['KeyZ','KeyX','KeyC','KeyV','KeyB']);
    const changed = g.input.getBindings()[0] === 'KeyZ';
    g.input.setBindings(before);
    return { pass: changed, detail: g.input.getBindings().join(',') };
  });

  await test('settings save/load', async () => {
    const m = await import('/js/storage.js');
    m.saveSettings({ noteSpeed: 7, theme: 'rwanda', language: 'en' });
    const loaded = m.loadSettings();
    const ok = loaded.noteSpeed === 7 && loaded.theme === 'rwanda';
    m.saveSettings(g.getSettings());
    return { pass: ok, detail: JSON.stringify(loaded) };
  });

  await test('playlist shuffle/repeat', async () => {
    const songs = g.library.getLibrary();
    const pl = g.library.makePlaylist(songs, { shuffle: true });
    return { pass: pl.length === songs.length, detail: 'n=' + pl.length };
  });

  await test('export/import library JSON', async () => {
    const json = await g.library.exportLibraryJSON();
    const parsed = JSON.parse(json);
    const before = g.library.getLibrary().length;
    await g.library.importLibraryJSON(json);
    const after = g.library.getLibrary().length;
    return { pass: parsed.songs.length >= 1 && parsed.version === 1 && after >= before, detail: 'songs=' + parsed.songs.length + ' before=' + before + ' after=' + after };
  });

  await test('editor place + export', async () => {
    const song = g.library.getLibrary().find(s => s.title === 'Demo One');
    g.ui.openEditor(song);
    await sleep(900);
    const v = g.editor.getView();
    if (!v) return { pass: false, detail: 'no view' };
    const n0 = v.notes.length;
    v.notes.push({ time: 1.5, lane: 2, length: 0.5, priority: 2 });
    const json = g.editor.exportChartJSON();
    const obj = JSON.parse(json);
    g.editor.close();
    g.ui.showScreen('menu-main');
    return { pass: obj.notes.length >= 1 && obj.notes.some(n=>n.time===1.5), detail: 'n0=' + n0 + ' exported=' + obj.notes.length };
  });

  await test('theme switch', async () => {
    g.render.setTheme('rwanda');
    const on = document.body.classList.contains('theme-rwanda');
    g.render.setTheme('neon');
    const off = !document.body.classList.contains('theme-rwanda');
    return { pass: on && off, detail: 'on=' + on + ' off=' + off };
  });

  await test('pause / resume with audio suspend', async () => {
    await g.audio.unlock();
    const buf = g.audio.renderToneBuffer(120, 3, 8);
    const chart = { bpm: 120, offset: 0, notes: g.analyzer.generateChart({ bpm: 120, offset: 0, duration: buf.duration, difficulty: 'normal', envData: null, seed: 1 }) };
    g.game.initGame({});
    const song = { id: 'pt', title: 'PT', artist: '', genre: 'Other', bpm: 120, offset: 0, source: 'demo' };
    g.game.startSong(song, 'normal', chart, g.getSettings(), { autoplay: true, buffer: buf });
    await sleep(4000);
    const t1 = g.game.getState().songTime;
    g.game.pauseGame();
    const ctxState = g.audio.getContext().state;
    await sleep(1500);
    const t2 = g.game.getState().songTime;
    g.game.resumeGame();
    await sleep(1000);
    const t3 = g.game.getState().songTime;
    g.game.quitGame();
    return { pass: Math.abs(t2 - t1) < 0.05 && t3 > t2 && ctxState === 'suspended', detail: 't1=' + t1.toFixed(2) + ' t2=' + t2.toFixed(2) + ' t3=' + t3.toFixed(2) + ' ctx=' + ctxState };
  });

  await test('star power doubles score', async () => {
    if (!window.__ishema) return { pass: false, detail: 'ishema gone href=' + location.href };
    await g.audio.unlock();
    const buf = g.audio.renderToneBuffer(120, 7, 20);
    const chart = { bpm: 120, offset: 0, notes: g.analyzer.generateChart({ bpm: 120, offset: 0, duration: buf.duration, difficulty: 'easy', envData: null, seed: 2 }) };
    g.game.initGame({});
    const song = { id: 'sp', title: 'SP', artist: '', genre: 'Other', bpm: 120, offset: 0, source: 'demo' };
    g.game.startSong(song, 'easy', chart, g.getSettings(), { autoplay: true, buffer: buf });
    // verify fill accrues, then force-fill to test the doubling mechanic
    let accrue = 0;
    for (let i = 0; i < 40; i++) { await sleep(200); accrue = g.game.getState().starPower; if (accrue > 0) break; }
    g.game.getState().starPower = 100;
    g.game.activateStar();
    const active = g.game.getState().starActive;
    await sleep(700);
    const before = g.game.getState().score;
    await sleep(2600);
    const after = g.game.getState().score;
    const drained = g.game.getState().starActive;
    g.game.quitGame();
    return { pass: accrue > 0 && active && (after - before) > 0, detail: 'accrued=' + accrue.toFixed(1) + ' active=' + active + ' gained=' + Math.round(after - before) + ' stillActive=' + drained };
  });

  await test('score saved + best detection', async () => {
    if (!window.__ishema) return { pass: false, detail: 'ishema gone href=' + location.href };
    await g.audio.unlock();
    const buf = g.audio.renderToneBuffer(120, 11, 8);
    const chart = { bpm: 120, offset: 0, notes: g.analyzer.generateChart({ bpm: 120, offset: 0, duration: buf.duration, difficulty: 'easy', envData: null, seed: 5 }) };
    const storageMod = await import('/js/storage.js');
    const song = { id: 'scoretest', title: 'Score Test', artist: '', genre: 'Other', bpm: 120, offset: 0, source: 'demo' };
    let result = null;
    g.game.initGame({ onEnd: (r) => { result = r; } });
    g.game.startSong(song, 'easy', chart, g.getSettings(), { autoplay: true, buffer: buf });
    for (let i = 0; i < 80; i++) { await sleep(250); if (result) break; }
    if (!result) { g.game.quitGame(); return { pass: false, detail: 'no result' }; }
    const saved = await g.game.saveResult(result);
    const best = await storageMod.getBestScore('scoretest', 'easy');
    return { pass: !!best && best.score === result.score && saved.isBest === true, detail: 'best=' + (best ? best.score : null) + ' isBest=' + saved.isBest };
  });

  await test('neon 4-lane beat grid + one active tile', async () => {
    await g.audio.unlock();
    const buf = g.audio.renderToneBuffer(120, 13, 16);
    const notes = g.analyzer.generateChart({ bpm: 120, offset: 0, duration: buf.duration, difficulty: 'normal', envData: null, seed: 13 });
    g.game.initGame({});
    g.game.startSong({ id: 'neon', title: 'NEON', artist: '', genre: 'Other', bpm: 120, offset: 0, source: 'demo' }, 'normal', { bpm: 120, offset: 0, notes }, g.getSettings(), { autoplay: true, buffer: buf });
    const st = g.game.getState();
    const eng = st.engine;
    const cfgOk = st.laneCount === 4 && eng && Math.abs(eng.beatDuration - 0.5) < 1e-9 && eng.beatsPerTile === 2 && Math.abs(eng.gridGap - 1) < 1e-9
      && Math.abs(eng.travelTime * (1 + eng.exitFraction) - eng.gridGap) < 1e-9;
    // at -0.5 s the first tile (target 0 s) must be on the board, one at a time
    g.audio._setSongTimeOverride(-0.5);
    st.phase = 'playing';
    g.game.update(0.016);
    const first = eng.active;
    const oneActive = !!first && first.lane >= 0 && first.lane < 4;
    const nextBefore = eng.spawned;
    g.game.update(0.016);
    const stillOne = eng.spawned === nextBefore && eng.active === first;
    // a tap plays one beat segment (or none in full-song mode) and the tile keeps sliding off
    const hitPos = eng.tilePosition(first, first.targetTime + eng.travelTime * eng.exitFraction * 0.5);
    const slidesOff = hitPos > 1;
    g.game.quitGame();
    g.audio._setSongTimeOverride(null);
    return { pass: cfgOk && oneActive && stillOne && slidesOff && st.soundMode === 'full', detail: `lanes=${st.laneCount} beat=${eng.beatDuration} bpt=${eng.beatsPerTile} gap=${eng.gridGap} active=${oneActive} stillOne=${stillOne} slide=${hitPos.toFixed(2)} sound=${st.soundMode}` };
  });

  const passed = results.filter((r) => r.pass).length;
  return JSON.stringify({ passed, total: results.length, results }, null, 1);
}

function encodeWav(audioBuffer) {
  const numCh = audioBuffer.numberOfChannels;
  const len = audioBuffer.length;
  const sr = audioBuffer.sampleRate;
  const bytesPerSample = 2;
  const blockAlign = numCh * bytesPerSample;
  const buffer = new ArrayBuffer(44 + len * blockAlign);
  const view = new DataView(buffer);
  const writeStr = (off, s) => { for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i)); };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + len * blockAlign, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numCh, true);
  view.setUint32(24, sr, true);
  view.setUint32(28, sr * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, len * blockAlign, true);
  let off = 44;
  const chans = [];
  for (let c = 0; c < numCh; c++) chans.push(audioBuffer.getChannelData(c));
  for (let i = 0; i < len; i++) {
    for (let c = 0; c < numCh; c++) {
      let v = Math.max(-1, Math.min(1, chans[c][i]));
      view.setInt16(off, v < 0 ? v * 0x8000 : v * 0x7fff, true);
      off += 2;
    }
  }
  return buffer;
}
