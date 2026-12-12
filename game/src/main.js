// The Sunken Atlas — main loop and screen flow.
// Title page -> five charted depths -> results, with progress (unlocked
// depths, best times, stars, atlas score) kept between visits.

import { AtlasAudio } from './audio.js';
import { buttonRects, drawIntro, drawPause, drawResult, drawTitle, drawTopBar, hitButton } from './hud.js';
import { Input } from './input.js';
import { drawSidebar } from './minimap.js';
import { drawWorld } from './render.js';
import { setupShot } from './shots.js';
import { VIEW, createWorld, orderMoveTo, throwFlare, tryOpenGateNear, updateWorld } from './world.js';
import { DEPTHS } from './levels.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
canvas.width = VIEW.width;
canvas.height = VIEW.height;

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seedParam = Number(params.get('seed'));

function loadProgress() {
  const fresh = { unlocked: 0, totalScore: 0, best: {} };
  try {
    const raw = window.localStorage.getItem('sunken-atlas-progress');
    if (!raw) return fresh;
    const parsed = JSON.parse(raw);
    return {
      unlocked: Math.min(DEPTHS.length - 1, parsed.unlocked || 0),
      totalScore: parsed.totalScore || 0,
      best: parsed.best || {},
    };
  } catch (err) {
    return fresh;
  }
}

function saveProgress() {
  try {
    window.localStorage.setItem('sunken-atlas-progress', JSON.stringify(game.progress));
  } catch (err) {
    // Private browsing: the atlas simply forgets between visits.
  }
}

const game = {
  screen: 'title', // title | play | result
  paused: false,
  help: false,
  selected: 0,
  seed: Number.isFinite(seedParam) && seedParam > 0 ? seedParam : 1,
  runSeed: 1,
  state: null,
  progress: loadProgress(),
  campaignDone: false,
  audio: new AtlasAudio(),
  titleT: 0,
  scoredDepth: -1,
};
game.selected = Math.min(game.progress.unlocked, DEPTHS.length - 1);

function startDepth(depthIndex) {
  game.runSeed = game.seed + depthIndex * 101;
  game.state = createWorld(depthIndex, game.runSeed);
  game.screen = 'play';
  game.paused = false;
  game.help = false;
  game.campaignDone = false;
  game.scoredDepth = -1;
  status.textContent = DEPTHS[depthIndex].name + '. Find the gold gate out.';
}

function recordResult() {
  const state = game.state;
  if (!state || !state.result || game.scoredDepth === state.depthIndex) return;
  game.scoredDepth = state.depthIndex;
  if (!state.result.won) return;
  const best = game.progress.best[state.depthIndex];
  if (!best || state.result.time < best.time) {
    game.progress.best[state.depthIndex] = { time: Math.round(state.result.time), stars: state.result.stars };
  } else if (state.result.stars > best.stars) {
    best.stars = state.result.stars;
  }
  game.progress.unlocked = Math.max(game.progress.unlocked, Math.min(DEPTHS.length - 1, state.depthIndex + 1));
  game.progress.totalScore += state.result.total;
  game.campaignDone = state.depthIndex === DEPTHS.length - 1;
  saveProgress();
}

function drainEvents() {
  const audio = game.audio;
  for (const event of game.state.events) {
    if (typeof audio[event] === 'function') audio[event]();
    if (event === 'exitSeen') status.textContent = 'The gold gate is charted. Follow the compass needle.';
    if (event === 'win' || event === 'lose') {
      recordResult();
      game.screen = 'result';
    }
  }
  game.state.events = [];
}

function worldPoint(x, y) {
  const cam = game.state.camera || { x: 0, y: 0 };
  return { x: x + cam.x, y: y + cam.y };
}

const input = new Input(canvas, {
  onGesture() { game.audio.unlock(); },
  onKey(code) {
    if (code === 'KeyM') {
      const muted = game.audio.toggleMute();
      status.textContent = muted ? 'Sound off.' : 'Sound on.';
      return;
    }
    if (game.screen === 'title') {
      if (code === 'Enter' || code === 'Space') startDepth(game.selected);
      if (code === 'ArrowRight' || code === 'KeyD') {
        game.selected = Math.min(game.progress.unlocked, game.selected + 1);
      }
      if (code === 'ArrowLeft' || code === 'KeyA') game.selected = Math.max(0, game.selected - 1);
      const digit = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5'].indexOf(code);
      if (digit >= 0 && digit <= game.progress.unlocked) { game.selected = digit; startDepth(digit); }
      return;
    }
    if (game.screen === 'result') {
      if (code === 'Enter' || code === 'Space') advanceFromResult();
      if (code === 'Escape') game.screen = 'title';
      return;
    }
    // In a depth.
    if (code === 'KeyP' || code === 'Escape') {
      if (game.help) game.help = false;
      else game.paused = !game.paused;
    }
    if (code === 'KeyH') game.help = !game.help;
    if (code === 'KeyR') startDepth(game.state.depthIndex);
    if (game.paused || game.help) return;
    if (game.state.phase === 'intro' && (code === 'Space' || code === 'Enter')) {
      game.state.phase = 'play';
      return;
    }
    if (code === 'Space') tryOpenGateNear(game.state);
    if (code === 'KeyF' || code === 'KeyQ') {
      const point = worldPoint(input.mouse.x, input.mouse.y);
      throwFlare(game.state, point.x, point.y);
    }
  },
  onClick(x, y, button) {
    const rects = buttonRects();
    if (game.screen === 'title') {
      for (let i = 0; i < rects.depths.length; i += 1) {
        if (hitButton(rects.depths[i], x, y) && i <= game.progress.unlocked) {
          if (game.selected === i) startDepth(i);
          else game.selected = i;
          return;
        }
      }
      if (hitButton(rects.start, x, y)) startDepth(game.selected);
      return;
    }
    if (game.screen === 'result') {
      if (hitButton(rects.next, x, y)) advanceFromResult();
      else if (hitButton(rects.menu, x, y)) game.screen = 'title';
      return;
    }
    if (game.paused || game.help) { game.paused = false; game.help = false; return; }
    if (game.state.phase === 'intro') { game.state.phase = 'play'; return; }
    if (x >= VIEW.playWidth) return; // sidebar is for reading, not walking
    const point = worldPoint(x, y);
    if (button === 2) throwFlare(game.state, point.x, point.y);
    else orderMoveTo(game.state, point.x, point.y);
  },
});

function advanceFromResult() {
  const state = game.state;
  if (game.campaignDone) { game.screen = 'title'; return; }
  if (state.result.won && state.depthIndex < DEPTHS.length - 1) startDepth(state.depthIndex + 1);
  else if (state.result.won) { game.campaignDone = true; }
  else startDepth(state.depthIndex);
}

// Screenshot poses freeze a real moment of the game for the dossier.
if (shotName) {
  const pose = setupShot(shotName, game.seed);
  game.state = pose.state;
  game.screen = pose.screen;
  game.progress = pose.progress;
  game.campaignDone = pose.campaignDone;
}

let lastTime = performance.now();
function frame(now) {
  const dt = Math.min(0.033, (now - lastTime) / 1000);
  lastTime = now;
  game.titleT += dt;

  if (game.screen === 'title') {
    drawTitle(ctx, game.progress, game.selected, input.mouse, game.titleT);
  } else {
    if (!shotName && game.screen === 'play' && !game.paused && !game.help) {
      updateWorld(game.state, dt, input.intention());
      drainEvents();
    } else if (!shotName && game.screen === 'result') {
      updateWorld(game.state, dt, null);
      game.state.events = [];
    }
    game.audio.updateMusic(dt, game.screen === 'play' && !game.paused);
    if (game.screen === 'result') {
      drawResult(ctx, game.state, game.progress, input.mouse, game.titleT, game.campaignDone);
    } else {
      drawWorld(ctx, game.state);
      drawSidebar(ctx, game.state, game.progress);
      drawTopBar(ctx, game.state);
      if (game.state.phase === 'intro') drawIntro(ctx, game.state);
      if (game.paused || game.help) drawPause(ctx, game.help);
    }
  }
  window.requestAnimationFrame(frame);
}
window.requestAnimationFrame(frame);

// A small handle for automated play-testing in a headless browser.
window.__sunkenAtlas = game;
