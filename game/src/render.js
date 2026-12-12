// Rendering the drowned parchment: ink walls on aged paper, teal water in
// the channels, a gold exit gate with a beacon of light, fog that lifts as
// the chart fills, and every creature and keepsake drawn by hand on canvas.

import { CELL, FLOOR, WALL, centerOf, idx } from './maze.js';
import { REVEAL_RADIUS, VIEW } from './world.js';
import { clamp, dist } from './rng.js';

export function cameraFor(state) {
  const worldW = state.maze.cols * CELL;
  const worldH = state.maze.rows * CELL;
  const camX = worldW <= VIEW.playWidth
    ? (worldW - VIEW.playWidth) / 2
    : clamp(state.player.x - VIEW.playWidth / 2, 0, worldW - VIEW.playWidth);
  const camY = worldH <= VIEW.height
    ? (worldH - VIEW.height) / 2
    : clamp(state.player.y - VIEW.height / 2, 0, worldH - VIEW.height);
  return { x: camX, y: camY };
}

/** Deterministic per-cell speckle so the paper grain never shimmers. */
function cellHash(x, y, salt) {
  let h = (x * 374761393 + y * 668265263 + salt * 974634211) >>> 0;
  h = Math.imul(h ^ (h >> 13), 1274126177);
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** An eight-point compass rose, the atlas's signature mark. */
export function drawCompassRose(ctx, x, y, r, rotation, color, color2) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  for (let i = 0; i < 8; i += 1) {
    const long = i % 2 === 0;
    const len = long ? r : r * 0.55;
    const wide = long ? r * 0.16 : r * 0.11;
    ctx.save();
    ctx.rotate((i * Math.PI) / 4);
    ctx.beginPath();
    ctx.moveTo(0, -len);
    ctx.lineTo(wide, 0);
    ctx.lineTo(0, len * 0.22);
    ctx.lineTo(-wide, 0);
    ctx.closePath();
    ctx.fillStyle = i % 2 === 0 ? color : (color2 || color);
    ctx.fill();
    ctx.restore();
  }
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.16, 0, Math.PI * 2);
  ctx.fillStyle = color2 || color;
  ctx.fill();
  ctx.restore();
}

function drawParchment(ctx, state, cam) {
  const { depth } = state.maze;
  const grad = ctx.createRadialGradient(
    VIEW.playWidth / 2, VIEW.height / 2, 120,
    VIEW.playWidth / 2, VIEW.height / 2, 760,
  );
  grad.addColorStop(0, depth.parchment);
  grad.addColorStop(1, '#c9a86a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.playWidth, VIEW.height);

  // Deep water beyond the page edge.
  const worldW = state.maze.cols * CELL;
  const worldH = state.maze.rows * CELL;
  ctx.fillStyle = depth.deep;
  if (cam.x < 0) ctx.fillRect(0, 0, -cam.x, VIEW.height);
  if (cam.y < 0) ctx.fillRect(0, 0, VIEW.playWidth, -cam.y);
  if (cam.x + VIEW.playWidth > worldW) ctx.fillRect(worldW - cam.x, 0, VIEW.playWidth, VIEW.height);
  if (cam.y + VIEW.height > worldH) ctx.fillRect(0, worldH - cam.y, VIEW.playWidth, VIEW.height);
  ctx.strokeStyle = 'rgba(217,164,65,0.55)';
  ctx.lineWidth = 2;
  ctx.strokeRect(-cam.x, -cam.y, worldW, worldH);

  // Faint contour rings under the blank, uncharted parchment.
  ctx.save();
  ctx.translate(-cam.x, -cam.y);
  for (const blob of state.maze.contours) {
    for (let ring = 1; ring <= blob.rings; ring += 1) {
      ctx.beginPath();
      ctx.ellipse(blob.x, blob.y, blob.r * ring * 0.42, blob.r * ring * 0.3, 0.4, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(122,77,18,0.13)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
  }
  ctx.restore();
}

function isVisibleNow(state, gx, gy) {
  const p = state.player;
  if (Math.hypot(gx + 0.5 - p.x / CELL, gy + 0.5 - p.y / CELL) <= REVEAL_RADIUS + 0.7) return true;
  for (const flare of state.thrownFlares) {
    if (flare.state === 'burning'
      && Math.hypot(gx + 0.5 - flare.x / CELL, gy + 0.5 - flare.y / CELL) <= 3.6) return true;
  }
  return false;
}

function drawCells(ctx, state, cam) {
  const { maze } = state;
  const { depth } = maze;
  const x0 = Math.max(0, Math.floor(cam.x / CELL));
  const y0 = Math.max(0, Math.floor(cam.y / CELL));
  const x1 = Math.min(maze.cols - 1, Math.ceil((cam.x + VIEW.playWidth) / CELL));
  const y1 = Math.min(maze.rows - 1, Math.ceil((cam.y + VIEW.height) / CELL));
  const t = state.animT;

  for (let gy = y0; gy <= y1; gy += 1) {
    for (let gx = x0; gx <= x1; gx += 1) {
      const cell = idx(maze.cols, gx, gy);
      const px = gx * CELL - cam.x;
      const py = gy * CELL - cam.y;
      if (!state.explored[cell]) {
        // Blank parchment: darker, speckled, holding its secrets.
        ctx.fillStyle = cellHash(gx, gy, 3) > 0.5 ? 'rgba(15,56,72,0.62)' : 'rgba(15,56,72,0.54)';
        ctx.fillRect(px, py, CELL, CELL);
        continue;
      }
      const dim = !isVisibleNow(state, gx, gy);
      if (maze.grid[cell] === WALL) {
        const shade = cellHash(gx, gy, 1);
        ctx.fillStyle = shade > 0.66 ? depth.ink : shade > 0.33 ? depth.deep : '#0a2c3a';
        ctx.fillRect(px, py, CELL, CELL);
        // Ink pooling: a lighter crest where the wall meets open floor.
        const aboveFloor = gy > 0 && maze.grid[idx(maze.cols, gx, gy - 1)] === FLOOR;
        if (aboveFloor) {
          ctx.fillStyle = 'rgba(120,190,205,0.5)';
          ctx.fillRect(px, py, CELL, 5);
          const shimmer = 0.25 + 0.2 * Math.sin(t * 2.4 + gx * 1.7 + gy);
          ctx.fillStyle = 'rgba(180,230,240,' + shimmer.toFixed(3) + ')';
          ctx.fillRect(px + 4 + cellHash(gx, gy, 7) * 22, py + 1.5, 9, 2);
        }
        ctx.strokeStyle = 'rgba(4,24,32,0.55)';
        ctx.lineWidth = 1;
        ctx.strokeRect(px + 0.5, py + 0.5, CELL - 1, CELL - 1);
        if (cellHash(gx, gy, 5) > 0.82) {
          ctx.fillStyle = 'rgba(217,164,65,0.35)';
          ctx.beginPath();
          ctx.arc(px + 8 + cellHash(gx, gy, 9) * 24, py + 8 + cellHash(gx, gy, 11) * 24, 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        ctx.fillStyle = cellHash(gx, gy, 2) > 0.5 ? depth.floor : depth.parchment;
        ctx.fillRect(px, py, CELL, CELL);
        ctx.strokeStyle = 'rgba(122,77,18,0.14)';
        ctx.lineWidth = 1;
        ctx.strokeRect(px + 0.5, py + 0.5, CELL - 1, CELL - 1);
        if (cellHash(gx, gy, 4) > 0.7) {
          ctx.fillStyle = 'rgba(122,77,18,0.2)';
          ctx.beginPath();
          ctx.arc(px + 7 + cellHash(gx, gy, 6) * 26, py + 7 + cellHash(gx, gy, 8) * 26, 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
        const current = maze.currents.get(cell);
        if (current) drawCurrent(ctx, px, py, current, t, gx, gy);
        const bridge = maze.bridges.get(cell);
        if (bridge) drawBridge(ctx, px, py, bridge, t);
      }
      if (dim) {
        ctx.fillStyle = 'rgba(9,42,56,0.2)';
        ctx.fillRect(px, py, CELL, CELL);
      }
    }
  }
}

function drawCurrent(ctx, px, py, current, t, gx, gy) {
  ctx.fillStyle = 'rgba(23,110,140,0.78)';
  ctx.fillRect(px, py, CELL, CELL);
  ctx.strokeStyle = 'rgba(190,235,245,0.85)';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  for (let lane = 0; lane < 2; lane += 1) {
    const phase = ((t * 46 + lane * 20 + (gx + gy) * 7) % 40) - 8;
    const cx = px + CELL / 2 + current.dx * phase;
    const cy = py + CELL / 2 + current.dy * phase + (lane === 0 ? -8 : 8) * (current.dx !== 0 ? 1 : 0)
      + (lane === 0 ? -8 : 8) * (current.dy !== 0 ? 0 : 0);
    const ox = current.dy !== 0 ? (lane === 0 ? -8 : 8) : 0;
    ctx.beginPath();
    ctx.moveTo(cx + ox - current.dx * 7 - current.dy * 5, cy - current.dy * 7 - current.dx * 5);
    ctx.lineTo(cx + ox + current.dx * 6, cy + current.dy * 6);
    ctx.lineTo(cx + ox - current.dx * 7 + current.dy * 5, cy - current.dy * 7 + current.dx * 5);
    ctx.stroke();
  }
}

function drawBridge(ctx, px, py, bridge, t) {
  if (bridge.state === 'collapsed') {
    ctx.fillStyle = '#0d4a63';
    ctx.fillRect(px, py, CELL, CELL);
    ctx.strokeStyle = 'rgba(190,235,245,0.5)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 3; i += 1) {
      ctx.beginPath();
      ctx.arc(px + CELL / 2, py + CELL / 2, 5 + i * 6 + Math.sin(t * 3 + i) * 1.5, 0, Math.PI * 2);
      ctx.stroke();
    }
    return;
  }
  const shake = bridge.state === 'cracking' ? Math.sin(t * 55) * 1.6 : 0;
  ctx.save();
  ctx.translate(shake, 0);
  ctx.fillStyle = '#0d4a63';
  ctx.fillRect(px, py, CELL, CELL);
  for (let plank = 0; plank < 4; plank += 1) {
    ctx.fillStyle = plank % 2 === 0 ? '#9a713f' : '#86602f';
    ctx.fillRect(px + 2, py + 3 + plank * 9.5, CELL - 4, 7.5);
    ctx.fillStyle = 'rgba(60,38,12,0.8)';
    ctx.beginPath();
    ctx.arc(px + 6, py + 6.5 + plank * 9.5, 1.4, 0, Math.PI * 2);
    ctx.arc(px + CELL - 6, py + 6.5 + plank * 9.5, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }
  if (bridge.state === 'cracking') {
    ctx.strokeStyle = 'rgba(40,22,6,0.9)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(px + 4, py + 8);
    ctx.lineTo(px + 16, py + 20);
    ctx.lineTo(px + 12, py + 32);
    ctx.moveTo(px + 36, py + 6);
    ctx.lineTo(px + 24, py + 22);
    ctx.stroke();
  }
  ctx.restore();
}

function drawGate(ctx, state, gate, cam) {
  const c = centerOf(state.maze.cols, gate.cell);
  const x = c.x - cam.x;
  const y = c.y - cam.y;
  const swing = gate.swing;
  ctx.save();
  ctx.translate(x, y);
  // Stone-ink frame.
  ctx.fillStyle = '#22303a';
  ctx.fillRect(-19, -20, 7, 40);
  ctx.fillRect(12, -20, 7, 40);
  ctx.fillRect(-19, -20, 38, 7);
  ctx.fillStyle = '#d9a441';
  ctx.beginPath(); ctx.arc(-15.5, -20, 4, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(15.5, -20, 4, 0, Math.PI * 2); ctx.fill();
  // Barred door, swinging open once unlocked.
  ctx.save();
  ctx.translate(-12, 0);
  ctx.scale(Math.max(0.12, 1 - swing * 0.88), 1);
  ctx.fillStyle = 'rgba(18,52,66,0.92)';
  ctx.fillRect(0, -13, 24, 33);
  ctx.strokeStyle = '#0a222e';
  ctx.lineWidth = 3;
  for (let bar = 0; bar < 4; bar += 1) {
    ctx.beginPath();
    ctx.moveTo(4 + bar * 6, -13);
    ctx.lineTo(4 + bar * 6, 20);
    ctx.stroke();
  }
  ctx.strokeStyle = '#d9a441';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, -12, 22, 31);
  ctx.restore();
  if (!gate.open) {
    // The brass lock, unmistakable.
    ctx.fillStyle = '#d9a441';
    roundRect(ctx, -7, -4, 14, 13, 3);
    ctx.fill();
    ctx.strokeStyle = '#7a4d12';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, -4, 5.5, Math.PI, 0);
    ctx.stroke();
    ctx.fillStyle = '#4a2d08';
    ctx.beginPath(); ctx.arc(0, 2, 2.6, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(-1.2, 2, 2.4, 4.5);
  }
  ctx.restore();
}

function drawExit(ctx, state, cam) {
  const { maze } = state;
  const c = centerOf(maze.cols, maze.exit);
  const x = c.x - cam.x;
  const y = c.y - cam.y;
  const t = state.animT;
  // Beacon: visible through blank parchment, a promise worth finding.
  const beam = ctx.createLinearGradient(x, y - 260, x, y);
  beam.addColorStop(0, 'rgba(255,214,110,0)');
  beam.addColorStop(1, 'rgba(255,214,110,0.5)');
  ctx.fillStyle = beam;
  const sway = Math.sin(t * 1.6) * 4;
  ctx.beginPath();
  ctx.moveTo(x - 9 + sway, y - 260);
  ctx.lineTo(x + 9 + sway, y - 260);
  ctx.lineTo(x + 22, y + 14);
  ctx.lineTo(x - 22, y + 14);
  ctx.closePath();
  ctx.fill();
  if (!state.explored[maze.exit]) return;

  const pulse = 0.5 + 0.5 * Math.sin(t * 3.2);
  ctx.save();
  ctx.translate(x, y);
  // Pool of gold light.
  const pool = ctx.createRadialGradient(0, 6, 2, 0, 6, 46);
  pool.addColorStop(0, 'rgba(255,220,130,' + (0.55 + pulse * 0.25).toFixed(3) + ')');
  pool.addColorStop(1, 'rgba(255,220,130,0)');
  ctx.fillStyle = pool;
  ctx.beginPath(); ctx.arc(0, 6, 46, 0, Math.PI * 2); ctx.fill();
  // The arch itself.
  ctx.fillStyle = '#8f5a16';
  ctx.fillRect(-19, -14, 8, 32);
  ctx.fillRect(11, -14, 8, 32);
  ctx.fillStyle = '#d9a441';
  ctx.fillRect(-21, -16, 12, 6);
  ctx.fillRect(9, -16, 12, 6);
  ctx.beginPath();
  ctx.arc(0, -14, 19, Math.PI, 0);
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#d9a441';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, -14, 19, Math.PI, 0);
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#ffe6a3';
  ctx.stroke();
  drawCompassRose(ctx, 0, -33, 11, t * 0.7, '#d9a441', '#8c2f1b');
  // Doorway glow and steps.
  ctx.fillStyle = 'rgba(255,238,190,' + (0.65 + pulse * 0.3).toFixed(3) + ')';
  ctx.fillRect(-11, -12, 22, 30);
  ctx.fillStyle = '#b97a24';
  ctx.fillRect(-16, 18, 32, 4);
  ctx.fillRect(-20, 22, 40, 4);
  ctx.restore();
  // Label, so the way out reads at a glance even shrunk.
  ctx.font = 'bold 13px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(60,38,6,0.85)';
  const label = 'THE WAY OUT';
  const w = ctx.measureText(label).width + 16;
  roundRect(ctx, x - w / 2, y - 66, w, 20, 9);
  ctx.fill();
  ctx.fillStyle = '#ffd76e';
  ctx.fillText(label, x, y - 52);
}

function drawPickups(ctx, state, cam) {
  const { maze } = state;
  const t = state.animT;
  const place = (item) => {
    const c = centerOf(maze.cols, item.cell);
    return { x: c.x - cam.x, y: c.y - cam.y + Math.sin(t * 2.6 + item.bob) * 2.5, cell: item.cell };
  };
  for (const item of maze.roses) {
    if (item.taken || !state.explored[item.cell]) continue;
    const p = place(item);
    ctx.save();
    ctx.shadowColor = 'rgba(201,138,45,0.8)';
    ctx.shadowBlur = 10;
    drawCompassRose(ctx, p.x, p.y, 13, t * 0.9 + item.bob, '#c0392b', '#d9a441');
    ctx.restore();
  }
  for (const item of maze.keys) {
    if (item.taken || !state.explored[item.cell]) continue;
    const p = place(item);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(Math.sin(t * 2 + item.bob) * 0.25 - 0.5);
    ctx.shadowColor = 'rgba(217,164,65,0.9)';
    ctx.shadowBlur = 12;
    ctx.strokeStyle = '#d9a441';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(-6, 0, 6, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(15, 0); ctx.stroke();
    ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(10, 6); ctx.moveTo(15, 0); ctx.lineTo(15, 7); ctx.stroke();
    ctx.restore();
  }
  for (const item of maze.fragments) {
    if (item.taken || !state.explored[item.cell]) continue;
    const p = place(item);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(-0.18 + Math.sin(t * 1.8 + item.bob) * 0.08);
    ctx.shadowColor = 'rgba(61,125,148,0.8)';
    ctx.shadowBlur = 10;
    ctx.fillStyle = '#f7ecd0';
    roundRect(ctx, -13, -10, 26, 20, 3); ctx.fill();
    ctx.strokeStyle = '#175263'; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.strokeStyle = 'rgba(23,82,99,0.75)'; ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-9, 4); ctx.lineTo(-3, -4); ctx.lineTo(3, 2); ctx.lineTo(9, -5);
    ctx.stroke();
    drawCompassRose(ctx, 7, 5, 4.5, 0, '#c0392b', '#d9a441');
    ctx.restore();
  }
  for (const item of maze.flarePickups) {
    if (item.taken || !state.explored[item.cell]) continue;
    const p = place(item);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(0.5);
    ctx.fillStyle = '#8c4a1b';
    ctx.fillRect(-3, -2, 6, 15);
    ctx.fillStyle = '#e07b2a';
    ctx.beginPath();
    ctx.moveTo(-4.5, -2);
    ctx.quadraticCurveTo(0, -16 - Math.sin(t * 9 + item.bob) * 2.5, 4.5, -2);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd76e';
    ctx.beginPath();
    ctx.moveTo(-2.2, -2);
    ctx.quadraticCurveTo(0, -10, 2.2, -2);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  for (const item of maze.heartPickups) {
    if (item.taken || !state.explored[item.cell]) continue;
    const p = place(item);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(1 + Math.sin(t * 4 + item.bob) * 0.08, 1 + Math.sin(t * 4 + item.bob) * 0.08);
    ctx.fillStyle = '#c0392b';
    ctx.shadowColor = 'rgba(192,57,43,0.7)';
    ctx.shadowBlur = 9;
    ctx.beginPath();
    ctx.moveTo(0, 10);
    ctx.bezierCurveTo(-14, -2, -8, -13, 0, -5);
    ctx.bezierCurveTo(8, -13, 14, -2, 0, 10);
    ctx.fill();
    ctx.restore();
  }
  for (const stake of maze.stakes) {
    if (!state.explored[stake.cell]) continue;
    const c = centerOf(maze.cols, stake.cell);
    const x = c.x - cam.x;
    const y = c.y - cam.y;
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = '#5c3d14';
    ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(0, 14); ctx.lineTo(0, -15); ctx.stroke();
    ctx.fillStyle = stake.lit ? '#2e8b6e' : 'rgba(120,120,120,0.75)';
    ctx.beginPath();
    ctx.moveTo(0, -15);
    ctx.lineTo(15 + Math.sin(t * 5) * 1.6, -10);
    ctx.lineTo(0, -5);
    ctx.closePath(); ctx.fill();
    if (stake.lit) drawCompassRose(ctx, 0, 16, 6, t, '#2e8b6e', '#d9a441');
    ctx.restore();
  }
}

export function drawPlayerFigure(ctx, x, y, facing, walkPhase, scale, invulnBlink) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  if (invulnBlink) ctx.globalAlpha = 0.45;
  // Shadow.
  ctx.fillStyle = 'rgba(20,40,50,0.3)';
  ctx.beginPath(); ctx.ellipse(0, 14, 13, 5, 0, 0, Math.PI * 2); ctx.fill();
  const bob = Math.abs(Math.sin(walkPhase)) * 2.2;
  ctx.translate(0, -bob);
  // Scarf trailing behind the facing direction.
  ctx.save();
  ctx.rotate(facing);
  ctx.strokeStyle = '#c0392b';
  ctx.lineWidth = 4.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-4, 2);
  ctx.quadraticCurveTo(-13, 3 + Math.sin(walkPhase * 1.4) * 3, -19, 7 + Math.sin(walkPhase * 1.4 + 1) * 4);
  ctx.stroke();
  ctx.restore();
  // Cloak.
  ctx.fillStyle = '#175263';
  ctx.beginPath();
  ctx.moveTo(0, -6);
  ctx.quadraticCurveTo(13, -2, 11, 13);
  ctx.quadraticCurveTo(0, 17, -11, 13);
  ctx.quadraticCurveTo(-13, -2, 0, -6);
  ctx.fill();
  ctx.fillStyle = '#1f6a80';
  ctx.beginPath();
  ctx.moveTo(0, -6);
  ctx.quadraticCurveTo(9, -2, 8, 12);
  ctx.quadraticCurveTo(0, 15, -4, 12);
  ctx.quadraticCurveTo(-5, -2, 0, -6);
  ctx.fill();
  // Satchel with a rolled chart.
  ctx.fillStyle = '#8a5a24';
  roundRect(ctx, 5, 3, 9, 8, 2); ctx.fill();
  ctx.fillStyle = '#f7ecd0';
  ctx.save();
  ctx.translate(9, 1);
  ctx.rotate(0.7);
  ctx.fillRect(-2, -8, 4, 10);
  ctx.restore();
  // Head and wide cartographer's hat.
  ctx.fillStyle = '#e8b98a';
  ctx.beginPath(); ctx.arc(0, -9, 6.4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#6b4517';
  ctx.beginPath(); ctx.ellipse(0, -12.5, 11.5, 3.6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#7d521e';
  ctx.beginPath();
  ctx.moveTo(-6, -12.5);
  ctx.quadraticCurveTo(0, -21, 6, -12.5);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#d9a441';
  ctx.fillRect(-6, -14.2, 12, 2.2);
  // Compass glint in hand, toward facing.
  const hx = Math.cos(facing) * 12;
  const hy = Math.sin(facing) * 6 + 4;
  drawCompassRose(ctx, hx, hy, 5, facing, '#d9a441', '#8c2f1b');
  ctx.restore();
}

function drawBlot(ctx, state, blot, cam) {
  const x = blot.x - cam.x;
  const y = blot.y - cam.y;
  const t = state.animT;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(10,25,35,0.35)';
  ctx.beginPath(); ctx.ellipse(0, 13, 15, 5.5, 0, 0, Math.PI * 2); ctx.fill();
  const base = blot.mode === 'chase' ? 17 : 15.5;
  ctx.beginPath();
  for (let i = 0; i <= 14; i += 1) {
    const angle = (i / 14) * Math.PI * 2;
    const wob = Math.sin(angle * 3 + blot.wobble) * 2.6
      + Math.sin(angle * 5 - blot.wobble * 1.3) * 1.6
      + (blot.mode === 'chase' ? Math.max(0, Math.sin(angle * 7 + blot.wobble * 2)) * 3 : 0);
    const r = base + wob;
    const px = Math.cos(angle) * r;
    const py = Math.sin(angle) * r * 0.92;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = blot.mode === 'flee' ? '#3a4a56' : '#101c26';
  ctx.fill();
  ctx.strokeStyle = 'rgba(90,160,190,0.5)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // Ink drips.
  ctx.fillStyle = '#101c26';
  for (let i = 0; i < 3; i += 1) {
    const dx = -10 + i * 10;
    const drip = 3 + Math.sin(t * 4 + blot.wobble + i * 2) * 2;
    ctx.beginPath();
    ctx.ellipse(dx, base * 0.86 + drip * 0.4, 2.6, drip, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Eyes: white, amber when hunting, squeezed when fleeing.
  const lookX = clamp((state.player.x - blot.x) / 60, -2.6, 2.6);
  const lookY = clamp((state.player.y - blot.y) / 60, -2, 2);
  for (const side of [-1, 1]) {
    const ex = side * 6;
    if (blot.mode === 'flee') {
      ctx.strokeStyle = '#f4e3b2';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(ex - 3.4, -4); ctx.lineTo(ex + 3.4, -1);
      ctx.moveTo(ex - 3.4, -1); ctx.lineTo(ex + 3.4, -4);
      ctx.stroke();
    } else {
      ctx.fillStyle = blot.mode === 'chase' ? '#ffb13c' : '#f7ecd0';
      ctx.beginPath(); ctx.arc(ex, -3, 4.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#101c26';
      ctx.beginPath(); ctx.arc(ex + lookX, -3 + lookY, 2.1, 0, Math.PI * 2); ctx.fill();
    }
  }
  // Mouth.
  ctx.strokeStyle = blot.mode === 'chase' ? '#ffb13c' : 'rgba(247,236,208,0.8)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  if (blot.mode === 'chase') {
    ctx.arc(0, 5, 5.5, 0.15 * Math.PI, 0.85 * Math.PI);
  } else if (blot.mode === 'flee') {
    ctx.arc(0, 9, 3.4, 1.15 * Math.PI, 1.85 * Math.PI);
  } else {
    ctx.moveTo(-4, 6);
    ctx.quadraticCurveTo(0, 8.5, 4, 6);
  }
  ctx.stroke();
  ctx.restore();
}

function drawFlares(ctx, state, cam) {
  const t = state.animT;
  for (const flare of state.thrownFlares) {
    const x = flare.x - cam.x;
    let y = flare.y - cam.y;
    if (flare.state === 'flying') {
      const k = clamp(flare.t / flare.flyTime, 0, 1);
      y -= Math.sin(k * Math.PI) * 46;
      ctx.fillStyle = 'rgba(20,40,50,0.3)';
      ctx.beginPath(); ctx.ellipse(x, flare.y - cam.y + 4, 6, 2.4, 0, 0, Math.PI * 2); ctx.fill();
    } else {
      const glow = ctx.createRadialGradient(x, y, 4, x, y, CELL * 3.1);
      glow.addColorStop(0, 'rgba(255,176,66,0.5)');
      glow.addColorStop(1, 'rgba(255,176,66,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(x, y, CELL * 3.1, 0, Math.PI * 2); ctx.fill();
    }
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = '#8c4a1b';
    ctx.fillRect(-2.4, 0, 4.8, 11);
    ctx.fillStyle = '#e07b2a';
    ctx.beginPath();
    ctx.moveTo(-5, 1);
    ctx.quadraticCurveTo(0, -17 - Math.sin(t * 11) * 3, 5, 1);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffe6a3';
    ctx.beginPath();
    ctx.moveTo(-2.4, 1);
    ctx.quadraticCurveTo(0, -10, 2.4, 1);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
}

/** Draw the whole play area (everything left of the sidebar). */
export function drawWorld(ctx, state) {
  const cam = cameraFor(state);
  state.camera = cam;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, VIEW.playWidth, VIEW.height);
  ctx.clip();
  if (state.shake > 0) {
    ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
  }
  drawParchment(ctx, state, cam);
  drawCells(ctx, state, cam);

  // Click-path breadcrumbs.
  if (state.clickPath.length > 0) {
    ctx.fillStyle = 'rgba(201,138,45,0.85)';
    state.clickPath.forEach((point, i) => {
      if (i % 2 !== 0) return;
      ctx.beginPath();
      ctx.arc(point.x - cam.x, point.y - cam.y, 3.2, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  drawExit(ctx, state, cam);
  for (const gate of state.maze.gates) {
    if (state.explored[gate.cell]) drawGate(ctx, state, gate, cam);
  }
  drawPickups(ctx, state, cam);
  drawFlares(ctx, state, cam);

  for (const blot of state.blots) {
    const gx = Math.floor(blot.x / CELL);
    const gy = Math.floor(blot.y / CELL);
    if (state.explored[idx(state.maze.cols, gx, gy)] || dist(blot.x, blot.y, state.player.x, state.player.y) < CELL * 5) {
      drawBlot(ctx, state, blot, cam);
    }
  }

  const p = state.player;
  const blink = p.invuln > 0 && Math.floor(state.animT * 12) % 2 === 0;
  // A soft pool of lamplight around the cartographer.
  const lamp = ctx.createRadialGradient(p.x - cam.x, p.y - cam.y, 10, p.x - cam.x, p.y - cam.y, CELL * 4.9);
  lamp.addColorStop(0, 'rgba(255,230,170,0.20)');
  lamp.addColorStop(1, 'rgba(255,230,170,0)');
  ctx.fillStyle = lamp;
  ctx.beginPath(); ctx.arc(p.x - cam.x, p.y - cam.y, CELL * 4.9, 0, Math.PI * 2); ctx.fill();
  drawPlayerFigure(ctx, p.x - cam.x, p.y - cam.y, p.facing, p.walkPhase, 1.14, blink);

  for (const particle of state.particles) {
    const alpha = clamp(1 - particle.t / particle.life, 0, 1);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = particle.color;
    ctx.beginPath();
    ctx.arc(particle.x - cam.x, particle.y - cam.y, particle.size * alpha + 0.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  ctx.font = 'bold 14px Georgia, serif';
  ctx.textAlign = 'center';
  for (const floater of state.floaters) {
    const alpha = clamp(1 - floater.t / floater.life, 0, 1);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgba(247,236,208,0.9)';
    const w = ctx.measureText(floater.text).width + 14;
    roundRect(ctx, floater.x - cam.x - w / 2, floater.y - cam.y - 15, w, 21, 9);
    ctx.fill();
    ctx.fillStyle = floater.color;
    ctx.fillText(floater.text, floater.x - cam.x, floater.y - cam.y);
  }
  ctx.globalAlpha = 1;

  // Vignette and hurt flash.
  const vig = ctx.createRadialGradient(
    VIEW.playWidth / 2, VIEW.height / 2, 300,
    VIEW.playWidth / 2, VIEW.height / 2, 720,
  );
  vig.addColorStop(0, 'rgba(5,25,35,0)');
  vig.addColorStop(1, 'rgba(5,25,35,0.34)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, VIEW.playWidth, VIEW.height);
  if (state.hurtFlash > 0) {
    ctx.fillStyle = 'rgba(160,30,20,' + (state.hurtFlash * 0.22).toFixed(3) + ')';
    ctx.fillRect(0, 0, VIEW.playWidth, VIEW.height);
  }
  ctx.restore();
}
