// Phase G integration test: bulk import, BPM detection, difficulty charts,
// Rwandan tab, playlist, persistence, invalid-file handling.
export async function run() {
  const g = window.__ishema;
  const results = [];
  const test = async (name, fn) => {
    try {
      const r = await fn();
      results.push({ name, pass: r === true || (r && r.pass), detail: r && r.detail ? r.detail : 'ok' });
    } catch (e) { results.push({ name, pass: false, detail: 'EX: ' + e.message }); }
  };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  await g.audio.unlock();

  const tempos = [92, 100, 108, 116, 124, 132, 140];
  const files = [];
  for (let i = 0; i < 20; i++) {
    const bpm = tempos[i % tempos.length] + (i >= 7 ? 2 : 0);
    const audio = g.audio.renderToneBuffer(bpm, 100 + i, 8);
    files.push(new File([encodeWav(audio)], 'Rwanda Test - Bulk ' + String(i + 1).padStart(2, '0') + '.wav', { type: 'audio/wav' }));
  }

  let importRes = null;
  await test('bulk import 20 files', async () => {
    importRes = await g.library.importFiles(files, { tagRwandan: true, autoAnalyze: true });
    const addedNew = importRes.added.filter(a => !a.duplicate).length;
    const inLib = g.library.getLibrary().filter(s => /^Bulk \d\d$/.test(s.title)).length;
    return { pass: addedNew === 20 && importRes.failures.length === 0 && inLib === 20, detail: 'added=' + addedNew + ' fail=' + importRes.failures.length + ' inLib=' + inLib };
  });

  await test('BPM detection within tolerance', async () => {
    const checks = [];
    for (const bpm of [100, 124, 140]) {
      const buf = g.audio.renderToneBuffer(bpm, 77, 10);
      const est = await g.analyzer.analyzeBuffer(buf);
      const got = est.bpm;
      const ok = Math.abs(got - bpm) <= 4 || Math.abs(got - 2 * bpm) <= 5;
      checks.push({ want: bpm, got: +got.toFixed(2), ok });
    }
    return { pass: checks.every(c => c.ok), detail: JSON.stringify(checks) };
  });

  await test('4 difficulty charts generated per song', async () => {
    const song = g.library.getLibrary().find(s => s.title === 'Bulk 01');
    const charts = await g.library.getSongCharts(song);
    const counts = { easy: charts.easy.notes.length, normal: charts.normal.notes.length, hard: charts.hard.notes.length, expert: charts.expert.notes.length };
    return { pass: counts.easy > 0 && counts.normal >= counts.easy && counts.hard >= counts.normal && counts.expert >= counts.hard, detail: JSON.stringify(counts) };
  });

  await test('manual BPM correction + regenerate', async () => {
    const song = g.library.getLibrary().find(s => s.title === 'Bulk 02');
    await g.library.setSongTiming(song, 150, 0.05);
    const after = await g.library.getSongCharts(song);
    const mono = after.easy.notes.length <= after.normal.notes.length && after.normal.notes.length <= after.hard.notes.length && after.hard.notes.length <= after.expert.notes.length;
    return { pass: song.bpm === 150 && Math.abs(song.offset - 0.05) < 1e-6 && mono, detail: 'bpm=' + song.bpm + ' off=' + song.offset + ' counts=' + [after.easy.notes.length, after.normal.notes.length, after.hard.notes.length, after.expert.notes.length].join('/') };
  });

  await test('Rwandan tab count includes 20 imports', async () => {
    const rw = g.library.filterSongs({ tab: 'rwandan' });
    const bulk = rw.filter(s => s.title.startsWith('Bulk')).length;
    return { pass: bulk >= 20, detail: 'bulkInRwandan=' + bulk };
  });

  await test('invalid file recorded as failure', async () => {
    const bad = new File([new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8])], 'not-audio.txt', { type: 'text/plain' });
    const res = await g.library.importFiles([bad], { tagRwandan: false, autoAnalyze: false });
    return { pass: res.failures.length === 1 && res.added.length === 0, detail: 'fail=' + res.failures.length + ' added=' + res.added.length };
  });

  await test('random Rwandan + shuffle playlist', async () => {
    const r = g.library.randomRwandanSong();
    const songs = g.library.getLibrary();
    const pl = g.library.makePlaylist(songs, { shuffle: true });
    const rwSongs = songs.filter(s => s.isRwandan);
    return { pass: !!r && r.isRwandan === true && pl.length === songs.length && rwSongs.length >= 20, detail: 'random=' + (r && r.title) + ' pl=' + pl.length + ' rw=' + rwSongs.length };
  });

  await test('persistence: >=20 rows in IndexedDB', async () => {
    const m = await import('/js/storage.js');
    const stored = await m.getAllSongs();
    return { pass: stored.length >= 20, detail: 'stored=' + stored.length };
  });

  await test('score save + best + ranking', async () => {
    const m = await import('/js/storage.js');
    await m.putScore({ songId: 'bulk1', difficulty: 'hard', score: 5000, accuracy: 0.9, maxCombo: 50, grade: 'A', timestamp: Date.now() });
    await m.putScore({ songId: 'bulk1', difficulty: 'hard', score: 7000, accuracy: 0.95, maxCombo: 80, grade: 'S', timestamp: Date.now() });
    const best = await m.getBestScore('bulk1', 'hard');
    const all = await m.getScores('bulk1');
    return { pass: best.score === 7000 && all.length >= 2, detail: 'best=' + best.score + ' n=' + all.length };
  });

  const passed = results.filter(r => r.pass).length;
  return JSON.stringify({ passed, total: results.length, results }, null, 1);
}

function encodeWav(audioBuffer) {
  const numCh = audioBuffer.numberOfChannels, len = audioBuffer.length, sr = audioBuffer.sampleRate;
  const blockAlign = numCh * 2, buffer = new ArrayBuffer(44 + len * blockAlign), view = new DataView(buffer);
  const ws = (o, s) => { for (let i = 0; i < s.length; i++) view.setUint8(o + i, s.charCodeAt(i)); };
  ws(0, 'RIFF'); view.setUint32(4, 36 + len * blockAlign, true); ws(8, 'WAVE'); ws(12, 'fmt ');
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, numCh, true);
  view.setUint32(24, sr, true); view.setUint32(28, sr * blockAlign, true); view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true); ws(36, 'data'); view.setUint32(40, len * blockAlign, true);
  let off = 44; const chans = []; for (let c = 0; c < numCh; c++) chans.push(audioBuffer.getChannelData(c));
  for (let i = 0; i < len; i++) for (let c = 0; c < numCh; c++) { let v = Math.max(-1, Math.min(1, chans[c][i])); view.setInt16(off, v < 0 ? v * 0x8000 : v * 0x7fff, true); off += 2; }
  return buffer;
}
