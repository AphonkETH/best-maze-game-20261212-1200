// render.js — the drowned streets themselves: textured stone-and-water tiles,
// lantern fog-of-war over a filling ink chart, wardens with readable state
// labels, portal rings, currents, sluices, the gold way-out beacon, ghost,
// chalk, echo paths, particles, and the full HUD (top bar, sidebar chart,
// compass, inventory, Mara's dialogue, toast).

import { REALMS, KEY_COLORS, GUIDE_NAME } from './data.js';
import { WALL, keyOf, sluiceOpen, sluiceFraction } from './maze.js';
import { WARDEN_STATES } from './entities.js';
import {
  panel, text, wrappedText, button, meter, drawHeart, drawKey, drawCompassRose,
  roundRect, statePill, FONT_TITLE,
} from './ui.js';
import { drawBackdrop, drawGuidePortrait, W, H } from './screens.js';
import { tileHash, clamp, formatTime, formatClock, dist } from './rng.js';

export const VIEW = { x: 16, y: 78, w: 848, h: 640 };
export const SIDE = { x: 880, y: 78, w: 384, h: 640 };
export const TILE = 46;

function reg(G, id, x, y, w, h) {
  G.buttons.push({ id, x, y, w, h });
  return G.hoverId === id;
}

export function cameraFor(G) {
  const maze = G.maze;
  const vw = VIEW.w / TILE, vh = VIEW.h / TILE;
  const cx = clamp(G.player.x - vw / 2, 0, Math.max(0, maze.w - vw));
  const cy = clamp(G.player.y - vh / 2, 0, Math.max(0, maze.h - vh));
  return { x: maze.w <= vw ? (maze.w - vw) / 2 : cx, y: maze.h <= vh ? (maze.h - vh) / 2 : cy };
}

export function tileToScreen(G, tx, ty) {
  const cam = cameraFor(G);
  return { x: VIEW.x + (tx - cam.x) * TILE, y: VIEW.y + (ty - cam.y) * TILE };
}
export function screenToTile(G, sx, sy) {
  const cam = cameraFor(G);
  return { x: cam.x + (sx - VIEW.x) / TILE, y: cam.y + (sy - VIEW.y) / TILE };
}

export function drawGame(ctx, G) {
  drawBackdrop(ctx, G, G.chartDef.realm);
  drawTopBar(ctx, G);
  drawWorld(ctx, G);
  drawSidebar(ctx, G);
  drawBottomBar(ctx, G);
  if (G.toast && G.t < G.toast.until) drawToast(ctx, G);
  if (G.flashT > 0) {
    ctx.save();
    ctx.globalAlpha = Math.min(0.55, G.flashT * 1.4);
    ctx.fillStyle = G.flashColor || '#fff3c9';
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }
}

function drawTopBar(ctx, G) {
  panel(ctx, 16, 12, W - 32, 56, { fill: 'rgba(6,22,30,0.94)' });
  drawCompassRose(ctx, 52, 40, 20, Math.atan2(G.maze.exit[1] + 0.5 - G.player.y, G.maze.exit[0] + 0.5 - G.player.x) + Math.PI / 2);
  text(ctx, G.mode === 'campaign' ? `CHART ${G.chartDef.id} · ${G.chartDef.name}` : G.chartDef.name,
    84, 34, { size: 19, font: FONT_TITLE, weight: '700', color: '#ffeec2' });
  text(ctx, `${REALMS[G.chartDef.realm].name} — ${REALMS[G.chartDef.realm].biome}`,
    84, 56, { size: 11.5, color: '#b9d2c6' });
  const stats = [
    ['TIME', formatTime(G.runTime), `par ${formatClock(G.maze.parTime)}`, G.runTime <= G.maze.parTime],
    ['STEPS', String(G.steps), `par ${G.maze.parSteps}`, G.steps <= G.maze.parSteps],
    ['SCORE', G.score.toLocaleString('en-US'), `${Math.round(G.chartedFrac * 100)}% inked`, true],
  ];
  stats.forEach(([label, value, sub, good], i) => {
    const bx = 560 + i * 150;
    text(ctx, label, bx, 30, { size: 10.5, weight: '700', color: '#ffd98a', spacing: 1.5 });
    text(ctx, value, bx, 56, { size: 22, font: FONT_TITLE, weight: '700', color: good ? '#fff6dd' : '#ffb59d' });
    text(ctx, sub, bx + 86, 56, { size: 11.5, color: '#b9d2c6' });
  });
  for (let i = 0; i < 3; i++) drawHeart(ctx, 1036 + i * 34, 38, 12, i < G.player.hearts);
  let hover = reg(G, 'pause', 1146, 22, 48, 36);
  button(ctx, 1146, 22, 48, 36, '❚❚', { hover });
  hover = reg(G, 'music', 1202, 22, 48, 36);
  button(ctx, 1202, 22, 48, 36, G.options.music ? '♪' : '∅', { hover, active: G.options.music });
}

function drawWorld(ctx, G) {
  const maze = G.maze;
  const pal = REALMS[G.chartDef.realm].palette;
  const cam = cameraFor(G);
  ctx.save();
  roundRect(ctx, VIEW.x, VIEW.y, VIEW.w, VIEW.h, 14);
  ctx.clip();
  ctx.fillStyle = pal.deep;
  ctx.fillRect(VIEW.x, VIEW.y, VIEW.w, VIEW.h);
  const x0 = Math.max(0, Math.floor(cam.x) - 1), x1 = Math.min(maze.w - 1, Math.ceil(cam.x + VIEW.w / TILE) + 1);
  const y0 = Math.max(0, Math.floor(cam.y) - 1), y1 = Math.min(maze.h - 1, Math.ceil(cam.y + VIEW.h / TILE) + 1);
  const lanternR = 5.6 * G.options.lantern + (G.flareT > 0 ? 3.2 : 0);
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      const sx = VIEW.x + (tx - cam.x) * TILE;
      const sy = VIEW.y + (ty - cam.y) * TILE;
      const d = dist(tx + 0.5, ty + 0.5, G.player.x, G.player.y);
      const explored = G.explored[ty * maze.w + tx] === 1;
      if (!explored && d > lanternR) { drawFogTile(ctx, G, pal, tx, ty, sx, sy); continue; }
      if (maze.grid[ty * maze.w + tx] === WALL) drawWallTile(ctx, G, pal, tx, ty, sx, sy);
      else drawFloorTile(ctx, G, pal, tx, ty, sx, sy);
      const feature = maze.features.get(keyOf(tx, ty));
      if (feature) drawFeature(ctx, G, feature, sx, sy);
      if (tx === maze.exit[0] && ty === maze.exit[1]) drawExitGate(ctx, G, sx, sy);
      if (tx === maze.start[0] && ty === maze.start[1]) drawStartMark(ctx, sx, sy);
      if (d > lanternR) {
        ctx.fillStyle = G.options.highContrast ? 'rgba(2,6,10,0.62)' : 'rgba(3,10,16,0.46)';
        ctx.fillRect(sx, sy, TILE, TILE);
      } else if (d > lanternR * 0.62) {
        ctx.fillStyle = `rgba(3,10,16,${0.30 * (d / lanternR - 0.62) / 0.38})`;
        ctx.fillRect(sx, sy, TILE, TILE);
      }
    }
  }
  drawEchoPath(ctx, G, cam);
  drawChalkMarks(ctx, G, cam);
  drawClickPath(ctx, G, cam);
  if (G.ghostPos) drawGhost(ctx, G, cam);
  for (const warden of G.wardens) drawWarden(ctx, G, warden, cam);
  drawPlayer(ctx, G, cam);
  ctx.save();
  ctx.translate(VIEW.x - cam.x * TILE, VIEW.y - cam.y * TILE);
  G.particles.draw(ctx, TILE);
  ctx.restore();
  const pp = tileToScreen(G, G.player.x, G.player.y);
  const glow = ctx.createRadialGradient(pp.x, pp.y, 10, pp.x, pp.y, TILE * (lanternR + 1.2));
  glow.addColorStop(0, 'rgba(255,226,160,0.20)');
  glow.addColorStop(0.55, 'rgba(255,226,160,0.07)');
  glow.addColorStop(1, 'rgba(255,226,160,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(VIEW.x, VIEW.y, VIEW.w, VIEW.h);
  const vig = ctx.createRadialGradient(pp.x, pp.y, TILE * 3.2, VIEW.x + VIEW.w / 2, VIEW.y + VIEW.h / 2, VIEW.w * 0.72);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, G.options.highContrast ? 'rgba(0,0,0,0.66)' : 'rgba(0,0,0,0.48)');
  ctx.fillStyle = vig;
  ctx.fillRect(VIEW.x, VIEW.y, VIEW.w, VIEW.h);
  const exitScreen = tileToScreen(G, maze.exit[0] + 0.5, maze.exit[1] + 0.5);
  const beamGrad = ctx.createLinearGradient(0, VIEW.y, 0, exitScreen.y);
  beamGrad.addColorStop(0, 'rgba(255,210,62,0)');
  beamGrad.addColorStop(1, 'rgba(255,210,62,0.34)');
  ctx.fillStyle = beamGrad;
  ctx.fillRect(exitScreen.x - 13, VIEW.y, 26, Math.max(0, exitScreen.y - VIEW.y));
  if (exitScreen.x < VIEW.x + 30 || exitScreen.x > VIEW.x + VIEW.w - 30 ||
      exitScreen.y < VIEW.y + 30 || exitScreen.y > VIEW.y + VIEW.h - 30) {
    const ax = clamp(exitScreen.x, VIEW.x + 34, VIEW.x + VIEW.w - 34);
    const ay = clamp(exitScreen.y, VIEW.y + 34, VIEW.y + VIEW.h - 34);
    const ang = Math.atan2(exitScreen.y - ay, exitScreen.x - ax);
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(ang);
    ctx.fillStyle = '#ffd23e';
    ctx.shadowColor = '#ffd23e'; ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.moveTo(16, 0); ctx.lineTo(-8, -10); ctx.lineTo(-3, 0); ctx.lineTo(-8, 10);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    text(ctx, 'WAY OUT', ax, ay + 26, { size: 10.5, weight: '700', color: '#ffd23e', align: 'center', shadow: true });
  }
  ctx.restore();
  roundRect(ctx, VIEW.x, VIEW.y, VIEW.w, VIEW.h, 14);
  ctx.strokeStyle = 'rgba(214,178,106,0.9)';
  ctx.lineWidth = 2;
  ctx.stroke();
}

function drawFogTile(ctx, G, pal, tx, ty, sx, sy) {
  const h1 = tileHash(tx, ty, G.chartDef.id);
  ctx.fillStyle = G.options.highContrast ? '#0a1420' : pal.fog;
  ctx.fillRect(sx, sy, TILE, TILE);
  ctx.save();
  ctx.beginPath(); ctx.rect(sx, sy, TILE, TILE); ctx.clip();
  ctx.strokeStyle = 'rgba(190,220,230,0.13)';
  ctx.lineWidth = 1.1;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(sx + TILE * (0.2 + h1 * 0.6), sy + TILE * (0.25 + tileHash(tx, ty, i + 4) * 0.5),
      8 + i * 11 + h1 * 6, Math.PI * (0.1 + h1), Math.PI * (1.1 + h1));
    ctx.stroke();
  }
  if (h1 > 0.82) {
    ctx.fillStyle = 'rgba(10,16,28,0.5)';
    ctx.beginPath();
    ctx.ellipse(sx + TILE * h1, sy + TILE * (1 - h1), 9 + h1 * 8, 6 + h1 * 5, h1 * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  if (h1 > 0.93) {
    text(ctx, '?', sx + TILE / 2, sy + TILE / 2 + 6, {
      size: 17, font: FONT_TITLE, weight: '700', color: 'rgba(220,235,240,0.28)', align: 'center',
    });
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.22)';
  ctx.strokeRect(sx + 0.5, sy + 0.5, TILE - 1, TILE - 1);
  ctx.restore();
}

function drawFloorTile(ctx, G, pal, tx, ty, sx, sy) {
  const h1 = tileHash(tx, ty, 101), h2 = tileHash(tx, ty, 202);
  ctx.fillStyle = (tx + ty) % 2 === 0 ? pal.floor : pal.floorAlt;
  ctx.fillRect(sx, sy, TILE, TILE);
  ctx.strokeStyle = 'rgba(0,0,0,0.28)';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(sx + 1.5, sy + 1.5, TILE - 3, TILE - 3);
  ctx.strokeStyle = 'rgba(255,255,255,0.09)';
  ctx.beginPath();
  ctx.moveTo(sx + 2, sy + TILE - 3); ctx.lineTo(sx + 2, sy + 2); ctx.lineTo(sx + TILE - 3, sy + 2);
  ctx.stroke();
  if (h1 > 0.42) {
    const px = sx + TILE * (0.28 + h2 * 0.44), py = sy + TILE * (0.3 + h1 * 0.4);
    ctx.fillStyle = pal.waterLight;
    ctx.globalAlpha = 0.5;
    ctx.beginPath();
    ctx.ellipse(px, py, TILE * (0.2 + h2 * 0.16), TILE * (0.11 + h1 * 0.08), h1 * 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    if (!G.options.reduceMotion) {
      const phase = (G.t * 0.55 + h1 * 2) % 1;
      ctx.strokeStyle = `rgba(220,245,255,${0.34 * (1 - phase)})`;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.ellipse(px, py, 3 + phase * TILE * 0.3, 2 + phase * TILE * 0.16, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  if (h2 > 0.68) {
    ctx.strokeStyle = 'rgba(0,0,0,0.32)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    let cx = sx + TILE * h1, cy = sy + 5;
    ctx.moveTo(cx, cy);
    for (let i = 0; i < 3; i++) {
      cx += (tileHash(tx, ty, 300 + i) - 0.5) * 16;
      cy += TILE / 3.4;
      ctx.lineTo(cx, cy);
    }
    ctx.stroke();
  }
  if (h1 < 0.3) {
    ctx.strokeStyle = pal.plant;
    ctx.globalAlpha = 0.75;
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const bx = sx + 8 + h2 * (TILE - 16) + i * 5;
      const sway = G.options.reduceMotion ? 0 : Math.sin(G.t * 1.7 + tx + i) * 2.4;
      ctx.beginPath();
      ctx.moveTo(bx, sy + TILE - 5);
      ctx.quadraticCurveTo(bx + sway, sy + TILE - 15, bx + sway * 1.7, sy + TILE - 22 - h1 * 14);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
}

function drawWallTile(ctx, G, pal, tx, ty, sx, sy) {
  const h1 = tileHash(tx, ty, 404);
  const belowFloor = ty + 1 < G.maze.h && G.maze.grid[(ty + 1) * G.maze.w + tx] !== WALL;
  const grad = ctx.createLinearGradient(sx, sy, sx, sy + TILE);
  grad.addColorStop(0, pal.wallLight);
  grad.addColorStop(0.5, pal.wall);
  grad.addColorStop(1, pal.wallDark);
  ctx.fillStyle = grad;
  ctx.fillRect(sx, sy, TILE, TILE);
  ctx.strokeStyle = pal.mortar;
  ctx.lineWidth = 1.4;
  const rows = 3;
  for (let r = 0; r < rows; r++) {
    const ry = sy + (r * TILE) / rows;
    ctx.beginPath(); ctx.moveTo(sx, ry); ctx.lineTo(sx + TILE, ry); ctx.stroke();
    const offset = (r % 2) * TILE * 0.5 + h1 * 6;
    for (let jx = -1; jx < 3; jx++) {
      const jxx = sx + ((jx * TILE * 0.5 + offset) % TILE);
      ctx.beginPath();
      ctx.moveTo(jxx, ry); ctx.lineTo(jxx, ry + TILE / rows);
      ctx.stroke();
    }
  }
  if (h1 > 0.55) {
    ctx.fillStyle = 'rgba(0,0,0,0.20)';
    ctx.beginPath();
    ctx.ellipse(sx + TILE * h1, sy + TILE * (1 - h1), TILE * 0.3, TILE * 0.2, h1 * 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(245,240,220,0.5)';
  for (let i = 0; i < 4; i++) {
    const bx = sx + 5 + tileHash(tx, ty, 500 + i) * (TILE - 10);
    const by = sy + 5 + tileHash(tx, ty, 600 + i) * (TILE - 10);
    ctx.beginPath(); ctx.arc(bx, by, 1.4 + tileHash(tx, ty, 700 + i) * 1.6, 0, Math.PI * 2); ctx.fill();
  }
  if (h1 < 0.34) {
    ctx.fillStyle = pal.coral;
    ctx.globalAlpha = 0.85;
    for (let i = 0; i < 5; i++) {
      const cx = sx + 9 + tileHash(tx, ty, 800 + i) * (TILE - 18);
      const cy = sy + TILE - 7 - tileHash(tx, ty, 900 + i) * 9;
      ctx.beginPath(); ctx.arc(cx, cy, 2.6 + tileHash(tx, ty, 950 + i) * 2.4, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  ctx.fillStyle = 'rgba(255,244,200,0.30)';
  ctx.fillRect(sx, sy, TILE, 3);
  if (belowFloor) {
    const sh = ctx.createLinearGradient(0, sy + TILE, 0, sy + TILE + 13);
    sh.addColorStop(0, 'rgba(0,0,0,0.42)');
    sh.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = sh;
    ctx.fillRect(sx, sy + TILE, TILE, 13);
    ctx.fillStyle = pal.wallDark;
    ctx.fillRect(sx, sy + TILE - 5, TILE, 5);
  }
  if (G.maze.torches.has(keyOf(tx, ty))) drawTorch(ctx, G, sx + TILE / 2, sy + TILE * 0.52);
}

function drawTorch(ctx, G, cx, cy) {
  const flicker = G.options.reduceMotion ? 1 : 0.86 + Math.sin(G.t * 11 + cx * 0.7) * 0.14;
  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, 58 * flicker);
  glow.addColorStop(0, 'rgba(255,205,110,0.55)');
  glow.addColorStop(0.5, 'rgba(255,160,70,0.16)');
  glow.addColorStop(1, 'rgba(255,160,70,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(cx, cy, 58 * flicker, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#4a3220';
  ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(cx, cy + 13); ctx.lineTo(cx, cy + 2); ctx.stroke();
  ctx.fillStyle = '#ff9d3c';
  ctx.beginPath();
  ctx.ellipse(cx, cy - 4, 5.4 * flicker, 9.5 * flicker, Math.sin(G.t * 7 + cx) * 0.16, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffe9a8';
  ctx.beginPath();
  ctx.ellipse(cx, cy - 2, 2.8, 5.4 * flicker, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawFeature(ctx, G, f, sx, sy) {
  const cx = sx + TILE / 2, cy = sy + TILE / 2;
  const bob = G.options.reduceMotion ? 0 : Math.sin(G.t * 2.6 + f.x * 1.3 + f.y) * 2.6;
  ctx.save();
  switch (f.type) {
    case 'key': {
      if (f.taken) break;
      const glow = ctx.createRadialGradient(cx, cy + bob, 2, cx, cy + bob, 30);
      glow.addColorStop(0, 'rgba(255,240,190,0.5)'); glow.addColorStop(1, 'rgba(255,240,190,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(cx, cy + bob, 30, 0, Math.PI * 2); ctx.fill();
      drawKey(ctx, cx, cy + bob, 17, KEY_COLORS[f.kind]);
      text(ctx, f.kind.toUpperCase(), cx, sy + TILE - 4, {
        size: 9, weight: '700', color: KEY_COLORS[f.kind], align: 'center', shadow: true,
      });
      break;
    }
    case 'gate': {
      const color = KEY_COLORS[f.kind];
      ctx.fillStyle = f.open ? 'rgba(20,16,10,0.25)' : '#2c2118';
      ctx.fillRect(sx + 2, sy + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.strokeRect(sx + 4, sy + 4, TILE - 8, TILE - 8);
      if (!f.open) {
        ctx.strokeStyle = 'rgba(230,220,200,0.75)';
        ctx.lineWidth = 3.4;
        for (let i = -1; i <= 1; i++) {
          ctx.beginPath(); ctx.moveTo(cx + i * 12, sy + 6); ctx.lineTo(cx + i * 12, sy + TILE - 6); ctx.stroke();
        }
        drawKey(ctx, cx, cy, 13, color);
      } else {
        text(ctx, 'OPEN', cx, cy + 4, { size: 10, weight: '700', color, align: 'center', shadow: true });
      }
      break;
    }
    case 'portal': {
      const spin = G.options.reduceMotion ? 0 : G.t * 2.2 + f.pair;
      const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, 34);
      glow.addColorStop(0, 'rgba(143,216,255,0.55)'); glow.addColorStop(1, 'rgba(143,216,255,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(cx, cy, 34, 0, Math.PI * 2); ctx.fill();
      for (let ring = 0; ring < 3; ring++) {
        ctx.strokeStyle = ring === 0 ? '#c9f0ff' : ring === 1 ? '#6ad6ff' : 'rgba(106,214,255,0.55)';
        ctx.lineWidth = 3.2 - ring * 0.7;
        ctx.beginPath();
        ctx.ellipse(cx, cy, 17 - ring * 4.4, 20 - ring * 4.6, 0, spin + ring, spin + ring + Math.PI * 1.55);
        ctx.stroke();
      }
      ctx.fillStyle = '#eaf9ff';
      ctx.beginPath(); ctx.arc(cx, cy, 3.4, 0, Math.PI * 2); ctx.fill();
      text(ctx, `RING ${'ABC'[f.pair] || ''}`, cx, sy + TILE - 3, {
        size: 9, weight: '700', color: '#bfeaff', align: 'center', shadow: true,
      });
      break;
    }
    case 'current': {
      ctx.fillStyle = 'rgba(120,220,255,0.20)';
      ctx.fillRect(sx + 2, sy + 2, TILE - 4, TILE - 4);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(Math.atan2(f.dy, f.dx));
      const flow = G.options.reduceMotion ? 0 : (G.t * 26 + (f.x + f.y) * 9) % 18;
      ctx.strokeStyle = 'rgba(190,240,255,0.9)';
      ctx.lineWidth = 2.6; ctx.lineCap = 'round';
      for (const off of [-11, 0, 11]) {
        const px = -14 + flow * 0.55;
        ctx.beginPath();
        ctx.moveTo(px - 8, off - 5); ctx.lineTo(px + 3, off); ctx.lineTo(px - 8, off + 5);
        ctx.stroke();
      }
      ctx.restore();
      break;
    }
    case 'sluice': {
      const open = sluiceOpen(f, G.runTime);
      const frac = sluiceFraction(f, G.runTime);
      ctx.fillStyle = open ? 'rgba(30,60,50,0.35)' : '#24333a';
      ctx.fillRect(sx + 2, sy + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = '#8fd8c9';
      ctx.lineWidth = 2.4;
      ctx.strokeRect(sx + 4, sy + 4, TILE - 8, TILE - 8);
      const bars = open ? 0.22 : 1;
      ctx.strokeStyle = 'rgba(220,245,240,0.85)';
      ctx.lineWidth = 3.6;
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(cx + i * 12, sy + 6);
        ctx.lineTo(cx + i * 12, sy + 6 + (TILE - 12) * bars);
        ctx.stroke();
      }
      const lamp = open ? (frac > 0.5 ? '#ffb35c' : '#5ce08a') : '#ff6b6b';
      ctx.fillStyle = lamp;
      ctx.shadowColor = lamp; ctx.shadowBlur = 9;
      ctx.beginPath(); ctx.arc(cx, sy + 10, 4.6, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;
      text(ctx, open ? 'SLUICE OPEN' : 'SLUICE SHUT', cx, sy + TILE - 4, {
        size: 8.5, weight: '700', color: lamp, align: 'center', shadow: true,
      });
      break;
    }
    case 'crumble': {
      if (f.state === 'fallen') {
        ctx.fillStyle = '#04101c';
        ctx.fillRect(sx + 2, sy + 2, TILE - 4, TILE - 4);
        ctx.strokeStyle = 'rgba(140,200,230,0.5)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(cx, cy, TILE * 0.32, TILE * 0.2, 0, 0, Math.PI * 2);
        ctx.stroke();
        text(ctx, 'DEEP', cx, cy + 4, { size: 9, weight: '700', color: '#8fd8ff', align: 'center' });
      } else {
        ctx.fillStyle = f.state === 'cracking' ? '#9a6a42' : '#7d5a3a';
        ctx.fillRect(sx + 3, sy + 3, TILE - 6, TILE - 6);
        ctx.strokeStyle = 'rgba(40,24,10,0.8)';
        ctx.lineWidth = 1.6;
        for (let i = 0; i < 4; i++) {
          ctx.beginPath();
          ctx.moveTo(sx + 6 + tileHash(f.x, f.y, i) * (TILE - 12), sy + 5);
          ctx.lineTo(sx + 6 + tileHash(f.x, f.y, i + 9) * (TILE - 12), sy + TILE - 5);
          ctx.stroke();
        }
        if (f.state === 'cracking') {
          const shake = G.options.reduceMotion ? 0 : Math.sin(G.t * 40) * 1.4;
          text(ctx, '⚠', cx + shake, cy + 6, { size: 17, color: '#ffd23e', align: 'center', shadow: true });
        }
      }
      break;
    }
    case 'rose': if (!f.taken) drawCompassRose(ctx, cx, cy + bob, 15, G.t * 0.8); break;
    case 'ink': {
      if (f.taken) break;
      ctx.fillStyle = '#1b1740';
      ctx.shadowColor = '#8f7bff'; ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 15 + bob);
      ctx.quadraticCurveTo(cx + 11, cy + 2 + bob, cx + 8, cy + 9 + bob);
      ctx.quadraticCurveTo(cx, cy + 16 + bob, cx - 8, cy + 9 + bob);
      ctx.quadraticCurveTo(cx - 11, cy + 2 + bob, cx, cy - 15 + bob);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.beginPath(); ctx.arc(cx - 3.4, cy + 4 + bob, 2.6, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'relic': {
      if (f.taken) break;
      const glow = ctx.createRadialGradient(cx, cy + bob, 2, cx, cy + bob, 32);
      glow.addColorStop(0, 'rgba(255,217,138,0.6)'); glow.addColorStop(1, 'rgba(255,217,138,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(cx, cy + bob, 32, 0, Math.PI * 2); ctx.fill();
      ctx.save();
      ctx.translate(cx, cy + bob);
      ctx.rotate(Math.PI / 4 + (G.options.reduceMotion ? 0 : Math.sin(G.t * 2) * 0.12));
      ctx.fillStyle = '#ffd23e';
      ctx.strokeStyle = '#8a6a1e'; ctx.lineWidth = 1.8;
      roundRect(ctx, -11, -11, 22, 22, 4);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff3c9';
      roundRect(ctx, -5.5, -5.5, 11, 11, 2);
      ctx.fill();
      ctx.restore();
      text(ctx, 'RELIC', cx, sy + TILE - 4, { size: 9, weight: '700', color: '#ffd98a', align: 'center', shadow: true });
      break;
    }
    case 'heart': if (!f.taken) drawHeart(ctx, cx, cy + bob, 12, true); break;
    case 'flareItem': {
      if (f.taken) break;
      ctx.strokeStyle = '#ff9d5c'; ctx.lineWidth = 4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(cx - 8, cy + 12 + bob); ctx.lineTo(cx + 6, cy - 6 + bob); ctx.stroke();
      ctx.fillStyle = '#ffe9a8';
      ctx.shadowColor = '#ffb35c'; ctx.shadowBlur = 12;
      ctx.beginPath(); ctx.arc(cx + 8, cy - 9 + bob, 5.4, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;
      break;
    }
    case 'echoItem': {
      if (f.taken) break;
      ctx.strokeStyle = '#8fd8ff'; ctx.lineWidth = 2.6;
      for (let i = 0; i < 3; i++) {
        ctx.globalAlpha = 0.9 - i * 0.26;
        ctx.beginPath();
        ctx.arc(cx, cy + bob, 5 + i * 6.5, -Math.PI * 0.75, Math.PI * 0.75);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#eaf9ff';
      ctx.beginPath(); ctx.arc(cx - 4, cy + bob, 3.2, 0, Math.PI * 2); ctx.fill();
      break;
    }
    default: break;
  }
  ctx.restore();
}

function drawExitGate(ctx, G, sx, sy) {
  const cx = sx + TILE / 2, cy = sy + TILE / 2;
  const pulse = G.options.reduceMotion ? 1 : 0.85 + Math.sin(G.t * 3.2) * 0.15;
  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, 52 * pulse);
  glow.addColorStop(0, 'rgba(255,222,120,0.75)');
  glow.addColorStop(0.55, 'rgba(255,190,60,0.28)');
  glow.addColorStop(1, 'rgba(255,190,60,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(cx, cy, 52 * pulse, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#6b501f';
  ctx.fillRect(sx + 3, sy + 4, 7, TILE - 4);
  ctx.fillRect(sx + TILE - 10, sy + 4, 7, TILE - 4);
  ctx.fillStyle = '#8a6a2e';
  ctx.beginPath();
  ctx.arc(cx, sy + 13, TILE / 2 - 3, Math.PI, 0);
  ctx.lineTo(sx + TILE - 3, sy + 13);
  ctx.lineTo(sx + 3, sy + 13);
  ctx.closePath(); ctx.fill();
  const doorGrad = ctx.createLinearGradient(cx, sy, cx, sy + TILE);
  doorGrad.addColorStop(0, '#fff6c9');
  doorGrad.addColorStop(1, '#ffd23e');
  ctx.fillStyle = doorGrad;
  ctx.beginPath();
  ctx.moveTo(cx - 11, sy + TILE);
  ctx.lineTo(cx - 11, sy + 16);
  ctx.quadraticCurveTo(cx, sy + 6, cx + 11, sy + 16);
  ctx.lineTo(cx + 11, sy + TILE);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#8a6a1e'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(cx, sy + 10); ctx.lineTo(cx, sy + TILE); ctx.stroke();
  drawCompassRose(ctx, cx, sy + 13, 8, G.t);
  text(ctx, 'WAY OUT', cx, sy - 6, { size: 11, weight: '700', color: '#ffd23e', align: 'center', shadow: true });
}

function drawStartMark(ctx, sx, sy) {
  const cx = sx + TILE / 2, cy = sy + TILE / 2;
  ctx.strokeStyle = 'rgba(190,240,220,0.8)';
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 5]);
  ctx.beginPath(); ctx.arc(cx, cy, 15, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);
  text(ctx, 'START', cx, sy + TILE - 4, { size: 8.5, weight: '700', color: '#bfe8d8', align: 'center', shadow: true });
}

function drawEchoPath(ctx, G, cam) {
  if (!G.echoPath || !G.echoPath.length || G.echoT <= 0) return;
  ctx.save();
  const alpha = Math.min(1, G.echoT / 1.6);
  ctx.strokeStyle = `rgba(143,216,255,${0.85 * alpha})`;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.setLineDash([1, 13]);
  ctx.lineDashOffset = G.options.reduceMotion ? 0 : -G.t * 34;
  ctx.shadowColor = '#6ad6ff'; ctx.shadowBlur = 9;
  ctx.beginPath();
  G.echoPath.forEach(([tx, ty], i) => {
    const px = VIEW.x + (tx + 0.5 - cam.x) * TILE;
    const py = VIEW.y + (ty + 0.5 - cam.y) * TILE;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.stroke();
  ctx.restore();
}

function drawClickPath(ctx, G, cam) {
  if (!G.clickPath || G.clickPath.length < 2) return;
  ctx.save();
  ctx.strokeStyle = 'rgba(255,217,138,0.75)';
  ctx.lineWidth = 3;
  ctx.setLineDash([7, 8]);
  ctx.lineCap = 'round';
  ctx.beginPath();
  G.clickPath.forEach(([tx, ty], i) => {
    const px = VIEW.x + (tx + 0.5 - cam.x) * TILE;
    const py = VIEW.y + (ty + 0.5 - cam.y) * TILE;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.stroke();
  const [lx, ly] = G.clickPath[G.clickPath.length - 1];
  const px = VIEW.x + (lx + 0.5 - cam.x) * TILE;
  const py = VIEW.y + (ly + 0.5 - cam.y) * TILE;
  ctx.setLineDash([]);
  ctx.strokeStyle = '#ffd98a';
  ctx.beginPath(); ctx.arc(px, py, 9 + Math.sin(G.t * 5) * 2, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
}

function drawChalkMarks(ctx, G, cam) {
  for (const mark of G.chalk) {
    const px = VIEW.x + (mark.x - cam.x) * TILE;
    const py = VIEW.y + (mark.y - cam.y) * TILE;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(mark.angle);
    ctx.strokeStyle = 'rgba(255,255,250,0.92)';
    ctx.lineWidth = 3.4; ctx.lineCap = 'round';
    ctx.shadowColor = 'rgba(255,255,255,0.7)'; ctx.shadowBlur = 4;
    ctx.beginPath();
    ctx.moveTo(-11, 0); ctx.lineTo(11, 0);
    ctx.moveTo(3, -7); ctx.lineTo(12, 0); ctx.lineTo(3, 7);
    ctx.stroke();
    ctx.restore();
    text(ctx, 'chalk', px, py + 22, { size: 9, color: 'rgba(255,255,250,0.8)', align: 'center', shadow: true });
  }
}

function drawGhost(ctx, G, cam) {
  const gp = G.ghostPos;
  const px = VIEW.x + (gp.x - cam.x) * TILE;
  const py = VIEW.y + (gp.y - cam.y) * TILE;
  ctx.save();
  ctx.globalAlpha = 0.72;
  const glow = ctx.createRadialGradient(px, py, 2, px, py, 40);
  glow.addColorStop(0, 'rgba(180,240,255,0.5)'); glow.addColorStop(1, 'rgba(180,240,255,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(px, py, 40, 0, Math.PI * 2); ctx.fill();
  const sway = G.options.reduceMotion ? 0 : Math.sin(G.t * 4.2) * 2.4;
  ctx.fillStyle = 'rgba(196,236,255,0.82)';
  ctx.beginPath();
  ctx.moveTo(px - 13, py + 17 + sway);
  ctx.quadraticCurveTo(px - 15, py - 12, px, py - 19);
  ctx.quadraticCurveTo(px + 15, py - 12, px + 13, py + 17 - sway);
  ctx.quadraticCurveTo(px + 6, py + 11, px, py + 18);
  ctx.quadraticCurveTo(px - 6, py + 11, px - 13, py + 17 + sway);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(240,252,255,0.95)';
  ctx.beginPath(); ctx.ellipse(px, py - 9, 7.6, 9, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#173a4d';
  ctx.beginPath(); ctx.arc(px - 3, py - 10, 1.7, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(px + 3, py - 10, 1.7, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  statePill(ctx, px, py - 36, gp.done ? 'GHOST · FINISHED' : 'GHOST · BEST RUN', '#bfeaff');
}

function drawWarden(ctx, G, warden, cam) {
  const px = VIEW.x + (warden.x - cam.x) * TILE;
  const py = VIEW.y + (warden.y - cam.y) * TILE;
  if (px < VIEW.x - 60 || px > VIEW.x + VIEW.w + 60 || py < VIEW.y - 60 || py > VIEW.y + VIEW.h + 60) return;
  const info = WARDEN_STATES[warden.state];
  ctx.save();
  ctx.fillStyle = 'rgba(8,6,24,0.55)';
  ctx.beginPath(); ctx.ellipse(px, py + 16, 19, 7, 0, 0, Math.PI * 2); ctx.fill();
  const wob = G.options.reduceMotion ? 0 : Math.sin(G.t * 5.4 + warden.wobbleSeed) * 2.2;
  const bodyGrad = ctx.createRadialGradient(px - 6, py - 12, 3, px, py, 26);
  bodyGrad.addColorStop(0, '#3d3468');
  bodyGrad.addColorStop(0.6, '#1d1838');
  bodyGrad.addColorStop(1, '#0d0a20');
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  for (let i = 0; i <= 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const r = 19 + Math.sin(a * 5 + G.t * 3.4 + warden.wobbleSeed) * 3.4 + wob * 0.4;
    const bx = px + Math.cos(a) * r;
    const by = py + Math.sin(a) * r * 1.08 - 2;
    if (i === 0) ctx.moveTo(bx, by); else ctx.lineTo(bx, by);
  }
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = info.color;
  ctx.globalAlpha = 0.75;
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.globalAlpha = 1;
  const lookA = Math.atan2(G.player.y - warden.y, G.player.x - warden.x);
  const lx = Math.cos(lookA) * 3.2, ly = Math.sin(lookA) * 2.4;
  for (const side of [-1, 1]) {
    const ex = px + side * 7.4 + lx, ey = py - 7 + ly;
    ctx.fillStyle = '#f5f2ff';
    ctx.beginPath(); ctx.ellipse(ex, ey, 4.6, 5.6, 0, 0, Math.PI * 2); ctx.fill();
    if (warden.state === 'stunned') {
      ctx.strokeStyle = '#1d1838'; ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(ex - 3, ey - 3); ctx.lineTo(ex + 3, ey + 3);
      ctx.moveTo(ex + 3, ey - 3); ctx.lineTo(ex - 3, ey + 3);
      ctx.stroke();
    } else {
      ctx.fillStyle = warden.state === 'chase' ? '#ff4040' : '#1d1838';
      ctx.beginPath(); ctx.arc(ex + lx * 0.5, ey + ly * 0.5, 2.3, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.strokeStyle = 'rgba(230,225,255,0.85)';
  ctx.lineWidth = 2; ctx.lineCap = 'round';
  ctx.beginPath();
  if (warden.state === 'chase') ctx.arc(px, py + 8, 5.5, Math.PI * 1.1, Math.PI * 1.9);
  else if (warden.state === 'flee') ctx.arc(px, py + 6, 3.6, 0, Math.PI * 2);
  else { ctx.moveTo(px - 6, py + 8); ctx.quadraticCurveTo(px, py + 4.5, px + 6, py + 8); }
  ctx.stroke();
  ctx.fillStyle = '#d6b26a';
  ctx.beginPath(); ctx.arc(px + 11, py + 9, 4.2, 0, Math.PI * 2); ctx.fill();
  text(ctx, '§', px + 11, py + 12.5, { size: 8, weight: '700', color: '#5f4718', align: 'center' });
  if (warden.state === 'stunned') {
    for (let i = 0; i < 3; i++) {
      const a = G.t * 3.4 + (i * Math.PI * 2) / 3;
      text(ctx, '✦', px + Math.cos(a) * 17, py - 24 + Math.sin(a) * 5, {
        size: 13, color: '#c9b8ff', align: 'center', shadow: true,
      });
    }
  }
  ctx.restore();
  statePill(ctx, px, py - 38, `${info.icon} ${info.label}`, info.color);
}

function drawPlayer(ctx, G, cam) {
  const p = G.player;
  const px = VIEW.x + (p.x - cam.x) * TILE;
  const py = VIEW.y + (p.y - cam.y) * TILE;
  ctx.save();
  if (p.invuln > 0 && Math.floor(G.t * 12) % 2 === 0) ctx.globalAlpha = 0.45;
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath(); ctx.ellipse(px, py + 17, 15, 6, 0, 0, Math.PI * 2); ctx.fill();
  const bob = p.moving && !G.options.reduceMotion ? Math.abs(Math.sin(G.t * 11)) * 2.6 : 0;
  const cloak = ctx.createLinearGradient(px, py - 18, px, py + 18);
  cloak.addColorStop(0, '#2e8f86');
  cloak.addColorStop(1, '#175e5c');
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(px - 13, py + 17 - bob * 0.4);
  ctx.quadraticCurveTo(px - 14, py - 10 - bob, px, py - 15 - bob);
  ctx.quadraticCurveTo(px + 14, py - 10 - bob, px + 13, py + 17 - bob * 0.4);
  ctx.quadraticCurveTo(px, py + 11, px - 13, py + 17 - bob * 0.4);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#d6b26a'; ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(px - 9, py + 13 - bob * 0.4);
  ctx.quadraticCurveTo(px, py + 7, px + 9, py + 13 - bob * 0.4);
  ctx.stroke();
  ctx.fillStyle = '#8a5a34';
  roundRect(ctx, px - 16, py - 2 - bob, 10, 13, 3);
  ctx.fill();
  ctx.fillStyle = '#f2e3ba';
  ctx.save();
  ctx.translate(px - 13, py - 8 - bob);
  ctx.rotate(-0.5);
  roundRect(ctx, -3, -9, 6, 15, 3);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#e8b98d';
  ctx.beginPath(); ctx.arc(px, py - 13 - bob, 8.6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#26303a';
  const fx = Math.cos(p.face) * 2.6, fy = Math.sin(p.face) * 1.6;
  ctx.beginPath(); ctx.arc(px - 3 + fx, py - 13 - bob + fy, 1.5, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(px + 3 + fx, py - 13 - bob + fy, 1.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#7a4a26';
  ctx.beginPath(); ctx.ellipse(px, py - 19 - bob, 15.5, 5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#96602f';
  ctx.beginPath();
  ctx.moveTo(px - 9, py - 19 - bob);
  ctx.quadraticCurveTo(px, py - 34 - bob, px + 9, py - 19 - bob);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#d6b26a'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(px - 9.4, py - 20 - bob); ctx.quadraticCurveTo(px, py - 16.5 - bob, px + 9.4, py - 20 - bob); ctx.stroke();
  drawCompassRose(ctx, px + 7, py - 24 - bob, 4.6, G.t * 2);
  const lx = px + Math.cos(p.face) * 17;
  const ly = py + 4 + Math.sin(p.face) * 10 - bob * 0.5;
  const lg = ctx.createRadialGradient(lx, ly, 2, lx, ly, 46);
  lg.addColorStop(0, 'rgba(255,226,160,0.65)');
  lg.addColorStop(1, 'rgba(255,226,160,0)');
  ctx.fillStyle = lg;
  ctx.beginPath(); ctx.arc(lx, ly, 46, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#5f4718'; ctx.lineWidth = 2;
  roundRect(ctx, lx - 5.5, ly - 7, 11, 14, 3);
  ctx.fillStyle = '#ffe9a8'; ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(lx, ly - 7); ctx.quadraticCurveTo(lx + 5, ly - 13, lx + 9, ly - 9); ctx.stroke();
  ctx.restore();
  text(ctx, 'YOU · CARTOGRAPHER', px, py - 46, {
    size: 9.5, weight: '700', color: '#ffeec2', align: 'center', shadow: true,
  });
}

function drawSidebar(ctx, G) {
  const { x, y, w } = SIDE;
  panel(ctx, x, y, w, SIDE.h);
  text(ctx, 'INK CHART — fills as you explore', x + 20, y + 30, {
    size: 12.5, weight: '700', color: '#ffd98a', spacing: 0.6,
  });
  drawMinimap(ctx, G, x + 20, y + 42, w - 40, 252);
  meter(ctx, x + 20, y + 304, w - 130, 12, G.chartedFrac, { fill: '#6ad6a8' });
  text(ctx, `${Math.round(G.chartedFrac * 100)}% inked`, x + w - 20, y + 315, {
    size: 12, weight: '700', color: '#bfe8d8', align: 'right',
  });
  const exitDist = dist(G.player.x, G.player.y, G.maze.exit[0] + 0.5, G.maze.exit[1] + 0.5);
  const needle = Math.atan2(G.maze.exit[1] + 0.5 - G.player.y, G.maze.exit[0] + 0.5 - G.player.x) + Math.PI / 2;
  drawCompassRose(ctx, x + 58, y + 372, 38, needle);
  text(ctx, 'WAY-OUT COMPASS', x + 112, y + 348, { size: 11.5, weight: '700', color: '#ffd98a', spacing: 0.6 });
  text(ctx, `${exitDist.toFixed(1)} streets`, x + 112, y + 374, {
    size: 21, font: FONT_TITLE, weight: '700', color: '#fff6dd',
  });
  text(ctx, G.ghostBest ? `ghost best ${formatClock(G.ghostBest)} · you ${formatClock(G.runTime)}`
    : 'no ghost yet — finish to record one', x + 112, y + 396, { size: 11.5, color: '#b9d2c6' });
  ['bronze', 'silver', 'gold'].forEach((kind, i) => {
    const kx = x + 268 + i * 40;
    ctx.save();
    if (!G.player.keys[kind]) ctx.globalAlpha = 0.28;
    drawKey(ctx, kx, y + 366, 15, KEY_COLORS[kind], { glow: !!G.player.keys[kind] });
    ctx.restore();
    text(ctx, kind.slice(0, 4).toUpperCase(), kx, y + 396, {
      size: 9, weight: '700', color: G.player.keys[kind] ? KEY_COLORS[kind] : 'rgba(185,210,198,0.5)',
      align: 'center',
    });
  });
  text(ctx, 'SATCHEL', x + 20, y + 432, { size: 11.5, weight: '700', color: '#ffd98a', spacing: 0.6 });
  const items = [
    ['Echo hints [E]', G.player.echoes, '#8fd8ff'],
    ['Flares [F]', G.player.flares, '#ffb35c'],
    ['Chalk [C]', G.chalk.length, '#f5f5fa'],
    ['Roses', G.player.roses, '#ffd98a'],
    ['Ink', G.player.ink, '#b48cff'],
    ['Relics', G.player.relics, '#ffd23e'],
  ];
  items.forEach(([label, value, color], i) => {
    const bx = x + 20 + (i % 3) * 118;
    const by = y + 444 + Math.floor(i / 3) * 42;
    roundRect(ctx, bx, by, 110, 34, 8);
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(214,178,106,0.35)';
    ctx.stroke();
    text(ctx, label, bx + 10, by + 15, { size: 10.5, color: '#cfe0d6' });
    text(ctx, String(value), bx + 10, by + 30, { size: 15, weight: '700', color });
  });
  text(ctx, 'STAMINA (Shift = sprint)', x + 20, y + 548, { size: 10.5, weight: '700', color: '#ffd98a' });
  meter(ctx, x + 20, y + 556, w - 40, 11, G.player.stamina / 100,
    { fill: G.player.stamina > 30 ? '#6ad6a8' : '#ff9d7a' });
  roundRect(ctx, x + 16, y + 578, w - 32, 50, 10);
  ctx.fillStyle = 'rgba(255,243,201,0.10)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(214,178,106,0.45)';
  ctx.stroke();
  drawGuidePortrait(ctx, x + 46, y + 603, 21, G.t);
  text(ctx, GUIDE_NAME, x + 76, y + 594, { size: 11, weight: '700', color: '#ffeec2' });
  wrappedText(ctx, G.dialogue.text, x + 76, y + 612, w - 108, {
    size: 12, lineHeight: 15.5, color: '#e8f0e4',
  });
}

function drawMinimap(ctx, G, x, y, w, h) {
  const maze = G.maze;
  const pal = REALMS[G.chartDef.realm].palette;
  ctx.save();
  roundRect(ctx, x, y, w, h, 10);
  ctx.clip();
  const pg = ctx.createLinearGradient(x, y, x + w, y + h);
  pg.addColorStop(0, '#eeddab');
  pg.addColorStop(1, '#d9bf8a');
  ctx.fillStyle = pg;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(122,90,40,0.25)';
  ctx.lineWidth = 1.1;
  for (let i = 0; i < 7; i++) {
    ctx.beginPath();
    for (let px = 0; px <= w; px += 16) {
      const py = y + 18 + i * (h / 7) + Math.sin(px * 0.03 + i * 2.1) * 7;
      if (px === 0) ctx.moveTo(x + px, py); else ctx.lineTo(x + px, py);
    }
    ctx.stroke();
  }
  const cell = Math.min(w / maze.w, h / maze.h);
  const ox = x + (w - cell * maze.w) / 2;
  const oy = y + (h - cell * maze.h) / 2;
  for (let ty = 0; ty < maze.h; ty++) {
    for (let tx = 0; tx < maze.w; tx++) {
      if (!G.explored[ty * maze.w + tx]) continue;
      const px = ox + tx * cell, py = oy + ty * cell;
      if (maze.grid[ty * maze.w + tx] === WALL) {
        ctx.fillStyle = 'rgba(74,54,28,0.88)';
        ctx.fillRect(px, py, cell + 0.6, cell + 0.6);
      } else {
        ctx.fillStyle = '#2e7d86';
        ctx.globalAlpha = 0.9;
        ctx.fillRect(px, py, cell + 0.6, cell + 0.6);
        ctx.globalAlpha = 1;
      }
    }
  }
  for (const f of maze.features.values()) {
    if (!G.explored[f.y * maze.w + f.x]) continue;
    const px = ox + (f.x + 0.5) * cell, py = oy + (f.y + 0.5) * cell;
    if (f.type === 'key' && !f.taken) {
      ctx.fillStyle = KEY_COLORS[f.kind];
      ctx.save(); ctx.translate(px, py); ctx.rotate(Math.PI / 4);
      ctx.fillRect(-3.4, -3.4, 6.8, 6.8); ctx.restore();
    } else if (f.type === 'gate') {
      ctx.strokeStyle = KEY_COLORS[f.kind]; ctx.lineWidth = 2;
      ctx.strokeRect(px - 4, py - 4, 8, 8);
    } else if (f.type === 'portal') {
      ctx.strokeStyle = '#1d7a9e'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(px, py, 4.4, 0, Math.PI * 2); ctx.stroke();
    } else if (f.type === 'relic' && !f.taken) {
      ctx.fillStyle = '#c9962e';
      ctx.beginPath(); ctx.arc(px, py, 3.4, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.strokeStyle = '#fffef5';
  ctx.lineWidth = 2;
  for (const mark of G.chalk) {
    const px = ox + mark.x * cell, py = oy + mark.y * cell;
    ctx.beginPath();
    ctx.moveTo(px - 4, py - 4); ctx.lineTo(px + 4, py + 4);
    ctx.moveTo(px + 4, py - 4); ctx.lineTo(px - 4, py + 4);
    ctx.stroke();
  }
  if (G.echoPath && G.echoT > 0) {
    ctx.strokeStyle = 'rgba(29,122,158,0.85)';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([2, 5]);
    ctx.beginPath();
    G.echoPath.forEach(([tx, ty], i) => {
      const px = ox + (tx + 0.5) * cell, py = oy + (ty + 0.5) * cell;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke();
    ctx.setLineDash([]);
  }
  for (const warden of G.wardens) {
    if (!G.explored[warden.tileY * maze.w + warden.tileX]) continue;
    ctx.fillStyle = warden.state === 'chase' ? '#d63a3a' : '#241c38';
    ctx.beginPath();
    ctx.arc(ox + warden.x * cell, oy + warden.y * cell, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  if (G.ghostPos) {
    ctx.fillStyle = 'rgba(90,180,220,0.9)';
    ctx.beginPath();
    ctx.arc(ox + G.ghostPos.x * cell, oy + G.ghostPos.y * cell, 3.6, 0, Math.PI * 2);
    ctx.fill();
  }
  const ex = ox + (maze.exit[0] + 0.5) * cell, ey = oy + (maze.exit[1] + 0.5) * cell;
  const pulse = G.options.reduceMotion ? 1 : 1 + Math.sin(G.t * 4) * 0.18;
  ctx.fillStyle = '#ffd23e';
  ctx.shadowColor = '#c9962e'; ctx.shadowBlur = 8;
  ctx.beginPath(); ctx.arc(ex, ey, 6.4 * pulse, 0, Math.PI * 2); ctx.fill();
  ctx.shadowBlur = 0;
  text(ctx, 'EXIT', ex, ey - 11, { size: 9, weight: '700', color: '#7a5a10', align: 'center' });
  const ppx = ox + G.player.x * cell, ppy = oy + G.player.y * cell;
  ctx.save();
  ctx.translate(ppx, ppy);
  ctx.rotate(G.player.face);
  ctx.fillStyle = '#0f5e54';
  ctx.strokeStyle = '#fff6dd'; ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(8, 0); ctx.lineTo(-5.5, -5); ctx.lineTo(-2.5, 0); ctx.lineTo(-5.5, 5);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
  ctx.restore();
  roundRect(ctx, x, y, w, h, 10);
  ctx.strokeStyle = 'rgba(122,90,40,0.9)';
  ctx.lineWidth = 1.8;
  ctx.stroke();
}

function drawBottomBar(ctx, G) {
  panel(ctx, 16, 728, W - 32, 56, { fill: 'rgba(6,22,30,0.94)' });
  text(ctx, 'WASD/arrows walk · click = A* path · Shift sprint · C chalk · E echo · F flare · R retry+ghost · Tab codex · Esc pause',
    36, 762, { size: 13.5, color: '#cfe6dd' });
  const objective = G.objective || 'Reach the gold WAY OUT gate.';
  text(ctx, `Objective: ${objective}`, W - 36, 762, {
    size: 13.5, weight: '700', color: '#ffd98a', align: 'right',
  });
}

function drawToast(ctx, G) {
  const toast = G.toast;
  const slide = G.options.reduceMotion ? 1 : Math.min(1, (toast.until - G.t) / 0.45, (G.t - toast.at) / 0.35 + 0.2);
  const x = 424, y = 632 - slide * 6, w = 404, h = 72;
  ctx.save();
  ctx.globalAlpha = clamp(slide, 0, 1);
  panel(ctx, x, y, w, h, { fill: 'rgba(38,30,8,0.95)', rim: '#ffd23e' });
  drawCompassRose(ctx, x + 40, y + 36, 24, G.t * 1.6);
  text(ctx, 'ACHIEVEMENT UNLOCKED', x + 78, y + 27, { size: 11, weight: '700', color: '#ffd98a', spacing: 1.2 });
  text(ctx, toast.title, x + 78, y + 50, { size: 19, font: FONT_TITLE, weight: '700', color: '#fff6dd' });
  text(ctx, toast.desc, x + w - 18, y + 50, { size: 11.5, color: '#e8dcb8', align: 'right' });
  ctx.restore();
}
