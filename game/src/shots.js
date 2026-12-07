// The screenshot scenes behind ?shot=start|flight|survey|end. Each one plays the real
// rules forward from a fresh world, driving the ship with the same calls a player
// makes (setCourse, scan, survey, manual thrust for scooping), so the frame is what a
// real expedition looks like at that moment — and the same seed gives the same frame.
import { FUEL, STAR, STEP, SURVEY_SECONDS } from './config.js';

const IDLE = { x: 0, y: 0 };

function run(world, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) world.step(STEP, IDLE);
}

/** Fly to a body and wait until the ship settles into orbit. Returns success. */
function flyTo(world, index, maxSeconds = 150) {
  world.setCourse(index);
  let t = 0;
  while (world.state.ship.mode !== 'orbit' && t < maxSeconds && world.state.mode === 'play') {
    world.step(STEP, IDLE);
    t += STEP;
  }
  return world.state.ship.mode === 'orbit' && world.state.ship.orbitBody === index;
}

/** Scan (optionally) and fully survey a body. Returns success. */
function surveyFully(world, index, scanFirst = true) {
  if (!flyTo(world, index)) return false;
  if (scanFirst) world.scan();
  if (!world.survey()) return false;
  let t = 0;
  while (world.state.ship.mode === 'survey' && t < SURVEY_SECONDS + 10) {
    world.step(STEP, IDLE);
    t += STEP;
  }
  return world.state.bodies[index].state === 'surveyed';
}

/** Thrust by hand toward a point — used to reach the star's corona for a scoop. */
function thrustToward(world, tx, ty, seconds) {
  let t = 0;
  while (t < seconds) {
    const ship = world.state.ship;
    const dx = tx - ship.x;
    const dy = ty - ship.y;
    const d = Math.hypot(dx, dy);
    const input = d > 30 ? { x: dx / d, y: dy / d } : IDLE;
    world.step(STEP, input);
    t += STEP;
  }
}

/** Scoop at the star until the tank is nearly full. */
function scoopAtStar(world) {
  thrustToward(world, STAR.x - STAR.r - 60, STAR.y + 40, 30);
  let t = 0;
  while (world.state.fuel < FUEL.max - 4 && t < 40 && world.state.mode === 'play') {
    world.step(STEP, IDLE);
    t += STEP;
  }
}

/** Survey everything, nearest first, scooping at the star whenever the tank runs low. */
function surveyAll(world) {
  const state = world.state;
  let guard = 0;
  while (state.surveyedCount < state.bodies.length && state.mode === 'play' && guard < 40) {
    guard += 1;
    let best = -1;
    let bestDist = Infinity;
    state.bodies.forEach((body, i) => {
      if (body.state === 'surveyed') return;
      const d = Math.hypot(body.x - state.ship.x, body.y - state.ship.y);
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    });
    if (best < 0) break;
    // Would the hop plus its survey leave the tank dry? Scoop first.
    const hopCost = bestDist * FUEL.burnPerUnit + FUEL.scanCost + FUEL.surveyCost + 6;
    if (state.fuel < hopCost && state.surveyedCount > 0) scoopAtStar(world);
    if (!surveyFully(world, best)) break;
  }
}

/**
 * Set `world` to the named scene. Unknown names stage the title scene.
 * - start:  the title screen over a living sector.
 * - flight: one body logged, the ship mid-flight to the next with its course line drawn.
 * - survey: two bodies logged, a third mid-survey with the progress ring showing.
 * - end:    the whole catalogue complete, results panel up.
 */
export function stageShot(name, world) {
  const state = world.state;
  if (name === 'flight') {
    world.start();
    surveyFully(world, 6); // the crystal world, nearest the star
    // Lay in a course to the jungle world and catch the ship partway there.
    const target = state.bodies[5];
    world.setCourse(5);
    const startDist = Math.hypot(target.x - state.ship.x, target.y - state.ship.y);
    let t = 0;
    while (t < 40) {
      world.step(STEP, IDLE);
      t += STEP;
      const d = Math.hypot(target.x - state.ship.x, target.y - state.ship.y);
      if (state.ship.mode !== 'transit' || d < startDist * 0.45) break;
    }
    return;
  }
  if (name === 'survey') {
    world.start();
    surveyFully(world, 6);
    flyTo(world, 5);
    world.scan();
    world.survey();
    run(world, SURVEY_SECONDS * 0.55); // mid-channel: the progress ring is half drawn
    return;
  }
  if (name === 'end') {
    world.start();
    surveyAll(world);
    run(world, 0.8); // let the completion burst hang in the air
    return;
  }
  // start
  run(world, 5);
}
