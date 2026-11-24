// Full-play autoplay verification on the 3 demo songs.
// Autoplay must hit every note: expect 0 misses and S grade.
export async function run() {
  const g = window.__ishema;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  await g.audio.unlock();

  const out = [];
  for (let i = 0; i < 3; i++) {
    const song = g.library.demoSongs()[i];
    const buf = g.audio.getDemoBuffer(i);
    const charts = await g.library.getSongCharts(song);
    let result = null;
    g.game.initGame({ onEnd: (r) => { result = r; } });
    g.game.startSong(song, 'expert', charts.expert, g.getSettings(), { autoplay: true, buffer: buf });

    let maxSP = 0;
    const t0 = Date.now();
    while (!result && Date.now() - t0 < 130000) {
      await sleep(300);
      const st = g.game.getState();
      if (st.starPower > maxSP) maxSP = st.starPower;
      if (st.phase === 'idle' && !result) break;
    }
    out.push({
      song: song.title,
      duration: +buf.duration.toFixed(1),
      reachedResults: !!result,
      totalNotes: result ? result.totalNotes : null,
      perfect: result ? result.perfect : null,
      good: result ? result.good : null,
      miss: result ? result.miss : null,
      maxCombo: result ? result.maxCombo : null,
      score: result ? result.score : null,
      grade: result ? result.grade : null,
      fullCombo: result ? result.fullCombo : null,
      starPowerReached: Math.round(maxSP),
      pass: !!result && result.miss === 0 && result.fullCombo === true && result.grade === 'S' && maxSP >= 100
    });
    // small gap before next song
    await sleep(500);
  }
  const passed = out.filter(o => o.pass).length;
  return JSON.stringify({ passed, total: 3, results: out }, null, 1);
}
