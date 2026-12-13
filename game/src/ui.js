// ui.js — canvas drawing primitives for The Sunken Atlas II: parchment
// panels, brass-rimmed buttons, stars, hearts, keys and other iconography.
// Everything is vector-drawn; the game ships no image assets at all.

export const FONT_TITLE = '"Palatino Linotype", "Book Antiqua", Georgia, serif';
export const FONT_BODY = '"Segoe UI", Verdana, Geneva, sans-serif';

export function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

/** Dark lacquered panel with a brass rim and soft shadow. */
export function panel(ctx, x, y, w, h, { fill = 'rgba(8,26,34,0.92)', rim = 'rgba(214,178,106,0.85)', r = 12 } = {}) {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 5;
  roundRect(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.restore();
  roundRect(ctx, x, y, w, h, r);
  ctx.strokeStyle = rim;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  roundRect(ctx, x + 4, y + 4, w - 8, h - 8, Math.max(4, r - 4));
  ctx.strokeStyle = 'rgba(214,178,106,0.28)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

/** Parchment panel (campaign map, codex, victory breakdown). */
export function parchmentPanel(ctx, x, y, w, h, r = 14) {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 8;
  const grad = ctx.createLinearGradient(x, y, x + w, y + h);
  grad.addColorStop(0, '#f2e3ba');
  grad.addColorStop(0.55, '#e7d3a4');
  grad.addColorStop(1, '#d9bf8a');
  roundRect(ctx, x, y, w, h, r);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.restore();
  roundRect(ctx, x, y, w, h, r);
  ctx.strokeStyle = '#8a6a35';
  ctx.lineWidth = 2;
  ctx.stroke();
  roundRect(ctx, x + 6, y + 6, w - 12, h - 12, Math.max(4, r - 5));
  ctx.strokeStyle = 'rgba(122,90,40,0.45)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

export function text(ctx, str, x, y, {
  size = 15, font = FONT_BODY, weight = '400', color = '#f3e9cf',
  align = 'left', baseline = 'alphabetic', spacing = 0, shadow = false,
} = {}) {
  ctx.save();
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  if (shadow) { ctx.shadowColor = 'rgba(0,0,0,0.65)'; ctx.shadowBlur = 5; ctx.shadowOffsetY = 2; }
  ctx.fillStyle = color;
  if (spacing && 'letterSpacing' in ctx) ctx.letterSpacing = `${spacing}px`;
  ctx.fillText(str, x, y);
  ctx.restore();
}

/** Word-wrap into lines that fit maxWidth at the given font. */
export function wrapLines(ctx, str, maxWidth, size = 14, font = FONT_BODY, weight = '400') {
  ctx.save();
  ctx.font = `${weight} ${size}px ${font}`;
  const words = String(str).split(/\s+/);
  const lines = [];
  let line = '';
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else line = trial;
  }
  if (line) lines.push(line);
  ctx.restore();
  return lines;
}

export function wrappedText(ctx, str, x, y, maxWidth, {
  size = 14, lineHeight = 19, color = '#f3e9cf', font = FONT_BODY, weight = '400', align = 'left',
} = {}) {
  const lines = wrapLines(ctx, str, maxWidth, size, font, weight);
  lines.forEach((line, i) => text(ctx, line, x, y + i * lineHeight, { size, color, font, weight, align }));
  return lines.length * lineHeight;
}

/** Brass button; returns nothing — hit-testing lives in main.js. */
export function button(ctx, x, y, w, h, label, { hover = false, active = false, sub = null, danger = false } = {}) {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.5)';
  ctx.shadowBlur = hover ? 14 : 8;
  ctx.shadowOffsetY = 3;
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  if (active) { grad.addColorStop(0, '#8a6a2e'); grad.addColorStop(1, '#6b501f'); }
  else if (hover) { grad.addColorStop(0, '#1d4a56'); grad.addColorStop(1, '#12333d'); }
  else { grad.addColorStop(0, '#143845'); grad.addColorStop(1, '#0b2631'); }
  roundRect(ctx, x, y, w, h, 9);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.restore();
  roundRect(ctx, x, y, w, h, 9);
  ctx.strokeStyle = danger ? 'rgba(255,150,120,0.9)' : hover || active ? '#ffd98a' : 'rgba(214,178,106,0.75)';
  ctx.lineWidth = hover || active ? 2 : 1.4;
  ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + (sub ? -4 : 1), {
    size: 15, weight: '700', color: active ? '#ffeec2' : '#f3e9cf',
    align: 'center', baseline: 'middle', font: FONT_TITLE,
  });
  if (sub) {
    text(ctx, sub, x + w / 2, y + h / 2 + 15, {
      size: 11, color: 'rgba(243,233,207,0.75)', align: 'center', baseline: 'middle',
    });
  }
}

/** Horizontal meter (stamina, chart inked %, sluice timer). */
export function meter(ctx, x, y, w, h, frac, { fill = '#ffd98a', track = 'rgba(255,255,255,0.14)', rim = 'rgba(214,178,106,0.6)' } = {}) {
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.fillStyle = track;
  ctx.fill();
  const fw = Math.max(0, Math.min(1, frac)) * w;
  if (fw > 2) {
    roundRect(ctx, x, y, fw, h, h / 2);
    ctx.fillStyle = fill;
    ctx.fill();
  }
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.strokeStyle = rim;
  ctx.lineWidth = 1;
  ctx.stroke();
}

export function drawStar(ctx, cx, cy, r, filled, color = '#ffd23e') {
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : r * 0.45;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const px = cx + Math.cos(a) * rad, py = cy + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  if (filled) {
    ctx.shadowColor = color;
    ctx.shadowBlur = 9;
    ctx.fillStyle = color;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#8a6a1e';
  } else {
    ctx.fillStyle = 'rgba(60,50,30,0.35)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(122,90,40,0.8)';
  }
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.restore();
}

export function drawHeart(ctx, cx, cy, r, filled) {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx, cy + r * 0.85);
  ctx.bezierCurveTo(cx - r * 1.5, cy - r * 0.1, cx - r * 0.8, cy - r * 1.15, cx, cy - r * 0.35);
  ctx.bezierCurveTo(cx + r * 0.8, cy - r * 1.15, cx + r * 1.5, cy - r * 0.1, cx, cy + r * 0.85);
  ctx.closePath();
  if (filled) {
    ctx.shadowColor = '#ff5c7a';
    ctx.shadowBlur = 8;
    ctx.fillStyle = '#ff4d6d';
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.arc(cx - r * 0.38, cy - r * 0.42, r * 0.22, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = 'rgba(90,40,55,0.4)';
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(40,10,18,0.8)';
  ctx.lineWidth = 1.1;
  ctx.stroke();
  ctx.restore();
}

/** A key icon in bronze/silver/gold. */
export function drawKey(ctx, cx, cy, r, color, { glow = true, angle = -0.6 } = {}) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  if (glow) { ctx.shadowColor = color; ctx.shadowBlur = 10; }
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2, r * 0.22);
  ctx.beginPath();
  ctx.arc(-r * 0.55, 0, r * 0.45, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-r * 0.12, 0);
  ctx.lineTo(r * 0.95, 0);
  ctx.stroke();
  ctx.lineWidth = Math.max(1.8, r * 0.18);
  ctx.beginPath();
  ctx.moveTo(r * 0.55, 0); ctx.lineTo(r * 0.55, r * 0.42);
  ctx.moveTo(r * 0.92, 0); ctx.lineTo(r * 0.92, r * 0.55);
  ctx.stroke();
  ctx.restore();
}

/** Compass rose: 8-point star with a needle. */
export function drawCompassRose(ctx, cx, cy, r, needleAngle = null, color = '#ffd98a') {
  ctx.save();
  ctx.translate(cx, cy);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const len = i % 2 === 0 ? r : r * 0.58;
    const wid = r * 0.16;
    ctx.save();
    ctx.rotate(a);
    ctx.beginPath();
    ctx.moveTo(0, -len);
    ctx.lineTo(wid, 0);
    ctx.lineTo(0, len * 0.22);
    ctx.lineTo(-wid, 0);
    ctx.closePath();
    ctx.fillStyle = i % 2 === 0 ? color : 'rgba(214,178,106,0.55)';
    ctx.fill();
    ctx.restore();
  }
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.2, 0, Math.PI * 2);
  ctx.fillStyle = '#12333d';
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  if (needleAngle !== null) {
    ctx.save();
    ctx.rotate(needleAngle);
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.92);
    ctx.lineTo(r * 0.13, 0);
    ctx.lineTo(-r * 0.13, 0);
    ctx.closePath();
    ctx.fillStyle = '#ff5c5c';
    ctx.shadowColor = '#ff5c5c';
    ctx.shadowBlur = 7;
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

/** Small padlock for locked charts. */
export function drawLock(ctx, cx, cy, r) {
  ctx.save();
  ctx.strokeStyle = '#a8895a';
  ctx.lineWidth = Math.max(2, r * 0.24);
  ctx.beginPath();
  ctx.arc(cx, cy - r * 0.25, r * 0.55, Math.PI, 0);
  ctx.stroke();
  roundRect(ctx, cx - r * 0.75, cy - r * 0.25, r * 1.5, r * 1.25, r * 0.22);
  ctx.fillStyle = '#8a6a35';
  ctx.fill();
  ctx.strokeStyle = '#5f4718';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy + r * 0.32, r * 0.2, 0, Math.PI * 2);
  ctx.fillStyle = '#2e2008';
  ctx.fill();
  ctx.restore();
}

/** Decorative divider: line — diamond — line. */
export function divider(ctx, x, y, w, color = 'rgba(214,178,106,0.7)') {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(x, y); ctx.lineTo(x + w / 2 - 12, y);
  ctx.moveTo(x + w / 2 + 12, y); ctx.lineTo(x + w, y);
  ctx.stroke();
  ctx.save();
  ctx.translate(x + w / 2, y);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = color;
  ctx.fillRect(-4.5, -4.5, 9, 9);
  ctx.restore();
  ctx.restore();
}

/** Speech-bubble-ish label pill above wardens (their readable AI state). */
export function statePill(ctx, cx, cy, label, color) {
  ctx.save();
  ctx.font = `700 11px ${FONT_BODY}`;
  const w = ctx.measureText(label).width + 16;
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 6;
  roundRect(ctx, cx - w / 2, cy - 10, w, 20, 10);
  ctx.fillStyle = 'rgba(5,14,20,0.88)';
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.3;
  ctx.stroke();
  text(ctx, label, cx, cy + 1, { size: 11, weight: '700', color, align: 'center', baseline: 'middle' });
  ctx.restore();
}
