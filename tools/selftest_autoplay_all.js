// Deterministic full autoplay verification for EVERY bundled song × difficulty.
//
// Real playback of all 60 charts would take hours (songs are 90–135 s), so this
// drives the game clock with a test override (audio._setSongTimeOverride) and
// steps game.update() directly. Autoplay must judge every note as Perfect:
// expected 0 misses, full combo, grade S on all 60 runs.
//
// Run:
//   node tools/headless_test.mjs "http://127.0.0.1:8000/index.html" --wait 5000 \
//     --eval "import('/tools/selftest_autoplay_all.js').then(m=>m.run())"
export async function run() {
  const g = window.__ishema;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  await g.audio.unlock();

  const diffs = ['easy', 'normal', 'hard', 'expert'];
  const songs = g.library.demoSongs();
  const out = [];

  for (let i = 0; i < songs.length; i++) {
    const song = songs[i];
    const buf = g.audio.getDemoBuffer(i);
    const charts = await g.library.getSongCharts(song);
    for (const diff of diffs) {
      const chart = charts[diff];
      if (!chart || !chart.notes || !chart.notes.length) {
        out.push({ song: song.title, diff, ok: false, reason: 'no chart' });
        continue;
      }
      let result = null;
      g.audio._setSongTimeOverride(-3);
      g.game.initGame({ onEnd: (r) => { result = r; } });
      g.game.startSong(song, diff, chart, g.getSettings(), { autoplay: true, buffer: buf });

      let now = -3;
      const end = (buf.duration || 0) + 4;
      const step = 1 / 60; // 60 fps: every autoplay press lands inside the Perfect window
      let guard = 0;
      while (!result && now < end && guard < 200000) {
        now += step;
        guard++;
        g.audio._setSongTimeOverride(now);
        g.game.update(step);
      }
      g.audio.stopSource();
      const total = chart.notes.length;
      // Tiles (one-by-one) board style reduces simultaneous chords, so the
      // number of notes the engine actually judges can be smaller than the raw
      // chart. Every judged note must still be Perfect with a full combo.
      const judged = result ? result.totalNotes : total;
      const ok = !!result && result.miss === 0 && result.perfect === judged &&
        result.fullCombo === true && result.grade === 'S';
      out.push({
        song: song.title, diff, ok,
        notes: total,
        judged,
        perfect: result ? result.perfect : null,
        miss: result ? result.miss : null,
        grade: result ? result.grade : null,
        score: result ? result.score : null,
        fullCombo: result ? result.fullCombo : null,
        reachedResults: !!result
      });
      await sleep(0);
    }
  }

  g.audio._setSongTimeOverride(null);
  const passed = out.filter((o) => o.ok).length;
  const failures = out.filter((o) => !o.ok);
  return JSON.stringify({
    passed,
    total: out.length,
    allPass: passed === out.length,
    failures,
    results: out
  }, null, 1);
}
