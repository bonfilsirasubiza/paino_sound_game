// Pure chart validation. No DOM / Web Audio dependencies so it can be unit-tested
// in a page or Node context.
export const LANES = 5;
export const MIN_NOTES = { easy: 120, normal: 120, hard: 120, expert: 120 };

export function validateChart(chart, opts = {}) {
  const issues = [];
  const difficulty = opts.difficulty || null;
  const duration = typeof opts.duration === 'number' ? opts.duration : null;
  const minNotes = opts.minNotes != null ? opts.minNotes : (difficulty && MIN_NOTES[difficulty]) || 0;

  if (!chart || typeof chart !== 'object') {
    return { ok: false, issues: ['chart missing'] };
  }
  if (!Array.isArray(chart.notes)) {
    return { ok: false, issues: ['notes is not an array'] };
  }
  if (!(chart.bpm > 0)) issues.push('bpm must be > 0');
  if (!isFinite(chart.offset)) issues.push('offset must be finite');

  const notes = chart.notes;
  if (notes.length < minNotes) issues.push(`note count ${notes.length} < required ${minNotes}`);

  let prevTime = -Infinity;
  let prevLane = -Infinity;
  const seen = new Set();
  for (let i = 0; i < notes.length; i++) {
    const n = notes[i];
    if (!n || typeof n !== 'object') { issues.push(`note ${i} not an object`); continue; }
    if (!isFinite(n.time) || n.time < 0) issues.push(`note ${i} bad time ${n.time}`);
    if (!(n.time >= prevTime)) issues.push(`note ${i} out of order at t=${n.time}`);
    if (!Number.isInteger(n.lane) || n.lane < 0 || n.lane >= LANES) issues.push(`note ${i} bad lane ${n.lane}`);
    if (!isFinite(n.length) || n.length < 0) issues.push(`note ${i} bad length ${n.length}`);
    if (n.priority != null && (n.priority < 0 || n.priority > 3)) issues.push(`note ${i} bad priority ${n.priority}`);
    if (duration != null && n.time > duration + 1.0) issues.push(`note ${i} beyond duration (${n.time} > ${duration + 1})`);
    const key = n.time + ':' + n.lane;
    if (seen.has(key)) issues.push(`duplicate note at ${key}`);
    seen.add(key);
    if (n.time === prevTime && n.lane < prevLane) issues.push(`note ${i} lane order`);

    // chord size check
    let chord = 1;
    for (let j = i + 1; j < notes.length && Math.abs(notes[j].time - n.time) < 0.03; j++) chord++;
    if (chord > LANES) issues.push(`chord of ${chord} at t=${n.time} exceeds ${LANES} lanes`);

    prevTime = n.time; prevLane = n.lane;
  }

  return { ok: issues.length === 0, issues };
}

export function validateCharts(charts, opts = {}) {
  const report = {};
  let ok = true;
  for (const d of Object.keys(charts || {})) {
    const r = validateChart(charts[d], { ...opts, difficulty: d });
    report[d] = r;
    if (!r.ok) ok = false;
  }
  return { ok, report };
}
