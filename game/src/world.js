// Driftlight's rules and state, with no drawing and no browser in it: the sector, the
// ship's flight, fuel, scanning and surveying, the discovery log and the particles.
// step() advances one fixed step. Every random draw comes from the seeded stream handed
// in at creation, so a run is fully reproducible from its seed.
import {
  BODY_DEFS, FUEL, NAME_A, NAME_B, NEBULAE, SHIP, STAR, SURVEY_SECONDS, TYPE_NAMES, VIEW, WORLD,
} from './config.js';
import { createRandom, pick, range } from './random.js';

const TAU = Math.PI * 2;

function distance(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}

/** Shortest-arc angle approach: turn `angle` toward `target` by at most `amount`. */
function turnToward(angle, target, amount) {
  let delta = (target - angle) % TAU;
  if (delta > Math.PI) delta -= TAU;
  if (delta < -Math.PI) delta += TAU;
  if (Math.abs(delta) <= amount) return target;
  return angle + Math.sign(delta) * amount;
}

/** Decorative surface features for one body, drawn in unit space (fractions of its radius). */
function makeFeatures(rng, type) {
  const f = { phase: rng() * TAU };
  if (type === 'ocean') {
    f.swirls = [];
    for (let i = 0; i < 6; i += 1) f.swirls.push({ a: rng() * TAU, r: range(rng, 0.25, 0.8), len: range(rng, 0.7, 1.6) });
  } else if (type === 'desert') {
    f.dunes = [];
    for (let i = 0; i < 5; i += 1) f.dunes.push({ y: range(rng, -0.7, 0.7), bend: range(rng, -0.25, 0.25), w: range(rng, 0.5, 0.9) });
  } else if (type === 'gasgiant') {
    f.bands = [];
    for (let i = 0; i < 7; i += 1) f.bands.push({ y: -0.85 + (i * 1.7) / 7 + range(rng, -0.05, 0.05), h: range(rng, 0.1, 0.2), light: rng() > 0.5 });
    f.storm = { dx: range(rng, -0.35, 0.35), dy: range(rng, 0.05, 0.4), rx: range(rng, 0.22, 0.3), ry: range(rng, 0.1, 0.15) };
  } else if (type === 'ice' || type === 'volcanic') {
    f.cracks = [];
    for (let i = 0; i < 6; i += 1) {
      const pts = [];
      let x = range(rng, -0.7, 0.7);
      let y = range(rng, -0.7, 0.7);
      for (let p = 0; p < 3; p += 1) {
        pts.push({ x, y });
        x += range(rng, -0.3, 0.3);
        y += range(rng, -0.3, 0.3);
      }
      f.cracks.push(pts);
    }
    f.spots = [];
    for (let i = 0; i < 4; i += 1) f.spots.push({ x: range(rng, -0.6, 0.6), y: range(rng, -0.6, 0.6), r: range(rng, 0.1, 0.24) });
  } else if (type === 'jungle') {
    f.blobs = [];
    for (let i = 0; i < 10; i += 1) f.blobs.push({ x: range(rng, -0.65, 0.65), y: range(rng, -0.65, 0.65), r: range(rng, 0.16, 0.34) });
    f.clouds = [];
    for (let i = 0; i < 4; i += 1) f.clouds.push({ a: rng() * TAU, r: range(rng, 0.3, 0.75), len: range(rng, 0.8, 1.5) });
  } else if (type === 'crystal') {
    f.shards = [];
    for (let i = 0; i < 9; i += 1) f.shards.push({ a: (i / 9) * TAU + range(rng, -0.2, 0.2), len: range(rng, 0.35, 0.95), w: range(rng, 0.08, 0.16) });
  } else if (type === 'station') {
    f.spokes = 6;
    f.ringScale = range(rng, 1.35, 1.55);
  } else if (type === 'ruins') {
    f.glyphs = [];
    for (let i = 0; i < 14; i += 1) f.glyphs.push({ a: (i / 14) * TAU + range(rng, -0.08, 0.08), long: rng() > 0.5 });
    f.arcs = [];
    for (let i = 0; i < 3; i += 1) f.arcs.push({ r: 0.35 + i * 0.22, a0: rng() * TAU, len: range(rng, 1.2, 2.6) });
  }
  return f;
}

export function createWorld(rng) {
  const usedNames = new Set();
  const bodies = BODY_DEFS.map((def, index) => {
    let name = pick(rng, NAME_A) + pick(rng, NAME_B);
    let guard = 0;
    while (usedNames.has(name) && guard < 40) {
      name = pick(rng, NAME_A) + pick(rng, NAME_B);
      guard += 1;
    }
    usedNames.add(name);
    const bodyRng = createRandom((rng() * 4294967296) >>> 0);
    return {
      index,
      type: def.type,
      typeName: TYPE_NAMES[def.type],
      x: def.x,
      y: def.y,
      r: def.r,
      dataValue: def.data,
      hint: def.hint,
      finding: pick(bodyRng, def.findings),
      name,
      state: 'unknown', // unknown | scanned | surveyed
      features: makeFeatures(bodyRng, def.type),
    };
  });

  const ship = {
    x: STAR.x - 210,
    y: STAR.y + 170,
    vx: 0,
    vy: 0,
    angle: -Math.PI / 2,
    mode: 'idle', // idle | transit | free | orbit | survey
    course: -1, // body index, or -2 for a bare point course (see setPointCourse)
    point: null,
    orbitBody: -1,
    orbitAngle: 0,
    surveyT: 0,
    surveyBody: -1,
  };

  const state = {
    mode: 'title', // title | play | complete | adrift
    time: 0,
    ambient: 0,
    fuel: FUEL.start,
    data: 0,
    surveyedCount: 0,
    ship,
    bodies,
    log: [],
    particles: [],
    camera: { x: STAR.x - VIEW.width / 2, y: STAR.y - VIEW.height / 2 },
    scooping: null, // null | 'star' | 'nebula'
    hint: '',
    score: null, // { data, bonus, total } once complete
    hover: -1,
    logScroll: 0, // lines the player has scrolled the log back by
    lowFuelWarned: false,
    scoopLogged: false,
  };

  function addLog(text, kind = 'info') {
    state.log.push({ t: state.time, text, kind });
    if (state.log.length > 240) state.log.shift();
    state.logScroll = 0;
  }

  function spawnParticle(p) {
    if (state.particles.length < 420) state.particles.push(p);
  }

  function burst(x, y) {
    for (let i = 0; i < 30; i += 1) {
      const a = rng() * TAU;
      const speed = range(rng, 40, 190);
      spawnParticle({
        x, y,
        vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
        life: range(rng, 0.5, 1.1), maxLife: 1.1,
        size: range(rng, 1.6, 3.4),
        color: rng() > 0.45 ? '#ffb454' : '#3fe0c5',
        kind: 'burst',
      });
    }
  }

  /** Begin the expedition (from the title screen). */
  function start() {
    state.mode = 'play';
    addLog(`${STAR.name} survey begun. ${bodies.length} bodies uncharted.`, 'info');
    addLog('Click a world to set course. WASD flies by hand.', 'hint');
  }

  function orbitPoint(body) {
    const a = Math.atan2(ship.y - body.y, ship.x - body.x);
    const r = body.r + SHIP.orbitGap;
    return { x: body.x + Math.cos(a) * r, y: body.y + Math.sin(a) * r, angle: a, r };
  }

  /** Send the ship to a body. Cancels any survey in progress. */
  function setCourse(index) {
    if (state.mode !== 'play') return;
    if (ship.mode === 'orbit' && ship.orbitBody === index) return;
    if (ship.mode === 'survey') addLog('Survey interrupted — new course laid in.', 'warn');
    ship.course = index;
    ship.mode = 'transit';
    ship.surveyBody = -1;
    ship.surveyT = 0;
  }

  /** Send the ship to a bare point (the star's corona, a nebula's heart), not a body. */
  function setPointCourse(x, y) {
    if (state.mode !== 'play') return;
    if (ship.mode === 'survey') addLog('Survey interrupted — new course laid in.', 'warn');
    ship.course = -2;
    ship.point = { x, y };
    ship.mode = 'transit';
    ship.orbitBody = -1;
    ship.surveyBody = -1;
    ship.surveyT = 0;
  }

  /** Scan the body being orbited: reveals its type, hint and survey value. */
  function scan() {
    if (state.mode !== 'play' || ship.mode !== 'orbit') return false;
    const body = bodies[ship.orbitBody];
    if (!body || body.state !== 'unknown' || state.fuel < FUEL.scanCost) return false;
    state.fuel -= FUEL.scanCost;
    body.state = 'scanned';
    addLog(`Scan: ${body.name} — ${body.typeName.toLowerCase()}, ${body.hint}.`, 'scan');
    addLog(`Survey value ${body.dataValue} Data (+${FUEL.scanBonus} if surveyed after scanning).`, 'scan');
    return true;
  }

  /** Begin a survey of the orbited body; the channel takes SURVEY_SECONDS to finish. */
  function survey() {
    if (state.mode !== 'play' || ship.mode !== 'orbit') return false;
    const body = bodies[ship.orbitBody];
    if (!body || body.state === 'surveyed' || state.fuel < FUEL.surveyCost) return false;
    state.fuel -= FUEL.surveyCost;
    ship.mode = 'survey';
    ship.surveyBody = ship.orbitBody;
    ship.surveyT = 0;
    return true;
  }

  function completeSurvey() {
    const body = bodies[ship.surveyBody];
    const wasScanned = body.state === 'scanned';
    body.state = 'surveyed';
    const earned = body.dataValue + (wasScanned ? FUEL.scanBonus : 0);
    state.data += earned;
    state.surveyedCount += 1;
    ship.mode = 'orbit';
    ship.surveyBody = -1;
    ship.surveyT = 0;
    burst(body.x, body.y);
    addLog(`Surveyed ${body.name} (+${earned} Data).`, 'good');
    addLog(body.finding, 'find');
    if (state.surveyedCount === bodies.length) {
      const bonus = Math.round(state.fuel) * 2;
      state.score = { data: state.data, bonus, total: state.data + bonus };
      state.mode = 'complete';
      addLog(`Catalogue complete. Final score ${state.score.total}.`, 'good');
    }
  }

  function scoopSource() {
    const dStar = distance(ship.x, ship.y, STAR.x, STAR.y);
    if (dStar < STAR.r + FUEL.coronaReach) return 'star';
    for (const neb of NEBULAE) {
      if (distance(ship.x, ship.y, neb.x, neb.y) < neb.r) return 'nebula';
    }
    return null;
  }

  function updateHint() {
    if (state.mode !== 'play') {
      state.hint = '';
      return;
    }
    if (ship.mode === 'survey') {
      state.hint = `Surveying ${bodies[ship.surveyBody].name}… hold orbit.`;
    } else if (ship.mode === 'orbit') {
      const body = bodies[ship.orbitBody];
      if (body.state === 'surveyed') state.hint = `${body.name} is in the catalogue. Pick the next world.`;
      else if (body.state === 'scanned') state.hint = `${body.name}: ${body.hint}. SURVEY to log it (+${body.dataValue + FUEL.scanBonus} Data).`;
      else state.hint = 'In orbit of an uncharted body — SCAN it, or SURVEY blind for less Data.';
    } else if (state.scooping) {
      state.hint = state.scooping === 'star' ? 'Scooping coronal plasma — fuel rising.' : 'Drifting in plasma — fuel rising slowly.';
    } else if (ship.mode === 'transit' && ship.course >= 0) {
      const body = bodies[ship.course];
      state.hint = `En route to ${body.state === 'unknown' ? 'an uncharted body' : body.name}. Fuel burns with distance.`;
    } else if (ship.mode === 'transit') {
      state.hint = 'En route to open space. Fuel burns with distance.';
    } else {
      state.hint = 'Click a world to set course — or fly with WASD. Survey all 9 bodies.';
    }
  }

  function stepShip(dt, input) {
    const thrusting = input && (input.x !== 0 || input.y !== 0);
    if (thrusting) {
      if (ship.mode === 'survey') addLog('Survey interrupted — manual burn.', 'warn');
      ship.course = -1;
      ship.orbitBody = -1;
      ship.surveyBody = -1;
      ship.surveyT = 0;
      ship.mode = 'free';
    }

    let powered = false;
    if (ship.mode === 'transit' && ship.course === -2 && ship.point) {
      const dx = ship.point.x - ship.x;
      const dy = ship.point.y - ship.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 14) {
        ship.mode = 'free';
        ship.course = -1;
        ship.point = null;
        ship.vx = 0;
        ship.vy = 0;
      } else if (state.fuel > 0) {
        const want = Math.min(SHIP.maxSpeed, 60 + dist * 1.5);
        const dvx = (dx / dist) * want - ship.vx;
        const dvy = (dy / dist) * want - ship.vy;
        const dv = Math.hypot(dvx, dvy);
        const maxDv = SHIP.accel * dt;
        if (dv > maxDv) {
          ship.vx += (dvx / dv) * maxDv;
          ship.vy += (dvy / dv) * maxDv;
        } else {
          ship.vx += dvx;
          ship.vy += dvy;
        }
        powered = true;
      } else {
        ship.vx *= Math.max(0, 1 - 1.6 * dt);
        ship.vy *= Math.max(0, 1 - 1.6 * dt);
      }
    } else if (ship.mode === 'transit' && ship.course >= 0) {
      const body = bodies[ship.course];
      const target = orbitPoint(body);
      const dx = target.x - ship.x;
      const dy = target.y - ship.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 12) {
        ship.mode = 'orbit';
        ship.orbitBody = ship.course;
        ship.orbitAngle = target.angle;
        ship.course = -1;
        ship.vx = 0;
        ship.vy = 0;
        addLog(body.state === 'unknown' ? 'In orbit of an uncharted body.' : `In orbit of ${body.name}.`, 'info');
      } else if (state.fuel > 0) {
        const want = Math.min(SHIP.maxSpeed, 60 + dist * 1.5);
        const dvx = (dx / dist) * want - ship.vx;
        const dvy = (dy / dist) * want - ship.vy;
        const dv = Math.hypot(dvx, dvy);
        const maxDv = SHIP.accel * dt;
        if (dv > maxDv) {
          ship.vx += (dvx / dv) * maxDv;
          ship.vy += (dvy / dv) * maxDv;
        } else {
          ship.vx += dvx;
          ship.vy += dvy;
        }
        powered = true;
      } else {
        ship.vx *= Math.max(0, 1 - 1.6 * dt);
        ship.vy *= Math.max(0, 1 - 1.6 * dt);
      }
    } else if (ship.mode === 'free') {
      if (thrusting && state.fuel > 0) {
        const len = Math.hypot(input.x, input.y) || 1;
        ship.vx += (input.x / len) * SHIP.accel * dt;
        ship.vy += (input.y / len) * SHIP.accel * dt;
        const speed = Math.hypot(ship.vx, ship.vy);
        if (speed > SHIP.maxSpeed) {
          ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
          ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
        }
        powered = true;
      } else {
        ship.vx *= Math.max(0, 1 - 0.55 * dt);
        ship.vy *= Math.max(0, 1 - 0.55 * dt);
      }
    } else if (ship.mode === 'orbit' || ship.mode === 'survey') {
      const body = bodies[ship.orbitBody];
      ship.orbitAngle += dt * 0.22;
      const r = body.r + SHIP.orbitGap;
      ship.x = body.x + Math.cos(ship.orbitAngle) * r;
      ship.y = body.y + Math.sin(ship.orbitAngle) * r;
      ship.vx = 0;
      ship.vy = 0;
      ship.angle = ship.orbitAngle + Math.PI / 2;
      if (ship.mode === 'survey') {
        ship.surveyT += dt;
        if (ship.surveyT >= SURVEY_SECONDS) completeSurvey();
      }
      return; // position set directly; no travel burn in orbit
    }

    const ox = ship.x;
    const oy = ship.y;
    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;
    ship.x = Math.min(WORLD.width - 20, Math.max(20, ship.x));
    ship.y = Math.min(WORLD.height - 20, Math.max(20, ship.y));
    const moved = Math.hypot(ship.x - ox, ship.y - oy);
    if (powered && moved > 0) state.fuel = Math.max(0, state.fuel - moved * FUEL.burnPerUnit);

    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > 24) ship.angle = turnToward(ship.angle, Math.atan2(ship.vy, ship.vx), 7 * dt);

    // Engine trail while under power.
    if (powered && speed > 70) {
      for (let i = 0; i < 2; i += 1) {
        spawnParticle({
          x: ship.x - Math.cos(ship.angle) * 14 + range(rng, -3, 3),
          y: ship.y - Math.sin(ship.angle) * 14 + range(rng, -3, 3),
          vx: -ship.vx * 0.25 + range(rng, -14, 14),
          vy: -ship.vy * 0.25 + range(rng, -14, 14),
          life: range(rng, 0.3, 0.6), maxLife: 0.6,
          size: range(rng, 1.4, 2.8),
          color: rng() > 0.5 ? '#3fe0c5' : '#ffb454',
          kind: 'trail',
        });
      }
    }
  }

  function stepParticles(dt) {
    for (let i = state.particles.length - 1; i >= 0; i -= 1) {
      const p = state.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        state.particles[i] = state.particles[state.particles.length - 1];
        state.particles.pop();
        continue;
      }
      if (p.kind === 'scoop') {
        const dx = ship.x - p.x;
        const dy = ship.y - p.y;
        const d = Math.hypot(dx, dy) || 1;
        p.vx += (dx / d) * 340 * dt;
        p.vy += (dy / d) * 340 * dt;
        if (d < 16) p.life = 0;
      } else if (p.kind === 'burst') {
        p.vx *= Math.max(0, 1 - 1.4 * dt);
        p.vy *= Math.max(0, 1 - 1.4 * dt);
      } else {
        p.vx *= Math.max(0, 1 - 2 * dt);
        p.vy *= Math.max(0, 1 - 2 * dt);
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }

  function stepCamera(dt) {
    let tx;
    let ty;
    if (state.mode === 'title') {
      tx = STAR.x - VIEW.width / 2 + Math.sin(state.ambient * 0.05) * 70;
      ty = STAR.y - VIEW.height / 2 + Math.cos(state.ambient * 0.037) * 50;
    } else {
      tx = ship.x - VIEW.width / 2;
      ty = ship.y - VIEW.height / 2;
    }
    const k = 1 - Math.exp(-3.4 * dt);
    state.camera.x += (tx - state.camera.x) * k;
    state.camera.y += (ty - state.camera.y) * k;
    state.camera.x = Math.min(WORLD.width - VIEW.width, Math.max(0, state.camera.x));
    state.camera.y = Math.min(WORLD.height - VIEW.height, Math.max(0, state.camera.y));
  }

  /** One fixed step. `input` is {x, y} manual thrust, each in -1..1. */
  function step(dt, input = { x: 0, y: 0 }) {
    state.ambient += dt;
    stepParticles(dt);
    stepCamera(dt);
    if (state.mode === 'title') return;
    if (state.mode === 'complete') {
      // The ship keeps its final orbit behind the results panel.
      if (ship.mode === 'orbit' || ship.mode === 'survey') stepShip(dt, { x: 0, y: 0 });
      return;
    }
    if (state.mode === 'adrift') {
      ship.x += ship.vx * dt;
      ship.y += ship.vy * dt;
      ship.vx *= Math.max(0, 1 - 0.8 * dt);
      ship.vy *= Math.max(0, 1 - 0.8 * dt);
      return;
    }

    state.time += dt;
    stepShip(dt, input);
    if (state.mode !== 'play') return; // the last survey may have completed the catalogue

    // Scooping plasma.
    state.scooping = scoopSource();
    if (state.scooping && state.fuel < FUEL.max) {
      const rate = state.scooping === 'star' ? FUEL.starScoopRate : FUEL.nebulaScoopRate;
      state.fuel = Math.min(FUEL.max, state.fuel + rate * dt);
      if (!state.scoopLogged) {
        addLog(state.scooping === 'star' ? 'Scooping coronal plasma from Driftlight.' : 'Scooping nebula plasma.', 'info');
        state.scoopLogged = true;
      }
      if (rng() < 0.55) {
        const src = state.scooping === 'star' ? STAR : NEBULAE[0];
        const a = rng() * TAU;
        const rr = state.scooping === 'star' ? STAR.r + range(rng, 4, 60) : range(rng, 20, NEBULAE[0].r);
        const px = state.scooping === 'star' ? STAR.x + Math.cos(a) * rr : ship.x + Math.cos(a) * rr;
        const py = state.scooping === 'star' ? STAR.y + Math.sin(a) * rr : ship.y + Math.sin(a) * rr;
        spawnParticle({ x: px, y: py, vx: 0, vy: 0, life: 1.4, maxLife: 1.4, size: range(rng, 1.5, 2.6), color: '#ffd98a', kind: 'scoop' });
      }
    } else {
      state.scoopLogged = false;
    }

    // Fuel warnings and running dry.
    if (!state.lowFuelWarned && state.fuel <= FUEL.lowWarning && state.fuel > 0) {
      addLog('Fuel low — scoop plasma at Driftlight or inside a nebula.', 'warn');
      state.lowFuelWarned = true;
    }
    if (state.fuel > FUEL.lowWarning + 5) state.lowFuelWarned = false;
    if (state.fuel <= 0.001 && ship.mode !== 'orbit' && ship.mode !== 'survey' && !state.scooping) {
      const speed = Math.hypot(ship.vx, ship.vy);
      if (speed < 12) {
        state.mode = 'adrift';
        addLog('Tanks dry. The Kestrel drifts, beacon lit, waiting.', 'warn');
      }
    }
    if (state.fuel <= 0.001 && ship.mode === 'orbit' && state.surveyedCount < bodies.length && !state.scooping) {
      state.mode = 'adrift';
      addLog('Tanks dry in orbit — no way onward. The Kestrel waits for rescue.', 'warn');
    }

    updateHint();
  }

  return { state, start, setCourse, setPointCourse, scan, survey, step };
}
