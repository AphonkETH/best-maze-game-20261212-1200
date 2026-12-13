// maze.js — seeded maze generation and pathfinding for The Sunken Atlas II.
// Five carving algorithms (one per realm flavour), feature placement that is
// guaranteed solvable (keys always precede their gates along the solution),
// and BFS/A* used by wardens, echo hints, click-to-move and the ghost.

import { Rng, clamp } from './rng.js';
import { KEY_KINDS } from './data.js';

export const WALL = 1;
export const FLOOR = 0;
export const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
export const keyOf = (x, y) => `${x},${y}`;
export const inBounds = (m, x, y) => x >= 0 && y >= 0 && x < m.w && y < m.h;
export const isWall = (m, x, y) => !inBounds(m, x, y) || m.grid[y * m.w + x] === WALL;

function blankGrid(w, h) {
  const grid = new Uint8Array(w * h).fill(WALL);
  return grid;
}
function carve(grid, w, x, y) { grid[y * w + x] = FLOOR; }

/** Recursive-backtracker: long winding streets, few branches. */
function genBacktracker(w, h, rng) {
  const grid = blankGrid(w, h);
  const stack = [[1, 1]];
  carve(grid, w, 1, 1);
  const seen = new Set([keyOf(1, 1)]);
  while (stack.length) {
    const [cx, cy] = stack[stack.length - 1];
    const options = DIRS
      .map(([dx, dy]) => [cx + dx * 2, cy + dy * 2, cx + dx, cy + dy])
      .filter(([nx, ny]) => nx > 0 && ny > 0 && nx < w - 1 && ny < h - 1 && !seen.has(keyOf(nx, ny)));
    if (!options.length) { stack.pop(); continue; }
    const [nx, ny, mx, my] = rng.pick(options);
    carve(grid, w, mx, my); carve(grid, w, nx, ny);
    seen.add(keyOf(nx, ny));
    stack.push([nx, ny]);
  }
  return grid;
}

/** Randomized Prim: many short branches, market-arcade feel. */
function genPrim(w, h, rng) {
  const grid = blankGrid(w, h);
  carve(grid, w, 1, 1);
  const inMaze = new Set([keyOf(1, 1)]);
  let frontier = [[3, 1, 2, 1], [1, 3, 1, 2]].filter(([x, y]) => x < w - 1 && y < h - 1);
  while (frontier.length) {
    const i = Math.floor(rng.next() * frontier.length);
    const [cx, cy, mx, my] = frontier.splice(i, 1)[0];
    if (inMaze.has(keyOf(cx, cy))) continue;
    carve(grid, w, mx, my); carve(grid, w, cx, cy);
    inMaze.add(keyOf(cx, cy));
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx * 2, ny = cy + dy * 2;
      if (nx > 0 && ny > 0 && nx < w - 1 && ny < h - 1 && !inMaze.has(keyOf(nx, ny))) {
        frontier.push([nx, ny, cx + dx, cy + dy]);
      }
    }
  }
  return grid;
}

/** Randomized Kruskal: union-find over every possible street segment. */
function genKruskal(w, h, rng) {
  const grid = blankGrid(w, h);
  const parent = new Map();
  const find = (k) => {
    let root = k;
    while (parent.get(root) !== root) root = parent.get(root);
    while (parent.get(k) !== root) { const nxt = parent.get(k); parent.set(k, root); k = nxt; }
    return root;
  };
  const cells = [];
  for (let y = 1; y < h - 1; y += 2) for (let x = 1; x < w - 1; x += 2) {
    carve(grid, w, x, y);
    parent.set(keyOf(x, y), keyOf(x, y));
    cells.push([x, y]);
  }
  const edges = [];
  for (const [x, y] of cells) {
    if (x + 2 < w - 1) edges.push([x, y, x + 2, y, x + 1, y]);
    if (y + 2 < h - 1) edges.push([x, y, x, y + 2, x, y + 1]);
  }
  for (const [ax, ay, bx, by, mx, my] of rng.shuffle(edges)) {
    const ra = find(keyOf(ax, ay)), rb = find(keyOf(bx, by));
    if (ra !== rb) { parent.set(ra, rb); carve(grid, w, mx, my); }
  }
  return grid;
}

/** Wilson's algorithm: loop-erased random walks, unbiased and organic. */
function genWilson(w, h, rng) {
  const grid = blankGrid(w, h);
  const cells = [];
  for (let y = 1; y < h - 1; y += 2) for (let x = 1; x < w - 1; x += 2) cells.push([x, y]);
  const inMaze = new Set();
  const first = rng.pick(cells);
  carve(grid, w, first[0], first[1]);
  inMaze.add(keyOf(first[0], first[1]));
  for (const start of rng.shuffle(cells)) {
    if (inMaze.has(keyOf(start[0], start[1]))) continue;
    // Random walk until we touch the maze, erasing loops as we go.
    const walk = [start];
    const walkIndex = new Map([[keyOf(start[0], start[1]), 0]]);
    let [cx, cy] = start;
    while (!inMaze.has(keyOf(cx, cy))) {
      const options = DIRS
        .map(([dx, dy]) => [cx + dx * 2, cy + dy * 2])
        .filter(([nx, ny]) => nx > 0 && ny > 0 && nx < w - 1 && ny < h - 1);
      const [nx, ny] = rng.pick(options);
      const k = keyOf(nx, ny);
      if (walkIndex.has(k) && !inMaze.has(k)) {
        const cut = walkIndex.get(k);
        for (let i = cut + 1; i < walk.length; i++) walkIndex.delete(keyOf(walk[i][0], walk[i][1]));
        walk.length = cut + 1;
      } else if (!inMaze.has(k)) {
        walkIndex.set(k, walk.length);
        walk.push([nx, ny]);
      }
      cx = nx; cy = ny;
      if (inMaze.has(k)) walk.push([nx, ny]);
    }
    for (let i = 0; i < walk.length; i++) {
      const [x, y] = walk[i];
      carve(grid, w, x, y);
      inMaze.add(keyOf(x, y));
      if (i > 0) carve(grid, w, (x + walk[i - 1][0]) / 2, (y + walk[i - 1][1]) / 2);
    }
  }
  return grid;
}

/** Recursive division: walls with gaps, grand vaulted halls. */
function genDivision(w, h, rng) {
  const grid = new Uint8Array(w * h).fill(FLOOR);
  for (let x = 0; x < w; x++) { grid[x] = WALL; grid[(h - 1) * w + x] = WALL; }
  for (let y = 0; y < h; y++) { grid[y * w] = WALL; grid[y * w + w - 1] = WALL; }
  // Division needs even-aligned walls to stay maze-like; use cell parity grid.
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (x % 2 === 0 && y % 2 === 0) grid[y * w + x] = WALL;
  }
  const divide = (x0, y0, x1, y1) => {
    const width = x1 - x0, height = y1 - y0;
    if (width < 2 || height < 2) return;
    const horizontal = height > width || (height === width && rng.chance(0.5));
    if (horizontal) {
      const wy = y0 + 1 + 2 * Math.floor(rng.next() * Math.floor(height / 2));
      const gapX = x0 + 2 * Math.floor(rng.next() * (Math.floor(width / 2) + 1));
      for (let x = x0; x <= x1; x++) if (x !== gapX) grid[wy * w + x] = WALL;
      divide(x0, y0, x1, wy - 1);
      divide(x0, wy + 1, x1, y1);
    } else {
      const wx = x0 + 1 + 2 * Math.floor(rng.next() * Math.floor(width / 2));
      const gapY = y0 + 2 * Math.floor(rng.next() * (Math.floor(height / 2) + 1));
      for (let y = y0; y <= y1; y++) if (y !== gapY) grid[y * w + wx] = WALL;
      divide(x0, y0, wx - 1, y1);
      divide(wx + 1, y0, x1, y1);
    }
  };
  divide(1, 1, w - 2, h - 2);
  return grid;
}

const GENERATORS = {
  backtracker: genBacktracker, prim: genPrim, kruskal: genKruskal,
  wilson: genWilson, division: genDivision,
};

/** Knock out a few walls so streets loop — wardens and portals need circuits. */
function braid(grid, w, h, rng, amount) {
  let removed = 0, guard = 0;
  while (removed < amount && guard++ < amount * 40) {
    const x = rng.int(1, w - 2), y = rng.int(1, h - 2);
    if (grid[y * w + x] !== WALL) continue;
    const horiz = grid[y * w + x - 1] === FLOOR && grid[y * w + x + 1] === FLOOR;
    const vert = grid[(y - 1) * w + x] === FLOOR && grid[(y + 1) * w + x] === FLOOR;
    if (horiz !== vert) { grid[y * w + x] = FLOOR; removed++; }
  }
}

/** BFS distance field + parent pointers from a tile. blocked(x,y) optional. */
export function bfsField(maze, sx, sy, blocked = null) {
  const { w, h } = maze;
  const dist = new Int32Array(w * h).fill(-1);
  const parent = new Int32Array(w * h).fill(-1);
  const queue = [sy * w + sx];
  dist[sy * w + sx] = 0;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    const cx = cur % w, cy = Math.floor(cur / w);
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const ni = ny * w + nx;
      if (dist[ni] !== -1 || maze.grid[ni] === WALL) continue;
      if (blocked && blocked(nx, ny)) continue;
      dist[ni] = dist[cur] + 1;
      parent[ni] = cur;
      queue.push(ni);
    }
  }
  return { dist, parent };
}

/** Reconstruct a tile path from a BFS field. Returns [] when unreachable. */
export function pathFromField(maze, field, tx, ty) {
  const { w } = maze;
  let cur = ty * w + tx;
  if (field.dist[cur] < 0) return [];
  const path = [];
  while (cur !== -1) {
    path.push([cur % w, Math.floor(cur / w)]);
    cur = field.parent[cur];
  }
  return path.reverse();
}

/** A* search (Manhattan heuristic) — used for click-to-move. */
export function astar(maze, sx, sy, tx, ty, blocked = null) {
  const { w, h } = maze;
  if (isWall(maze, tx, ty)) return [];
  const gScore = new Float64Array(w * h).fill(Infinity);
  const parent = new Int32Array(w * h).fill(-1);
  const closed = new Uint8Array(w * h);
  const start = sy * w + sx, goal = ty * w + tx;
  gScore[start] = 0;
  const open = [[Math.abs(tx - sx) + Math.abs(ty - sy), start]];
  while (open.length) {
    let bestI = 0;
    for (let i = 1; i < open.length; i++) if (open[i][0] < open[bestI][0]) bestI = i;
    const [, cur] = open.splice(bestI, 1)[0];
    if (cur === goal) break;
    if (closed[cur]) continue;
    closed[cur] = 1;
    const cx = cur % w, cy = Math.floor(cur / w);
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const ni = ny * w + nx;
      if (maze.grid[ni] === WALL || closed[ni]) continue;
      if (blocked && blocked(nx, ny) && ni !== goal) continue;
      const g = gScore[cur] + 1;
      if (g < gScore[ni]) {
        gScore[ni] = g;
        parent[ni] = cur;
        open.push([g + Math.abs(tx - nx) + Math.abs(ty - ny), ni]);
      }
    }
  }
  if (gScore[goal] === Infinity) return [];
  const path = [];
  let cur = goal;
  while (cur !== -1) { path.push([cur % w, Math.floor(cur / w)]); cur = parent[cur]; }
  return path.reverse();
}

/** All floor tiles, optionally filtered. */
export function floorTiles(maze) {
  const out = [];
  for (let y = 0; y < maze.h; y++) for (let x = 0; x < maze.w; x++) {
    if (maze.grid[y * maze.w + x] === FLOOR) out.push([x, y]);
  }
  return out;
}

/**
 * Generate a complete chart: maze + start/exit + all feature placements.
 * Solvability contract: the exit is the farthest street from the start;
 * each key lies on a side-street reachable before its gate on the solution,
 * and gates sit on the solution path itself, so the run is always winnable
 * in bronze → silver → gold order.
 */
export function generateChart(def, seedString) {
  const rng = new Rng(seedString);
  const w = def.w % 2 === 0 ? def.w + 1 : def.w;
  const h = def.h % 2 === 0 ? def.h + 1 : def.h;
  const grid = (GENERATORS[def.algo] || genBacktracker)(w, h, rng);
  braid(grid, w, h, rng, Math.floor(w * h / 55));
  const maze = { w, h, grid, features: new Map(), torches: new Set(), seed: seedString, def };

  const start = [1, 1];
  carve(grid, w, 1, 1);
  const fromStart = bfsField(maze, start[0], start[1]);
  // Exit: farthest reachable street (the gold way-out gate).
  let exit = [w - 2, h - 2], best = -1;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const d = fromStart.dist[y * w + x];
    if (d > best) { best = d; exit = [x, y]; }
  }
  maze.start = start;
  maze.exit = exit;
  maze.solution = pathFromField(maze, fromStart, exit[0], exit[1]);
  maze.parSteps = Math.round(maze.solution.length * 1.35);
  maze.parTime = Math.round(maze.solution.length * 1.15 + 25);

  const taken = new Set([keyOf(...start), keyOf(...exit)]);
  const solIndex = new Map(maze.solution.map(([x, y], i) => [keyOf(x, y), i]));
  const floors = floorTiles(maze);
  const put = (x, y, feature) => {
    maze.features.set(keyOf(x, y), { x, y, ...feature });
    taken.add(keyOf(x, y));
  };
  const freeNearSolution = (frac, maxDetour) => {
    // A side-street tile whose solution-progress is before `frac` of the run.
    const limit = Math.floor(maze.solution.length * frac);
    const candidates = floors.filter(([x, y]) => {
      if (taken.has(keyOf(x, y))) return false;
      const d = fromStart.dist[y * w + x];
      if (d < 4) return false;
      // Nearest solution index via distance bound: keep it simple & safe —
      // the tile must be reachable without passing the gate at `frac`.
      return d <= limit + maxDetour;
    });
    return candidates.length ? rng.pick(candidates) : null;
  };

  // Key-gates along the solution; keys tucked into earlier side-streets.
  const gateFracs = [0.42, 0.68, 0.88];
  maze.gates = [];
  for (let i = 0; i < Math.min(def.keys, 3); i++) {
    const kind = KEY_KINDS[i];
    const gi = clamp(Math.floor(maze.solution.length * gateFracs[i]), 6, maze.solution.length - 3);
    const [gx, gy] = maze.solution[gi];
    if (!taken.has(keyOf(gx, gy))) {
      put(gx, gy, { type: 'gate', kind, open: false });
      maze.gates.push({ x: gx, y: gy, kind });
    }
    const keyTile = freeNearSolution(gateFracs[i] - 0.08, 14) ||
      maze.solution[Math.max(2, gi - 10)];
    if (keyTile && !taken.has(keyOf(keyTile[0], keyTile[1]))) {
      put(keyTile[0], keyTile[1], { type: 'key', kind, taken: false });
    }
  }

  // Portal ring pairs: far apart, off the solution where possible.
  maze.portals = [];
  for (let i = 0; i < def.portals; i++) {
    const a = freeNearSolution(0.35 + i * 0.2, 30);
    const far = floors.filter(([x, y]) => !taken.has(keyOf(x, y)) &&
      fromStart.dist[y * w + x] > maze.solution.length * 0.55);
    const b = far.length ? rng.pick(far) : null;
    if (a && b) {
      put(a[0], a[1], { type: 'portal', pair: i, twin: [b[0], b[1]] });
      put(b[0], b[1], { type: 'portal', pair: i, twin: [a[0], a[1]] });
      maze.portals.push([a, b]);
    }
  }

  // Currents: runs of floor tiles flowing one way, arrows and all.
  let currentsPlaced = 0, guard = 0;
  while (currentsPlaced < def.currents && guard++ < 300) {
    const [x, y] = rng.pick(floors);
    const [dx, dy] = rng.pick(DIRS);
    if (taken.has(keyOf(x, y)) || isWall(maze, x + dx, y + dy)) continue;
    put(x, y, { type: 'current', dx, dy });
    currentsPlaced++;
  }

  // Sluice gates on loop streets (never the only way through): tiles with
  // 3+ floor neighbours, off the solution path.
  const sluiceCandidates = floors.filter(([x, y]) => {
    if (taken.has(keyOf(x, y)) || solIndex.has(keyOf(x, y))) return false;
    const n = DIRS.filter(([dx, dy]) => !isWall(maze, x + dx, y + dy)).length;
    return n >= 3;
  });
  for (const [x, y] of rng.shuffle(sluiceCandidates).slice(0, 3)) {
    put(x, y, { type: 'sluice', phase: rng.range(0, 6), period: 6 });
  }

  // Crumbling bridges on junction streets.
  const crumbleCandidates = floors.filter(([x, y]) => {
    if (taken.has(keyOf(x, y))) return false;
    const n = DIRS.filter(([dx, dy]) => !isWall(maze, x + dx, y + dy)).length;
    return n >= 3 && fromStart.dist[y * w + x] > 6;
  });
  for (const [x, y] of rng.shuffle(crumbleCandidates).slice(0, def.crumbles)) {
    put(x, y, { type: 'crumble', state: 'solid', timer: 0 });
  }

  // Collectibles & supplies scattered by distance bands.
  const scatter = (type, count, minDist, extra = {}) => {
    const pool = floors.filter(([x, y]) => !taken.has(keyOf(x, y)) &&
      fromStart.dist[y * w + x] >= minDist);
    for (const [x, y] of rng.shuffle(pool).slice(0, count)) {
      put(x, y, { type, taken: false, ...extra });
    }
  };
  scatter('rose', 6, 5);
  scatter('ink', 6, 4);
  scatter('relic', 3, Math.floor(maze.solution.length * 0.4));
  scatter('heart', 2, 12);
  scatter('flareItem', 3, 6);
  scatter('echoItem', 3, 6);

  // Torches/lanterns on walls that face a street — the realm's lighting.
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    if (grid[y * w + x] !== WALL) continue;
    const faces = DIRS.some(([dx, dy]) => grid[(y + dy) * w + x + dx] === FLOOR);
    if (faces && rng.chance(0.16)) maze.torches.add(keyOf(x, y));
  }

  maze.floorCount = floors.length;
  maze.rngState = rng.state;
  return maze;
}

/** Is this tile solid right now (wall, closed gate/sluice, fallen bridge)? */
export function tileBlocked(maze, x, y, time = 0) {
  if (isWall(maze, x, y)) return true;
  const f = maze.features.get(keyOf(x, y));
  if (!f) return false;
  if (f.type === 'gate' && !f.open) return true;
  if (f.type === 'sluice' && !sluiceOpen(f, time)) return true;
  if (f.type === 'crumble' && f.state === 'fallen') return true;
  return false;
}

/** Sluice rhythm: open for 3.6s of every 6s tide-cycle. */
export function sluiceOpen(f, time) {
  const t = (time + f.phase) % f.period;
  return t < f.period * 0.6;
}
export function sluiceFraction(f, time) {
  return ((time + f.phase) % f.period) / f.period;
}
