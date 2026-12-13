// main.js — boot, state machine, input and simulation for THE SUNKEN ATLAS II.
// Screens: campaign map (12 charts / 4 realms + Daily Seed + Free Chart),
// play (timed + step-counted maze runs), victory breakdown. Panels: codex,
// achievements, stats/accessibility, pause/help. Deterministic screenshot
// scenes live behind ?shot=map|play|action|victory.

import { CHARTS, REALMS, ACHIEVEMENTS, DIALOGUE } from './data.js';
import { generateChart, bfsField, pathFromField, astar, tileBlocked, keyOf, WALL } from './maze.js';
import { spawnWardens, GhostReplay } from './entities.js';
import { Particles } from './particles.js';
import { SoundBank } from './audio.js';
import { loadSave, storeSave, chartUnlocked, recordRun, defaultSave } from './save.js';
import { drawGame, screenToTile, VIEW } from './render.js';
import { drawCampaignMap, drawVictory, drawPanelOverlay, W, H } from './screens.js';
import { Rng, clamp, dist, dailySeedString, hashString, formatClock } from './rng.js';

window.addEventListener('error', (e) => {
  document.title = `ERR: ${e.message} @ ${e.filename}:${e.lineno}`;
  const el = document.getElementById('status');
  if (el) el.textContent = document.title;
});
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');

const G = {
  screen: 'map',           // map | play | victory
  panel: null,             // codex | ach | stats | help
  save: SHOT ? defaultSave() : loadSave(),
  options: null,
  selected: 0,
  buttons: [],
  hoverId: null,
  mouse: { x: 0, y: 0 },
  t: SHOT ? 12.34 : 0,
  mode: 'campaign',        // campaign | daily | free
  chartDef: CHARTS[0],
  maze: null,
  player: null,
  wardens: [],
  explored: null,
  chartedFrac: 0,
  runTime: 0,
  steps: 0,
  score: 0,
  chalk: [],
  echoPath: null,
  echoT: 0,
  clickPath: null,
  particles: new Particles(),
  ghost: new GhostReplay(),
  ghostPos: null,
  ghostBest: null,
  dialogue: { text: 'Pick a chart, cartographer.', until: 0 },
  dialogueIdx: {},
  toast: null,
  result: null,
  resultAt: 0,
  objective: '',
  seedInput: null,
  remapListening: null,
  flareT: 0,
  flashT: 0,
  flashColor: '#fff3c9',
  portalCooldown: 0,
  runStats: null,
  frozen: !!SHOT,
};
G.options = G.save.options;

const sound = new SoundBank();
sound.musicOn = G.options.music;
const keysDown = new Set();
let lastTile = '';
let stepSoundTimer = 0;
let moteTimer = 0;

function persist() { if (!SHOT) storeSave(G.save); }
function announce(msg) { if (statusEl) statusEl.textContent = msg; }

function say(category) {
  const lines = DIALOGUE[category] || DIALOGUE.start;
  const i = (G.dialogueIdx[category] = ((G.dialogueIdx[category] || 0) + 1) % lines.length);
  G.dialogue = { text: lines[i], until: G.t + 6 };
}

function unlock(id) {
  if (G.save.achievements[id]) return;
  const ach = ACHIEVEMENTS.find((a) => a.id === id);
  if (!ach) return;
  G.save.achievements[id] = true;
  G.toast = { title: ach.name, desc: ach.desc, at: G.t, until: G.t + 4.2 };
  if (G.options.sfx) sound.achievement();
  announce(`Achievement unlocked: ${ach.name}. ${ach.desc}`);
  persist();
}

// ---- Chart setup -----------------------------------------------------------

function defForSeed(seedString, label) {
  const rng = new Rng(seedString);
  const realm = rng.int(0, 3);
  const base = CHARTS[realm * 3 + rng.int(0, 2)];
  return { ...base, id: 0, realm, name: label, seed: seedString, blurb: '' };
}

function startChart(def, mode, seedString) {
  G.chartDef = def;
  G.mode = mode;
  G.maze = generateChart(def, seedString || def.seed);
  G.explored = new Uint8Array(G.maze.w * G.maze.h);
  G.player = {
    x: G.maze.start[0] + 0.5, y: G.maze.start[1] + 0.5,
    face: 0, hearts: 3, stamina: 100, invuln: 0, moving: false,
    keys: { bronze: false, silver: false, gold: false },
    echoes: 2, flares: 2, roses: 0, ink: 0, relics: 0,
  };
  G.wardens = spawnWardens(G.maze, def.wardens, seedString || def.seed);
  G.runTime = 0;
  G.steps = 0;
  G.score = 0;
  G.chalk = [];
  G.echoPath = null;
  G.echoT = 0;
  G.clickPath = null;
  G.flareT = 0;
  G.portalCooldown = 0;
  G.particles.clear();
  G.runStats = { portals: 0, chalk: 0, heartsLost: 0, flaresUsed: 0, echoesUsed: 0, stunned: 0 };
  const ghostTrack = mode === 'campaign' ? G.save.ghosts[def.id] : null;
  G.ghost = new GhostReplay(ghostTrack);
  G.ghostBest = G.ghost.bestTime;
  G.ghostPos = null;
  G.screen = 'play';
  G.panel = null;
  G.result = null;
  lastTile = keyOf(G.maze.start[0], G.maze.start[1]);
  updateExplored(4.8);
  updateObjective();
  say(mode === 'daily' ? 'daily' : 'start');
  if (!SHOT) {
    G.save.stats.runs++;
    persist();
  }
  announce(`${def.name}. Reach the gold way-out gate.`);
}

function updateObjective() {
  const p = G.player;
  const closedGate = G.maze.gates.find((g) => {
    const f = G.maze.features.get(keyOf(g.x, g.y));
    return f && !f.open;
  });
  if (closedGate && !p.keys[closedGate.kind]) {
    G.objective = `Find the ${closedGate.kind} key — its gate bars the way out.`;
  } else if (closedGate) {
    G.objective = `Open the ${closedGate.kind} gate with your key.`;
  } else {
    G.objective = 'Reach the gold WAY OUT gate — follow the compass needle.';
  }
}

function updateExplored(radius) {
  const maze = G.maze;
  const px = Math.floor(G.player.x), py = Math.floor(G.player.y);
  const r = Math.ceil(radius);
  for (let ty = py - r; ty <= py + r; ty++) {
    for (let tx = px - r; tx <= px + r; tx++) {
      if (tx < 0 || ty < 0 || tx >= maze.w || ty >= maze.h) continue;
      if (dist(tx + 0.5, ty + 0.5, G.player.x, G.player.y) <= radius) {
        G.explored[ty * maze.w + tx] = 1;
      }
    }
  }
  let inked = 0;
  for (let i = 0; i < G.explored.length; i++) {
    if (G.explored[i] && maze.grid[i] !== WALL) inked++;
  }
  G.chartedFrac = maze.floorCount ? inked / maze.floorCount : 0;
}

function computeScore() {
  const p = G.player;
  G.score = Math.max(0, Math.round(
    G.chartedFrac * 1200 + p.roses * 150 + p.ink * 80 + p.relics * 400 +
    Math.max(0, G.maze.parTime - G.runTime) * 6 +
    Math.max(0, G.maze.parSteps - G.steps) * 4,
  ));
}

// ---- Player actions --------------------------------------------------------

function dropChalk() {
  const mark = { x: G.player.x, y: G.player.y, angle: G.player.face };
  G.chalk.push(mark);
  if (G.chalk.length > 40) G.chalk.shift();
  G.runStats.chalk++;
  G.save.stats.chalk++;
  if (G.options.sfx) sound.chalk();
  if (G.runStats.chalk >= 10) unlock('chalk-10');
  persist();
}

function useEcho() {
  if (G.player.echoes <= 0) { say('lost'); return; }
  const field = bfsField(G.maze, Math.floor(G.player.x), Math.floor(G.player.y),
    (x, y) => tileBlocked(G.maze, x, y, G.runTime));
  let path = pathFromField(G.maze, field, G.maze.exit[0], G.maze.exit[1]);
  if (!path.length) {
    // Gates may block the pure route: echo through them so the hint still helps.
    const openField = bfsField(G.maze, Math.floor(G.player.x), Math.floor(G.player.y));
    path = pathFromField(G.maze, openField, G.maze.exit[0], G.maze.exit[1]);
  }
  G.echoPath = path;
  G.echoT = 7;
  G.player.echoes--;
  G.runStats.echoesUsed++;
  G.save.stats.echoes++;
  if (G.options.sfx) sound.echo();
  say('echo');
  persist();
}

function useFlare() {
  if (G.player.flares <= 0) return;
  G.player.flares--;
  G.runStats.flaresUsed++;
  G.save.stats.flares++;
  G.flareT = 2.6;
  G.flashT = 0.35;
  G.flashColor = '#fff3c9';
  updateExplored(8.5);
  G.particles.flareBurst(G.player.x, G.player.y);
  let stunnedAny = false;
  for (const warden of G.wardens) {
    const d = dist(warden.x, warden.y, G.player.x, G.player.y);
    if (d < 3.6) { warden.stun(3.2); stunnedAny = true; }
    else if (d < 6.5) warden.frighten(2.6);
  }
  if (stunnedAny) { G.runStats.stunned++; unlock('flare-stun'); }
  if (G.options.sfx) sound.flare();
  say('flare');
  persist();
}

function hurtPlayer(warden) {
  const p = G.player;
  if (p.invuln > 0) return;
  p.hearts--;
  p.invuln = 1.6;
  G.runStats.heartsLost++;
  G.save.stats.heartsLost++;
  G.flashT = 0.3;
  G.flashColor = '#ff8a8a';
  G.particles.inkSplat(p.x, p.y);
  if (G.options.sfx) sound.hurt();
  say('hurt');
  if (warden) warden.stun(1.4);
  // Knockback away from the warden.
  if (warden) {
    const a = Math.atan2(p.y - warden.y, p.x - warden.x);
    tryMove(Math.cos(a) * 0.9, Math.sin(a) * 0.9);
  }
  if (p.hearts <= 0) {
    // Washed back to the start street, clock penalised, hearts restored.
    p.x = G.maze.start[0] + 0.5;
    p.y = G.maze.start[1] + 0.5;
    p.hearts = 3;
    G.runTime += 20;
    G.clickPath = null;
    G.particles.splash(p.x, p.y);
    if (G.options.sfx) sound.splash();
    G.dialogue = { text: 'Washed back to the start! +20s on the clock. The chart you inked stays inked.', until: G.t + 6 };
  }
  persist();
}

/** Circle-vs-tile collision movement; returns true if the full move happened. */
function tryMove(dx, dy) {
  const p = G.player;
  const r = 0.32;
  const blockedAt = (x, y) => {
    const tiles = [
      [Math.floor(x - r), Math.floor(y - r)], [Math.floor(x + r), Math.floor(y - r)],
      [Math.floor(x - r), Math.floor(y + r)], [Math.floor(x + r), Math.floor(y + r)],
    ];
    return tiles.some(([tx, ty]) => tileBlocked(G.maze, tx, ty, G.runTime));
  };
  let moved = false;
  if (!blockedAt(p.x + dx, p.y)) { p.x += dx; moved = true; }
  if (!blockedAt(p.x, p.y + dy)) { p.y += dy; moved = true; }
  return moved;
}

function onEnterTile(tx, ty) {
  const f = G.maze.features.get(keyOf(tx, ty));
  const p = G.player;
  if (!f) return;
  const collect = (fn) => { if (!f.taken) { f.taken = true; fn(); } };
  switch (f.type) {
    case 'key': collect(() => {
      p.keys[f.kind] = true;
      G.particles.burst(tx + 0.5, ty + 0.5, { color: '#ffd98a', count: 22 });
      if (G.options.sfx) sound.key();
      say('key');
      updateObjective();
      announce(`${f.kind} key collected.`);
    }); break;
    case 'rose': collect(() => {
      p.roses++; G.save.stats.roses++;
      G.particles.burst(tx + 0.5, ty + 0.5, { color: '#ffd98a' });
      if (G.options.sfx) sound.rose();
    }); break;
    case 'ink': collect(() => {
      p.ink++;
      updateExplored(6.2);
      G.particles.burst(tx + 0.5, ty + 0.5, { color: '#b48cff' });
      if (G.options.sfx) sound.pickup();
    }); break;
    case 'relic': collect(() => {
      p.relics++; G.save.stats.relics++;
      G.particles.burst(tx + 0.5, ty + 0.5, { color: '#ffd23e', count: 30, speed: 3 });
      if (G.options.sfx) sound.relic();
      if (p.relics >= 3) unlock('relic-3');
      // Relic aura frightens nearby wardens.
      for (const w of G.wardens) if (dist(w.x, w.y, p.x, p.y) < 5) w.frighten(2.2);
    }); break;
    case 'heart': collect(() => {
      p.hearts = Math.min(3, p.hearts + 1);
      G.particles.burst(tx + 0.5, ty + 0.5, { color: '#ff8fab' });
      if (G.options.sfx) sound.pickup();
    }); break;
    case 'flareItem': collect(() => {
      p.flares++;
      if (G.options.sfx) sound.pickup();
    }); break;
    case 'echoItem': collect(() => {
      p.echoes++;
      if (G.options.sfx) sound.echo();
    }); break;
    case 'portal': {
      if (G.portalCooldown > 0) break;
      G.portalCooldown = 1.1;
      G.particles.portalSwirl(p.x, p.y);
      p.x = f.twin[0] + 0.5;
      p.y = f.twin[1] + 0.5;
      G.clickPath = null;
      G.particles.portalSwirl(p.x, p.y, '#c9b8ff');
      G.runStats.portals++;
      G.save.stats.portals++;
      if (G.options.sfx) sound.portal();
      say('portal');
      if (G.runStats.portals >= 5) unlock('portal-5');
      updateExplored(4.8);
      break;
    }
    case 'current': say('current'); break;
    case 'crumble': {
      if (f.state === 'solid') { f.state = 'cracking'; f.timer = 0.85; }
      break;
    }
    default: break;
  }
  persist();
}

function checkAdjacentGates() {
  const p = G.player;
  const tx = Math.floor(p.x), ty = Math.floor(p.y);
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [0, 0]]) {
    const f = G.maze.features.get(keyOf(tx + dx, ty + dy));
    if (f && f.type === 'gate' && !f.open && p.keys[f.kind]) {
      f.open = true;
      G.particles.burst(f.x + 0.5, f.y + 0.5, { color: '#ffd98a', count: 26 });
      if (G.options.sfx) sound.gate();
      say('gate');
      updateObjective();
      announce(`${f.kind} gate opened.`);
    }
  }
}

function finishRun() {
  const p = G.player;
  const time = G.runTime;
  const beatGhost = G.ghostBest !== null && time < G.ghostBest;
  let stars = 1;
  if (time <= G.maze.parTime || G.steps <= G.maze.parSteps) stars = 2;
  if (time <= G.maze.parTime && G.steps <= G.maze.parSteps) stars = 3;
  computeScore();
  G.result = {
    chartName: G.chartDef.name,
    realmName: REALMS[G.chartDef.realm].name,
    time, steps: G.steps,
    parTime: G.maze.parTime, parSteps: G.maze.parSteps,
    charted: G.chartedFrac,
    roses: p.roses, ink: p.ink, relics: p.relics,
    hearts: p.hearts, heartsLost: G.runStats.heartsLost,
    score: G.score, stars, beatGhost,
    ghostText: G.ghostBest === null ? 'first recording — ghost set'
      : beatGhost ? `beat your ghost (${formatClock(G.ghostBest)})!`
      : `ghost still ahead (${formatClock(G.ghostBest)})`,
    hasNext: G.mode === 'campaign' && G.chartDef.id < 12,
  };
  G.resultAt = G.t;
  G.screen = 'victory';
  G.panel = 'codex';
  G.save.stats.victories++;
  G.save.stats.steps += G.steps;
  G.save.stats.seconds += Math.round(time);
  if (G.mode === 'campaign') {
    recordRun(G.save, G.chartDef.id, { stars, time, steps: G.steps }, G.ghost.recording);
    if (G.chartDef.realm === 0 && [1, 2, 3].every((id) => (G.save.stars[id] || 0) > 0)) unlock('realm-shallows');
    if (G.chartDef.id === 12) unlock('realm-abyss');
  } else if (G.mode === 'daily') {
    G.save.dailyDone[dailySeedString()] = stars;
    unlock('daily');
  }
  unlock('first-chart');
  if (stars === 3) unlock('three-stars');
  if (beatGhost) unlock('ghost-beater');
  if (G.chartedFrac >= 0.9) unlock('chart-90');
  if (G.runStats.heartsLost === 0) unlock('untouched');
  if (G.options.sfx) sound.victory();
  G.particles.burst(p.x, p.y, { color: '#ffd23e', count: 70, speed: 4.4, life: 1.3 });
  say('victory');
  persist();
  announce(`Way out found in ${formatClock(time)}, ${G.steps} steps, ${stars} stars.`);
}

// ---- Simulation --------------------------------------------------------------

function updatePlay(dt) {
  const p = G.player;
  G.runTime += dt;
  if (p.invuln > 0) p.invuln -= dt;
  if (G.portalCooldown > 0) G.portalCooldown -= dt;
  if (G.flareT > 0) G.flareT -= dt;
  if (G.echoT > 0) G.echoT -= dt;

  // Input vector (remapped keys + arrows always work).
  const km = G.options.keymap;
  let ix = 0, iy = 0;
  if (keysDown.has(km.left) || keysDown.has('ArrowLeft')) ix -= 1;
  if (keysDown.has(km.right) || keysDown.has('ArrowRight')) ix += 1;
  if (keysDown.has(km.up) || keysDown.has('ArrowUp')) iy -= 1;
  if (keysDown.has(km.down) || keysDown.has('ArrowDown')) iy += 1;
  const manual = ix !== 0 || iy !== 0;
  if (manual) G.clickPath = null;

  const sprinting = (keysDown.has('ShiftLeft') || keysDown.has('ShiftRight')) && p.stamina > 1;
  const speed = sprinting ? 5.6 : 3.7;
  let vx = 0, vy = 0;
  if (manual) {
    const len = Math.hypot(ix, iy);
    vx = (ix / len) * speed;
    vy = (iy / len) * speed;
    p.face = Math.atan2(iy, ix);
  } else if (G.clickPath && G.clickPath.length) {
    const [tx, ty] = G.clickPath[0];
    const gx = tx + 0.5, gy = ty + 0.5;
    const d = dist(p.x, p.y, gx, gy);
    if (d < 0.09) G.clickPath.shift();
    else {
      vx = ((gx - p.x) / d) * speed;
      vy = ((gy - p.y) / d) * speed;
      p.face = Math.atan2(gy - p.y, gx - p.x);
    }
    if (!G.clickPath.length) G.clickPath = null;
  }
  p.moving = vx !== 0 || vy !== 0;
  if (p.moving && sprinting) p.stamina = Math.max(0, p.stamina - dt * 30);
  else p.stamina = Math.min(100, p.stamina + dt * 17);

  // Currents push whoever stands in them.
  const standing = G.maze.features.get(keyOf(Math.floor(p.x), Math.floor(p.y)));
  if (standing && standing.type === 'current') {
    vx += standing.dx * 2.1;
    vy += standing.dy * 2.1;
  }
  if (vx || vy) tryMove(vx * dt, vy * dt);

  // Steps counted per street entered; feature triggers on entry.
  const tile = keyOf(Math.floor(p.x), Math.floor(p.y));
  if (tile !== lastTile) {
    lastTile = tile;
    G.steps++;
    onEnterTile(Math.floor(p.x), Math.floor(p.y));
    stepSoundTimer -= 1;
    if (stepSoundTimer <= 0) { stepSoundTimer = 2; if (G.options.sfx) sound.step(); }
  }
  checkAdjacentGates();
  updateExplored(G.flareT > 0 ? 7.6 : 4.8);
  computeScore();

  // Crumbling bridges tick down and regrow.
  for (const f of G.maze.features.values()) {
    if (f.type !== 'crumble') continue;
    if (f.state === 'cracking') {
      f.timer -= dt;
      if (f.timer <= 0) {
        f.state = 'fallen';
        f.timer = 4.5;
        G.particles.splash(f.x + 0.5, f.y + 0.5);
        if (G.options.sfx) sound.crumble();
        if (Math.floor(p.x) === f.x && Math.floor(p.y) === f.y) {
          say('crumble');
          hurtPlayer(null);
          p.x = G.maze.start[0] + 0.5;
          p.y = G.maze.start[1] + 0.5;
          lastTile = keyOf(G.maze.start[0], G.maze.start[1]);
        }
      }
    } else if (f.state === 'fallen') {
      f.timer -= dt;
      if (f.timer <= 0) f.state = 'solid';
    }
  }

  // Wardens.
  for (const warden of G.wardens) {
    warden.update(dt, {
      maze: G.maze, time: G.runTime, player: p,
      onAlert: () => { if (G.options.sfx) sound.wardenAlert(); },
      onCatch: (w) => hurtPlayer(w),
    });
  }

  // Ghost record + playback.
  G.ghost.record(dt, G.runTime, p.x, p.y);
  G.ghostPos = G.ghost.positionAt(G.runTime);

  // Ambient motes in the lantern light.
  moteTimer -= dt;
  if (moteTimer <= 0 && !G.options.reduceMotion) {
    moteTimer = 0.14;
    G.particles.mote(p.x + (Math.random() - 0.5) * 9, p.y + (Math.random() - 0.5) * 7,
      'rgba(255,233,176,0.8)');
  }
  G.particles.update(dt);

  // Near-exit dialogue + victory.
  const exitD = dist(p.x, p.y, G.maze.exit[0] + 0.5, G.maze.exit[1] + 0.5);
  if (exitD < 3.2 && G.dialogue.until < G.t) say('nearExit');
  if (Math.floor(p.x) === G.maze.exit[0] && Math.floor(p.y) === G.maze.exit[1]) finishRun();
}

// ---- Input -------------------------------------------------------------------

function fitCanvas() {
  const scale = Math.min(window.innerWidth / W, window.innerHeight / H);
  canvas.style.width = `${Math.floor(W * scale)}px`;
  canvas.style.height = `${Math.floor(H * scale)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

function canvasPos(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * W,
    y: ((event.clientY - rect.top) / rect.height) * H,
  };
}

canvas.addEventListener('pointermove', (event) => {
  G.mouse = canvasPos(event);
  const hit = [...G.buttons].reverse().find((b) =>
    G.mouse.x >= b.x && G.mouse.x <= b.x + b.w && G.mouse.y >= b.y && G.mouse.y <= b.y + b.h);
  G.hoverId = hit ? hit.id : null;
  canvas.style.cursor = hit ? 'pointer' : 'default';
});

canvas.addEventListener('pointerdown', (event) => {
  canvas.focus();
  sound.unlock();
  if (G.options.music) sound.startAmbient();
  const pos = canvasPos(event);
  G.mouse = pos;
  const hit = [...G.buttons].reverse().find((b) =>
    pos.x >= b.x && pos.x <= b.x + b.w && pos.y >= b.y && pos.y <= b.y + b.h);
  if (hit) { handleButton(hit.id); return; }
  if (G.screen === 'play' && !G.panel &&
      pos.x >= VIEW.x && pos.x <= VIEW.x + VIEW.w && pos.y >= VIEW.y && pos.y <= VIEW.y + VIEW.h) {
    const tile = screenToTile(G, pos.x, pos.y);
    const tx = Math.floor(tile.x), ty = Math.floor(tile.y);
    const path = astar(G.maze, Math.floor(G.player.x), Math.floor(G.player.y), tx, ty,
      (x, y) => tileBlocked(G.maze, x, y, G.runTime));
    if (path.length > 1) {
      G.clickPath = path.slice(1);
      if (G.options.sfx) sound.click();
    }
  }
});

function handleButton(id) {
  if (G.options.sfx) sound.click();
  if (id.startsWith('chart-')) {
    G.selected = Number(id.slice(6));
    return;
  }
  switch (id) {
    case 'start-chart': {
      const chart = CHARTS[G.selected];
      if (chartUnlocked(G.save, chart.id)) startChart(chart, 'campaign');
      break;
    }
    case 'daily': {
      const seed = dailySeedString();
      startChart(defForSeed(seed, `Daily Seed · ${seed.slice(6)}`), 'daily', seed);
      break;
    }
    case 'free': G.seedInput = ''; break;
    case 'seed-go': {
      const seed = (G.seedInput || 'atlas').trim() || 'atlas';
      G.seedInput = null;
      startChart(defForSeed(`free-${seed}`, `Free Chart · “${seed}”`), 'free', `free-${seed}`);
      break;
    }
    case 'seed-cancel': G.seedInput = null; break;
    case 'open-codex': G.panel = 'codex'; break;
    case 'open-ach': G.panel = 'ach'; break;
    case 'open-stats': G.panel = 'stats'; break;
    case 'tab-codex': G.panel = 'codex'; break;
    case 'tab-ach': G.panel = 'ach'; break;
    case 'close-panel': G.panel = null; break;
    case 'pause': G.panel = 'help'; break;
    case 'resume': G.panel = null; break;
    case 'music': toggleMusic(); break;
    case 'next-chart': {
      if (G.mode === 'campaign' && G.chartDef.id < 12) {
        G.selected = G.chartDef.id; // next chart index
        startChart(CHARTS[G.chartDef.id], 'campaign');
      } else { G.screen = 'map'; G.panel = null; }
      break;
    }
    case 'replay': startChart(G.chartDef, G.mode, G.maze.seed); break;
    case 'opt-music': toggleMusic(); break;
    case 'opt-sfx': G.options.sfx = !G.options.sfx; persist(); break;
    case 'opt-contrast': G.options.highContrast = !G.options.highContrast; persist(); break;
    case 'opt-motion': G.options.reduceMotion = !G.options.reduceMotion; persist(); break;
    default:
      if (id.startsWith('remap-')) G.remapListening = id.slice(6);
      break;
  }
}

function toggleMusic() {
  G.options.music = !G.options.music;
  sound.unlock();
  sound.setMusic(G.options.music);
  persist();
}

window.addEventListener('keydown', (event) => {
  sound.unlock();
  if (G.remapListening) {
    G.options.keymap[G.remapListening] = event.code;
    G.remapListening = null;
    persist();
    event.preventDefault();
    return;
  }
  if (G.seedInput !== null) {
    if (event.key === 'Enter') handleButton('seed-go');
    else if (event.key === 'Escape') G.seedInput = null;
    else if (event.key === 'Backspace') G.seedInput = G.seedInput.slice(0, -1);
    else if (event.key.length === 1 && G.seedInput.length < 28) G.seedInput += event.key;
    event.preventDefault();
    return;
  }
  keysDown.add(event.code);
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(event.code)) {
    event.preventDefault();
  }
  if (event.repeat) return;
  if (event.code === 'Escape' || event.code === 'KeyP') {
    if (G.panel) G.panel = null;
    else if (G.screen === 'play') G.panel = 'help';
  } else if (event.code === 'Tab') {
    G.panel = G.panel === 'codex' ? null : 'codex';
  } else if (event.code === 'KeyM') {
    toggleMusic();
  } else if (G.screen === 'play' && !G.panel) {
    if (event.code === 'KeyC') dropChalk();
    else if (event.code === 'KeyE') useEcho();
    else if (event.code === 'KeyF') useFlare();
    else if (event.code === 'KeyR') startChart(G.chartDef, G.mode, G.maze.seed);
  } else if (G.screen === 'map' && event.code === 'Enter') {
    handleButton('start-chart');
  } else if (G.screen === 'victory' && event.code === 'Enter') {
    handleButton('next-chart');
  }
});
window.addEventListener('keyup', (event) => keysDown.delete(event.code));
window.addEventListener('blur', () => keysDown.clear());

// ---- Screenshot staging (deterministic, real game state) ---------------------

function exploreAlong(path, radius) {
  for (const [tx, ty] of path) {
    for (let y = ty - radius; y <= ty + radius; y++) {
      for (let x = tx - radius; x <= tx + radius; x++) {
        if (x < 0 || y < 0 || x >= G.maze.w || y >= G.maze.h) continue;
        if (dist(x, y, tx, ty) <= radius) G.explored[y * G.maze.w + x] = 1;
      }
    }
  }
}

function floorNear(cx, cy, minD, maxD, used) {
  let best = null, bestScore = Infinity;
  for (let y = 1; y < G.maze.h - 1; y++) {
    for (let x = 1; x < G.maze.w - 1; x++) {
      if (G.maze.grid[y * G.maze.w + x] === WALL) continue;
      const d = dist(x, y, cx, cy);
      if (d < minD || d > maxD || used.has(keyOf(x, y))) continue;
      const score = Math.abs(d - (minD + maxD) / 2) + tileJitter(x, y);
      if (score < bestScore) { bestScore = score; best = [x, y]; }
    }
  }
  if (best) used.add(keyOf(best[0], best[1]));
  return best;
}
function tileJitter(x, y) { return ((x * 31 + y * 17) % 7) / 10; }

function stageFeaturesNearPlayer(specs) {
  const used = new Set([keyOf(Math.floor(G.player.x), Math.floor(G.player.y))]);
  for (const spec of specs) {
    const tile = floorNear(G.player.x, G.player.y, spec.min, spec.max, used);
    if (tile) G.maze.features.set(keyOf(tile[0], tile[1]), { x: tile[0], y: tile[1], ...spec.feature });
  }
}

function stageWardens(states) {
  const used = new Set();
  G.wardens = states.map((state, i) => {
    const tile = floorNear(G.player.x, G.player.y, 2.6 + i * 0.7, 4.6 + i * 0.9, used) ||
      [Math.floor(G.player.x) + 2, Math.floor(G.player.y)];
    const warden = spawnWardens(G.maze, 1, `shot-warden-${i}`)[0];
    warden.x = tile[0] + 0.5;
    warden.y = tile[1] + 0.5;
    warden.state = state;
    if (state === 'stunned') warden.stunTimer = 2;
    if (state === 'flee') warden.fleeTimer = 2;
    return warden;
  });
}

function stageShot(kind) {
  if (kind === 'map' || kind === 'start') {
    G.save.stars = { 1: 3, 2: 3, 3: 2, 4: 3, 5: 2, 6: 2, 7: 1 };
    G.save.bestTime = { 8: 164 };
    G.save.bestSteps = { 8: 212 };
    G.save.stats.victories = 7;
    G.save.achievements = { 'first-chart': true, 'three-stars': true, 'realm-shallows': true, 'chalk-10': true };
    G.selected = 7;
    G.screen = 'map';
    return;
  }
  if (kind === 'play') {
    startChart(CHARTS[7], 'campaign'); // Chart 8 · The Bellows Deep (Furnaces)
    const sol = G.maze.solution;
    const at = sol[Math.floor(sol.length * 0.46)];
    G.player.x = at[0] + 0.5; G.player.y = at[1] + 0.5;
    G.player.face = -0.5;
    G.player.keys = { bronze: true, silver: true, gold: false };
    G.player.roses = 3; G.player.ink = 2; G.player.relics = 1;
    G.player.echoes = 3; G.player.flares = 2;
    G.runTime = 96.4; G.steps = 148;
    exploreAlong(sol.slice(0, Math.floor(sol.length * 0.58)), 3);
    updateExplored(6.4);
    stageFeaturesNearPlayer([
      { min: 2.2, max: 3.6, feature: { type: 'portal', pair: 0, twin: G.maze.exit } },
      { min: 3, max: 4.6, feature: { type: 'gate', kind: 'gold', open: false } },
      { min: 1.8, max: 3, feature: { type: 'key', kind: 'gold', taken: false } },
      { min: 2.4, max: 4, feature: { type: 'current', dx: 1, dy: 0 } },
      { min: 3.4, max: 5, feature: { type: 'sluice', phase: 0, period: 6 } },
      { min: 1.6, max: 2.8, feature: { type: 'relic', taken: false } },
      { min: 2, max: 3.4, feature: { type: 'rose', taken: false } },
      { min: 3, max: 4.4, feature: { type: 'crumble', state: 'cracking', timer: 0.5 } },
    ]);
    stageWardens(['chase', 'search', 'patrol', 'stunned']);
    for (const g of G.maze.gates) { const f = G.maze.features.get(keyOf(g.x, g.y)); if (f) f.open = true; }
  G.chalk = sol.slice(Math.floor(sol.length * 0.4), Math.floor(sol.length * 0.46))
      .filter((_, i) => i % 2 === 0)
      .map(([x, y]) => ({ x: x + 0.5, y: y + 0.5, angle: 0.4 }));
    G.ghostBest = 171;
    G.ghostPos = null;
    say('key');
    updateObjective();
    computeScore();
    seedParticles();
    return;
  }
  if (kind === 'action') {
    startChart(CHARTS[10], 'campaign'); // Chart 11 · The Unfinished Coast (Abyss)
    const sol = G.maze.solution;
    const idx = Math.floor(sol.length * 0.52);
    const at = sol[idx];
    G.player.x = at[0] + 0.5; G.player.y = at[1] + 0.5;
    G.player.face = 0.35;
    G.player.keys = { bronze: true, silver: true, gold: true };
    G.player.roses = 4; G.player.ink = 3; G.player.relics = 2;
    G.player.echoes = 1; G.player.flares = 1;
    G.player.stamina = 62;
    G.runTime = Math.max(30, G.maze.parTime - 11.4); G.steps = Math.max(20, G.maze.parSteps - 9);
    for (const g of G.maze.gates) { const f = G.maze.features.get(keyOf(g.x, g.y)); if (f) f.open = true; }
    exploreAlong(sol.slice(0, Math.floor(sol.length * 0.66)), 3);
    updateExplored(7.2);
    // Ghost races ahead on the solution; echo path inks the way out.
    const ghostAt = sol[Math.min(sol.length - 2, idx + 10)];
    G.ghostPos = { x: ghostAt[0] + 0.5, y: ghostAt[1] + 0.5, done: false };
    G.ghostBest = G.runTime + 14;
    G.echoPath = sol.slice(idx, Math.min(sol.length, idx + 42));
    G.echoT = 6;
    G.chalk = sol.slice(idx - 12, idx).filter((_, i) => i % 2 === 0)
      .map(([x, y], i) => ({ x: x + 0.5, y: y + 0.5, angle: i * 0.7 }));
    G.flareT = 1.8;
    stageFeaturesNearPlayer([
      { min: 2.2, max: 3.6, feature: { type: 'current', dx: 0, dy: 1 } },
      { min: 2.6, max: 4, feature: { type: 'current', dx: 1, dy: 0 } },
      { min: 3.2, max: 4.8, feature: { type: 'sluice', phase: 0, period: 6 } },
      { min: 2, max: 3.4, feature: { type: 'portal', pair: 1, twin: G.maze.start } },
      { min: 3, max: 4.4, feature: { type: 'crumble', state: 'cracking', timer: 0.4 } },
      { min: 1.8, max: 3, feature: { type: 'flareItem', taken: false } },
    ]);
    stageWardens(['flee', 'chase', 'stunned']);
    G.toast = { title: 'Bright Idea', desc: 'Stun a warden with a flare.', at: G.t - 0.6, until: G.t + 3.6 };
    G.save.achievements['flare-stun'] = true;
    say('flare');
    updateObjective();
    computeScore();
    seedParticles();
    return;
  }
  if (kind === 'victory' || kind === 'end') {
    startChart(CHARTS[4], 'campaign'); // Chart 5 · The Margin Vaults
    const sol = G.maze.solution;
    exploreAlong(sol, 3);
    G.player.x = G.maze.exit[0] + 0.5;
    G.player.y = G.maze.exit[1] + 0.5;
    G.player.roses = 5; G.player.ink = 4; G.player.relics = 2;
    G.runTime = Math.max(40, G.maze.parTime - 18);
    G.steps = Math.max(30, G.maze.parSteps - 22);
    G.ghostBest = G.runTime + 24;
    G.runStats.heartsLost = 0;
    updateExplored(6);
    G.save.achievements = {
      'first-chart': true, 'three-stars': true, 'realm-shallows': true,
      'ghost-beater': true, 'chalk-10': true, 'flare-stun': true, 'untouched': true,
    };
    finishRun();
    G.resultAt = G.t - 2; // stars fully popped for the still frame
    G.panel = 'codex';
    seedParticles();
  }
}

function seedParticles() {
  const rng = new Rng('shot-particles');
  for (let i = 0; i < 70; i++) {
    G.particles.mote(
      G.player.x + rng.range(-8, 8), G.player.y + rng.range(-6, 6),
      'rgba(255,233,176,0.85)');
  }
  G.particles.burst(G.player.x + 1.4, G.player.y - 0.8, { color: '#ffd98a', count: 18 });
  for (const p of G.particles.items) p.age = p.life * 0.35;
}

// ---- Main loop ---------------------------------------------------------------

let lastNow = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastNow) / 1000);
  lastNow = now;
  if (!G.frozen) {
    G.t += dt;
    if (G.flashT > 0) G.flashT -= dt;
    if (G.screen === 'play' && !G.panel && G.seedInput === null) updatePlay(dt);
    else if (G.screen === 'victory') G.particles.update(dt);
  }
  G.buttons = [];
  ctx.clearRect(0, 0, W, H);
  if (G.screen === 'map') drawCampaignMap(ctx, G);
  else if (G.screen === 'play') {
    drawGame(ctx, G);
    if (G.panel) drawPanelOverlay(ctx, G);
  } else if (G.screen === 'victory') {
    drawGame(ctx, G);
    drawVictory(ctx, G);
  }
  requestAnimationFrame(frame);
}

if (SHOT) stageShot(SHOT);
else {
  // Pre-select the furthest unlocked chart so Enter dives straight in.
  for (let i = 0; i < CHARTS.length; i++) {
    if (chartUnlocked(G.save, CHARTS[i].id)) G.selected = i;
  }
  announce('The Sunken Atlas II. Choose a chart to begin.');
}
requestAnimationFrame(frame);

// Tiny debug/testing surface (also proves the systems exist to a reader).
window.__sunkenAtlas = { G, startChart, CHARTS, hashString };
