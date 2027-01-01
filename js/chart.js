export const DIFFS = ['easy', 'normal', 'hard', 'expert'];
export const DIFF_LABEL = { easy: 'Easy', normal: 'Normal', hard: 'Hard', expert: 'Expert' };

export function createEmptyChart(meta = {}) {
  return {
    title: meta.title || '',
    artist: meta.artist || '',
    genre: meta.genre || 'Other',
    bpm: meta.bpm || 120,
    offset: meta.offset || 0,
    audio: meta.audio || '',
    beats: cleanBeats(meta.beats),
    notes: []
  };
}

// Beat times are sorted, unique, non-negative seconds.
export function cleanBeats(beats) {
  if (!Array.isArray(beats)) return [];
  const out = [];
  for (const b of beats) {
    const n = Number(b);
    if (Number.isFinite(n) && n >= 0) out.push(n);
  }
  out.sort((a, b) => a - b);
  const uniq = [];
  for (const n of out) if (!uniq.length || n - uniq[uniq.length - 1] > 1e-4) uniq.push(+n.toFixed(4));
  return uniq;
}

export function normalizeChart(chart) {
  if (!chart) return createEmptyChart();
  const c = {
    title: chart.title || '',
    artist: chart.artist || '',
    genre: chart.genre || 'Other',
    bpm: Number(chart.bpm) || 120,
    offset: Number(chart.offset) || 0,
    audio: chart.audio || '',
    beats: cleanBeats(chart.beats),
    notes: Array.isArray(chart.notes) ? chart.notes : []
  };
  c.notes = c.notes
    .filter((n) => n && typeof n.time === 'number' && isFinite(n.time))
    .map((n) => ({
      time: n.time,
      lane: Math.max(0, Math.min(4, Math.round(n.lane || 0))),
      length: Math.max(0, Number(n.length) || 0),
      priority: typeof n.priority === 'number' ? n.priority : 2
    }))
    .sort((a, b) => a.time - b.time || a.lane - b.lane);
  return c;
}

export function chartNoteCount(chart) {
  return chart && chart.notes ? chart.notes.length : 0;
}

/* Derive a difficulty subset from a master (expert) note list with priorities.
   priority 0 = on-beat core, 3 = flourish.
   A subset filter guarantees note counts are monotonic:
   easy <= normal <= hard <= expert. */
export function deriveDifficulty(masterNotes, difficulty) {
  const maxPriority = { easy: 0, normal: 1, hard: 2, expert: 3 }[difficulty];
  const mp = typeof maxPriority === 'number' ? maxPriority : 3;
  const out = [];
  for (const n of masterNotes) {
    if ((n.priority || 0) > mp) continue;
    out.push({ time: n.time, lane: n.lane, length: n.length || 0, priority: n.priority || 0 });
  }
  return out;
}

/* ---------- Clone Hero .chart parser ---------- */
export function parseChartFile(text, fallbackMeta = {}) {
  const sections = {};
  let current = null;
  const lines = text.split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('//')) continue;
    const secMatch = line.match(/^\[(.+)\]$/);
    if (secMatch) {
      current = secMatch[1];
      sections[current] = sections[current] || [];
      continue;
    }
    if (current && line.includes('=')) {
      const eq = line.indexOf('=');
      const k = line.slice(0, eq).trim();
      const v = line.slice(eq + 1).trim();
      sections[current].push([k, v]);
    }
  }

  const songEntries = sections['Song'] || [];
  const getKV = (name) => {
    const e = songEntries.find((x) => x[0].toLowerCase() === name.toLowerCase());
    return e ? e[1].replace(/^"|"$/g, '') : '';
  };

  let resolution = parseInt(getKV('Resolution'), 10) || 192;
  const offsetMs = parseFloat(getKV('Offset')) || 0;
  const name = getKV('Name') || fallbackMeta.title || '';
  const artist = getKV('Artist') || fallbackMeta.artist || '';
  const genre = getKV('Genre') || fallbackMeta.genre || 'Other';

  // BPM & time signatures from SyncTrack
  let bpm = 120;
  const sync = sections['SyncTrack'] || [];
  for (const [k, v] of sync) {
    if (/^BPM\s+/i.test(v)) {
      bpm = parseFloat(v.split(/\s+/)[1]) / 1000;
      break;
    }
  }

  const chart = createEmptyChart({ title: name, artist, genre, bpm, offset: -offsetMs / 1000 });

  const diffMap = {
    easy: ['EasySingle', 'Easy'],
    normal: ['MediumSingle', 'Medium'],
    hard: ['HardSingle', 'Hard'],
    expert: ['ExpertSingle', 'Expert']
  };
  const matchedDiff = fallbackMeta.difficulty || null;
  const notes = [];
  const secsToScan = matchedDiff ? (diffMap[matchedDiff] || []) : diffMap.expert;
  let scanKey = null;
  for (const k of secsToScan) { if (sections[k]) { scanKey = k; break; } }
  if (!scanKey) {
    for (const d of DIFFS) {
      const found = diffMap[d].find((k) => sections[k]);
      if (found) { scanKey = found; break; }
    }
  }

  const tickToSec = (tick) => (tick / resolution) * (60 / bpm);

  if (scanKey) {
    for (const [tickStr, val] of sections[scanKey]) {
      const tick = parseInt(tickStr, 10);
      if (isNaN(tick)) continue;
      const m = val.match(/^(\w+)\s+(\d+)\s+(\d+)/);
      if (!m) continue;
      const type = m[1];
      const n1 = parseInt(m[2], 10);
      const n2 = parseInt(m[3], 10);
      if (type === 'N') {
        notes.push({ time: tickToSec(tick), lane: n1, length: 0, priority: 2 });
      } else if (type === 'S') {
        // sustain: n1 = lane, n2 = end tick
        const startT = tickToSec(tick);
        const endT = tickToSec(n2);
        notes.push({ time: startT, lane: n1, length: Math.max(0, endT - startT), priority: 2 });
      }
    }
  }

  // merge sustain S events onto matching N notes
  const merged = [];
  for (const n of notes) {
    if (n.length === 0) {
      const sus = notes.find((s) => s.length > 0 && Math.abs(s.time - n.time) < 0.005 && s.lane === n.lane);
      if (sus) n.length = sus.length;
    }
    if (n.length >= 0) merged.push(n);
  }
  chart.notes = merged
    .filter((n) => n.length === 0 || true)
    .map((n) => ({ time: n.time, lane: n.lane, length: n.length, priority: 2 }))
    .sort((a, b) => a.time - b.time);

  return chart;
}

export function chartToJSON(chart) {
  return JSON.stringify({
    title: chart.title,
    artist: chart.artist,
    genre: chart.genre,
    bpm: chart.bpm,
    offset: chart.offset,
    audio: chart.audio,
    beats: cleanBeats(chart.beats),
    notes: chart.notes.map((n) => ({ time: +n.time.toFixed(4), lane: n.lane, length: +(n.length || 0).toFixed(4) }))
  }, null, 2);
}

export function durationOfChart(chart) {
  if (!chart.notes.length) return 0;
  let max = 0;
  for (const n of chart.notes) max = Math.max(max, n.time + (n.length || 0));
  return max;
}
