// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps, and the renderer paints what is there. Clicks are interpreted against the
// current frame: HUD buttons first, then the minimap, then the sector itself.
//
// ?seed=N fixes the sector. ?shot=start|flight|survey|end (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady.
//
// Two hooks serve tooling and testing:
//   window.render_game_to_text() — a JSON description of the current state.
//   window.advanceTime(ms)       — steps the world deterministically, no input held.
import { BEST_KEY, NEBULAE, STAR, STEP, VIEW, WORLD } from './config.js';
import { createRandom } from './random.js';
import { createWorld } from './world.js';
import { ACTION_CONFIRM, ACTION_SCAN, ACTION_SURVEY, createInput } from './input.js';
import { createRenderer, getButtons, MINIMAP } from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const state = world.state;
const renderer = createRenderer(canvas);
const input = createInput(canvas, renderer.toLogical);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

let best = readBest();
let bestSavedFor = null;

function noteBest() {
  if (state.mode === 'complete' && state.score && bestSavedFor !== state.score.total) {
    bestSavedFor = state.score.total;
    if (state.score.total > best) {
      best = state.score.total;
      saveBest(best);
    }
  }
}

function snapshot() {
  const cam = state.camera;
  return {
    game: 'driftlight',
    mode: state.mode,
    shipMode: state.ship.mode,
    time: Math.round(state.time * 10) / 10,
    fuel: Math.round(state.fuel * 10) / 10,
    data: state.data,
    surveyed: state.surveyedCount,
    totalBodies: state.bodies.length,
    scooping: state.scooping,
    score: state.score,
    hint: state.hint,
    ship: {
      x: Math.round(state.ship.x), y: Math.round(state.ship.y),
      screenX: Math.round(state.ship.x - cam.x), screenY: Math.round(state.ship.y - cam.y),
    },
    camera: { x: Math.round(cam.x), y: Math.round(cam.y) },
    course: state.ship.course >= 0 ? state.bodies[state.ship.course].name : null,
    orbit: state.ship.mode === 'orbit' || state.ship.mode === 'survey'
      ? state.bodies[state.ship.orbitBody].name : null,
    bodies: state.bodies.map((body) => ({
      index: body.index,
      name: body.state === 'unknown' ? null : body.name,
      type: body.type,
      state: body.state,
      x: body.x, y: body.y, r: body.r,
      screenX: Math.round(body.x - cam.x), screenY: Math.round(body.y - cam.y),
    })),
    star: {
      x: STAR.x, y: STAR.y, r: STAR.r,
      screenX: Math.round(STAR.x - cam.x), screenY: Math.round(STAR.y - cam.y),
    },
    buttons: getButtons(state),
    minimap: { ...MINIMAP },
    logCount: state.log.length,
    log: state.log.slice(-6).map((entry) => entry.text),
  };
}

window.render_game_to_text = () => JSON.stringify(snapshot());

window.advanceTime = (ms) => {
  const steps = Math.max(0, Math.round(ms / (STEP * 1000)));
  for (let i = 0; i < steps; i += 1) world.step(STEP, { x: 0, y: 0 });
  noteBest();
  renderer.draw(state, best);
};

function restart() {
  const url = new URL(window.location.href);
  url.search = '';
  window.location.href = url.toString();
}

function activateButton(id) {
  if (id === 'launch') world.start();
  else if (id === 'again') restart();
  else if (id === 'scan') world.scan();
  else if (id === 'survey') world.survey();
}

function inside(x, y, rect) {
  return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
}

function handleClick(click) {
  for (const btn of getButtons(state)) {
    if (inside(click.x, click.y, btn)) {
      activateButton(btn.id);
      return;
    }
  }
  if (state.mode !== 'play') return;

  // Minimap: a click there steers by the sector chart.
  if (inside(click.x, click.y, MINIMAP)) {
    const wx = ((click.x - MINIMAP.x - 8) / (MINIMAP.w - 16)) * WORLD.width;
    const wy = ((click.y - MINIMAP.y - 8) / (MINIMAP.h - 16)) * WORLD.height;
    let bestIndex = -1;
    let bestDist = 90;
    state.bodies.forEach((body, i) => {
      const d = Math.hypot(body.x - wx, body.y - wy);
      if (d < bestDist) {
        bestDist = d;
        bestIndex = i;
      }
    });
    if (bestIndex >= 0) world.setCourse(bestIndex);
    return;
  }

  // The sector itself.
  const wx = click.x + state.camera.x;
  const wy = click.y + state.camera.y;
  for (const body of state.bodies) {
    if (Math.hypot(body.x - wx, body.y - wy) < body.r + 20) {
      world.setCourse(body.index);
      return;
    }
  }
  // The star: aim for the corona edge nearest the ship, a scooping berth.
  if (Math.hypot(STAR.x - wx, STAR.y - wy) < STAR.r + 34) {
    const a = Math.atan2(state.ship.y - STAR.y, state.ship.x - STAR.x);
    world.setPointCourse(STAR.x + Math.cos(a) * (STAR.r + 58), STAR.y + Math.sin(a) * (STAR.r + 58));
    return;
  }
  for (const neb of NEBULAE) {
    if (Math.hypot(neb.x - wx, neb.y - wy) < neb.r) {
      world.setPointCourse(neb.x, neb.y);
      return;
    }
  }
}

function updateHover() {
  const { x, y } = input.mouse;
  state.mouse = { x, y };
  state.hover = -1;
  if (state.mode !== 'play' || !input.mouse.inside) return;
  const wx = x + state.camera.x;
  const wy = y + state.camera.y;
  for (const body of state.bodies) {
    if (Math.hypot(body.x - wx, body.y - wy) < body.r + 20) {
      state.hover = body.index;
      return;
    }
  }
}

function runShot(name) {
  stageShot(name, world);
  noteBest();
  let painted = 0;
  function paint() {
    renderer.draw(state, best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let accumulator = 0;
  let last = performance.now();
  let announcedMode = '';

  function announce() {
    if (state.mode === announcedMode) return;
    announcedMode = state.mode;
    if (state.mode === 'play') status.textContent = 'Expedition under way. Survey all nine bodies.';
    else if (state.mode === 'complete') status.textContent = `Catalogue complete. Score ${state.score ? state.score.total : state.data}.`;
    else if (state.mode === 'adrift') status.textContent = 'Out of fuel. The expedition is adrift.';
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;

    for (const click of input.takeClicks()) handleClick(click);
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM) {
      if (state.mode === 'title') world.start();
      else if (state.mode === 'complete' || state.mode === 'adrift') restart();
    }
    if (actions & ACTION_SCAN) world.scan();
    if (actions & ACTION_SURVEY) world.survey();

    const wheel = input.takeWheel();
    if (wheel !== 0) {
      state.logScroll = Math.max(0, Math.min(120, state.logScroll + (wheel < 0 ? 3 : -3)));
    }

    updateHover();
    const thrust = input.thrust();
    while (accumulator >= STEP) {
      world.step(STEP, thrust);
      accumulator -= STEP;
    }
    noteBest();
    announce();
    renderer.draw(state, best);
  }

  status.textContent = 'Driftlight. Press Enter or click Launch Survey to begin.';
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
