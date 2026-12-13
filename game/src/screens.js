// screens.js — campaign map, victory breakdown, codex, achievements,
// stats/accessibility and pause/help overlays for The Sunken Atlas II.

import { CHARTS, REALMS, CODEX, ACHIEVEMENTS, CONTROLS_HELP, GUIDE_NAME } from './data.js';
import {
  panel, parchmentPanel, text, wrappedText, button, meter, drawStar, drawLock,
  drawCompassRose, divider, roundRect, FONT_TITLE, FONT_BODY,
} from './ui.js';
import { tileHash, formatClock, dailySeedString } from './rng.js';
import { chartUnlocked, totalStars } from './save.js';

export const W = 1280, H = 800;

function reg(G, id, x, y, w, h, data = null) {
  G.buttons.push({ id, x, y, w, h, data });
  return G.hoverId === id;
}

/** Deep-sea backdrop: gradient, contour rings, drifting motes, wave lines. */
export function drawBackdrop(ctx, G, realmIdx = 3) {
  const pal = REALMS[realmIdx].palette;
  const grad = ctx.createRadialGradient(W / 2, H * 0.32, 80, W / 2, H / 2, 900);
  grad.addColorStop(0, pal.water);
  grad.addColorStop(0.55, pal.deep);
  grad.addColorStop(1, '#03090e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
  // Bathymetric contour rings, like a sea chart.
  ctx.save();
  for (let i = 0; i < 26; i++) {
    const cx = 140 + tileHash(i, 3, 11) * (W - 280);
    const cy = 90 + tileHash(i, 7, 13) * (H - 180);
    const baseR = 40 + tileHash(i, 5, 17) * 150;
    for (let ring = 0; ring < 4; ring++) {
      ctx.beginPath();
      ctx.strokeStyle = `rgba(160,210,225,${0.10 - ring * 0.02})`;
      ctx.lineWidth = 1.1;
      for (let a = 0; a <= Math.PI * 2 + 0.1; a += 0.18) {
        const wob = 1 + 0.16 * Math.sin(a * 3 + i * 1.7 + ring);
        const px = cx + Math.cos(a) * baseR * wob * (1 + ring * 0.34);
        const py = cy + Math.sin(a) * baseR * 0.62 * wob * (1 + ring * 0.34);
        if (a === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
  }
  // Latitude/longitude graticule.
  ctx.strokeStyle = 'rgba(160,210,225,0.06)';
  for (let x = 80; x < W; x += 80) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
  for (let y = 80; y < H; y += 80) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
  // Plankton motes.
  const t = G.options.reduceMotion ? 0 : G.t;
  for (let i = 0; i < 90; i++) {
    const mx = (tileHash(i, 21, 3) * W + Math.sin(t * 0.24 + i) * 9 + W) % W;
    const my = (tileHash(i, 33, 5) * H + Math.cos(t * 0.18 + i * 1.3) * 7 + H) % H;
    ctx.fillStyle = `rgba(190,235,255,${0.12 + tileHash(i, 9, 7) * 0.3})`;
    ctx.beginPath();
    ctx.arc(mx, my, 1 + tileHash(i, 4, 9) * 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** Mara's portrait: hooded tide-archivist with a lantern and ink-stained gloves. */
export function drawGuidePortrait(ctx, cx, cy, r, t = 0) {
  ctx.save();
  ctx.translate(cx, cy);
  // Halo ring + backdrop disc.
  const halo = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, r * 1.25);
  halo.addColorStop(0, 'rgba(255,233,176,0.5)');
  halo.addColorStop(1, 'rgba(255,233,176,0)');
  ctx.fillStyle = halo;
  ctx.beginPath(); ctx.arc(0, 0, r * 1.25, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = '#123845'; ctx.fill();
  ctx.strokeStyle = '#d6b26a'; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.clip();
  // Cloak.
  ctx.fillStyle = '#1d5a63';
  ctx.beginPath();
  ctx.moveTo(-r * 0.85, r);
  ctx.quadraticCurveTo(-r * 0.7, -r * 0.15, 0, -r * 0.28);
  ctx.quadraticCurveTo(r * 0.7, -r * 0.15, r * 0.85, r);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#17474f';
  ctx.beginPath();
  ctx.moveTo(-r * 0.85, r);
  ctx.quadraticCurveTo(-r * 0.4, r * 0.1, -r * 0.1, r);
  ctx.closePath(); ctx.fill();
  // Hood.
  ctx.fillStyle = '#256b73';
  ctx.beginPath();
  ctx.arc(0, -r * 0.34, r * 0.52, Math.PI * 0.95, Math.PI * 2.05);
  ctx.quadraticCurveTo(r * 0.55, r * 0.1, r * 0.34, r * 0.22);
  ctx.lineTo(-r * 0.34, r * 0.22);
  ctx.quadraticCurveTo(-r * 0.55, r * 0.1, -r * 0.52, -r * 0.34);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#d6b26a'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(0, -r * 0.34, r * 0.52, Math.PI * 1.02, Math.PI * 1.98); ctx.stroke();
  // Face.
  ctx.fillStyle = '#e8b98d';
  ctx.beginPath(); ctx.ellipse(0, -r * 0.3, r * 0.33, r * 0.4, 0, 0, Math.PI * 2); ctx.fill();
  // Hair strands.
  ctx.strokeStyle = '#4a3220'; ctx.lineWidth = r * 0.07; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-r * 0.3, -r * 0.62); ctx.quadraticCurveTo(-r * 0.42, -r * 0.1, -r * 0.36, r * 0.3); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(r * 0.3, -r * 0.62); ctx.quadraticCurveTo(r * 0.42, -r * 0.1, r * 0.36, r * 0.3); ctx.stroke();
  // Eyes, brows, smile.
  ctx.fillStyle = '#26303a';
  ctx.beginPath(); ctx.arc(-r * 0.13, -r * 0.34, r * 0.045, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(r * 0.13, -r * 0.34, r * 0.045, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#4a3220'; ctx.lineWidth = r * 0.035;
  ctx.beginPath(); ctx.moveTo(-r * 0.2, -r * 0.47); ctx.lineTo(-r * 0.06, -r * 0.45); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(r * 0.06, -r * 0.45); ctx.lineTo(r * 0.2, -r * 0.47); ctx.stroke();
  ctx.strokeStyle = '#9a5a44';
  ctx.beginPath(); ctx.arc(0, -r * 0.12, r * 0.13, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke();
  // Brass compass pendant.
  ctx.strokeStyle = '#d6b26a'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(-r * 0.2, r * 0.05); ctx.quadraticCurveTo(0, r * 0.34, r * 0.2, r * 0.05); ctx.stroke();
  drawCompassRose(ctx, 0, r * 0.4, r * 0.17, Math.sin(t * 0.8) * 0.5);
  // Lantern at her side.
  const lx = r * 0.62, ly = r * 0.52 + Math.sin(t * 1.6) * r * 0.03;
  const lg = ctx.createRadialGradient(lx, ly, 2, lx, ly, r * 0.55);
  lg.addColorStop(0, 'rgba(255,220,140,0.85)');
  lg.addColorStop(1, 'rgba(255,220,140,0)');
  ctx.fillStyle = lg;
  ctx.beginPath(); ctx.arc(lx, ly, r * 0.55, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#8a6a35'; ctx.lineWidth = 2;
  roundRect(ctx, lx - r * 0.13, ly - r * 0.18, r * 0.26, r * 0.36, 4);
  ctx.fillStyle = '#ffe9a8'; ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(lx, ly - r * 0.18); ctx.lineTo(lx, ly - r * 0.3); ctx.stroke();
  ctx.restore();
}

/** Node position for chart index 0..11 on the campaign map (snake path). */
export function chartNodePos(i) {
  const realm = Math.floor(i / 3);
  const colRaw = i % 3;
  const col = realm % 2 === 0 ? colRaw : 2 - colRaw;
  return { x: 292 + col * 258, y: 244 + realm * 108, realm, col };
}

export function drawCampaignMap(ctx, G) {
  drawBackdrop(ctx, G, 0);
  const save = G.save;
  // Title block.
  drawCompassRose(ctx, 92, 74, 44, G.t * 0.15);
  drawCompassRose(ctx, W - 92, 74, 44, -G.t * 0.12);
  text(ctx, 'THE SUNKEN ATLAS II', W / 2, 66, {
    size: 54, font: FONT_TITLE, weight: '700', color: '#ffeec2', align: 'center', shadow: true, spacing: 3,
  });
  text(ctx, 'A cartographer’s drowned maze · 12 charts · 4 realms · ink the streets, outwit the wardens, find the gold way-out',
    W / 2, 96, { size: 15.5, color: '#cfe6dd', align: 'center', shadow: true });
  divider(ctx, W / 2 - 330, 114, 660);

  // Parchment chart.
  parchmentPanel(ctx, 36, 132, 876, 540);
  text(ctx, 'CAMPAIGN CHART', 72, 170, { size: 21, font: FONT_TITLE, weight: '700', color: '#3a2a10', spacing: 2 });
  text(ctx, 'four drowned realms · three charts each · ★ = par stars · 🔒 = finish the chart before to unlock',
    300, 170, { size: 12.5, color: '#5a4420' });
  // Realm bands + labels.
  for (let r = 0; r < 4; r++) {
    const y = 188 + r * 108;
    const pal = REALMS[r].palette;
    ctx.save();
    roundRect(ctx, 56, y, 836, 96, 12);
    ctx.fillStyle = pal.water;
    ctx.globalAlpha = 0.88;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(90,64,28,0.55)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    // Wave ticks inside the band.
    ctx.strokeStyle = 'rgba(220,245,255,0.20)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 26; i++) {
      const wx = 76 + tileHash(i, r, 31) * 790;
      const wy = y + 14 + tileHash(i, r, 37) * 72;
      ctx.beginPath();
      ctx.arc(wx, wy, 7, Math.PI * 1.08, Math.PI * 1.72);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(wx + 13, wy, 7, Math.PI * 1.08, Math.PI * 1.72);
      ctx.stroke();
    }
    ctx.restore();
    text(ctx, REALMS[r].name, 72, y + 52, { size: 16, font: FONT_TITLE, weight: '700', color: '#ffeec2', shadow: true });
    text(ctx, REALMS[r].biome, 72, y + 72, { size: 11.5, color: 'rgba(230,245,240,0.85)' });
  }

  // Winding route between chart nodes.
  ctx.save();
  ctx.strokeStyle = 'rgba(255,217,138,0.85)';
  ctx.lineWidth = 3;
  ctx.setLineDash([2, 9]);
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i < 12; i++) {
    const p = chartNodePos(i);
    if (i === 0) ctx.moveTo(p.x, p.y);
    else {
      const prev = chartNodePos(i - 1);
      const mx = (prev.x + p.x) / 2, my = (prev.y + p.y) / 2;
      ctx.quadraticCurveTo(prev.x, my, mx, my);
      ctx.quadraticCurveTo(p.x, my, p.x, p.y);
    }
  }
  ctx.stroke();
  ctx.restore();

  // Chart nodes.
  CHARTS.forEach((chart, i) => {
    const p = chartNodePos(i);
    const unlocked = chartUnlocked(save, chart.id);
    const stars = save.stars[chart.id] || 0;
    const selected = G.selected === i;
    const hover = reg(G, `chart-${i}`, p.x - 62, p.y - 40, 124, 86);
    ctx.save();
    if (selected || hover) {
      const glow = ctx.createRadialGradient(p.x, p.y, 6, p.x, p.y, 62);
      glow.addColorStop(0, 'rgba(255,222,140,0.55)');
      glow.addColorStop(1, 'rgba(255,222,140,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(p.x, p.y, 62, 0, Math.PI * 2); ctx.fill();
    }
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = 10; ctx.shadowOffsetY = 4;
    ctx.beginPath(); ctx.arc(p.x, p.y, selected ? 34 : 30, 0, Math.PI * 2);
    const ng = ctx.createRadialGradient(p.x - 10, p.y - 12, 4, p.x, p.y, 36);
    if (!unlocked) { ng.addColorStop(0, '#5a6068'); ng.addColorStop(1, '#33383f'); }
    else if (stars === 3) { ng.addColorStop(0, '#ffe9a8'); ng.addColorStop(1, '#c9962e'); }
    else { ng.addColorStop(0, '#f2e3ba'); ng.addColorStop(1, '#c8a869'); }
    ctx.fillStyle = ng;
    ctx.fill();
    ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    ctx.strokeStyle = selected ? '#fff3c9' : '#7a5a28';
    ctx.lineWidth = selected ? 3.4 : 2.2;
    ctx.stroke();
    ctx.beginPath(); ctx.arc(p.x, p.y, (selected ? 34 : 30) - 6, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(122,90,40,0.6)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    if (unlocked) {
      text(ctx, String(chart.id), p.x, p.y + 2, {
        size: 27, font: FONT_TITLE, weight: '700', color: '#3a2a10', align: 'center', baseline: 'middle',
      });
    } else {
      drawLock(ctx, p.x, p.y, 15);
    }
    // Stars under the node, name below that.
    for (let s = 0; s < 3; s++) drawStar(ctx, p.x - 22 + s * 22, p.y + 44, 9.5, s < stars);
    text(ctx, chart.name, p.x, p.y + 70, {
      size: 12.5, weight: '700', color: selected ? '#fff3c9' : '#eaf3ec', align: 'center', shadow: true,
    });
    ctx.restore();
  });

  // Right rail: selected chart + modes.
  panel(ctx, 932, 132, 312, 540);
  const chart = CHARTS[G.selected];
  const realm = REALMS[chart.realm];
  drawGuidePortrait(ctx, 990, 196, 42, G.t);
  text(ctx, GUIDE_NAME, 1046, 186, { size: 15, font: FONT_TITLE, weight: '700', color: '#ffeec2' });
  wrappedText(ctx, '“Pick a chart, cartographer. I shall annotate — you shall not drown. Probably.”',
    1046, 206, 184, { size: 12, lineHeight: 16, color: '#cfe6dd' });
  divider(ctx, 956, 252, 264);
  text(ctx, `CHART ${chart.id} · ${realm.name.split('· ')[1] || ''}`, 956, 278, { size: 12, weight: '700', color: '#ffd98a', spacing: 1 });
  text(ctx, chart.name, 956, 304, { size: 21, font: FONT_TITLE, weight: '700', color: '#fff6dd' });
  wrappedText(ctx, chart.blurb, 956, 326, 264, { size: 13, lineHeight: 18, color: '#d9e8df' });
  const meta = [
    [`${chart.w}×${chart.h} streets`, `${chart.algo} carving`],
    [`${chart.wardens} ink wardens`, `${chart.keys} key-gate${chart.keys > 1 ? 's' : ''}`],
    [`${chart.portals} portal pair${chart.portals > 1 ? 's' : ''}`, `${chart.currents} currents`],
  ];
  meta.forEach((row, i) => {
    row.forEach((cell, j) => {
      const bx = 956 + j * 136, by = 372 + i * 30;
      roundRect(ctx, bx, by, 128, 24, 7);
      ctx.fillStyle = 'rgba(255,255,255,0.07)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(214,178,106,0.4)';
      ctx.stroke();
      text(ctx, cell, bx + 64, by + 16, { size: 11.5, color: '#f3e9cf', align: 'center' });
    });
  });
  const best = save.bestTime[chart.id];
  text(ctx, best ? `Best run ${formatClock(best)} · ${save.bestSteps[chart.id]} steps · ghost recorded`
    : 'No run recorded yet — the ghost slot is empty.',
    956, 476, { size: 12, color: '#b9d2c6' });
  const unlocked = chartUnlocked(save, chart.id);
  let hover = reg(G, 'start-chart', 956, 490, 264, 46);
  button(ctx, 956, 490, 264, 46, unlocked ? `▶  Chart ${chart.id} — Begin` : '🔒  Locked — finish the chart before',
    { hover, active: unlocked });
  hover = reg(G, 'daily', 956, 546, 128, 42);
  button(ctx, 956, 546, 128, 42, '☀ Daily Seed', { hover, sub: dailySeedString().slice(6) });
  hover = reg(G, 'free', 1092, 546, 128, 42);
  button(ctx, 1092, 546, 128, 42, '✎ Free Chart', { hover, sub: 'your own seed' });
  hover = reg(G, 'open-codex', 956, 598, 84, 38);
  button(ctx, 956, 598, 84, 38, 'Codex', { hover });
  hover = reg(G, 'open-ach', 1048, 598, 84, 38);
  button(ctx, 1048, 598, 84, 38, 'Feats', { hover });
  hover = reg(G, 'open-stats', 1140, 598, 80, 38);
  button(ctx, 1140, 598, 80, 38, 'Options', { hover });
  text(ctx, `★ ${totalStars(save)} / 36 stars · ${save.stats.victories} charts finished · progress saved`,
    1088, 658, { size: 12, color: '#b9d2c6', align: 'center' });

  text(ctx, 'WASD / arrows walk · click charts a path · Shift sprint · C chalk · E echo hint · F flare · Tab codex · Esc pause',
    W / 2, 706, { size: 13.5, color: '#cfe6dd', align: 'center', shadow: true });
  text(ctx, 'Every run is timed and step-counted against par. Your best run returns as a ghost to race.',
    W / 2, 730, { size: 12.5, color: 'rgba(207,230,221,0.75)', align: 'center' });
  if (G.seedInput !== null) drawSeedInput(ctx, G);
  if (G.panel) drawPanelOverlay(ctx, G);
}

export function drawSeedInput(ctx, G) {
  ctx.save();
  ctx.fillStyle = 'rgba(3,10,16,0.72)';
  ctx.fillRect(0, 0, W, H);
  parchmentPanel(ctx, W / 2 - 300, H / 2 - 130, 600, 260);
  text(ctx, 'FREE CHART', W / 2, H / 2 - 78, { size: 30, font: FONT_TITLE, weight: '700', color: '#3a2a10', align: 'center' });
  text(ctx, 'Name a seed — any word drowns a city of its own. Same seed, same streets.',
    W / 2, H / 2 - 48, { size: 13.5, color: '#5a4420', align: 'center' });
  roundRect(ctx, W / 2 - 220, H / 2 - 26, 440, 52, 10);
  ctx.fillStyle = '#fff8e2';
  ctx.fill();
  ctx.strokeStyle = '#8a6a35'; ctx.lineWidth = 2; ctx.stroke();
  const caret = Math.floor(G.t * 2) % 2 === 0 ? '▌' : '';
  text(ctx, (G.seedInput || '') + caret, W / 2, H / 2 + 8, {
    size: 24, font: FONT_TITLE, weight: '700', color: '#26303a', align: 'center',
  });
  let hover = reg(G, 'seed-go', W / 2 - 220, H / 2 + 44, 210, 44);
  button(ctx, W / 2 - 220, H / 2 + 44, 210, 44, '▶  Dive this seed', { hover, active: true });
  hover = reg(G, 'seed-cancel', W / 2 + 10, H / 2 + 44, 210, 44);
  button(ctx, W / 2 + 10, H / 2 + 44, 210, 44, 'Back to the Atlas', { hover });
  ctx.restore();
}

export function drawVictory(ctx, G) {
  const r = G.result;
  if (!r) return;
  ctx.save();
  ctx.fillStyle = 'rgba(3,10,16,0.55)';
  ctx.fillRect(0, 0, W, H);
  // Breakdown parchment.
  parchmentPanel(ctx, 56, 92, 560, 616);
  drawCompassRose(ctx, 336, 168, 40, G.t * 0.4);
  text(ctx, 'WAY OUT FOUND', 336, 238, { size: 40, font: FONT_TITLE, weight: '700', color: '#3a2a10', align: 'center', spacing: 2 });
  text(ctx, `${r.chartName} · ${r.realmName}`, 336, 266, { size: 15, color: '#5a4420', align: 'center' });
  for (let s = 0; s < 3; s++) {
    const pop = G.options.reduceMotion ? 1 : Math.min(1, Math.max(0, (G.t - G.resultAt - s * 0.28) * 3));
    drawStar(ctx, 336 - 64 + s * 64, 316, 30 * (0.6 + 0.4 * pop), s < r.stars);
  }
  text(ctx, r.stars === 3 ? 'Par perfect — Mara is speechless. Almost.'
    : r.stars === 2 ? 'A fine chart. One star still sleeps in the deep.'
    : 'Out, alive, and mostly dry. The Atlas accepts this draft.',
    336, 362, { size: 14, color: '#5a4420', align: 'center' });
  divider(ctx, 116, 380, 440, 'rgba(122,90,40,0.7)');
  const rows = [
    ['Time', `${formatClock(r.time)}  (par ${formatClock(r.parTime)})`, r.time <= r.parTime],
    ['Steps counted', `${r.steps}  (par ${r.parSteps})`, r.steps <= r.parSteps],
    ['Chart inked', `${Math.round(r.charted * 100)}% of streets`, r.charted >= 0.6],
    ['Compass roses', `${r.roses} gathered`, r.roses >= 3],
    ['Ink & relics', `${r.ink} ink · ${r.relics} relics`, r.relics >= 1],
    ['Hearts kept', `${r.hearts} of 3${r.heartsLost ? ` (${r.heartsLost} lost)` : ' — untouched!'}`, r.heartsLost === 0],
    ['Score', `${r.score.toLocaleString('en-US')} points`, true],
    ['Ghost', r.ghostText, r.beatGhost],
  ];
  rows.forEach(([label, value, good], i) => {
    const y = 410 + i * 27;
    if (i % 2 === 0) {
      roundRect(ctx, 96, y - 20, 480, 27, 7);
      ctx.fillStyle = 'rgba(122,90,40,0.10)';
      ctx.fill();
    }
    text(ctx, label, 116, y, { size: 14.5, weight: '700', color: '#4a3512' });
    text(ctx, `${good ? '✓ ' : ''}${value}`, 556, y, { size: 14.5, color: good ? '#2e6b34' : '#5a4420', align: 'right' });
  });
  let hover = reg(G, 'next-chart', 96, 668 - 36, 224, 44);
  button(ctx, 96, 632, 224, 44, r.hasNext ? '▶  Next chart' : '▶  Back to Atlas', { hover, active: true });
  hover = reg(G, 'replay', 336, 632, 240, 44);
  button(ctx, 336, 632, 240, 44, '↻  Race your ghost again', { hover });
  // Codex / feats side panel keeps the victory screen dense and useful.
  drawSidePanel(ctx, G, 648, 92, 576, 616);
  ctx.restore();
}

/** Codex + achievements tabs, used on victory and as an overlay. */
export function drawSidePanel(ctx, G, x, y, w, h) {
  panel(ctx, x, y, w, h);
  const tab = G.panel === 'ach' ? 'ach' : 'codex';
  let hover = reg(G, 'tab-codex', x + 20, y + 18, 150, 38);
  button(ctx, x + 20, y + 18, 150, 38, '📖  Codex', { hover, active: tab === 'codex' });
  hover = reg(G, 'tab-ach', x + 182, y + 18, 190, 38);
  button(ctx, x + 182, y + 18, 190, 38, '🏅  Achievements', { hover, active: tab === 'ach' });
  text(ctx, `${Object.keys(G.save.achievements).length} / ${ACHIEVEMENTS.length} feats`,
    x + w - 24, y + 42, { size: 13, color: '#b9d2c6', align: 'right' });
  divider(ctx, x + 24, y + 70, w - 48);

  if (tab === 'codex') {
    let cy = y + 92;
    for (const entry of CODEX) {
      if (cy > y + h - 58) break;
      drawCompassRose(ctx, x + 44, cy + 12, 15, tileHash(entry.name.length, 2, 3) * 6);
      text(ctx, entry.name, x + 72, cy + 8, { size: 14.5, font: FONT_TITLE, weight: '700', color: '#ffeec2' });
      text(ctx, entry.tab.toUpperCase(), x + w - 24, cy + 8, { size: 10.5, weight: '700', color: '#ffd98a', align: 'right', spacing: 1 });
      const used = wrappedText(ctx, entry.text, x + 72, cy + 28, w - 100, {
        size: 12, lineHeight: 16, color: '#cfe0d6',
      });
      cy += 34 + used + 8;
    }
  } else {
    ACHIEVEMENTS.forEach((ach, i) => {
      const col = i % 2, row = Math.floor(i / 2);
      const bx = x + 20 + col * ((w - 52) / 2 + 12);
      const by = y + 88 + row * 80;
      const bw = (w - 52) / 2;
      const got = !!G.save.achievements[ach.id];
      roundRect(ctx, bx, by, bw, 68, 10);
      ctx.fillStyle = got ? 'rgba(255,217,138,0.14)' : 'rgba(255,255,255,0.05)';
      ctx.fill();
      ctx.strokeStyle = got ? 'rgba(255,217,138,0.8)' : 'rgba(214,178,106,0.35)';
      ctx.lineWidth = 1.3;
      ctx.stroke();
      drawStar(ctx, bx + 26, by + 26, 14, got);
      text(ctx, ach.name, bx + 50, by + 24, { size: 13.5, weight: '700', color: got ? '#ffeec2' : '#9fb4aa' });
      wrappedText(ctx, ach.desc, bx + 50, by + 44, bw - 62, { size: 11.5, lineHeight: 15, color: '#b9d2c6' });
      text(ctx, got ? 'UNLOCKED' : 'locked', bx + bw - 12, by + 18, {
        size: 9.5, weight: '700', color: got ? '#ffd98a' : 'rgba(185,210,198,0.55)', align: 'right',
      });
    });
  }
}

export function drawPanelOverlay(ctx, G) {
  ctx.save();
  ctx.fillStyle = 'rgba(3,10,16,0.68)';
  ctx.fillRect(0, 0, W, H);
  if (G.panel === 'codex' || G.panel === 'ach') {
    drawSidePanel(ctx, G, 250, 64, 780, 672);
  } else if (G.panel === 'stats') {
    drawStatsPanel(ctx, G);
  } else if (G.panel === 'help') {
    drawHelpPanel(ctx, G);
  }
  const hover = reg(G, 'close-panel', W / 2 - 110, H - 58, 220, 40);
  button(ctx, W / 2 - 110, H - 58, 220, 40, '✕  Close  (Esc)', { hover });
  ctx.restore();
}

function drawStatsPanel(ctx, G) {
  const x = 300, y = 56, w = 680, h = 660;
  panel(ctx, x, y, w, h);
  text(ctx, 'CARTOGRAPHER’S LEDGER', x + w / 2, y + 48, {
    size: 27, font: FONT_TITLE, weight: '700', color: '#ffeec2', align: 'center', spacing: 1,
  });
  divider(ctx, x + 60, y + 66, w - 120);
  const s = G.save.stats;
  const rows = [
    ['Charts finished', s.victories], ['Runs attempted', s.runs],
    ['Lifetime steps', s.steps.toLocaleString('en-US')],
    ['Time underwater', formatClock(s.seconds)],
    ['Compass roses', s.roses], ['Relics recovered', s.relics],
    ['Portal journeys', s.portals], ['Flares burned', s.flares],
    ['Echo hints heard', s.echoes], ['Chalk marks', s.chalk],
    ['Hearts lost', s.heartsLost], ['Stars earned', `${totalStars(G.save)} / 36`],
  ];
  rows.forEach(([label, value], i) => {
    const col = i % 2, row = Math.floor(i / 2);
    const bx = x + 44 + col * (w / 2 - 20), by = y + 92 + row * 34;
    text(ctx, label, bx, by, { size: 14, color: '#cfe0d6' });
    text(ctx, String(value), bx + w / 2 - 84, by, { size: 14, weight: '700', color: '#ffeec2', align: 'right' });
  });
  divider(ctx, x + 60, y + 306, w - 120);
  text(ctx, 'ACCESSIBILITY & OPTIONS', x + 44, y + 338, { size: 14, weight: '700', color: '#ffd98a', spacing: 1 });
  const opt = G.options;
  const toggles = [
    ['opt-music', 'Ambient music', opt.music],
    ['opt-sfx', 'Sound effects', opt.sfx],
    ['opt-contrast', 'High contrast fog', opt.highContrast],
    ['opt-motion', 'Reduce motion', opt.reduceMotion],
  ];
  toggles.forEach(([id, label, on], i) => {
    const bx = x + 44 + (i % 2) * (w / 2 - 20), by = y + 356 + Math.floor(i / 2) * 54;
    const hover = reg(G, id, bx, by, w / 2 - 64, 44);
    button(ctx, bx, by, w / 2 - 64, 44, `${on ? '●' : '○'}  ${label}`, { hover, active: on });
  });
  text(ctx, 'KEY REMAPPING — click a direction, then press a key (arrows always work too)',
    x + 44, y + 492, { size: 12, weight: '700', color: '#ffd98a' });
  const dirs = [['up', 'Up'], ['down', 'Down'], ['left', 'Left'], ['right', 'Right']];
  dirs.forEach(([dir, label], i) => {
    const bx = x + 44 + i * 152, by = y + 510;
    const listening = G.remapListening === dir;
    const hover = reg(G, `remap-${dir}`, bx, by, 140, 52);
    button(ctx, bx, by, 140, 52, listening ? 'press a key…' : `${label}: ${prettyKey(opt.keymap[dir])}`,
      { hover, active: listening });
  });
  text(ctx, 'Progress, ghosts, achievements and options save automatically in this browser.',
    x + w / 2, y + 606, { size: 12.5, color: '#b9d2c6', align: 'center' });
}

export function prettyKey(code) {
  return String(code || '').replace(/^Key/, '').replace(/^Digit/, '');
}

function drawHelpPanel(ctx, G) {
  const x = 340, y = 70, w = 600, h = 620;
  parchmentPanel(ctx, x, y, w, h);
  drawGuidePortrait(ctx, x + 84, y + 84, 52, G.t);
  text(ctx, 'PAUSED — MARA’S MARGIN NOTES', x + 152, y + 66, {
    size: 23, font: FONT_TITLE, weight: '700', color: '#3a2a10',
  });
  wrappedText(ctx, '“Ink what you walk, chalk what fooled you, and never trust a warden whose label says CHASE.”',
    x + 152, y + 92, w - 190, { size: 13.5, lineHeight: 19, color: '#5a4420' });
  divider(ctx, x + 48, y + 152, w - 96, 'rgba(122,90,40,0.7)');
  CONTROLS_HELP.forEach(([keys, what], i) => {
    const ry = y + 188 + i * 34;
    roundRect(ctx, x + 48, ry - 21, 196, 28, 7);
    ctx.fillStyle = 'rgba(58,42,16,0.88)';
    ctx.fill();
    text(ctx, keys, x + 146, ry - 2, { size: 13, weight: '700', color: '#ffeec2', align: 'center' });
    text(ctx, what, x + 264, ry - 2, { size: 14, color: '#4a3512' });
  });
  const hover = reg(G, 'resume', x + w / 2 - 130, y + h - 66, 260, 44);
  button(ctx, x + w / 2 - 130, y + h - 66, 260, 44, '▶  Back to the streets', { hover, active: true });
  // meter import is used by HUD in render.js; keep tree-shaken reference honest.
  void meter; void FONT_BODY;
}
