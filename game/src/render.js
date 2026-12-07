// Drawing only: the world state in, pixels out. Everything is painted in a fixed
// 1280x720 logical frame that is scaled to fit the window. All animation phases come
// from state.ambient / state.time (simulation clocks), never from the wall clock, so a
// staged screenshot is the same frame every run.
import {
  FONT_MONO, FONT_TITLE, FONT_UI, FUEL, NEBULAE, PALETTE, STAR, SURVEY_SECONDS, VIEW, WORLD,
} from './config.js';
import { createRandom } from './random.js';

const TAU = Math.PI * 2;

/** Where the minimap sits, in logical coordinates (main.js hit-tests against this). */
export const MINIMAP = { x: 12, y: VIEW.height - 162, w: 216, h: 150 };

const TOP_BAR_H = 54;
const LOG_PANEL = { x: VIEW.width - 320, y: 66, w: 308, h: 302 };
const ACTION_Y = 626;
const OVERLAY_BTN = { x: (VIEW.width - 300) / 2, y: 486, w: 300, h: 48 };

/** The clickable buttons for the current state; main.js hit-tests clicks against these. */
export function getButtons(state) {
  if (state.mode === 'title') return [{ id: 'launch', ...OVERLAY_BTN, label: 'LAUNCH SURVEY' }];
  if (state.mode === 'complete') return [{ id: 'again', ...OVERLAY_BTN, label: 'NEW EXPEDITION' }];
  if (state.mode === 'adrift') return [{ id: 'again', ...OVERLAY_BTN, label: 'RETRY EXPEDITION' }];
  if (state.mode === 'play' && state.ship.mode === 'orbit') {
    const body = state.bodies[state.ship.orbitBody];
    if (body && body.state === 'unknown') {
      return [
        { id: 'scan', x: VIEW.width / 2 - 205, y: ACTION_Y, w: 195, h: 40, label: `SCAN · ${FUEL.scanCost} FUEL [C]` },
        { id: 'survey', x: VIEW.width / 2 + 10, y: ACTION_Y, w: 195, h: 40, label: `SURVEY · ${FUEL.surveyCost} FUEL [E]` },
      ];
    }
    if (body && body.state === 'scanned') {
      return [{ id: 'survey', x: VIEW.width / 2 - 98, y: ACTION_Y, w: 196, h: 40, label: `SURVEY · ${FUEL.surveyCost} FUEL [E]` }];
    }
  }
  return [];
}

/** Three parallax star layers, generated once from their own fixed stream. */
function makeStars() {
  const layers = [];
  const defs = [
    { count: 150, factor: 0.18, maxR: 1.1 },
    { count: 110, factor: 0.42, maxR: 1.6 },
    { count: 60, factor: 0.68, maxR: 2.2 },
  ];
  defs.forEach((def, li) => {
    const rng = createRandom(9000 + li * 7717);
    const stars = [];
    for (let i = 0; i < def.count; i += 1) {
      stars.push({
        x: rng() * VIEW.width, y: rng() * VIEW.height,
        r: 0.4 + rng() * def.maxR, phase: rng() * TAU, speed: 0.4 + rng() * 1.4,
        warm: rng() > 0.82,
      });
    }
    layers.push({ stars, factor: def.factor });
  });
  return layers;
}

const BODY_BASE = {
  ocean: ['#7fd4ff', '#1c5f9e'],
  desert: ['#ffd98a', '#b06a28'],
  gasgiant: ['#f3d9b0', '#a06a3c'],
  ice: ['#eafcff', '#5f9ec4'],
  volcanic: ['#6b4a3a', '#1f1310'],
  jungle: ['#8fe388', '#1e6b34'],
  crystal: ['#d9b8ff', '#5b2e8f'],
  station: ['#cfd8e6', '#5a6a84'],
  ruins: ['#e8cf9e', '#8a6134'],
};

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const starLayers = makeStars();
  const fonts = new Map();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(window.innerWidth * ratio);
    canvas.height = Math.round(window.innerHeight * ratio);
    view.scale = Math.min(canvas.width / VIEW.width, canvas.height / VIEW.height);
    view.x = (canvas.width - VIEW.width * view.scale) / 2;
    view.y = (canvas.height - VIEW.height * view.scale) / 2;
  }
  window.addEventListener('resize', resize);
  resize();

  /** Convert a client (CSS pixel) point to logical frame coordinates. */
  function toLogical(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const ratio = window.devicePixelRatio || 1;
    const px = (clientX - rect.left) * ratio;
    const py = (clientY - rect.top) * ratio;
    return { x: (px - view.x) / view.scale, y: (py - view.y) / view.scale };
  }

  function font(size, family, weight = '') {
    const key = `${weight}${size}${family}`;
    if (!fonts.has(key)) fonts.set(key, `${weight} ${size}px ${family}`);
    return fonts.get(key);
  }

  function text(value, x, y, size, color, align = 'left', family = FONT_UI, weight = '') {
    ctx.font = font(size, family, weight);
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(value, x, y);
  }

  function rr(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function panel(x, y, w, h) {
    rr(x, y, w, h, 10);
    ctx.fillStyle = PALETTE.panel;
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // ---------- space ----------

  function drawStars(state) {
    for (const layer of starLayers) {
      const ox = ((-state.camera.x * layer.factor) % VIEW.width + VIEW.width) % VIEW.width;
      const oy = ((-state.camera.y * layer.factor) % VIEW.height + VIEW.height) % VIEW.height;
      for (const s of layer.stars) {
        const tw = 0.55 + 0.45 * Math.sin(state.ambient * s.speed + s.phase);
        ctx.globalAlpha = 0.35 + 0.6 * tw;
        ctx.fillStyle = s.warm ? '#ffd9a8' : '#cfe4ff';
        for (let tx = -1; tx <= 1; tx += 1) {
          for (let ty = -1; ty <= 1; ty += 1) {
            const x = s.x + ox + tx * VIEW.width;
            const y = s.y + oy + ty * VIEW.height;
            if (x < -4 || y < -4 || x > VIEW.width + 4 || y > VIEW.height + 4) continue;
            ctx.beginPath();
            ctx.arc(x, y, s.r, 0, TAU);
            ctx.fill();
          }
        }
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawNebulae(state) {
    for (const neb of NEBULAE) {
      const g = ctx.createRadialGradient(neb.x, neb.y, 0, neb.x, neb.y, neb.r);
      if (neb.hue === 'teal') {
        g.addColorStop(0, 'rgba(47, 200, 180, 0.20)');
        g.addColorStop(0.6, 'rgba(35, 130, 160, 0.10)');
      } else {
        g.addColorStop(0, 'rgba(150, 90, 220, 0.20)');
        g.addColorStop(0.6, 'rgba(90, 60, 170, 0.10)');
      }
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(neb.x, neb.y, neb.r, 0, TAU);
      ctx.fill();
    }
  }

  function drawStar(state) {
    const pulse = 1 + 0.03 * Math.sin(state.ambient * 1.7);
    // Scoop reach ring.
    ctx.strokeStyle = 'rgba(255, 180, 84, 0.16)';
    ctx.setLineDash([6, 10]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(STAR.x, STAR.y, STAR.r + FUEL.coronaReach, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    // Corona.
    const corona = ctx.createRadialGradient(STAR.x, STAR.y, STAR.r * 0.4, STAR.x, STAR.y, STAR.r * 2.6 * pulse);
    corona.addColorStop(0, 'rgba(255, 214, 130, 0.55)');
    corona.addColorStop(0.45, 'rgba(255, 160, 60, 0.18)');
    corona.addColorStop(1, 'rgba(255, 140, 40, 0)');
    ctx.fillStyle = corona;
    ctx.beginPath();
    ctx.arc(STAR.x, STAR.y, STAR.r * 2.6 * pulse, 0, TAU);
    ctx.fill();
    // Disc.
    const disc = ctx.createRadialGradient(STAR.x - STAR.r * 0.3, STAR.y - STAR.r * 0.3, STAR.r * 0.1, STAR.x, STAR.y, STAR.r);
    disc.addColorStop(0, '#fff3cf');
    disc.addColorStop(0.55, '#ffd166');
    disc.addColorStop(1, '#f08c2e');
    ctx.fillStyle = disc;
    ctx.beginPath();
    ctx.arc(STAR.x, STAR.y, STAR.r, 0, TAU);
    ctx.fill();
    if (state.mode !== 'title') {
      text(STAR.name.toUpperCase(), STAR.x, STAR.y + STAR.r + 22, 12, PALETTE.amber, 'center', FONT_MONO);
      text('scoop zone', STAR.x, STAR.y + STAR.r + 38, 10, PALETTE.faint, 'center', FONT_MONO);
    }
  }

  // ---------- bodies ----------

  function clipCircle(x, y, r) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.clip();
  }

  function drawBodySurface(body) {
    const { x, y, r } = body;
    const f = body.features;
    const [light, dark] = BODY_BASE[body.type];
    const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.15, x, y, r * 1.05);
    g.addColorStop(0, light);
    g.addColorStop(1, dark);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();

    ctx.save();
    clipCircle(x, y, r);
    ctx.globalAlpha = 0.28;
    ctx.fillStyle = '#ffffff';
    if (body.type === 'ocean') {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      for (const s of f.swirls) {
        ctx.beginPath();
        ctx.arc(x + Math.cos(s.a) * s.r * r * 0.5, y + Math.sin(s.a) * s.r * r * 0.5, s.r * r * 0.42, s.a, s.a + s.len);
        ctx.stroke();
      }
    } else if (body.type === 'desert') {
      ctx.strokeStyle = '#fff2cf';
      ctx.lineWidth = 4;
      for (const d of f.dunes) {
        ctx.beginPath();
        ctx.moveTo(x - d.w * r, y + d.y * r);
        ctx.quadraticCurveTo(x, y + (d.y + d.bend) * r, x + d.w * r, y + d.y * r);
        ctx.stroke();
      }
    } else if (body.type === 'gasgiant') {
      for (const b of f.bands) {
        ctx.fillStyle = b.light ? '#ffffff' : '#7a4a22';
        ctx.globalAlpha = b.light ? 0.20 : 0.25;
        ctx.fillRect(x - r, y + b.y * r, r * 2, b.h * r);
      }
      ctx.globalAlpha = 0.75;
      ctx.fillStyle = '#e5534b';
      ctx.beginPath();
      ctx.ellipse(x + f.storm.dx * r, y + f.storm.dy * r, f.storm.rx * r, f.storm.ry * r, 0, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 0.28;
      ctx.fillStyle = '#ffffff';
    } else if (body.type === 'ice') {
      ctx.fillStyle = '#ffffff';
      for (const s of f.spots) {
        ctx.beginPath();
        ctx.arc(x + s.x * r, y + s.y * r, s.r * r, 0, TAU);
        ctx.fill();
      }
      ctx.strokeStyle = '#dff6ff';
      ctx.lineWidth = 1.6;
      for (const crack of f.cracks) {
        ctx.beginPath();
        crack.forEach((p, i) => {
          if (i === 0) ctx.moveTo(x + p.x * r, y + p.y * r);
          else ctx.lineTo(x + p.x * r, y + p.y * r);
        });
        ctx.stroke();
      }
    } else if (body.type === 'volcanic') {
      ctx.fillStyle = '#000000';
      ctx.globalAlpha = 0.3;
      for (const s of f.spots) {
        ctx.beginPath();
        ctx.arc(x + s.x * r, y + s.y * r, s.r * r, 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 0.95;
      ctx.strokeStyle = '#ff7a2e';
      ctx.lineWidth = 2.4;
      ctx.shadowColor = '#ff5a1e';
      ctx.shadowBlur = 9;
      for (const crack of f.cracks) {
        ctx.beginPath();
        crack.forEach((p, i) => {
          if (i === 0) ctx.moveTo(x + p.x * r, y + p.y * r);
          else ctx.lineTo(x + p.x * r, y + p.y * r);
        });
        ctx.stroke();
      }
      ctx.shadowBlur = 0;
    } else if (body.type === 'jungle') {
      ctx.fillStyle = '#0d4d24';
      for (const b of f.blobs) {
        ctx.beginPath();
        ctx.arc(x + b.x * r, y + b.y * r, b.r * r, 0, TAU);
        ctx.fill();
      }
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3.4;
      for (const c of f.clouds) {
        ctx.beginPath();
        ctx.arc(x + Math.cos(c.a) * c.r * r * 0.4, y + Math.sin(c.a) * c.r * r * 0.4, c.r * r * 0.5, c.a, c.a + c.len);
        ctx.stroke();
      }
    } else if (body.type === 'crystal') {
      for (const s of f.shards) {
        const bx = x + Math.cos(s.a) * r * 0.45;
        const by = y + Math.sin(s.a) * r * 0.45;
        const tipx = x + Math.cos(s.a) * (r * 0.45 + s.len * r * 0.55);
        const tipy = y + Math.sin(s.a) * (r * 0.45 + s.len * r * 0.55);
        const px = Math.cos(s.a + Math.PI / 2) * s.w * r;
        const py = Math.sin(s.a + Math.PI / 2) * s.w * r;
        ctx.fillStyle = '#e9dcff';
        ctx.globalAlpha = 0.55;
        ctx.beginPath();
        ctx.moveTo(bx + px, by + py);
        ctx.lineTo(tipx, tipy);
        ctx.lineTo(bx - px, by - py);
        ctx.closePath();
        ctx.fill();
      }
    } else if (body.type === 'ruins') {
      ctx.strokeStyle = '#7a5222';
      ctx.lineWidth = 3;
      for (const a of f.arcs) {
        ctx.beginPath();
        ctx.arc(x, y, a.r * r, a.a0, a.a0 + a.len);
        ctx.stroke();
      }
      ctx.fillStyle = '#5f3f1a';
      for (const gl of f.glyphs) {
        const gx = x + Math.cos(gl.a) * r * 0.78;
        const gy = y + Math.sin(gl.a) * r * 0.78;
        ctx.fillRect(gx - 2, gy - (gl.long ? 7 : 4), 4, gl.long ? 14 : 8);
      }
    }
    ctx.restore();

    // Terminator shade and rim light.
    const shade = ctx.createRadialGradient(x - r * 0.4, y - r * 0.45, r * 0.3, x, y, r * 1.25);
    shade.addColorStop(0, 'rgba(0,0,0,0)');
    shade.addColorStop(0.75, 'rgba(0,0,0,0)');
    shade.addColorStop(1, 'rgba(2,6,18,0.5)');
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
  }

  function drawStation(body, state) {
    const { x, y, r } = body;
    const rot = state.ambient * 0.12 + body.features.phase;
    ctx.save();
    ctx.translate(x, y);
    // Halo so the small structure reads against space.
    const halo = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 1.9);
    halo.addColorStop(0, 'rgba(140, 180, 230, 0.20)');
    halo.addColorStop(1, 'rgba(140, 180, 230, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.9, 0, TAU);
    ctx.fill();
    ctx.rotate(rot);
    ctx.strokeStyle = '#9fb4cf';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, r * body.features.ringScale * 0.72, 0, TAU);
    ctx.stroke();
    ctx.lineWidth = 3.4;
    for (let i = 0; i < body.features.spokes; i += 1) {
      const a = (i / body.features.spokes) * TAU;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * r * 0.72 * body.features.ringScale, Math.sin(a) * r * 0.72 * body.features.ringScale);
      ctx.stroke();
    }
    ctx.rotate(-rot);
    const core = ctx.createRadialGradient(-r * 0.2, -r * 0.2, 2, 0, 0, r * 0.52);
    core.addColorStop(0, '#e8eef7');
    core.addColorStop(1, '#5a6a84');
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.5, 0, TAU);
    ctx.fill();
    // A lone blinking dock light: the derelict is not entirely dead.
    const blink = Math.sin(state.ambient * 2.4 + body.features.phase) > 0.55;
    ctx.fillStyle = blink ? '#ff6b6b' : 'rgba(255,107,107,0.25)';
    ctx.beginPath();
    ctx.arc(r * 0.34, -r * 0.34, 3.4, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function drawBody(body, state) {
    const { x, y, r } = body;
    if (body.type === 'gasgiant') {
      // Ring, back half.
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-0.32);
      ctx.strokeStyle = 'rgba(240, 214, 160, 0.5)';
      ctx.lineWidth = r * 0.16;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.5, r * 0.42, 0, Math.PI, TAU);
      ctx.stroke();
      ctx.restore();
    }
    if (body.type === 'station') drawStation(body, state);
    else drawBodySurface(body);
    if (body.type === 'gasgiant') {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-0.32);
      ctx.strokeStyle = 'rgba(240, 214, 160, 0.75)';
      ctx.lineWidth = r * 0.16;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.5, r * 0.42, 0, 0, Math.PI);
      ctx.stroke();
      ctx.restore();
    }

    // State ring.
    if (body.state !== 'unknown' || state.hover === body.index) {
      const pulse = body.state === 'scanned' ? 0.6 + 0.4 * Math.sin(state.ambient * 2.6) : 1;
      ctx.strokeStyle = body.state === 'surveyed' ? PALETTE.amber : `rgba(63, 224, 197, ${0.75 * pulse})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, r + 9, 0, TAU);
      ctx.stroke();
    }

    // Label.
    const known = body.state !== 'unknown';
    const label = known ? body.name.toUpperCase() : 'UNCHARTED';
    text(label, x, y + r + 24, 12, known ? PALETTE.text : PALETTE.muted, 'center', FONT_MONO);
    if (body.state === 'surveyed') text('✓ LOGGED', x, y + r + 40, 10, PALETTE.amber, 'center', FONT_MONO);
    else if (body.state === 'scanned') text(body.typeName.toUpperCase(), x, y + r + 40, 10, PALETTE.teal, 'center', FONT_MONO);

    // Hover reticle: four rotating brackets.
    if (state.hover === body.index && state.mode === 'play') {
      const rr2 = r + 20;
      const rot = state.ambient * 0.9;
      ctx.strokeStyle = PALETTE.amber;
      ctx.lineWidth = 2.4;
      for (let i = 0; i < 4; i += 1) {
        const a0 = rot + (i * TAU) / 4;
        ctx.beginPath();
        ctx.arc(x, y, rr2, a0, a0 + 0.5);
        ctx.stroke();
      }
    }
  }

  function drawShip(state) {
    const ship = state.ship;
    // Survey progress ring around the ship.
    if (ship.mode === 'survey') {
      const body = state.bodies[ship.surveyBody];
      const frac = Math.min(1, ship.surveyT / SURVEY_SECONDS);
      ctx.strokeStyle = 'rgba(255, 180, 84, 0.25)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(body.x, body.y, body.r + 26, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = PALETTE.amber;
      ctx.beginPath();
      ctx.arc(body.x, body.y, body.r + 26, -Math.PI / 2, -Math.PI / 2 + frac * TAU);
      ctx.stroke();
    }
    ctx.save();
    ctx.translate(ship.x, ship.y);
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 30);
    glow.addColorStop(0, 'rgba(63, 224, 197, 0.30)');
    glow.addColorStop(1, 'rgba(63, 224, 197, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, 30, 0, TAU);
    ctx.fill();
    ctx.rotate(ship.angle);
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > 30 || ship.mode === 'transit') {
      const flick = 8 + 5 * Math.sin(state.ambient * 31);
      const flame = ctx.createRadialGradient(-11, 0, 0, -11, 0, 12 + flick);
      flame.addColorStop(0, 'rgba(160, 255, 235, 0.9)');
      flame.addColorStop(1, 'rgba(63, 224, 197, 0)');
      ctx.fillStyle = flame;
      ctx.beginPath();
      ctx.arc(-11, 0, 12 + flick, 0, TAU);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.moveTo(17, 0);
    ctx.lineTo(-4, 5);
    ctx.lineTo(-13, 11);
    ctx.lineTo(-10, 2);
    ctx.lineTo(-10, -2);
    ctx.lineTo(-13, -11);
    ctx.lineTo(-4, -5);
    ctx.closePath();
    const grad = ctx.createLinearGradient(0, -11, 0, 11);
    grad.addColorStop(0, '#f4f8ff');
    grad.addColorStop(0.55, '#aebfd8');
    grad.addColorStop(1, '#647b9c');
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(10, 20, 40, 0.55)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = PALETTE.amber;
    ctx.beginPath();
    ctx.arc(5, 0, 3.2, 0, TAU);
    ctx.fill();
    ctx.restore();
    text('KESTREL', ship.x, ship.y + 30, 10, PALETTE.faint, 'center', FONT_MONO);
  }

  // ---------- HUD ----------

  function drawTopBar(state, best) {
    ctx.fillStyle = 'rgba(5, 10, 22, 0.88)';
    ctx.fillRect(0, 0, VIEW.width, TOP_BAR_H);
    ctx.fillStyle = PALETTE.panelEdge;
    ctx.fillRect(0, TOP_BAR_H, VIEW.width, 1);
    text('DRIFTLIGHT', 18, 35, 19, PALETTE.text, 'left', FONT_TITLE, 'bold');
    text('ISV KESTREL · SURVEY', 182, 35, 11, PALETTE.muted, 'left', FONT_MONO);

    // Fuel.
    text('FUEL', 300, 35, 12, PALETTE.muted, 'left', FONT_MONO);
    const barX = 342;
    const barW = 230;
    rr(barX, 22, barW, 13, 6);
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.fill();
    const frac = Math.max(0, state.fuel / FUEL.max);
    if (frac > 0.001) {
      rr(barX, 22, Math.max(8, barW * frac), 13, 6);
      ctx.fillStyle = state.fuel <= FUEL.lowWarning ? PALETTE.danger : PALETTE.amber;
      ctx.fill();
    }
    text(String(Math.round(state.fuel)), barX + barW + 10, 35, 13, PALETTE.text, 'left', FONT_MONO);
    if (state.scooping) {
      const pulse = 0.6 + 0.4 * Math.sin(state.ambient * 5);
      ctx.globalAlpha = pulse;
      text('▲ SCOOPING', barX + barW + 48, 35, 11, PALETTE.teal, 'left', FONT_MONO, 'bold');
      ctx.globalAlpha = 1;
    }

    // Data.
    text('◆ DATA', 700, 35, 12, PALETTE.muted, 'left', FONT_MONO);
    text(String(state.data), 762, 36, 16, PALETTE.teal, 'left', FONT_MONO, 'bold');

    // Catalogue pips.
    text('CATALOGUE', 852, 35, 11, PALETTE.muted, 'left', FONT_MONO);
    state.bodies.forEach((body, i) => {
      const cx = 948 + i * 21;
      ctx.beginPath();
      ctx.arc(cx, 29, 6, 0, TAU);
      if (body.state === 'surveyed') {
        ctx.fillStyle = PALETTE.amber;
        ctx.fill();
      } else if (body.state === 'scanned') {
        ctx.strokeStyle = PALETTE.teal;
        ctx.lineWidth = 2;
        ctx.stroke();
      } else {
        ctx.strokeStyle = 'rgba(130, 150, 184, 0.5)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
    });

    // Mission clock.
    const mm = String(Math.floor(state.time / 60)).padStart(2, '0');
    const ss = String(Math.floor(state.time % 60)).padStart(2, '0');
    text(`T+ ${mm}:${ss}`, VIEW.width - 18, 35, 13, PALETTE.muted, 'right', FONT_MONO);
    if (best > 0 && state.mode === 'title') text(`BEST ${best}`, VIEW.width - 18, 35, 13, PALETTE.muted, 'right', FONT_MONO);
  }

  function wrapLine(line, maxChars) {
    const words = line.split(' ');
    const out = [];
    let cur = '';
    for (const w of words) {
      if (cur === '') cur = w;
      else if ((cur + ' ' + w).length <= maxChars) cur += ' ' + w;
      else {
        out.push(cur);
        cur = w;
      }
    }
    if (cur !== '') out.push(cur);
    return out;
  }

  const LOG_COLORS = {
    info: '#d9e6f7', hint: '#8296b8', scan: '#3fe0c5', good: '#ffb454', find: '#ffd98a', warn: '#ff6b6b',
  };

  function drawLog(state) {
    const { x, y, w, h } = LOG_PANEL;
    panel(x, y, w, h);
    text("SHIP'S LOG", x + 14, y + 24, 12, PALETTE.teal, 'left', FONT_MONO, 'bold');
    ctx.fillStyle = 'rgba(63,224,197,0.25)';
    ctx.fillRect(x + 12, y + 32, w - 24, 1);
    // Build display lines, newest last.
    const lines = [];
    for (const entry of state.log) {
      const mm = String(Math.floor(entry.t / 60)).padStart(2, '0');
      const ss = String(Math.floor(entry.t % 60)).padStart(2, '0');
      const wrapped = wrapLine(entry.text, 40);
      wrapped.forEach((part, i) => {
        lines.push({ text: i === 0 ? `${mm}:${ss}  ${part}` : `      ${part}`, kind: entry.kind });
      });
    }
    const lineH = 15.5;
    const fit = Math.floor((h - 48) / lineH);
    const total = lines.length;
    const back = Math.min(state.logScroll, Math.max(0, total - fit));
    const end = total - back;
    const start = Math.max(0, end - fit);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x + 8, y + 38, w - 16, h - 44);
    ctx.clip();
    for (let i = start; i < end; i += 1) {
      const ly = y + 52 + (i - start) * lineH;
      text(lines[i].text, x + 14, ly, 11, LOG_COLORS[lines[i].kind] || LOG_COLORS.info, 'left', FONT_MONO);
    }
    ctx.restore();
    if (back > 0) text('▲ scrolled — new entries pause', x + w - 14, y + 24, 10, PALETTE.muted, 'right', FONT_MONO);
  }

  function drawMinimap(state) {
    const { x, y, w, h } = MINIMAP;
    panel(x, y, w, h);
    const sx = (wx) => x + 8 + (wx / WORLD.width) * (w - 16);
    const sy = (wy) => y + 8 + (wy / WORLD.height) * (h - 16);
    for (const neb of NEBULAE) {
      ctx.fillStyle = neb.hue === 'teal' ? 'rgba(47,200,180,0.18)' : 'rgba(150,90,220,0.18)';
      ctx.beginPath();
      ctx.ellipse(sx(neb.x), sy(neb.y), (neb.r / WORLD.width) * (w - 16), (neb.r / WORLD.height) * (h - 16), 0, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = PALETTE.amber;
    ctx.beginPath();
    ctx.arc(sx(STAR.x), sy(STAR.y), 4, 0, TAU);
    ctx.fill();
    for (const body of state.bodies) {
      ctx.fillStyle = body.state === 'surveyed' ? PALETTE.amber : body.state === 'scanned' ? PALETTE.teal : '#8296b8';
      ctx.beginPath();
      ctx.arc(sx(body.x), sy(body.y), body.type === 'gasgiant' ? 4 : 3, 0, TAU);
      ctx.fill();
    }
    // Camera frame and ship.
    ctx.strokeStyle = 'rgba(217, 230, 247, 0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(
      x + 8 + (state.camera.x / WORLD.width) * (w - 16),
      y + 8 + (state.camera.y / WORLD.height) * (h - 16),
      (VIEW.width / WORLD.width) * (w - 16),
      (VIEW.height / WORLD.height) * (h - 16),
    );
    const pulse = 2.6 + 0.8 * Math.sin(state.ambient * 4);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(sx(state.ship.x), sy(state.ship.y), pulse, 0, TAU);
    ctx.fill();
    text('SECTOR MAP', x + 10, y + h - 8, 9, PALETTE.faint, 'left', FONT_MONO);
  }

  function drawButton(btn, hover) {
    rr(btn.x, btn.y, btn.w, btn.h, 8);
    ctx.fillStyle = hover ? 'rgba(63, 224, 197, 0.28)' : 'rgba(8, 20, 38, 0.88)';
    ctx.fill();
    ctx.strokeStyle = PALETTE.teal;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    text(btn.label, btn.x + btn.w / 2, btn.y + btn.h / 2 + 5, 14, PALETTE.text, 'center', FONT_MONO, 'bold');
  }

  function drawHintAndButtons(state) {
    if (state.mode !== 'play') return;
    const buttons = getButtons(state);
    for (const btn of buttons) {
      const hover = state.mouse && state.mouse.x >= btn.x && state.mouse.x <= btn.x + btn.w
        && state.mouse.y >= btn.y && state.mouse.y <= btn.y + btn.h;
      drawButton(btn, hover);
    }
    if (state.ship.mode === 'survey') {
      const body = state.bodies[state.ship.surveyBody];
      const frac = Math.min(1, state.ship.surveyT / SURVEY_SECONDS);
      text(`SURVEYING ${body.name.toUpperCase()} — ${Math.round(frac * 100)}%`, VIEW.width / 2, ACTION_Y + 26, 13, PALETTE.amber, 'center', FONT_MONO);
    }
    if (state.hint) {
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.9)';
      ctx.shadowBlur = 6;
      text(state.hint, VIEW.width / 2, VIEW.height - 14, 14, PALETTE.text, 'center', FONT_UI);
      ctx.restore();
    }
  }

  // ---------- overlays ----------

  function dim(alpha) {
    ctx.fillStyle = `rgba(3, 6, 14, ${alpha})`;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }

  function drawTitle(state, best) {
    dim(0.42);
    text('D R I F T L I G H T', VIEW.width / 2, 218, 76, PALETTE.text, 'center', FONT_TITLE, 'bold');
    text('a survey of the last uncharted sector', VIEW.width / 2, 256, 19, PALETTE.teal, 'center', FONT_TITLE);
    text('ISV KESTREL — SURVEY VESSEL', VIEW.width / 2, 300, 13, PALETTE.amber, 'center', FONT_MONO);
    text('Chart all nine bodies before the tanks run dry.', VIEW.width / 2, 348, 16, PALETTE.text, 'center', FONT_UI);
    text('Click a world to fly to it · WASD flies by hand · C scans · E surveys', VIEW.width / 2, 376, 13, PALETTE.muted, 'center', FONT_UI);
    text('Scoop plasma at the star or inside a nebula when fuel runs low.', VIEW.width / 2, 400, 13, PALETTE.muted, 'center', FONT_UI);
    if (best > 0) text(`Best expedition score so far: ${best}`, VIEW.width / 2, 440, 13, PALETTE.amber, 'center', FONT_MONO);
    const [btn] = getButtons(state);
    drawButton(btn, false);
    text('or press Enter', VIEW.width / 2, OVERLAY_BTN.y + OVERLAY_BTN.h + 26, 12, PALETTE.muted, 'center', FONT_UI);
  }

  function drawComplete(state, best) {
    dim(0.55);
    panel(VIEW.width / 2 - 300, 168, 600, 268);
    text('CATALOGUE COMPLETE', VIEW.width / 2, 226, 30, PALETTE.amber, 'center', FONT_TITLE, 'bold');
    text('All nine bodies surveyed. The sector is charted.', VIEW.width / 2, 258, 14, PALETTE.muted, 'center', FONT_UI);
    const s = state.score || { data: state.data, bonus: 0, total: state.data };
    text(`Data logged`, VIEW.width / 2 - 130, 302, 15, PALETTE.text, 'left', FONT_UI);
    text(String(s.data), VIEW.width / 2 + 130, 302, 15, PALETTE.teal, 'right', FONT_MONO, 'bold');
    text(`Fuel remaining`, VIEW.width / 2 - 130, 330, 15, PALETTE.text, 'left', FONT_UI);
    text(String(Math.round(state.fuel)), VIEW.width / 2 + 130, 330, 15, PALETTE.teal, 'right', FONT_MONO, 'bold');
    text(`Efficiency bonus`, VIEW.width / 2 - 130, 358, 15, PALETTE.text, 'left', FONT_UI);
    text(String(s.bonus), VIEW.width / 2 + 130, 358, 15, PALETTE.teal, 'right', FONT_MONO, 'bold');
    text(`TOTAL SCORE  ${s.total}`, VIEW.width / 2, 404, 22, PALETTE.amber, 'center', FONT_MONO, 'bold');
    if (best > 0) text(`Best: ${best}`, VIEW.width / 2, 428, 12, PALETTE.muted, 'center', FONT_MONO);
    const [btn] = getButtons(state);
    drawButton(btn, false);
  }

  function drawAdrift(state) {
    dim(0.55);
    panel(VIEW.width / 2 - 300, 178, 600, 248);
    text('A D R I F T', VIEW.width / 2, 240, 34, PALETTE.danger, 'center', FONT_TITLE, 'bold');
    text('The tanks are dry and the Kestrel drifts.', VIEW.width / 2, 276, 15, PALETTE.text, 'center', FONT_UI);
    text(`Bodies surveyed: ${state.surveyedCount} of ${state.bodies.length} · Data banked: ${state.data}`, VIEW.width / 2, 312, 14, PALETTE.muted, 'center', FONT_UI);
    text('The beacon is lit. Rescue will find the log — and the log is good.', VIEW.width / 2, 344, 13, PALETTE.muted, 'center', FONT_UI);
    text('Next time, scoop plasma at Driftlight or in a nebula before pushing on.', VIEW.width / 2, 368, 13, PALETTE.muted, 'center', FONT_UI);
    const [btn] = getButtons(state);
    drawButton(btn, false);
  }

  /** Paint one frame. `best` is the stored best total score (0 when none). */
  function draw(state, best = 0) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#02040a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);

    const bg = ctx.createLinearGradient(0, 0, 0, VIEW.height);
    bg.addColorStop(0, PALETTE.spaceTop);
    bg.addColorStop(1, PALETTE.spaceBottom);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);

    drawStars(state);

    ctx.save();
    ctx.translate(-state.camera.x, -state.camera.y);
    drawNebulae(state);
    drawStar(state);

    // Course line.
    const ship = state.ship;
    if (ship.mode === 'transit' && ship.course >= 0) {
      const target = state.bodies[ship.course];
      ctx.strokeStyle = 'rgba(63, 224, 197, 0.45)';
      ctx.setLineDash([8, 9]);
      ctx.lineDashOffset = -state.ambient * 36;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(ship.x, ship.y);
      ctx.lineTo(target.x, target.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    // Orbit ring.
    if ((ship.mode === 'orbit' || ship.mode === 'survey') && ship.orbitBody >= 0) {
      const body = state.bodies[ship.orbitBody];
      ctx.strokeStyle = 'rgba(217, 230, 247, 0.18)';
      ctx.setLineDash([4, 7]);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(body.x, body.y, body.r + 46, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    for (const body of state.bodies) drawBody(body, state);

    // Particles.
    for (const p of state.particles) {
      const a = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (p.kind === 'trail' ? a : 1), 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    drawShip(state);
    ctx.restore();

    // HUD (hidden behind the title's own composition, but the bar still frames it).
    drawTopBar(state, best);
    if (state.mode !== 'title') {
      drawLog(state);
      drawMinimap(state);
      drawHintAndButtons(state);
    }

    if (state.mode === 'title') drawTitle(state, best);
    else if (state.mode === 'complete') drawComplete(state, best);
    else if (state.mode === 'adrift') drawAdrift(state);
  }

  return { draw, toLogical, view };
}
