// Ink-blot minds. A blot patrols between far corners, chases when the
// cartographer comes within smelling distance of wet ink, and flees any
// burning flare. Paths are breadth-first over the maze, refreshed a few
// times a second; the body then oozes smoothly along the cell centres.

import { CELL, bfsDistances, centerOf, findPath, idx } from './maze.js';
import { dist } from './rng.js';

export function makeBlot(cell, cols, rng) {
  const c = centerOf(cols, cell);
  return {
    x: c.x, y: c.y, cell, home: cell,
    mode: 'patrol', path: [], pathAt: 0, repath: rng.range(0, 0.4),
    patrolTarget: cell, wobble: rng.range(0, 6.28), speed: 92,
    fleeFrom: null, stun: 0,
  };
}

function randomFarCell(state, fromCell, rng) {
  const { maze } = state;
  const dists = bfsDistances(maze.grid, maze.cols, maze.rows, fromCell, state.blocked);
  const options = [];
  for (let i = 0; i < maze.grid.length; i += 1) {
    if (dists[i] >= 8 && dists[i] <= 20) options.push(i);
  }
  return options.length > 0 ? rng.pick(options) : fromCell;
}

/** Advance one blot. `state` carries the maze, player, flares and blocked set. */
export function updateBlot(state, blot, dt, rng) {
  const { maze, player } = state;
  blot.wobble += dt * 6;
  if (blot.stun > 0) { blot.stun -= dt; return; }

  const playerDist = dist(blot.x, blot.y, player.x, player.y);
  let burningFlare = null;
  for (const flare of state.thrownFlares) {
    if (flare.state === 'burning' && dist(blot.x, blot.y, flare.x, flare.y) < CELL * 3.4) {
      burningFlare = flare;
    }
  }

  const previousMode = blot.mode;
  if (burningFlare) blot.mode = 'flee';
  else if (playerDist < CELL * 5.6 && player.invuln <= 0) blot.mode = 'chase';
  else if (blot.mode === 'chase' && playerDist > CELL * 8) blot.mode = 'patrol';
  else if (blot.mode === 'flee' && !burningFlare) blot.mode = 'patrol';
  if (blot.mode !== previousMode) blot.repath = 0;

  blot.repath -= dt;
  const myCell = idx(maze.cols,
    Math.max(0, Math.min(maze.cols - 1, Math.floor(blot.x / CELL))),
    Math.max(0, Math.min(maze.rows - 1, Math.floor(blot.y / CELL))));
  blot.cell = myCell;

  if (blot.repath <= 0) {
    blot.repath = blot.mode === 'chase' ? 0.35 : 0.7;
    let target = null;
    if (blot.mode === 'chase') {
      target = idx(maze.cols, Math.floor(player.x / CELL), Math.floor(player.y / CELL));
    } else if (blot.mode === 'flee' && burningFlare) {
      const away = bfsDistances(maze.grid, maze.cols, maze.rows,
        idx(maze.cols, Math.floor(burningFlare.x / CELL), Math.floor(burningFlare.y / CELL)),
        state.blocked);
      let best = myCell;
      for (let i = 0; i < maze.grid.length; i += 1) {
        if (away[i] > 0 && away[i] <= 9 && away[i] > (away[best] || 0)) {
          const c = centerOf(maze.cols, i);
          if (dist(c.x, c.y, blot.x, blot.y) < CELL * 7) best = i;
        }
      }
      target = best;
    } else {
      if (blot.patrolTarget === myCell || !blot.path || blot.path.length === 0) {
        blot.patrolTarget = randomFarCell(state, myCell, rng);
      }
      target = blot.patrolTarget;
    }
    const path = findPath(maze.grid, maze.cols, maze.rows, myCell, target, state.blocked);
    blot.path = path ? path.slice(1) : [];
    blot.pathAt = 0;
  }

  // Ooze along the path, faster when chasing, fastest when fleeing light.
  const speed = blot.mode === 'chase' ? 128 : blot.mode === 'flee' ? 150 : 84;
  blot.speed = speed;
  let remaining = speed * dt;
  while (remaining > 0 && blot.path && blot.pathAt < blot.path.length) {
    const c = centerOf(maze.cols, blot.path[blot.pathAt]);
    const d = dist(blot.x, blot.y, c.x, c.y);
    if (d < 2) { blot.pathAt += 1; continue; }
    const step = Math.min(remaining, d);
    blot.x += ((c.x - blot.x) / d) * step;
    blot.y += ((c.y - blot.y) / d) * step;
    remaining -= step;
    if (step >= d) blot.pathAt += 1;
  }
}
