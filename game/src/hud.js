// Screens and overlays: the title page with its five depth cards, the
// depth intro, pause and help, and the results pages where stars, time,
// steps and score are tallied. The top bar keeps the clock and the step
// counter in view over the maze itself.

import { VIEW } from './world.js';
import { DEPTHS, STORY } from './levels.js';
import { drawCompassRose, drawPlayerFigure, roundRect } from './render.js';
import { clamp, formatClock, formatTime } from './rng.js';

export function buttonRects() {
  return {
    depths: DEPTHS.map((_, i) => ({ x: 150 + i * 196, y: 470, w: 178, h: 128 })),
    start: { x: 490, y: 632, w: 300, h: 56 },
    next: { x: 490, y: 596, w: 300, h: 54 },
    retry: { x: 490, y: 596, w: 300, h: 54 },
    menu: { x: 540, y: 664, w: 200, h: 42 },
  };
}

export function hitButton(rect, x, y) {
  return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
}

function parchmentPage(ctx, t) {
  const grad = ctx.createRadialGradient(640, 380, 140, 640, 400, 820);
  grad.addColorStop(0, '#f4e3b2');
  grad.addColorStop(0.7, '#e8cf96');
  grad.addColorStop(1, '#c9a86a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // Contour rings and a drowned coastline in the margins.
  ctx.strokeStyle = 'rgba(122,77,18,0.09)';
  ctx.lineWidth = 1.6;
  for (const [cx, cy, r] of [[120, 110, 90], [1170, 130, 110], [150, 700, 120], [1140, 690, 95]]) {
    for (let ring = 1; ring <= 3; ring += 1) {
      ctx.beginPath();
      ctx.ellipse(cx, cy, r * ring * 0.55, r * ring * 0.4, 0.35, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.strokeStyle = '#8f5a16';
  ctx.lineWidth = 3;
  ctx.strokeRect(22, 22, VIEW.width - 44, VIEW.height - 44);
  ctx.lineWidth = 1;
  ctx.strokeRect(32, 32, VIEW.width - 64, VIEW.height - 64);
  drawCompassRose(ctx, 96, 96, 44, t * 0.12, '#175263', '#c0392b');
  drawCompassRose(ctx, VIEW.width - 96, 96, 44, -t * 0.1, '#175263', '#d9a441');
  drawCompassRose(ctx, 96, VIEW.height - 96, 36, -t * 0.08, '#8f5a16', '#175263');
  drawCompassRose(ctx, VIEW.width - 96, VIEW.height - 96, 36, t * 0.09, '#8f5a16', '#c0392b');
}

function drawButton(ctx, rect, label, primary, hover) {
  ctx.save();
  ctx.shadowColor = 'rgba(60,38,6,0.45)';
  ctx.shadowBlur = hover ? 16 : 8;
  ctx.shadowOffsetY = 3;
  ctx.fillStyle = primary ? (hover ? '#1f6a80' : '#175263') : 'rgba(247,236,208,0.92)';
  roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 12);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#d9a441';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.fillStyle = primary ? '#ffd76e' : '#4a2d08';
  ctx.font = 'bold 21px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 7);
  ctx.restore();
}

/** The title page: story, five depth cards, and how to play. */
export function drawTitle(ctx, progress, selected, mouse, t) {
  parchmentPage(ctx, t);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#7a4d12';
  ctx.font = 'bold 17px Georgia, serif';
  ctx.fillText('✦  A CARTOGRAPHER’S MAZE  ✦', 640, 84);
  ctx.fillStyle = '#0d3542';
  ctx.font = 'bold 76px Georgia, serif';
  ctx.fillText('The Sunken Atlas', 640, 158);
  ctx.fillStyle = '#8c2f1b';
  ctx.font = 'italic 20px Georgia, serif';
  ctx.fillText('chart the drowned parchment · fill the map · find the gold gate out', 640, 192);

  drawPlayerFigure(ctx, 300, 268, 0.25, t * 7, 1.7, false);
  ctx.fillStyle = '#3d2c10';
  ctx.font = '16.5px Georgia, serif';
  STORY.forEach((line, i) => ctx.fillText(line, 690, 240 + i * 24));

  const rects = buttonRects();
  DEPTHS.forEach((depth, i) => {
    const rect = rects.depths[i];
    const unlocked = i <= progress.unlocked;
    const isSelected = i === selected;
    const hover = mouse && hitButton(rect, mouse.x, mouse.y);
    ctx.save();
    ctx.shadowColor = 'rgba(60,38,6,0.4)';
    ctx.shadowBlur = isSelected || hover ? 15 : 6;
    ctx.shadowOffsetY = 3;
    ctx.fillStyle = isSelected ? '#175263' : unlocked ? 'rgba(247,236,208,0.95)' : 'rgba(190,170,130,0.75)';
    roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 12);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = isSelected ? '#ffd76e' : '#8f5a16';
    ctx.lineWidth = isSelected ? 3.4 : 1.8;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = isSelected ? '#ffd76e' : '#7a4d12';
    ctx.font = 'bold 15px Georgia, serif';
    ctx.fillText('DEPTH ' + ['I', 'II', 'III', 'IV', 'V'][i], rect.x + rect.w / 2, rect.y + 28);
    ctx.fillStyle = isSelected ? '#f7ecd0' : '#3d2c10';
    ctx.font = 'bold 15.5px Georgia, serif';
    const words = depth.short.split(' ');
    let line1 = '';
    let line2 = '';
    for (const word of words) {
      if (ctx.measureText(line1 + ' ' + word).width < rect.w - 22 && !line2) line1 = (line1 + ' ' + word).trim();
      else line2 = (line2 + ' ' + word).trim();
    }
    ctx.fillText(line1, rect.x + rect.w / 2, rect.y + 52);
    if (line2) ctx.fillText(line2, rect.x + rect.w / 2, rect.y + 72);
    ctx.font = '13px Georgia, serif';
    ctx.fillStyle = isSelected ? '#b8cdd4' : '#6b551f';
    if (!unlocked) ctx.fillText('🔒 chart the depth before', rect.x + rect.w / 2, rect.y + 98);
    else {
      const best = progress.best[i];
      ctx.fillText(best ? 'best ' + formatClock(best.time) + '  ' + '★'.repeat(best.stars) + '☆'.repeat(3 - best.stars)
        : 'par ' + formatClock(depth.parTime) + ' · ' + depth.parSteps + ' steps', rect.x + rect.w / 2, rect.y + 98);
      ctx.fillText(depth.blots + ' ink-blots · ' + depth.keys + ' ink-gates', rect.x + rect.w / 2, rect.y + 117);
    }
    ctx.restore();
  });

  drawButton(ctx, rects.start, '▶  Begin charting', true, mouse && hitButton(rects.start, mouse.x, mouse.y));
  ctx.fillStyle = '#5c4514';
  ctx.font = '15px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('WASD / arrows walk · Shift sprint · click charted ground to travel · right-click throws a flare', 640, 724);
  ctx.fillText('Space opens ink-gates · P pause · R restart depth · M mute · H help', 640, 748);
  if (progress.totalScore > 0) {
    ctx.fillStyle = '#7a4d12';
    ctx.font = 'bold 15px Georgia, serif';
    ctx.fillText('Atlas score so far: ' + progress.totalScore, 640, 432);
  }
}

/** Clock and step counter, pinned over the maze so the run reads timed. */
export function drawTopBar(ctx, state) {
  const depth = state.maze.depth;
  ctx.save();
  ctx.fillStyle = 'rgba(8,34,47,0.88)';
  roundRect(ctx, 14, 12, 628, 52, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(217,164,65,0.75)';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#b8cdd4';
  ctx.font = 'bold 10.5px Georgia, serif';
  ctx.fillText('TIME', 32, 32);
  ctx.fillText('STEPS', 168, 32);
  ctx.fillText('SCORE', 292, 32);
  ctx.fillText('CHARTED', 420, 32);
  ctx.fillStyle = '#ffd76e';
  ctx.font = 'bold 27px Georgia, serif';
  ctx.fillText(formatTime(state.time), 30, 58);
  ctx.fillText(String(state.steps), 166, 58);
  ctx.fillStyle = '#f7ecd0';
  ctx.fillText(String(state.score), 290, 58);
  ctx.fillText(Math.floor(state.chartedPct * 100) + '%', 418, 58);
  ctx.fillStyle = 'rgba(247,236,208,0.75)';
  ctx.font = 'italic 13px Georgia, serif';
  ctx.fillText('par ' + formatClock(depth.parTime) + ' · ' + depth.parSteps + ' steps', 486, 56);
  ctx.restore();
}

/** The depth intro card, shown briefly as the page turns. */
export function drawIntro(ctx, state) {
  const depth = state.maze.depth;
  const alpha = clamp(Math.min(state.introT * 2.2, (2.6 - state.introT) * 2.2), 0, 1);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = 'rgba(8,34,47,0.55)';
  ctx.fillRect(0, 0, VIEW.playWidth, VIEW.height);
  ctx.fillStyle = 'rgba(244,227,178,0.97)';
  roundRect(ctx, VIEW.playWidth / 2 - 330, 268, 660, 230, 16);
  ctx.fill();
  ctx.strokeStyle = '#8f5a16';
  ctx.lineWidth = 3;
  ctx.stroke();
  drawCompassRose(ctx, VIEW.playWidth / 2, 322, 30, state.animT * 0.5, '#175263', '#c0392b');
  ctx.textAlign = 'center';
  ctx.fillStyle = '#0d3542';
  ctx.font = 'bold 34px Georgia, serif';
  ctx.fillText(depth.name, VIEW.playWidth / 2, 392);
  ctx.fillStyle = '#5c4514';
  ctx.font = 'italic 18px Georgia, serif';
  ctx.fillText(depth.flavor, VIEW.playWidth / 2, 426);
  ctx.font = '15.5px Georgia, serif';
  ctx.fillText('Find the gold gate out · par ' + formatClock(depth.parTime) + ' · ' + depth.parSteps + ' steps · '
    + depth.roses + ' compass roses hidden', VIEW.playWidth / 2, 460);
  ctx.restore();
}

export function drawPause(ctx, help) {
  ctx.save();
  ctx.fillStyle = 'rgba(8,34,47,0.72)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.fillStyle = 'rgba(244,227,178,0.98)';
  roundRect(ctx, 340, 150, 600, 500, 16);
  ctx.fill();
  ctx.strokeStyle = '#8f5a16';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#0d3542';
  ctx.font = 'bold 40px Georgia, serif';
  ctx.fillText(help ? 'How to chart' : 'Paused', 640, 216);
  ctx.fillStyle = '#3d2c10';
  ctx.font = '17px Georgia, serif';
  const lines = [
    'Walk with WASD or the arrow keys. Shift sprints (stamina).',
    'Click charted ground and the cartographer routes there;',
    'the chart only routes where you have already explored.',
    '',
    '⚿ Brass keys open locked ink-gates (walk up, or Space).',
    '✦ Right-click throws a flare: it reveals the map and',
    '   ink-blots flee its light. F throws toward the cursor.',
    '✿ Compass roses score. Chart fragments reveal a whole',
    '   neighbourhood. Survey stakes are checkpoints.',
    '',
    'Currents carry you one way. Bridges crumble underfoot.',
    'Ink-blots hunt by smell — three hearts, then the page turns.',
    'Beat par time and par steps for three stars.',
    '',
    help ? 'Press H or Esc to return.' : 'P or Esc resumes · R restarts the depth · M mutes.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, 640, 262 + i * 27));
  ctx.restore();
}

function starRow(ctx, x, y, stars, t) {
  for (let i = 0; i < 3; i += 1) {
    const filled = i < stars;
    const pop = filled ? 1 + Math.max(0, 0.35 - Math.abs(t * 1.4 - i * 0.35)) : 1;
    ctx.save();
    ctx.translate(x + (i - 1) * 86, y);
    ctx.scale(pop, pop);
    ctx.beginPath();
    for (let p = 0; p < 10; p += 1) {
      const angle = -Math.PI / 2 + (p * Math.PI) / 5;
      const r = p % 2 === 0 ? 34 : 15;
      const px = Math.cos(angle) * r;
      const py = Math.sin(angle) * r;
      if (p === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = filled ? '#e8a81c' : 'rgba(122,77,18,0.25)';
    ctx.fill();
    ctx.strokeStyle = '#8f5a16';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.restore();
  }
}

function resultLines(ctx, state, progress) {
  const result = state.result;
  const depth = state.maze.depth;
  const rows = [
    ['Time', formatTime(result.time) + '   (par ' + formatClock(depth.parTime) + ')'],
    ['Steps counted', result.steps + '   (par ' + depth.parSteps + ')'],
    ['Compass roses', result.roses + ' / ' + depth.roses],
    ['Chart filled', Math.floor(result.chartedPct * 100) + '% of the depth'],
    ['Score', String(result.score)],
  ];
  if (result.won) {
    rows.push(['Time bonus', '+' + result.timeBonus]);
    rows.push(['Chart bonus', '+' + result.chartBonus]);
    rows.push(['Depth total', String(result.total)]);
  }
  if (progress && progress.totalScore > 0) rows.push(['Atlas score', String(progress.totalScore)]);
  ctx.font = '19px Georgia, serif';
  rows.forEach(([label, value], i) => {
    const y = 352 + i * 29;
    ctx.textAlign = 'right';
    ctx.fillStyle = '#6b551f';
    ctx.fillText(label, 612, y);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#0d3542';
    ctx.font = 'bold 19px Georgia, serif';
    ctx.fillText(value, 636, y);
    ctx.font = '19px Georgia, serif';
  });
  return 352 + rows.length * 29;
}

/** Depth complete / drowned / campaign ending pages. */
export function drawResult(ctx, state, progress, mouse, t, campaignDone) {
  parchmentPage(ctx, t);
  const result = state.result;
  const depth = state.maze.depth;
  ctx.textAlign = 'center';
  if (campaignDone) {
    ctx.fillStyle = '#7a4d12';
    ctx.font = 'bold 17px Georgia, serif';
    ctx.fillText('✦  THE LAST BLANK PAGE IS FINISHED  ✦', 640, 92);
    ctx.fillStyle = '#0d3542';
    ctx.font = 'bold 58px Georgia, serif';
    ctx.fillText('The Atlas Is Complete', 640, 152);
    ctx.fillStyle = '#3d2c10';
    ctx.font = 'italic 19px Georgia, serif';
    ctx.fillText('Old Marrow signs the margin, grudgingly: "Charted. Sealed. Yours."', 640, 190);
    drawPlayerFigure(ctx, 408, 272, 0.3, t * 6, 1.9, false);
  } else if (result.won) {
    ctx.fillStyle = '#7a4d12';
    ctx.font = 'bold 17px Georgia, serif';
    ctx.fillText('✦  ' + depth.name.toUpperCase() + '  ✦', 640, 92);
    ctx.fillStyle = '#0d3542';
    ctx.font = 'bold 58px Georgia, serif';
    ctx.fillText('Depth Charted!', 640, 152);
    ctx.fillStyle = '#5c4514';
    ctx.font = 'italic 18px Georgia, serif';
    ctx.fillText(state.marrow || depth.flavor, 640, 188);
  } else {
    ctx.fillStyle = '#8c2f1b';
    ctx.font = 'bold 17px Georgia, serif';
    ctx.fillText('✦  ' + depth.name.toUpperCase() + '  ✦', 640, 92);
    ctx.fillStyle = '#0d3542';
    ctx.font = 'bold 58px Georgia, serif';
    ctx.fillText('The Ink Took You', 640, 152);
    ctx.fillStyle = '#5c4514';
    ctx.font = 'italic 18px Georgia, serif';
    ctx.fillText(state.marrow || 'The page turns you over. Try again.', 640, 188);
  }
  starRow(ctx, 640, 268, result.stars, t);
  resultLines(ctx, state, progress);
  const rects = buttonRects();
  const label = campaignDone ? '↺  Chart it again'
    : result.won ? (state.depthIndex < DEPTHS.length - 1 ? '▶  Next depth' : '▶  Finish the atlas')
      : '↺  Try the depth again';
  drawButton(ctx, rects.next, label, true, mouse && hitButton(rects.next, mouse.x, mouse.y));
  drawButton(ctx, rects.menu, 'Title page', false, mouse && hitButton(rects.menu, mouse.x, mouse.y));
}
