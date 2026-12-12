// The sidebar chart: the minimap that fills in as the cartographer walks,
// plus the run's vital signs — clock, step counter, score, hearts, keys,
// flares, roses — a compass needle toward the gold gate, and Old Marrow's
// latest margin note. This is the "map that fills as you go", kept large.

import { CELL, FLOOR, WALL, centerOf, idx } from './maze.js';
import { VIEW } from './world.js';
import { drawCompassRose, roundRect } from './render.js';
import { clamp, formatClock, formatTime } from './rng.js';

export const SIDEBAR_X = VIEW.playWidth;

function wrapText(ctx, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const trial = line ? line + ' ' + word : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else line = trial;
  }
  if (line) lines.push(line);
  return lines;
}

/** A margin sea-serpent, doodled the way old chart-makers warned sailors. */
function drawSerpent(ctx, x, y, scale, t) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.strokeStyle = 'rgba(217,164,65,0.75)';
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i <= 24; i += 1) {
    const px = i * 3.4;
    const py = Math.sin(i * 0.55 + t * 1.4) * 6 - (i > 18 ? (i - 18) * 2.2 : 0);
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.stroke();
  // Head, eye and a forked tongue.
  const hx = 24 * 3.4;
  const hy = Math.sin(24 * 0.55 + t * 1.4) * 6 - 13.2;
  ctx.fillStyle = 'rgba(217,164,65,0.9)';
  ctx.beginPath(); ctx.ellipse(hx + 4, hy, 7, 4.6, -0.3, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#0b2e3a';
  ctx.beginPath(); ctx.arc(hx + 6, hy - 1.6, 1.5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#c0392b';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(hx + 11, hy + 1);
  ctx.lineTo(hx + 17, hy + 2);
  ctx.moveTo(hx + 17, hy + 2);
  ctx.lineTo(hx + 20, hy - 1);
  ctx.moveTo(hx + 17, hy + 2);
  ctx.lineTo(hx + 20, hy + 5);
  ctx.stroke();
  // Dorsal fins.
  ctx.fillStyle = 'rgba(61,125,148,0.8)';
  for (let i = 3; i < 20; i += 4) {
    const px = i * 3.4;
    const py = Math.sin(i * 0.55 + t * 1.4) * 6;
    ctx.beginPath();
    ctx.moveTo(px - 4, py - 2);
    ctx.lineTo(px, py - 11);
    ctx.lineTo(px + 4, py - 2);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

/** The chart itself: explored ink and parchment, blank where unwalked. */
export function drawChart(ctx, state, x, y, w) {
  const { maze } = state;
  const cellW = w / maze.cols;
  const h = cellW * maze.rows;
  ctx.save();
  ctx.fillStyle = '#0a2733';
  roundRect(ctx, x - 5, y - 5, w + 10, h + 10, 8);
  ctx.fill();
  ctx.strokeStyle = '#d9a441';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = '#123847';
  ctx.fillRect(x, y, w, h);
  for (let gy = 0; gy < maze.rows; gy += 1) {
    for (let gx = 0; gx < maze.cols; gx += 1) {
      const cell = idx(maze.cols, gx, gy);
      if (!state.explored[cell]) continue;
      ctx.fillStyle = maze.grid[cell] === WALL ? '#175263' : '#f0dca6';
      ctx.fillRect(x + gx * cellW, y + gy * cellW, cellW + 0.6, cellW + 0.6);
    }
  }
  // Features, once charted.
  const dot = (cell, color, r) => {
    const gx = cell % maze.cols;
    const gy = Math.floor(cell / maze.cols);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x + (gx + 0.5) * cellW, y + (gy + 0.5) * cellW, r, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const gate of maze.gates) if (state.explored[gate.cell] && !gate.open) dot(gate.cell, '#c0392b', 3.4);
  for (const key of maze.keys) if (!key.taken && state.explored[key.cell]) dot(key.cell, '#e8a81c', 3);
  for (const stake of maze.stakes) if (stake.lit) dot(stake.cell, '#2e8b6e', 3);
  for (const blot of state.blots) {
    const gx = Math.floor(blot.x / CELL);
    const gy = Math.floor(blot.y / CELL);
    if (state.explored[idx(maze.cols, gx, gy)]) {
      ctx.fillStyle = '#101c26';
      ctx.beginPath();
      ctx.arc(x + (blot.x / CELL) * cellW, y + (blot.y / CELL) * cellW, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffb13c';
      ctx.beginPath();
      ctx.arc(x + (blot.x / CELL) * cellW, y + (blot.y / CELL) * cellW, 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // The gold gate: a star once charted, a whisper of one before.
  const exitC = centerOf(maze.cols, maze.exit);
  const ex = x + (exitC.x / CELL) * cellW;
  const ey = y + (exitC.y / CELL) * cellW;
  if (state.explored[maze.exit]) {
    drawCompassRose(ctx, ex, ey, 8, state.animT * 0.8, '#d9a441', '#c0392b');
  } else {
    ctx.globalAlpha = 0.4 + 0.25 * Math.sin(state.animT * 2.4);
    drawCompassRose(ctx, ex, ey, 6, 0, '#d9a441', '#d9a441');
    ctx.globalAlpha = 1;
  }
  // The cartographer, pulsing.
  const px = x + (state.player.x / CELL) * cellW;
  const py = y + (state.player.y / CELL) * cellW;
  ctx.strokeStyle = 'rgba(192,57,43,0.8)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(px, py, 6 + Math.sin(state.animT * 4) * 1.8, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#c0392b';
  ctx.beginPath(); ctx.arc(px, py, 4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f7ecd0';
  ctx.beginPath(); ctx.arc(px, py, 1.7, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  return h;
}

function statBox(ctx, x, y, w, label, value, accent) {
  ctx.fillStyle = 'rgba(247,236,208,0.07)';
  roundRect(ctx, x, y, w, 52, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(217,164,65,0.4)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#b8cdd4';
  ctx.font = 'bold 10px Georgia, serif';
  ctx.fillText(label, x + w / 2, y + 16);
  ctx.fillStyle = accent || '#f7ecd0';
  ctx.font = 'bold 23px Georgia, serif';
  ctx.fillText(value, x + w / 2, y + 42);
}

function drawHeart(ctx, x, y, filled) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = filled ? '#c0392b' : 'rgba(247,236,208,0.18)';
  ctx.beginPath();
  ctx.moveTo(0, 8);
  ctx.bezierCurveTo(-11, -1, -6.5, -10, 0, -4);
  ctx.bezierCurveTo(6.5, -10, 11, -1, 0, 8);
  ctx.fill();
  ctx.restore();
}

/** Draw the whole sidebar for the current run. */
export function drawSidebar(ctx, state, progress) {
  const x = SIDEBAR_X;
  const w = VIEW.sidebar;
  const { maze, player } = state;
  const depth = maze.depth;
  const bg = ctx.createLinearGradient(x, 0, x + w, VIEW.height);
  bg.addColorStop(0, '#0e3547');
  bg.addColorStop(1, '#08222f');
  ctx.fillStyle = bg;
  ctx.fillRect(x, 0, w, VIEW.height);
  ctx.fillStyle = '#d9a441';
  ctx.fillRect(x, 0, 3, VIEW.height);

  const innerX = x + 18;
  const innerW = w - 36;
  let y = 16;

  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd76e';
  ctx.font = 'bold 19px Georgia, serif';
  ctx.fillText('THE SUNKEN ATLAS', x + w / 2, y + 14);
  y += 30;
  ctx.fillStyle = '#f0dca6';
  ctx.font = 'italic 14.5px Georgia, serif';
  for (const line of wrapText(ctx, depth.name, innerW)) {
    ctx.fillText(line, x + w / 2, y + 12);
    y += 17;
  }
  y += 4;

  // The chart, labelled so its job is unmistakable.
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd76e';
  ctx.font = 'bold 13px Georgia, serif';
  ctx.fillText('THE CHART — fills as you explore', innerX, y + 12);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#f7ecd0';
  ctx.font = 'bold 15px Georgia, serif';
  ctx.fillText(Math.floor(state.chartedPct * 100) + '%', innerX + innerW, y + 12);
  y += 20;
  const chartH = drawChart(ctx, state, innerX + 4, y + 5, innerW - 8);
  y += chartH + 22;

  // Clock, steps, score, par: the run is timed and counted.
  const boxW = (innerW - 9) / 2;
  statBox(ctx, innerX, y, boxW, 'TIME', formatTime(state.time), '#ffd76e');
  statBox(ctx, innerX + boxW + 9, y, boxW, 'STEPS', String(state.steps), '#ffd76e');
  y += 60;
  statBox(ctx, innerX, y, boxW, 'SCORE', String(state.score));
  statBox(ctx, innerX + boxW + 9, y, boxW, 'PAR', formatClock(depth.parTime) + ' · ' + depth.parSteps);
  y += 66;

  // Satchel: hearts, keys, flares, roses.
  ctx.fillStyle = 'rgba(247,236,208,0.07)';
  roundRect(ctx, innerX, y, innerW, 46, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(217,164,65,0.4)';
  ctx.stroke();
  for (let i = 0; i < 5; i += 1) drawHeart(ctx, innerX + 20 + i * 24, y + 24, i < player.hearts);
  ctx.textAlign = 'left';
  ctx.font = 'bold 16px Georgia, serif';
  ctx.font = 'bold 12px Georgia, serif';
  ctx.fillStyle = '#e8a81c';
  ctx.fillText('KEY ×' + player.keys, innerX + 138, y + 29);
  ctx.fillStyle = '#e07b2a';
  ctx.fillText('FLARE ×' + player.flares, innerX + 186, y + 29);
  ctx.fillStyle = '#e06a5a';
  ctx.fillText('ROSE ' + player.roses + '/' + depth.roses, innerX + 242, y + 29);
  y += 54;

  // Stamina.
  ctx.fillStyle = 'rgba(247,236,208,0.14)';
  roundRect(ctx, innerX, y, innerW, 9, 4);
  ctx.fill();
  ctx.fillStyle = player.stamina > 0.25 ? '#2e8b6e' : '#c0392b';
  if (player.stamina > 0.01) {
    roundRect(ctx, innerX, y, innerW * clamp(player.stamina, 0, 1), 9, 4);
    ctx.fill();
  }
  ctx.fillStyle = '#b8cdd4';
  ctx.font = '10px Georgia, serif';
  ctx.textAlign = 'right';
  ctx.fillText('SPRINT (SHIFT)', innerX + innerW, y - 3);
  y += 20;

  // Compass needle toward the gold gate.
  const compassX = innerX + 34;
  const compassY = y + 34;
  ctx.fillStyle = '#f0dca6';
  ctx.beginPath(); ctx.arc(compassX, compassY, 32, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#8f5a16';
  ctx.lineWidth = 3;
  ctx.stroke();
  drawCompassRose(ctx, compassX, compassY, 27, 0, 'rgba(23,82,99,0.35)', 'rgba(143,90,22,0.35)');
  const exitC = centerOf(maze.cols, maze.exit);
  const bearing = Math.atan2(exitC.y - player.y, exitC.x - player.x);
  ctx.save();
  ctx.translate(compassX, compassY);
  ctx.rotate(bearing);
  ctx.fillStyle = '#c0392b';
  ctx.beginPath();
  ctx.moveTo(24, 0); ctx.lineTo(-6, -5); ctx.lineTo(-2, 0); ctx.lineTo(-6, 5);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#175263';
  ctx.beginPath();
  ctx.moveTo(-18, 0); ctx.lineTo(-2, -4); ctx.lineTo(2, 0); ctx.lineTo(-2, 4);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#f7ecd0';
  ctx.font = 'bold 13px Georgia, serif';
  ctx.textAlign = 'left';
  const cellsAway = Math.round(Math.hypot(exitC.x - player.x, exitC.y - player.y) / CELL);
  ctx.fillText(state.exitSeen ? 'The gold gate is charted' : 'Gold gate: uncharted', innerX + 78, compassY - 8);
  ctx.fillStyle = '#b8cdd4';
  ctx.font = '12.5px Georgia, serif';
  ctx.fillText('needle bears ' + cellsAway + ' cells away', innerX + 78, compassY + 12);
  const best = progress && progress.best[state.depthIndex];
  if (best) ctx.fillText('your best: ' + formatClock(best.time) + ' · ' + '★'.repeat(best.stars), innerX + 78, compassY + 30);
  y += 78;

  // Old Marrow's margin note.
  if (state.marrow) {
    ctx.fillStyle = 'rgba(240,220,166,0.96)';
    const noteLines = wrapText(ctx, state.marrow, innerW - 24);
    const noteH = noteLines.length * 17 + 18;
    roundRect(ctx, innerX, y, innerW, noteH, 6);
    ctx.fill();
    ctx.strokeStyle = '#8f5a16';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = '#4a2d08';
    ctx.font = 'italic 13.5px Georgia, serif';
    ctx.textAlign = 'left';
    noteLines.forEach((line, i) => ctx.fillText(line, innerX + 12, y + 22 + i * 17));
    y += noteH + 10;
  }

  drawSerpent(ctx, innerX + 26, VIEW.height - 52, 0.92, state.animT);
  ctx.fillStyle = 'rgba(184,205,212,0.85)';
  ctx.font = '11.5px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText('WASD walk · click chart to travel', innerX, VIEW.height - 16);
  ctx.textAlign = 'right';
  ctx.fillText('right-click flare · P pause', innerX + innerW, VIEW.height - 16);
}
