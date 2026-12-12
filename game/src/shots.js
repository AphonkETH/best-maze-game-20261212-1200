// Screenshot poses behind ?shot=cover|play|deep|end&seed=1. Each pose plays
// the real world forward into a rich moment — chart partly filled, gold
// gate in sight, clock and steps running, a blot closing in — then freezes
// it, so the same seed always renders the same frame of the real game.

import { centerOf } from './maze.js';
import { addFloater, createWorld, refreshBlocked, revealAround } from './world.js';

function revealAlongSolution(state, fraction, radius) {
  const path = state.maze.solution;
  const upto = Math.floor(path.length * fraction);
  for (let i = 0; i <= upto; i += 2) {
    const c = centerOf(state.maze.cols, path[i]);
    revealAround(state, c.x, c.y, radius);
  }
}

function placeOnSolution(state, fraction) {
  const path = state.maze.solution;
  // Near the requested progress, but framed mid-page so the shot is rich.
  let at = Math.min(path.length - 1, Math.floor(path.length * fraction));
  let bestScore = Infinity;
  for (let i = 4; i < path.length - 4; i += 1) {
    const gy = Math.floor(path[i] / state.maze.cols);
    const score = Math.abs(i / path.length - fraction) * 2.2
      + Math.abs(gy / state.maze.rows - 0.48);
    if (score < bestScore) { bestScore = score; at = i; }
  }
  const c = centerOf(state.maze.cols, path[at]);
  state.player.x = c.x;
  state.player.y = c.y;
  state.player.cell = path[at];
  state.player.facing = -0.5;
  revealAround(state, c.x, c.y, 4.7);
  return at;
}

function placeBlotNear(state, solutionAt, offset, mode) {
  const path = state.maze.solution;
  const at = Math.max(0, Math.min(path.length - 1, solutionAt + offset));
  const c = centerOf(state.maze.cols, path[at]);
  const blot = state.blots[0];
  if (!blot) return;
  blot.x = c.x;
  blot.y = c.y;
  blot.mode = mode;
  revealAround(state, c.x, c.y, 3.4);
}

function finishPose(state, stats) {
  state.phase = 'play';
  state.introT = 3;
  state.animT = 12.34;
  state.time = stats.time;
  state.steps = stats.steps;
  state.score = stats.score;
  state.player.hearts = stats.hearts;
  state.player.keys = stats.keys;
  state.player.flares = stats.flares;
  state.player.roses = stats.roses;
  state.marrow = stats.marrow;
  state.marrowT = 99;
  state.events = [];
  return state;
}

/** Build the frozen scene for a named shot. Returns {state, screen, ...}. */
export function setupShot(name, seed) {
  const progress = {
    unlocked: 4, totalScore: 2840,
    best: { 0: { time: 68, stars: 3 }, 1: { time: 97, stars: 2 } },
  };
  if (name === 'end') {
    const state = createWorld(4, seed);
    revealAlongSolution(state, 1, 6);
    placeOnSolution(state, 0.97);
    state.phase = 'won';
    state.animT = 12.34;
    state.time = 214.6;
    state.steps = 287;
    state.score = 1640;
    state.player.roses = 11;
    state.marrow = 'Marrow: "Charted. Sealed. Yours. Curse you, well done."';
    state.result = {
      won: true, stars: 3, score: 1640, timeBonus: 524, chartBonus: 271,
      total: 2435, time: 214.6, steps: 287, roses: 11, chartedPct: 0.9,
    };
    progress.totalScore = 6215;
    return { state, screen: 'result', progress, campaignDone: true };
  }
  if (name === 'deep') {
    const state = createWorld(4, seed);
    revealAlongSolution(state, 0.78, 2.5);
    const at = placeOnSolution(state, 0.62);
    placeBlotNear(state, at, 7, 'chase');
    if (state.blots[1]) {
      const path = state.maze.solution;
      const c = centerOf(state.maze.cols, path[Math.max(0, at - 9)]);
      state.blots[1].x = c.x; state.blots[1].y = c.y; state.blots[1].mode = 'chase';
      revealAround(state, c.x, c.y, 3.2);
    }
    const exitC = centerOf(state.maze.cols, state.maze.exit);
    revealAround(state, exitC.x, exitC.y, 3.4);
    addFloater(state, state.player.x, state.player.y - 42, 'CHART FRAGMENT  +150 — MAP REVEALED', '#175263');
    finishPose(state, {
      time: 171.4, steps: 224, score: 1180, hearts: 2, keys: 1, flares: 3, roses: 9,
      marrow: 'Marrow: "North is a rumor here. The gold gate is not."',
    });
    return { state, screen: 'play', progress, campaignDone: false };
  }
  if (name === 'play') {
    const state = createWorld(2, seed);
    revealAlongSolution(state, 0.52, 2.2);
    const at = placeOnSolution(state, 0.48);
    placeBlotNear(state, at, -8, 'patrol');
    const exitC = centerOf(state.maze.cols, state.maze.exit);
    revealAround(state, exitC.x, exitC.y, 3.2);
    addFloater(state, state.player.x, state.player.y - 42, 'BRASS KEY  +50', '#7a4d12');
    finishPose(state, {
      time: 92.7, steps: 121, score: 720, hearts: 3, keys: 1, flares: 2, roses: 5,
      marrow: 'Marrow: "Brass! The ink-gates respect brass."',
    });
    return { state, screen: 'play', progress, campaignDone: false };
  }
  // cover: Depth IV, gate opened, exit beacon charted, blot closing in.
  const state = createWorld(3, seed);
  revealAlongSolution(state, 0.68, 2.2);
  const at = placeOnSolution(state, 0.6);
  for (const gate of state.maze.gates) { gate.open = true; gate.swing = 1; }
  refreshBlocked(state);
  for (const key of state.maze.keys) key.taken = true;
  placeBlotNear(state, at, 5, 'chase');
  const exitC = centerOf(state.maze.cols, state.maze.exit);
  revealAround(state, exitC.x, exitC.y, 4);
  state.clickPath = state.maze.solution
    .slice(at + 1, at + 9)
    .map((cell) => centerOf(state.maze.cols, cell));
  addFloater(state, state.player.x, state.player.y - 42, 'COMPASS ROSE  +100', '#7a4d12');
  finishPose(state, {
    time: 118.4, steps: 156, score: 890, hearts: 3, keys: 1, flares: 3, roses: 7,
    marrow: 'Marrow: "Gold! The gate out. Do not dawdle now."',
  });
  return { state, screen: 'play', progress, campaignDone: false };
}
