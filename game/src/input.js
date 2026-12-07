// Pointer and keyboard input. The pointer is tracked in canvas (logical) coordinates and
// its clicks are queued for the loop to interpret against the current frame's layout;
// held keys give a thrust vector, and one-shot presses (confirm, scan, survey) are queued
// as flags so a press between frames is never lost or counted twice.

export const ACTION_CONFIRM = 1;
export const ACTION_SCAN = 2;
export const ACTION_SURVEY = 4;

const CONFIRM = new Set(['Space', 'Enter']);
const SCAN = new Set(['KeyC']);
const SURVEY = new Set(['KeyE']);

export function createInput(canvas, toLogical) {
  const mouse = { x: 0, y: 0, inside: false };
  const clicks = [];
  const held = new Set();
  let actions = 0;
  let wheelDelta = 0;

  window.addEventListener('keydown', (event) => {
    if (event.code.startsWith('Arrow') || event.code === 'Space') event.preventDefault();
    held.add(event.code);
    if (event.repeat) return;
    if (CONFIRM.has(event.code)) actions |= ACTION_CONFIRM;
    else if (SCAN.has(event.code)) actions |= ACTION_SCAN;
    else if (SURVEY.has(event.code)) actions |= ACTION_SURVEY;
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
  });
  window.addEventListener('blur', () => {
    held.clear();
  });

  canvas.addEventListener('pointermove', (event) => {
    const p = toLogical(event.clientX, event.clientY);
    mouse.x = p.x;
    mouse.y = p.y;
    mouse.inside = true;
  });
  canvas.addEventListener('pointerdown', (event) => {
    const p = toLogical(event.clientX, event.clientY);
    clicks.push({ x: p.x, y: p.y });
  });
  canvas.addEventListener('pointerleave', () => {
    mouse.inside = false;
  });
  canvas.addEventListener('wheel', (event) => {
    wheelDelta += event.deltaY;
  }, { passive: true });

  return {
    mouse,
    /** Clicks (logical coordinates) since the last call. */
    takeClicks() {
      const taken = clicks.slice();
      clicks.length = 0;
      return taken;
    },
    /** One-shot ACTION_* flags since the last call. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** Accumulated wheel movement since the last call (for the log panel). */
    takeWheel() {
      const taken = wheelDelta;
      wheelDelta = 0;
      return taken;
    },
    /** Manual thrust from held keys: each axis in -1..1. */
    thrust() {
      let x = 0;
      let y = 0;
      if (held.has('KeyA') || held.has('ArrowLeft')) x -= 1;
      if (held.has('KeyD') || held.has('ArrowRight')) x += 1;
      if (held.has('KeyW') || held.has('ArrowUp')) y -= 1;
      if (held.has('KeyS') || held.has('ArrowDown')) y += 1;
      return { x, y };
    },
  };
}
