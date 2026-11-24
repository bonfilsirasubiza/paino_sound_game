import { C } from './tokens.js';
import * as audio from './audio.js';
import * as render from './render.js';
import { normalizeChart, chartToJSON, parseChartFile } from './chart.js';

const LANE_COLORS = [C.hex22c55e, C.hexef4444, C.hexf59e0b, C.hex3b82f6, C.hexa855f7];

let view = null;
let canvas = null;
let container = null;
let rafId = 0;
let dragState = null;
let currentSong = null;
let onChange = null;
let keyHandler = null;
let builtWave = null;

export function isOpen() { return !!view; }

export function create({ canvasEl, containerEl, song, chart, onChange: cb }) {
  close();
  canvas = canvasEl;
  container = containerEl;
  currentSong = song;
  onChange = cb || (() => {});
  const notes = chart && chart.notes ? chart.notes.map((n) => ({ ...n })) : [];
  view = {
    notes,
    bpm: (chart && chart.bpm) || song.bpm || 120,
    offset: (chart && chart.offset) || song.offset || 0,
    title: (chart && chart.title) || song.title || '',
    artist: (chart && chart.artist) || song.artist || '',
    genre: (chart && chart.genre) || song.genre || 'Other',
    viewStart: 0,
    span: 8,
    snap: 0.5,
    playhead: 0,
    playing: false,
    recording: false,
    hoverTime: 0,
    waveform: null,
    buffer: null,
    dragging: null,
    duration: 60,
    follow: true
  };

  attachCanvasEvents();
  attachKeyEvents();
  buildWaveform(song).then(() => { startLoop(); });
  return view;
}

function startLoop() {
  if (rafId) cancelAnimationFrame(rafId);
  const loop = () => {
    rafId = requestAnimationFrame(loop);
    if (!view) return;
    if (view.playing) {
      view.playhead = audio.songTime();
      if (view.playhead > view.viewStart + view.span * 0.85 && view.follow) {
        view.viewStart = view.playhead - view.span * 0.5;
      }
      if (view.buffer && view.playhead >= view.buffer.duration) {
        pause();
        view.playhead = view.buffer.duration;
      }
    }
    drawCurrent();
  };
  loop();
}

function drawCurrent() {
  render.drawEditor({
    waveform: view.waveform,
    notes: view.notes,
    viewStart: view.viewStart,
    viewEnd: view.viewStart + view.span,
    hoverTime: view.hoverTime,
    bpm: view.bpm,
    snap: view.snap,
    playhead: view.playhead,
    duration: view.duration
  });
  if (container) {
    const info = container.querySelector('.ed-info');
    if (info) {
      info.textContent = `Notes: ${view.notes.length}   |   ${view.playhead.toFixed(2)}s / ${view.duration.toFixed(1)}s   |   BPM ${Math.round(view.bpm)}   |   Snap 1/${view.snap === 0.25 ? 8 : view.snap === 0.5 ? 4 : view.snap === 1 ? 2 : 1}`;
    }
  }
}

async function buildWaveform(song) {
  try {
    const lib = await import('./library.js');
    if (!view) return;
    const buf = await lib.getSongBuffer(song);
    if (!view) return;
    if (!buf) { view.duration = song.duration || 60; return; }
    view.buffer = buf;
    view.duration = buf.duration;
    const buckets = Math.min(4000, Math.max(500, Math.floor(buf.duration * 80)));
    const data = buf.getChannelData(0);
    const peaks = new Float32Array(buckets);
    const step = Math.floor(data.length / buckets) || 1;
    for (let i = 0; i < buckets; i++) {
      let max = 0;
      const s0 = i * step;
      for (let j = 0; j < step; j += 4) {
        const v = Math.abs(data[s0 + j] || 0);
        if (v > max) max = v;
      }
      peaks[i] = max;
    }
    builtWave = peaks;
    view.waveform = {
      sample(t) {
        const idx = Math.floor((t / buf.duration) * buckets);
        if (idx < 0 || idx >= buckets) return 0;
        return peaks[idx];
      }
    };
  } catch (e) {
    if (view) view.duration = song.duration || 60;
  }
}

function timeFromX(x) {
  const rect = canvas.getBoundingClientRect();
  const rel = (x - rect.left) / rect.width;
  return view.viewStart + rel * view.span;
}

function laneFromY(y) {
  const rect = canvas.getBoundingClientRect();
  const rel = (y - rect.top) / rect.height;
  const topPad = 40, bottomPad = 60;
  const usable = rect.height - topPad - bottomPad;
  const relY = (y - rect.top - topPad) / usable;
  if (relY < 0 || relY > 1) return -1;
  return Math.max(0, Math.min(4, Math.floor(relY * 5)));
}

function snapTime(t) {
  const beat = 60 / view.bpm;
  const grid = beat * view.snap;
  return Math.round(t / grid) * grid;
}

function attachCanvasEvents() {
  const getPos = (e) => ({ x: e.clientX, y: e.clientY });

  const onDown = (e) => {
    if (e.button === 1 || e.altKey) { // pan
      dragState = { type: 'pan', startX: e.clientX, startView: view.viewStart };
      return;
    }
    const lane = laneFromY(e.clientY);
    const t = snapTime(timeFromX(e.clientX));
    if (lane < 0) return;
    if (e.button === 2 || e.shiftKey) {
      // delete nearest note in lane near t
      const idx = findNote(lane, t);
      if (idx >= 0) { view.notes.splice(idx, 1); onChange(view); }
      return;
    }
    // place note, start drag for sustain
    const note = { time: +t.toFixed(4), lane, length: 0, priority: 2 };
    view.notes.push(note);
    view.notes.sort((a, b) => a.time - b.time || a.lane - b.lane);
    dragState = { type: 'sustain', note, lane };
    onChange(view);
  };
  const onMove = (e) => {
    view.hoverTime = timeFromX(e.clientX);
    if (!dragState) return;
    if (dragState.type === 'pan') {
      const rect = canvas.getBoundingClientRect();
      const dx = (e.clientX - dragState.startX) / rect.width;
      view.viewStart = Math.max(0, dragState.startView - dx * view.span);
    } else if (dragState.type === 'sustain') {
      const t = timeFromX(e.clientX);
      const end = snapTime(Math.max(t, dragState.note.time));
      dragState.note.length = +Math.max(0, end - dragState.note.time).toFixed(4);
      onChange(view);
    }
  };
  const onUp = () => { dragState = null; };
  const onWheel = (e) => {
    e.preventDefault();
    const before = timeFromX(e.clientX);
    const factor = e.deltaY > 0 ? 1.15 : 0.87;
    view.span = Math.max(1.5, Math.min(30, view.span * factor));
    const after = timeFromX(e.clientX);
    view.viewStart = Math.max(0, view.viewStart + (before - after));
  };
  const onContext = (e) => e.preventDefault();

  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  canvas.addEventListener('contextmenu', onContext);

  canvas._cleanup = () => {
    canvas.removeEventListener('pointerdown', onDown);
    canvas.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    canvas.removeEventListener('wheel', onWheel);
    canvas.removeEventListener('contextmenu', onContext);
  };
}

function findNote(lane, t) {
  let best = -1, bestD = Infinity;
  for (let i = 0; i < view.notes.length; i++) {
    const n = view.notes[i];
    if (n.lane !== lane) continue;
    const d = Math.abs(n.time - t);
    if (d < bestD) { bestD = d; best = i; }
  }
  return bestD < (60 / view.bpm) * view.snap * 0.6 ? best : -1;
}

function attachKeyEvents() {
  const bindings = (window.__ishemaBindings || ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG']);
  keyHandler = (e) => {
    if (!view || e.repeat) return;
    const lane = bindings.indexOf(e.code);
    if (lane >= 0 && view.recording && view.playing) {
      const t = snapTime(audio.songTime());
      view.notes.push({ time: +t.toFixed(4), lane, length: 0, priority: 2 });
      view.notes.sort((a, b) => a.time - b.time || a.lane - b.lane);
      onChange(view);
      e.preventDefault();
    }
    if (e.code === 'Space' && !view.recording) {
      togglePlay();
      e.preventDefault();
    }
  };
  window.addEventListener('keydown', keyHandler);
}

export function togglePlay() { view && view.playing ? pause() : play(); }

export function play() {
  if (!view || !view.buffer) return;
  audio.startSong(view.buffer, Math.max(0, view.playhead), 0);
  view.playing = true;
}

export function pause() {
  if (!view) return;
  audio.stopSource();
  view.playing = false;
}

export function seek(t) {
  if (!view) return;
  view.playhead = Math.max(0, Math.min(view.duration, t));
  if (view.playing) { play(); }
}

export function zoom(delta) {
  if (!view) return;
  view.span = Math.max(1.5, Math.min(30, view.span * (delta > 0 ? 1.2 : 0.83)));
}

export function getView() { return view; }

export function close() {
  if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
  if (view) pause();
  if (canvas && canvas._cleanup) { canvas._cleanup(); canvas._cleanup = null; }
  if (keyHandler) { window.removeEventListener('keydown', keyHandler); keyHandler = null; }
  view = null;
  container = null;
  builtWave = null;
}

export function exportChartJSON() {
  if (!view) return '';
  return chartToJSON({
    title: view.title, artist: view.artist, genre: view.genre,
    bpm: view.bpm, offset: view.offset, audio: currentSong ? currentSong.title : '',
    notes: view.notes
  });
}

export function getChart() {
  if (!view) return null;
  return normalizeChart({
    title: view.title, artist: view.artist, genre: view.genre,
    bpm: view.bpm, offset: view.offset,
    notes: view.notes
  });
}

export function loadChart(chart) {
  if (!view || !chart) return;
  const c = normalizeChart(chart);
  view.notes = c.notes.map((n) => ({ ...n }));
  if (c.bpm) view.bpm = c.bpm;
  view.offset = c.offset;
  view.title = c.title || view.title;
  view.artist = c.artist || view.artist;
  onChange(view);
}
