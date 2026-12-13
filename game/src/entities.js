// entities.js — ink-blot wardens with five readable AI states
// (patrol / chase / search / stunned / flee, BFS pathfinding, state label
// rendered above each warden) and the ghost-replay cartographer.

import { bfsField, pathFromField, tileBlocked, floorTiles, DIRS, isWall } from './maze.js';
import { Rng, dist } from './rng.js';

export const WARDEN_STATES = {
  patrol:  { label: 'PATROL',  color: '#9fd8c9', icon: '◐' },
  chase:   { label: 'CHASE!',  color: '#ff6b6b', icon: '◉' },
  search:  { label: 'SEARCH?', color: '#ffd98a', icon: '◎' },
  stunned: { label: 'STUNNED', color: '#c9b8ff', icon: '✦' },
  flee:    { label: 'FLEE!',   color: '#8fd8ff', icon: '≫' },
};

/** Line of sight through streets (sampled ray, walls block). */
export function hasLineOfSight(maze, ax, ay, bx, by) {
  const steps = Math.ceil(dist(ax, ay, bx, by) * 4);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const x = Math.floor(ax + (bx - ax) * t);
    const y = Math.floor(ay + (by - ay) * t);
    if (isWall(maze, x, y)) return false;
  }
  return true;
}

export class Warden {
  constructor(x, y, rng, maze) {
    this.x = x + 0.5;
    this.y = y + 0.5;
    this.home = [x, y];
    this.state = 'patrol';
    this.path = [];
    this.pathI = 0;
    this.repathTimer = rng.range(0, 0.4);
    this.stunTimer = 0;
    this.fleeTimer = 0;
    this.searchTimer = 0;
    this.lastSeen = null;
    this.waypoints = [];
    this.waypointI = 0;
    this.wobbleSeed = rng.range(0, Math.PI * 2);
    this.alerted = false;
    // Patrol waypoints: a few streets around home, reachable by BFS.
    const field = bfsField(maze, x, y);
    const candidates = floorTiles(maze).filter(([tx, ty]) => {
      const d = field.dist[ty * maze.w + tx];
      return d >= 5 && d <= 14;
    });
    this.waypoints = rng.shuffle(candidates).slice(0, 4);
    if (!this.waypoints.length) this.waypoints = [[x, y]];
  }

  get tileX() { return Math.floor(this.x); }
  get tileY() { return Math.floor(this.y); }

  setPathTo(maze, tx, ty, time) {
    const field = bfsField(maze, this.tileX, this.tileY,
      (x, y) => tileBlocked(maze, x, y, time) && !(x === tx && y === ty));
    this.path = pathFromField(maze, field, tx, ty);
    this.pathI = this.path.length > 1 ? 1 : 0;
  }

  stun(seconds) {
    this.stunTimer = Math.max(this.stunTimer, seconds);
    this.state = 'stunned';
    this.path = [];
  }

  frighten(seconds) {
    if (this.stunTimer > 0) return;
    this.fleeTimer = Math.max(this.fleeTimer, seconds);
    this.state = 'flee';
  }

  /**
   * Advance one tick. `world` = { maze, time, player, onAlert, onCatch }.
   * State machine:
   *   stunned — timer, then search
   *   flee    — run from the player (flare / relic aura), then search
   *   chase   — player seen within sight radius + line of sight
   *   search  — go to last-seen street, look around, give up to patrol
   *   patrol  — walk the waypoint circuit
   */
  update(dt, world) {
    const { maze, time, player } = world;
    const dPlayer = dist(this.x, this.y, player.x, player.y);
    const seesPlayer = dPlayer < 6.5 && hasLineOfSight(maze, this.x, this.y, player.x, player.y);

    if (this.stunTimer > 0) {
      this.stunTimer -= dt;
      this.state = 'stunned';
      if (this.stunTimer <= 0) { this.state = 'search'; this.searchTimer = 2.5; }
      return;
    }
    if (this.fleeTimer > 0) {
      this.fleeTimer -= dt;
      this.state = 'flee';
      this.repathTimer -= dt;
      if (this.repathTimer <= 0) {
        this.repathTimer = 0.5;
        // Flee: BFS field from the player, pick a reachable street far away.
        const field = bfsField(maze, Math.floor(player.x), Math.floor(player.y),
          (x, y) => tileBlocked(maze, x, y, time));
        let bestTile = null, bestScore = -1;
        for (const [tx, ty] of floorTiles(maze)) {
          const d = field.dist[ty * maze.w + tx];
          if (d < 6) continue;
          const mine = Math.abs(tx - this.tileX) + Math.abs(ty - this.tileY);
          const score = d - mine * 0.7;
          if (score > bestScore) { bestScore = score; bestTile = [tx, ty]; }
        }
        if (bestTile) this.setPathTo(maze, bestTile[0], bestTile[1], time);
      }
      this.followPath(dt, 3.4);
      if (this.fleeTimer <= 0) { this.state = 'search'; this.searchTimer = 2; }
      return;
    }

    if (seesPlayer) {
      if (this.state !== 'chase' && world.onAlert) world.onAlert(this);
      this.state = 'chase';
      this.lastSeen = [Math.floor(player.x), Math.floor(player.y)];
      this.searchTimer = 4;
    } else if (this.state === 'chase') {
      this.state = 'search';
    }

    this.repathTimer -= dt;
    if (this.state === 'chase') {
      if (this.repathTimer <= 0) {
        this.repathTimer = 0.35;
        this.setPathTo(maze, Math.floor(player.x), Math.floor(player.y), time);
      }
      this.followPath(dt, 2.55);
    } else if (this.state === 'search') {
      this.searchTimer -= dt;
      if (this.lastSeen && this.repathTimer <= 0) {
        this.repathTimer = 0.6;
        this.setPathTo(maze, this.lastSeen[0], this.lastSeen[1], time);
      }
      this.followPath(dt, 2.1);
      if (this.searchTimer <= 0) { this.state = 'patrol'; this.lastSeen = null; }
    } else { // patrol
      const wp = this.waypoints[this.waypointI % this.waypoints.length];
      if (this.tileX === wp[0] && this.tileY === wp[1]) {
        this.waypointI++;
        this.repathTimer = 0;
      } else if (this.repathTimer <= 0) {
        this.repathTimer = 0.8;
        this.setPathTo(maze, wp[0], wp[1], time);
      }
      this.followPath(dt, 1.55);
    }

    if (dPlayer < 0.62 && player.invuln <= 0 && world.onCatch) {
      world.onCatch(this);
    }
  }

  followPath(dt, speed) {
    if (this.pathI >= this.path.length) return;
    const [tx, ty] = this.path[this.pathI];
    const gx = tx + 0.5, gy = ty + 0.5;
    const dx = gx - this.x, dy = gy - this.y;
    const d = Math.hypot(dx, dy);
    const step = speed * dt;
    if (d <= step || d < 0.02) {
      this.x = gx; this.y = gy;
      this.pathI++;
    } else {
      this.x += (dx / d) * step;
      this.y += (dy / d) * step;
    }
  }
}

/** Spawn wardens on streets well away from the start, spread apart. */
export function spawnWardens(maze, count, seedString) {
  const rng = new Rng(seedString + ':wardens');
  const field = bfsField(maze, maze.start[0], maze.start[1]);
  const pool = floorTiles(maze).filter(([x, y]) => {
    const d = field.dist[y * maze.w + x];
    return d >= Math.floor(maze.solution.length * 0.3);
  });
  const shuffled = rng.shuffle(pool);
  const wardens = [];
  for (const [x, y] of shuffled) {
    if (wardens.length >= count) break;
    if (wardens.some((wd) => Math.abs(wd.home[0] - x) + Math.abs(wd.home[1] - y) < 7)) continue;
    wardens.push(new Warden(x, y, rng, maze));
  }
  return wardens;
}

/**
 * Ghost replay: the recorded best run ([t, x, y] samples) played back
 * against the clock. Also records the live run for future ghosts.
 */
export class GhostReplay {
  constructor(track = null) {
    this.track = track && track.length > 1 ? track : null;
    this.recording = [];
    this.recordTimer = 0;
    this.finished = false;
  }

  get active() { return !!this.track; }
  get bestTime() { return this.track ? this.track[this.track.length - 1][0] : null; }

  record(dt, time, x, y) {
    this.recordTimer -= dt;
    if (this.recordTimer <= 0) {
      this.recordTimer = 0.2; // 5 Hz sampling
      this.recording.push([Math.round(time * 100) / 100, Math.round(x * 100) / 100, Math.round(y * 100) / 100]);
    }
  }

  /** Interpolated ghost position at run-time t, or null. */
  positionAt(t) {
    if (!this.track) return null;
    const track = this.track;
    if (t <= track[0][0]) return { x: track[0][1], y: track[0][2], done: false };
    if (t >= track[track.length - 1][0]) {
      const last = track[track.length - 1];
      return { x: last[1], y: last[2], done: true };
    }
    // Binary search for the surrounding samples.
    let lo = 0, hi = track.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (track[mid][0] <= t) lo = mid; else hi = mid;
    }
    const [t0, x0, y0] = track[lo];
    const [t1, x1, y1] = track[hi];
    const f = t1 > t0 ? (t - t0) / (t1 - t0) : 0;
    return { x: x0 + (x1 - x0) * f, y: y0 + (y1 - y0) * f, done: false };
  }
}

/** Neighbour directions re-exported for renderers that draw currents. */
export { DIRS };
