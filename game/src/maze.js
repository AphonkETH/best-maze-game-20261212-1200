// Maze generation: a recursive backtracker inks the corridors, braiding
// knocks loops through dead ends, then the depth is dressed with ink-gates
// and brass keys, one-way currents, crumbling bridges, collectibles,
// survey stakes and ink-blot dens. Placement is checked with breadth-first
// searches so every depth is always solvable: each key is reachable while
// its gate is still locked.

import { makeRng, hashSeed } from './rng.js';
import { DEPTHS } from './levels.js';

export const CELL = 40;
export const WALL = 1;
export const FLOOR = 0;

export const idx = (cols, x, y) => y * cols + x;
export const cellX = (cols, i) => i % cols;
export const cellY = (cols, i) => Math.floor(i / cols);
export const centerOf = (cols, i) => ({
  x: (cellX(cols, i) + 0.5) * CELL,
  y: (cellY(cols, i) + 0.5) * CELL,
});

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** Carve a perfect maze with an iterative recursive backtracker. */
function carveMaze(cols, rows, rng) {
  const grid = new Uint8Array(cols * rows).fill(WALL);
  const stack = [[1, 1]];
  grid[idx(cols, 1, 1)] = FLOOR;
  while (stack.length > 0) {
    const [cx, cy] = stack[stack.length - 1];
    const options = [];
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx * 2;
      const ny = cy + dy * 2;
      if (nx > 0 && ny > 0 && nx < cols - 1 && ny < rows - 1 && grid[idx(cols, nx, ny)] === WALL) {
        options.push([nx, ny, cx + dx, cy + dy]);
      }
    }
    if (options.length === 0) { stack.pop(); continue; }
    const [nx, ny, wx, wy] = rng.pick(options);
    grid[idx(cols, wx, wy)] = FLOOR;
    grid[idx(cols, nx, ny)] = FLOOR;
    stack.push([nx, ny]);
  }
  return grid;
}

/** Knock walls out of dead ends so the maze loops and wrong turns forgive. */
function braidMaze(grid, cols, rows, rng, braid) {
  for (let y = 1; y < rows - 1; y += 1) {
    for (let x = 1; x < cols - 1; x += 1) {
      if (grid[idx(cols, x, y)] !== FLOOR) continue;
      let walls = 0;
      for (const [dx, dy] of DIRS) if (grid[idx(cols, x + dx, y + dy)] === WALL) walls += 1;
      if (walls !== 3 || !rng.chance(braid)) continue;
      const candidates = DIRS.filter(([dx, dy]) => {
        const nx = x + dx * 2;
        const ny = y + dy * 2;
        return nx > 0 && ny > 0 && nx < cols - 1 && ny < rows - 1
          && grid[idx(cols, x + dx, y + dy)] === WALL
          && grid[idx(cols, nx, ny)] === FLOOR;
      });
      if (candidates.length > 0) {
        const [dx, dy] = rng.pick(candidates);
        grid[idx(cols, x + dx, y + dy)] = FLOOR;
      }
    }
  }
}

/**
 * Breadth-first distances over floor cells. `blocked` is a Set of cell
 * indices treated as walls (locked gates, collapsed bridges).
 */
export function bfsDistances(grid, cols, rows, from, blocked) {
  const dist = new Int32Array(cols * rows).fill(-1);
  const queue = [from];
  dist[from] = 0;
  for (let head = 0; head < queue.length; head += 1) {
    const cur = queue[head];
    const cx = cellX(cols, cur);
    const cy = cellY(cols, cur);
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      const ni = idx(cols, nx, ny);
      if (dist[ni] !== -1 || grid[ni] === WALL) continue;
      if (blocked && blocked.has(ni)) continue;
      dist[ni] = dist[cur] + 1;
      queue.push(ni);
    }
  }
  return dist;
}

/** Shortest cell path from `from` to `to`, or null. Used by blots and clicks. */
export function findPath(grid, cols, rows, from, to, blocked) {
  if (from === to) return [from];
  const prev = new Int32Array(cols * rows).fill(-2);
  const queue = [from];
  prev[from] = -1;
  for (let head = 0; head < queue.length; head += 1) {
    const cur = queue[head];
    if (cur === to) break;
    const cx = cellX(cols, cur);
    const cy = cellY(cols, cur);
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      const ni = idx(cols, nx, ny);
      if (prev[ni] !== -2 || grid[ni] === WALL) continue;
      if (blocked && blocked.has(ni) && ni !== to) continue;
      prev[ni] = cur;
      queue.push(ni);
    }
  }
  if (prev[to] === -2) return null;
  const path = [];
  for (let cur = to; cur !== -1; cur = prev[cur]) path.push(cur);
  return path.reverse();
}

/** A* over cells the player has charted; the click-to-move route. */
export function findChartedPath(grid, cols, rows, from, to, explored, blocked) {
  const open = [from];
  const came = new Map([[from, -1]]);
  const cost = new Map([[from, 0]]);
  const tx = cellX(cols, to);
  const ty = cellY(cols, to);
  const guess = (i) => Math.abs(cellX(cols, i) - tx) + Math.abs(cellY(cols, i) - ty);
  while (open.length > 0) {
    let bestAt = 0;
    for (let i = 1; i < open.length; i += 1) {
      if (cost.get(open[i]) + guess(open[i]) < cost.get(open[bestAt]) + guess(open[bestAt])) bestAt = i;
    }
    const cur = open.splice(bestAt, 1)[0];
    if (cur === to) {
      const path = [];
      for (let c = cur; c !== -1; c = came.get(c)) path.push(c);
      return path.reverse();
    }
    const cx = cellX(cols, cur);
    const cy = cellY(cols, cur);
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      const ni = idx(cols, nx, ny);
      if (grid[ni] === WALL || !explored[ni]) continue;
      if (blocked && blocked.has(ni) && ni !== to) continue;
      const nextCost = cost.get(cur) + 1;
      if (cost.has(ni) && cost.get(ni) <= nextCost) continue;
      cost.set(ni, nextCost);
      came.set(ni, cur);
      if (!open.includes(ni)) open.push(ni);
    }
  }
  return null;
}

function isDeadEnd(grid, cols, x, y) {
  let walls = 0;
  for (const [dx, dy] of DIRS) if (grid[idx(cols, x + dx, y + dy)] === WALL) walls += 1;
  return walls === 3;
}

function isCorridor(grid, cols, x, y) {
  const up = grid[idx(cols, x, y - 1)] === WALL;
  const down = grid[idx(cols, x, y + 1)] === WALL;
  const left = grid[idx(cols, x - 1, y)] === WALL;
  const right = grid[idx(cols, x + 1, y)] === WALL;
  return (up && down && !left && !right) || (left && right && !up && !down);
}

/**
 * Generate one depth: grid, start, gold exit, and every placed feature.
 * Deterministic for a given (depth, seed) pair.
 */
export function generateDepth(depthIndex, seed) {
  const depth = DEPTHS[depthIndex];
  const { cols, rows } = depth;
  const rng = makeRng(hashSeed('sunken-atlas:' + seed + ':' + depthIndex));
  const grid = carveMaze(cols, rows, rng);
  braidMaze(grid, cols, rows, rng, depth.braid);

  const start = idx(cols, 1, 1);
  const fromStart = bfsDistances(grid, cols, rows, start, null);
  let exit = start;
  for (let i = 0; i < grid.length; i += 1) {
    if (fromStart[i] > fromStart[exit]) exit = i;
  }
  const solution = findPath(grid, cols, rows, start, exit, null) || [start, exit];

  const used = new Set([start, exit]);
  const nearUsed = (i, gap) => {
    const x = cellX(cols, i);
    const y = cellY(cols, i);
    for (const u of used) {
      if (Math.abs(cellX(cols, u) - x) + Math.abs(cellY(cols, u) - y) < gap) return true;
    }
    return false;
  };

  // Ink-gates on the solution path, spaced along it; keys where a player
  // who has not opened any gate can still reach them (dead ends preferred).
  const gates = [];
  const gateSet = new Set();
  const wantedGates = Math.min(depth.keys, 3);
  for (let g = 0; g < wantedGates; g += 1) {
    const at = Math.floor(solution.length * (0.45 + 0.18 * g));
    for (let probe = at; probe < solution.length - 2; probe += 1) {
      const cell = solution[probe];
      if (used.has(cell) || nearUsed(cell, 5)) continue;
      gates.push({ cell, open: false, swing: 0 });
      gateSet.add(cell);
      used.add(cell);
      break;
    }
  }
  const keys = [];
  {
    const reachable = bfsDistances(grid, cols, rows, start, gateSet);
    const candidates = [];
    for (let y = 1; y < rows - 1; y += 1) {
      for (let x = 1; x < cols - 1; x += 1) {
        const i = idx(cols, x, y);
        if (grid[i] !== FLOOR || used.has(i) || reachable[i] < 6) continue;
        candidates.push({ i, dead: isDeadEnd(grid, cols, x, y), d: reachable[i] });
      }
    }
    candidates.sort((a, b) => (b.dead - a.dead) || (b.d - a.d));
    for (const cand of rng.shuffle(candidates.slice(0, 24))) {
      if (keys.length >= gates.length) break;
      if (nearUsed(cand.i, 4)) continue;
      keys.push({ cell: cand.i, taken: false, bob: rng.range(0, 6.28) });
      used.add(cand.i);
    }
    // A gate without a reachable key would seal the depth: drop it.
    while (gates.length > keys.length) {
      const dropped = gates.pop();
      gateSet.delete(dropped.cell);
      used.delete(dropped.cell);
    }
  }

  // One-way currents: straight water channels of three or more cells.
  const currents = new Map();
  {
    const runs = [];
    for (let y = 1; y < rows - 1; y += 1) {
      let runStart = -1;
      for (let x = 1; x <= cols - 1; x += 1) {
        const channel = x < cols - 1 && grid[idx(cols, x, y)] === FLOOR
          && grid[idx(cols, x, y - 1)] === WALL && grid[idx(cols, x, y + 1)] === WALL;
        if (channel && runStart === -1) runStart = x;
        if (!channel && runStart !== -1) {
          if (x - runStart >= 3) runs.push({ x: runStart, y, len: x - runStart, dx: 1, dy: 0 });
          runStart = -1;
        }
      }
    }
    for (let x = 1; x < cols - 1; x += 1) {
      let runStart = -1;
      for (let y = 1; y <= rows - 1; y += 1) {
        const channel = y < rows - 1 && grid[idx(cols, x, y)] === FLOOR
          && grid[idx(cols, x - 1, y)] === WALL && grid[idx(cols, x + 1, y)] === WALL;
        if (channel && runStart === -1) runStart = y;
        if (!channel && runStart !== -1) {
          if (y - runStart >= 3) runs.push({ x, y: runStart, len: y - runStart, dx: 0, dy: 1 });
          runStart = -1;
        }
      }
    }
    for (const run of rng.shuffle(runs)) {
      if (currents.size >= depth.currents * 3) break;
      const cells = [];
      let clean = true;
      for (let k = 0; k < Math.min(run.len, 4); k += 1) {
        const cell = idx(cols, run.x + run.dx * k, run.y + run.dy * k);
        if (used.has(cell)) { clean = false; break; }
        cells.push(cell);
      }
      if (!clean) continue;
      const flip = rng.chance(0.5) ? -1 : 1;
      for (const cell of cells) {
        currents.set(cell, { dx: run.dx * flip, dy: run.dy * flip });
        used.add(cell);
      }
    }
  }

  // Crumbling bridges over ink-water, in plain corridors.
  const bridges = new Map();
  {
    const candidates = [];
    for (let y = 1; y < rows - 1; y += 1) {
      for (let x = 1; x < cols - 1; x += 1) {
        const i = idx(cols, x, y);
        if (grid[i] === FLOOR && !used.has(i) && fromStart[i] > 5 && isCorridor(grid, cols, x, y)) {
          candidates.push(i);
        }
      }
    }
    for (const cell of rng.shuffle(candidates)) {
      if (bridges.size >= depth.bridges) break;
      if (nearUsed(cell, 4)) continue;
      bridges.set(cell, { cell, state: 'whole', timer: 0 });
      used.add(cell);
    }
  }

  // Scatter the rest: dead ends and far corners first, spaced apart.
  const scatter = (count, gap, minDist) => {
    const candidates = [];
    for (let y = 1; y < rows - 1; y += 1) {
      for (let x = 1; x < cols - 1; x += 1) {
        const i = idx(cols, x, y);
        if (grid[i] !== FLOOR || used.has(i) || fromStart[i] < minDist) continue;
        candidates.push({ i, dead: isDeadEnd(grid, cols, x, y) ? 1 : 0, jitter: rng.next() });
      }
    }
    candidates.sort((a, b) => (b.dead + b.jitter * 0.7) - (a.dead + a.jitter * 0.7));
    const placed = [];
    for (const cand of candidates) {
      if (placed.length >= count) break;
      if (nearUsed(cand.i, gap)) continue;
      placed.push({ cell: cand.i, taken: false, bob: rng.range(0, 6.28) });
      used.add(cand.i);
    }
    return placed;
  };

  const roses = scatter(depth.roses, 3, 4);
  const fragments = scatter(depth.fragments, 6, 8);
  const flarePickups = scatter(depth.flares, 5, 5);
  const heartPickups = scatter(depth.hearts, 7, 9);
  const stakes = scatter(depth.stakes, 8, 10).map((s) => ({ cell: s.cell, lit: false }));

  const blotDens = [];
  {
    const candidates = [];
    for (let i = 0; i < grid.length; i += 1) {
      if (grid[i] === FLOOR && !used.has(i) && fromStart[i] > 12) candidates.push(i);
    }
    const shuffled = rng.shuffle(candidates);
    for (const gap of [6, 4, 2, 0]) {
      for (const cell of shuffled) {
        if (blotDens.length >= depth.blots) break;
        if (used.has(cell) || nearUsed(cell, gap)) continue;
        blotDens.push(cell);
        used.add(cell);
      }
      if (blotDens.length >= depth.blots) break;
    }
  }

  // Faint contour blobs hinted under the blank parchment of unexplored cells.
  const contours = [];
  for (let i = 0; i < 26; i += 1) {
    contours.push({
      x: rng.range(0, cols * CELL), y: rng.range(0, rows * CELL),
      r: rng.range(50, 150), rings: rng.int(2, 4),
    });
  }

  return {
    depth, depthIndex, cols, rows, grid, start, exit, solution,
    gates, gateSet, keys, currents, bridges,
    roses, fragments, flarePickups, heartPickups, stakes, blotDens,
    contours, solutionLength: solution.length,
  };
}
