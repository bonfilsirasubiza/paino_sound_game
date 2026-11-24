(async () => {
  const g = window.__ishema;
  await g.audio.unlock();
  const song = g.library.demoSongs()[0];
  const charts = await g.library.getSongCharts(song);
  const buf = g.audio.getDemoBuffer(0);
  const diff = 'normal';
  g.render.setLanes(4);
  g.audio._setSongTimeOverride(-3);
  g.game.initGame({});
  g.game.startSong(song, diff, charts[diff], g.getSettings(), { autoplay: true, buffer: buf });
  g.ui.goHud();
  const boot = document.getElementById('boot');
  if (boot) boot.style.display = 'none';
  const st = g.game.getState();
  const lock = (k, v) => {
    try { Object.defineProperty(st, k, { configurable: true, enumerable: true, get() { return v; }, set() {} }); }
    catch (e) { st[k] = v; }
  };
  const duration = st.duration || 96;
  const T = duration * 0.1512;
  st.chart.notes = [
    { time: T + 0.9115, lane: 0, length: 0, hit: false, judged: false, missed: false, holding: false, holdT: 0 },
    { time: T + 0.2212, lane: 0, length: 0, hit: false, judged: false, missed: false, holding: false, holdT: 0 }
  ];
  st.autoplay = true;
  st.timeOffset = 0;
  st.activeTile = st.chart.notes[0];
  st.activeTile.tileMotion = { ease: 0, sway: 0 };
  st.tilePhase = 'MOVING';
  st.tileIndex = 0;
  st.tileRemoveAt = 0;
  st.tileRemoveDur = 0;
  lock('laneCount', 4);
  lock('totalNotes', 13);
  lock('perfect', 13);
  lock('great', 0);
  lock('good', 0);
  lock('miss', 0);
  lock('hitsJudged', 13);
  lock('combo', 13);
  lock('maxCombo', 13);
  lock('multiplier', 2);
  lock('score', 1700);
  lock('sustainScore', 0);
  lock('rock', 69.3);
  lock('starPower', 37);
  lock('progress', 0.1512);
  lock('lives', 3);
  lock('judgePops', [{ rating: 'perfect', time: T - 0.2, lane: 0 }]);
  g.audio._setSongTimeOverride(T);
  return { title: song.title, diff, duration: +duration.toFixed(2), T: +T.toFixed(2), phase: st.phase, notes: st.chart.notes.length, lanes: g.render.getLanes(), rock: st.rock, starPower: st.starPower };
})()
