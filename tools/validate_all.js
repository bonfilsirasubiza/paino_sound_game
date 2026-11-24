// Runs chart validation across every demo song and every difficulty.
// Loaded in-page via: import('/tools/validate_all.js').then(m => m.run())
export async function run() {
  const g = window.__ishema;
  const { validateCharts } = await import('/js/validate.js');
  const songs = g.library.demoSongs();
  const rows = [];
  let allOk = true;
  for (const song of songs) {
    const charts = await g.library.getSongCharts(song);
    const counts = {};
    for (const d of Object.keys(charts)) counts[d] = charts[d].notes.length;
    const res = validateCharts(charts, {
      duration: g.audio.getDemoBuffer(song.demoIndex).duration
    });
    if (!res.ok) allOk = false;
    const issues = [];
    for (const d of Object.keys(res.report)) {
      if (!res.report[d].ok) issues.push(d + ': ' + res.report[d].issues.slice(0, 3).join('; '));
    }
    rows.push({ title: song.title, bpm: song.bpm, price: song.unlockPrice, counts, ok: res.ok, issues });
  }
  return JSON.stringify({
    songs: songs.length,
    allOk,
    failures: rows.filter((r) => !r.ok),
    table: rows
  }, null, 1);
}
