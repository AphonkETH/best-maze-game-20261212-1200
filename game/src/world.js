// The living world of one depth: the cartographer, ink-blots, thrown
// flares, particles, the filling chart, the clock and the step counter.
// Pure simulation — rendering reads this state, input feeds it intentions.

import { CELL, FLOOR, WALL, centerOf, findChartedPath, generateDepth, idx } from './maze.js';
import { makeBlot, updateBlot } from './ai.js';
import { clamp, dist, makeRng, hashSeed } from './rng.js';
import { MARROW } from './levels.js';

export const VIEW = { width: 1280, height: 800, playWidth: 952, sidebar: 328 };
export const REVEAL_RADIUS = 4.7; // in cells

export function createWorld(depthIndex, seed) {
  const maze = generateDepth(depthIndex, seed);
  const rng = makeRng(hashSeed('world:' + seed + ':' + depthIndex));
  const startC = centerOf(maze.cols, maze.start);
  const state = {
    maze, depthIndex, seed, rng,
    phase: 'intro', // intro | play | won | lost
    introT: 0,
    time: 0, steps: 0, score: 0,
    charted: 0, chartedPct: 0,
    explored: new Uint8Array(maze.cols * maze.rows),
    floorTotal: 0,
    player: {
      x: startC.x, y: startC.y, vx: 0, vy: 0, radius: 11,
      facing: 0, walkPhase: 0, hearts: 3, maxHearts: 5,
      keys: 0, flares: 2, roses: 0, invuln: 0,
      stamina: 1, sprinting: false, cell: maze.start, lastCell: maze.start,
      checkpoint: maze.start, inCurrent: false, stepSoundT: 0,
    },
    blots: maze.blotDens.map((cell) => makeBlot(cell, maze.cols, rng)),
    thrownFlares: [],
    particles: [],
    floaters: [],
    clickPath: [],
    blocked: new Set(),
    events: [],
    marrow: '', marrowT: 0,
    shake: 0, hurtFlash: 0,
    exitSeen: false, halfChartedSaid: false,
    animT: 0, frozen: false,
    result: null,
  };
  for (let i = 0; i < maze.grid.length; i += 1) if (maze.grid[i] === FLOOR) state.floorTotal += 1;
  refreshBlocked(state);
  revealAround(state, state.player.x, state.player.y, REVEAL_RADIUS);
  sayMarrow(state, 'start');
  return state;
}

/** Locked gates and collapsed bridges are walls until they change. */
export function refreshBlocked(state) {
  state.blocked.clear();
  for (const gate of state.maze.gates) if (!gate.open) state.blocked.add(gate.cell);
  for (const bridge of state.maze.bridges.values()) {
    if (bridge.state === 'collapsed') state.blocked.add(bridge.cell);
  }
}

export function sayMarrow(state, kind) {
  const lines = MARROW[kind];
  if (!lines) return;
  state.marrow = state.rng.pick(lines);
  state.marrowT = 6;
}

function emit(state, event) { state.events.push(event); }

export function addFloater(state, x, y, text, color) {
  state.floaters.push({ x, y, text, color: color || '#7a4d12', t: 0, life: 1.4 });
}

export function burst(state, x, y, count, color, speed, life, size) {
  for (let i = 0; i < count; i += 1) {
    const angle = state.rng.range(0, Math.PI * 2);
    const v = state.rng.range(speed * 0.3, speed);
    state.particles.push({
      x, y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v - 20,
      t: 0, life: state.rng.range(life * 0.5, life), color,
      size: state.rng.range(size * 0.5, size), gravity: 130,
    });
  }
}

export function revealAround(state, x, y, radiusCells) {
  const { maze } = state;
  const cx = Math.floor(x / CELL);
  const cy = Math.floor(y / CELL);
  const r = Math.ceil(radiusCells);
  for (let gy = cy - r; gy <= cy + r; gy += 1) {
    for (let gx = cx - r; gx <= cx + r; gx += 1) {
      if (gx < 0 || gy < 0 || gx >= maze.cols || gy >= maze.rows) continue;
      const d = Math.hypot(gx + 0.5 - x / CELL, gy + 0.5 - y / CELL);
      if (d <= radiusCells) state.explored[idx(maze.cols, gx, gy)] = 1;
    }
  }
  let charted = 0;
  for (let i = 0; i < maze.grid.length; i += 1) {
    if (maze.grid[i] === FLOOR && state.explored[i]) charted += 1;
  }
  state.charted = charted;
  state.chartedPct = state.floorTotal > 0 ? charted / state.floorTotal : 0;
  if (!state.exitSeen && state.explored[maze.exit]) {
    state.exitSeen = true;
    sayMarrow(state, 'exitSeen');
    emit(state, 'exitSeen');
  }
  if (!state.halfChartedSaid && state.chartedPct >= 0.5) {
    state.halfChartedSaid = true;
    sayMarrow(state, 'halfCharted');
  }
}

/** Is a circle at (x, y) free of walls, locked gates and collapsed bridges? */
export function circleFree(state, x, y, radius) {
  const { maze } = state;
  const minX = Math.floor((x - radius) / CELL);
  const maxX = Math.floor((x + radius) / CELL);
  const minY = Math.floor((y - radius) / CELL);
  const maxY = Math.floor((y + radius) / CELL);
  for (let gy = minY; gy <= maxY; gy += 1) {
    for (let gx = minX; gx <= maxX; gx += 1) {
      if (gx < 0 || gy < 0 || gx >= maze.cols || gy >= maze.rows) return false;
      const cell = idx(maze.cols, gx, gy);
      const solid = maze.grid[cell] === WALL || state.blocked.has(cell);
      if (!solid) continue;
      const nearX = clamp(x, gx * CELL, gx * CELL + CELL);
      const nearY = clamp(y, gy * CELL, gy * CELL + CELL);
      if (dist(x, y, nearX, nearY) < radius) return false;
    }
  }
  return true;
}

function tryMove(state, dx, dy) {
  const p = state.player;
  if (dx !== 0 && circleFree(state, p.x + dx, p.y, p.radius)) p.x += dx;
  if (dy !== 0 && circleFree(state, p.x, p.y + dy, p.radius)) p.y += dy;
}

/** Click-to-move: route over charted cells only, like a real chart. */
export function orderMoveTo(state, worldX, worldY) {
  const { maze, player } = state;
  const tx = Math.floor(worldX / CELL);
  const ty = Math.floor(worldY / CELL);
  if (tx < 0 || ty < 0 || tx >= maze.cols || ty >= maze.rows) return false;
  const target = idx(maze.cols, tx, ty);
  if (maze.grid[target] === WALL || !state.explored[target]) return false;
  const from = idx(maze.cols, Math.floor(player.x / CELL), Math.floor(player.y / CELL));
  // Carrying a brass key, the chart may route through a locked ink-gate;
  // it swings open on touch. Without one, the gate is a wall to the chart.
  let blocked = state.blocked;
  if (player.keys > 0 && maze.gates.some((gate) => !gate.open)) {
    blocked = new Set(state.blocked);
    for (const gate of maze.gates) blocked.delete(gate.cell);
  }
  const path = findChartedPath(maze.grid, maze.cols, maze.rows, from, target, state.explored, blocked);
  if (!path || path.length < 2) return false;
  state.clickPath = path.slice(1).map((cell) => centerOf(maze.cols, cell));
  burst(state, worldX, worldY, 6, '#c98a2d', 60, 0.5, 3);
  return true;
}

/** Throw a flare toward a world point; it arcs, lands and burns bright. */
export function throwFlare(state, worldX, worldY) {
  const p = state.player;
  if (p.flares <= 0) { emit(state, 'denied'); return false; }
  p.flares -= 1;
  state.thrownFlares.push({
    x: p.x, y: p.y, fromX: p.x, fromY: p.y, toX: worldX, toY: worldY,
    state: 'flying', t: 0, flyTime: clamp(dist(p.x, p.y, worldX, worldY) / 520, 0.18, 0.7),
    burnLeft: 7,
  });
  emit(state, 'flareThrow');
  return true;
}

/** Open an adjacent ink-gate if the cartographer carries a brass key. */
export function tryOpenGateNear(state) {
  const { maze, player } = state;
  for (const gate of maze.gates) {
    if (gate.open) continue;
    const c = centerOf(maze.cols, gate.cell);
    if (dist(player.x, player.y, c.x, c.y) > CELL * 1.45) continue;
    if (player.keys <= 0) { emit(state, 'denied'); addFloater(state, c.x, c.y - 26, 'LOCKED — FIND A BRASS KEY', '#8c2f1b'); return false; }
    player.keys -= 1;
    gate.open = true;
    refreshBlocked(state);
    state.score += 75;
    burst(state, c.x, c.y, 26, '#d9a441', 130, 0.8, 4);
    addFloater(state, c.x, c.y - 30, 'INK-GATE OPEN  +75', '#7a4d12');
    sayMarrow(state, 'gate');
    emit(state, 'gate');
    return true;
  }
  return false;
}

function hurtPlayer(state, fromX, fromY, cause) {
  const p = state.player;
  if (p.invuln > 0) return;
  p.hearts -= 1;
  p.invuln = 1.6;
  state.shake = Math.max(state.shake, 9);
  state.hurtFlash = 1;
  burst(state, p.x, p.y, 22, '#23303a', 150, 0.7, 5);
  emit(state, 'hurt');
  sayMarrow(state, 'hurt');
  const angle = Math.atan2(p.y - fromY, p.x - fromX);
  tryMove(state, Math.cos(angle) * 34, Math.sin(angle) * 34);
  state.clickPath = [];
  if (p.hearts <= 0) {
    state.phase = 'lost';
    state.result = computeResult(state, false);
    sayMarrow(state, 'lost');
    emit(state, 'lose');
  } else if (cause === 'fall') {
    const c = centerOf(state.maze.cols, p.checkpoint);
    p.x = c.x; p.y = c.y;
    addFloater(state, p.x, p.y - 34, 'BACK TO THE SURVEY STAKE', '#8c2f1b');
  }
}

export function computeResult(state, won) {
  const depth = state.maze.depth;
  const timeBonus = won ? Math.max(0, Math.round((depth.parTime * 1.6 - state.time) * 4)) : 0;
  const chartBonus = Math.round(state.chartedPct * 300);
  const total = state.score + timeBonus + chartBonus;
  let stars = 0;
  if (won) {
    stars = 1;
    if (state.time <= depth.parTime * 1.25 && state.steps <= depth.parSteps * 1.35) stars = 2;
    if (state.time <= depth.parTime && state.steps <= depth.parSteps && state.player.roses >= depth.roses * 0.5) stars = 3;
  }
  return {
    won, stars, score: state.score, timeBonus, chartBonus, total,
    time: state.time, steps: state.steps, roses: state.player.roses,
    chartedPct: state.chartedPct,
  };
}

function collectPickups(state) {
  const { maze, player } = state;
  const grab = (list, onTake) => {
    for (const item of list) {
      if (item.taken) continue;
      const c = centerOf(maze.cols, item.cell);
      if (dist(player.x, player.y, c.x, c.y) < 26) { item.taken = true; onTake(c); }
    }
  };
  grab(maze.keys, (c) => {
    player.keys += 1; state.score += 50;
    addFloater(state, c.x, c.y - 28, 'BRASS KEY  +50', '#7a4d12');
    burst(state, c.x, c.y, 16, '#d9a441', 110, 0.6, 4);
    sayMarrow(state, 'key'); emit(state, 'key');
  });
  grab(maze.roses, (c) => {
    player.roses += 1; state.score += 100;
    addFloater(state, c.x, c.y - 28, 'COMPASS ROSE  +100', '#7a4d12');
    burst(state, c.x, c.y, 18, '#c98a2d', 120, 0.7, 4);
    if (player.roses % 3 === 0) sayMarrow(state, 'rose');
    emit(state, 'rose');
  });
  grab(maze.fragments, (c) => {
    state.score += 150;
    // A chart fragment inks in a whole neighbourhood of the map at once.
    revealAround(state, c.x, c.y, 7.5);
    addFloater(state, c.x, c.y - 28, 'CHART FRAGMENT  +150 — MAP REVEALED', '#175263');
    burst(state, c.x, c.y, 24, '#3d7d94', 130, 0.8, 4);
    sayMarrow(state, 'fragment'); emit(state, 'fragment');
  });
  grab(maze.flarePickups, (c) => {
    player.flares += 1; state.score += 25;
    addFloater(state, c.x, c.y - 28, 'FLARE  +25  (RIGHT-CLICK TO THROW)', '#8c4a1b');
    burst(state, c.x, c.y, 14, '#e07b2a', 110, 0.6, 4);
    sayMarrow(state, 'flare'); emit(state, 'key');
  });
  grab(maze.heartPickups, (c) => {
    player.hearts = Math.min(player.maxHearts, player.hearts + 1); state.score += 25;
    addFloater(state, c.x, c.y - 28, 'SECOND WIND  +1 HEART', '#8c2f1b');
    burst(state, c.x, c.y, 16, '#c0392b', 110, 0.7, 4);
    emit(state, 'heart');
  });
  for (const stake of maze.stakes) {
    if (stake.lit) continue;
    const c = centerOf(maze.cols, stake.cell);
    if (dist(player.x, player.y, c.x, c.y) < 28) {
      stake.lit = true;
      player.checkpoint = stake.cell;
      state.score += 40;
      addFloater(state, c.x, c.y - 30, 'SURVEY STAKE SET  +40', '#175263');
      burst(state, c.x, c.y, 16, '#3d7d94', 100, 0.7, 3);
      sayMarrow(state, 'stake'); emit(state, 'stake');
    }
  }
}

function updateBridges(state, dt) {
  const { maze, player } = state;
  const playerCell = idx(maze.cols, Math.floor(player.x / CELL), Math.floor(player.y / CELL));
  for (const bridge of maze.bridges.values()) {
    if (bridge.state === 'whole' && playerCell === bridge.cell) {
      bridge.state = 'cracking';
      bridge.timer = 0.95;
      emit(state, 'bridgeCrack');
      sayMarrow(state, 'bridge');
    } else if (bridge.state === 'cracking') {
      bridge.timer -= dt;
      if (bridge.timer <= 0) {
        bridge.state = 'collapsed';
        bridge.timer = 7;
        refreshBlocked(state);
        const c = centerOf(maze.cols, bridge.cell);
        burst(state, c.x, c.y, 20, '#8a6a3b', 120, 0.8, 5);
        emit(state, 'splash');
        if (playerCell === bridge.cell) hurtPlayer(state, c.x, c.y + 30, 'fall');
      }
    } else if (bridge.state === 'collapsed') {
      bridge.timer -= dt;
      if (bridge.timer <= 0 && playerCell !== bridge.cell) {
        bridge.state = 'whole';
        refreshBlocked(state);
      }
    }
  }
}

function updateFlares(state, dt) {
  for (const flare of state.thrownFlares) {
    if (flare.state === 'flying') {
      flare.t += dt;
      const k = clamp(flare.t / flare.flyTime, 0, 1);
      flare.x = flare.fromX + (flare.toX - flare.fromX) * k;
      flare.y = flare.fromY + (flare.toY - flare.fromY) * k;
      if (k >= 1) {
        flare.state = 'burning';
        revealAround(state, flare.x, flare.y, 3.6);
        burst(state, flare.x, flare.y, 22, '#e07b2a', 140, 0.6, 4);
        emit(state, 'flareLight');
      }
    } else {
      flare.burnLeft -= dt;
      revealAround(state, flare.x, flare.y, 3.2);
      if (state.rng.chance(dt * 22)) {
        state.particles.push({
          x: flare.x + state.rng.range(-6, 6), y: flare.y,
          vx: state.rng.range(-14, 14), vy: state.rng.range(-70, -35),
          t: 0, life: 0.5, color: '#f0a03c', size: 3.5, gravity: -60,
        });
      }
    }
  }
  state.thrownFlares = state.thrownFlares.filter((f) => f.state === 'flying' || f.burnLeft > 0);
}

/**
 * One simulation step. `input` is {x, y, sprint} from keyboard, or null;
 * a click path drives the cartographer when no key is held.
 */
export function updateWorld(state, dt, input) {
  state.animT += dt;
  if (state.marrowT > 0) state.marrowT -= dt;
  state.shake = Math.max(0, state.shake - dt * 26);
  state.hurtFlash = Math.max(0, state.hurtFlash - dt * 1.8);
  for (const gate of state.maze.gates) {
    gate.swing = clamp(gate.swing + (gate.open ? dt * 1.6 : 0), 0, 1);
  }
  // Particles and floaters always drift, even on end screens.
  for (const p of state.particles) {
    p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt;
    p.vy += p.gravity * dt; p.vx *= (1 - dt * 1.6);
  }
  state.particles = state.particles.filter((p) => p.t < p.life);
  for (const f of state.floaters) { f.t += dt; f.y -= dt * 26; }
  state.floaters = state.floaters.filter((f) => f.t < f.life);

  if (state.phase === 'intro') {
    state.introT += dt;
    if (state.introT > 2.6) state.phase = 'play';
    return;
  }
  if (state.phase !== 'play') return;

  state.time += dt;
  const { maze, player } = state;
  if (player.invuln > 0) player.invuln -= dt;

  // --- movement intention: keys first, then the click path
  let moveX = 0;
  let moveY = 0;
  let wantSprint = false;
  if (input && (input.x !== 0 || input.y !== 0)) {
    moveX = input.x; moveY = input.y; wantSprint = input.sprint;
    state.clickPath = [];
  } else if (state.clickPath.length > 0) {
    const target = state.clickPath[0];
    const d = dist(player.x, player.y, target.x, target.y);
    if (d < 6) state.clickPath.shift();
    else { moveX = (target.x - player.x) / d; moveY = (target.y - player.y) / d; }
  }
  const moving = moveX !== 0 || moveY !== 0;
  player.sprinting = moving && wantSprint && player.stamina > 0.02;
  if (player.sprinting) player.stamina = clamp(player.stamina - dt * 0.34, 0, 1);
  else player.stamina = clamp(player.stamina + dt * 0.22, 0, 1);
  const speed = player.sprinting ? 258 : 172;
  if (moving) {
    const len = Math.hypot(moveX, moveY) || 1;
    player.facing = Math.atan2(moveY, moveX);
    player.walkPhase += dt * (player.sprinting ? 13 : 9.5);
    tryMove(state, (moveX / len) * speed * dt, (moveY / len) * speed * dt);
    player.stepSoundT -= dt;
    if (player.stepSoundT <= 0) { player.stepSoundT = player.sprinting ? 0.24 : 0.34; emit(state, 'step'); }
    if (state.rng.chance(dt * 7)) {
      state.particles.push({
        x: player.x + state.rng.range(-7, 7), y: player.y + 12,
        vx: 0, vy: 6, t: 0, life: 0.55, color: 'rgba(23,82,99,0.5)', size: 4, gravity: 0,
      });
    }
  }

  // --- one-way currents carry whoever stands in the channel
  const cellNow = idx(maze.cols, Math.floor(player.x / CELL), Math.floor(player.y / CELL));
  const current = maze.currents.get(cellNow);
  player.inCurrent = Boolean(current);
  if (current) {
    tryMove(state, current.dx * 118 * dt, current.dy * 118 * dt);
    if (state.rng.chance(dt * 2)) sayMarrow(state, 'current');
    if (state.rng.chance(dt * 9)) {
      state.particles.push({
        x: player.x, y: player.y + 10, vx: current.dx * 90, vy: current.dy * 90,
        t: 0, life: 0.4, color: 'rgba(61,125,148,0.65)', size: 3.5, gravity: 0,
      });
    }
  }

  // --- steps are counted cell by cell; the chart fills as you walk
  if (cellNow !== player.cell) {
    player.lastCell = player.cell;
    player.cell = cellNow;
    state.steps += 1;
    revealAround(state, player.x, player.y, REVEAL_RADIUS);
  } else if (moving) {
    revealAround(state, player.x, player.y, REVEAL_RADIUS);
  }

  // --- gates open on touch when a key is carried
  tryOpenGateNear(state);
  collectPickups(state);
  updateBridges(state, dt);
  updateFlares(state, dt);

  // --- ink-blots hunt
  for (const blot of state.blots) {
    updateBlot(state, blot, dt, state.rng);
    if (dist(blot.x, blot.y, player.x, player.y) < 25) {
      hurtPlayer(state, blot.x, blot.y, 'blot');
      blot.stun = 1.1;
      if (state.phase !== 'play') return;
    }
  }

  // --- the gold gate out
  const exitC = centerOf(maze.cols, maze.exit);
  if (dist(player.x, player.y, exitC.x, exitC.y) < 24) {
    state.phase = 'won';
    state.result = computeResult(state, true);
    burst(state, exitC.x, exitC.y, 70, '#d9a441', 220, 1.3, 5);
    burst(state, exitC.x, exitC.y, 40, '#3d7d94', 170, 1.1, 4);
    sayMarrow(state, 'win');
    emit(state, 'win');
  }
}
