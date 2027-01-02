const DEFAULT_BINDINGS = ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG'];
const DEFAULT_STAR = 'Space';
const DEFAULT_PAUSE = 'Escape';

let bindings = DEFAULT_BINDINGS.slice();
let starKey = DEFAULT_STAR;
let pauseKey = DEFAULT_PAUSE;

const laneDown = [false, false, false, false, false];
const keyHeld = new Set();

let ctx = null; // { onLaneDown, onLaneUp, onStar, onPause }
let remapResolve = null;

const isTouch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;

export function getBindings() { return bindings.slice(); }
export function getStarKey() { return starKey; }
export function getPauseKey() { return pauseKey; }

export function setBindings(b) {
  if (Array.isArray(b) && b.length === 5) bindings = b.slice();
}
export function setStarKey(k) { starKey = k; }
export function setPauseKey(k) { pauseKey = k; }

export function keyLabel(code) {
  if (!code) return '—';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  const map = {
    Space: 'Space', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→',
    ShiftLeft: 'L-Shift', ShiftRight: 'R-Shift', Enter: 'Enter', Tab: 'Tab',
    Semicolon: ';', Comma: ',', Period: '.', Slash: '/', BracketLeft: '[', BracketRight: ']'
  };
  return map[code] || code;
}

function setDown(lane, down) {
  if (lane < 0 || lane > 4) return;
  if (laneDown[lane] === down) return;
  laneDown[lane] = down;
  if (ctx) {
    if (down && ctx.onLaneDown) ctx.onLaneDown(lane);
    if (!down && ctx.onLaneUp) ctx.onLaneUp(lane);
  }
}

export function getLaneState() { return laneDown; }
export function isLaneDown(lane) { return laneDown[lane]; }

function handleKeyDown(e) {
  if (remapResolve) {
    e.preventDefault();
    const resolve = remapResolve;
    remapResolve = null;
    resolve(e.code);
    return;
  }
  if (e.repeat) return;
  const code = e.code;
  // The pause key is a single toggle handled by main.js (pause when playing,
  // resume when paused), so it is not handled here.
  if (code === pauseKey) return;
  if (code === starKey) {
    if (ctx && ctx.onStar) ctx.onStar();
    e.preventDefault();
    return;
  }
  const lane = bindings.indexOf(code);
  if (lane >= 0) {
    keyHeld.add(code);
    setDown(lane, true);
    e.preventDefault();
  }
}

function handleKeyUp(e) {
  const code = e.code;
  const lane = bindings.indexOf(code);
  if (lane >= 0) {
    keyHeld.delete(code);
    setDown(lane, false);
    e.preventDefault();
  }
}

let listenersAttached = false;

export function initInput(context) {
  ctx = context;
  if (listenersAttached) return;
  listenersAttached = true;
  window.addEventListener('keydown', handleKeyDown);
  window.addEventListener('keyup', handleKeyUp);
}

export function clearInputState() {
  for (let i = 0; i < 5; i++) setDown(i, false);
  keyHeld.clear();
}

export function detachInput() {
  ctx = null;
  clearInputState();
}

/* ---------- hover / pointer on canvas ---------- */
// Hover play on every device: the moving tile is hit as soon as a pointer
// (mouse, finger or pen) rests on it. No click is needed. The game loop calls
// pollHover() every frame, so a finger that stays still also hits the next
// tile that moves under it. Two fingers at once pause the song.
let hoverProbe = null;
const hoverPointers = new Map(); // pointerId -> { x, y, touch }
const activeHover = new Map(); // pointerId -> lane pressed by hover
const activeTouches = new Set();

function hoverLaneAt(x, y) {
  if (!hoverProbe) return -1;
  const lane = hoverProbe(x, y);
  return Number.isInteger(lane) && lane >= 0 ? lane : -1;
}

function setHoverLane(id, lane) {
  const prev = activeHover.get(id);
  if (prev === lane) return;
  if (prev !== undefined) {
    activeHover.delete(id);
    if (ctx && ctx.onLaneUp) ctx.onLaneUp(prev);
  }
  if (lane >= 0) {
    activeHover.set(id, lane);
    if (ctx && ctx.onLaneDown) ctx.onLaneDown(lane, true);
  }
}

function releaseHover(id) {
  setHoverLane(id, -1);
  hoverPointers.delete(id);
  activeTouches.delete(id);
}

function releaseAllHover() {
  for (const id of Array.from(activeHover.keys())) setHoverLane(id, -1);
}

// Called from the game loop. When the game is not playing, all hover lanes
// are released.
export function pollHover(playing) {
  if (!playing) { releaseAllHover(); return; }
  for (const [id, p] of hoverPointers) {
    if (p.touch && !activeTouches.has(id)) continue;
    setHoverLane(id, hoverLaneAt(p.x, p.y));
  }
}

export function attachPointer(canvas, laneFromX, laneFromPoint) {
  hoverProbe = laneFromPoint || null;
  const track = (e, touch) => {
    hoverPointers.set(e.pointerId, { x: e.clientX, y: e.clientY, touch });
  };
  const onDown = (e) => {
    const touch = e.pointerType === 'touch' || e.pointerType === 'pen';
    if (touch) {
      if (activeTouches.size > 0) {
        // Second finger while another finger is down: pause.
        releaseAllHover();
        hoverPointers.clear();
        activeTouches.clear();
        if (ctx && ctx.onPause) ctx.onPause();
        e.preventDefault();
        return;
      }
      activeTouches.add(e.pointerId);
    }
    track(e, touch);
    setHoverLane(e.pointerId, hoverLaneAt(e.clientX, e.clientY));
    if (touch) {
      try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    }
    e.preventDefault();
  };
  const onMove = (e) => {
    const touch = e.pointerType === 'touch' || e.pointerType === 'pen';
    if (touch && !activeTouches.has(e.pointerId)) return;
    track(e, touch);
    setHoverLane(e.pointerId, hoverLaneAt(e.clientX, e.clientY));
    if (touch) e.preventDefault();
  };
  const onUp = (e) => {
    releaseHover(e.pointerId);
  };
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  canvas.addEventListener('pointerleave', onUp);
  canvas.style.touchAction = 'none';
  return () => {
    canvas.removeEventListener('pointerdown', onDown);
    canvas.removeEventListener('pointermove', onMove);
    canvas.removeEventListener('pointerup', onUp);
    canvas.removeEventListener('pointercancel', onUp);
    canvas.removeEventListener('pointerleave', onUp);
    releaseAllHover();
    hoverPointers.clear();
    activeTouches.clear();
    hoverProbe = null;
  };
}

/* ---------- gamepad ---------- */
const padPrev = [false, false, false, false, false];
let padStarPrev = false;
let padPausePrev = false;

export function pollGamepad() {
  if (!ctx || !navigator.getGamepads) return;
  const pads = navigator.getGamepads();
  if (!pads) return;
  for (const pad of pads) {
    if (!pad) continue;
    // buttons 0-4 (face) and dpad 12-15
    const laneBtns = [pad.buttons[0], pad.buttons[1], pad.buttons[3], pad.buttons[2], pad.buttons[5]];
    for (let i = 0; i < 5; i++) {
      const pressed = !!(laneBtns[i] && laneBtns[i].pressed);
      if (pressed !== padPrev[i]) { padPrev[i] = pressed; setDown(i, pressed); }
    }
    const dpad = [pad.buttons[12], pad.buttons[15], pad.buttons[13], pad.buttons[14]];
    // left, right, down, up map to different lanes optionally
    const star = !!(pad.buttons[9] && pad.buttons[9].pressed);
    if (star !== padStarPrev) { padStarPrev = star; if (star && ctx.onStar) ctx.onStar(); }
    const start = !!(pad.buttons[9] && false);
    break;
  }
}

/* ---------- remap ---------- */
export function waitForKey() {
  return new Promise((resolve) => { remapResolve = resolve; });
}

export function isTouchDevice() { return isTouch; }
