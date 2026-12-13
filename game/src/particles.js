// particles.js — dust motes, pickup sparkles, portal swirls, flare embers,
// splash rings and ink splats. One pooled system, realm-tinted by the caller.

import { Rng } from './rng.js';

export class Particles {
  constructor(capacity = 900) {
    this.capacity = capacity;
    this.items = [];
    this.rng = new Rng('atlas-particles');
  }

  spawn(p) {
    if (this.items.length >= this.capacity) this.items.shift();
    this.items.push({ age: 0, life: 1, vx: 0, vy: 0, size: 2, gravity: 0, drag: 0, kind: 'dot', ...p });
  }

  burst(x, y, { count = 16, color = '#ffd98a', speed = 2.2, life = 0.7, size = 2.4, gravity = 0 } = {}) {
    for (let i = 0; i < count; i++) {
      const a = this.rng.range(0, Math.PI * 2);
      const v = speed * this.rng.range(0.3, 1);
      this.spawn({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.25,
        life: life * this.rng.range(0.6, 1.2), size: size * this.rng.range(0.6, 1.4),
        color, gravity, drag: 1.6, kind: 'spark',
      });
    }
  }

  ring(x, y, { color = '#8fd8ff', life = 0.6, size = 0.3, grow = 2.4 } = {}) {
    this.spawn({ x, y, life, size, color, kind: 'ring', grow });
  }

  splash(x, y, color = '#bfe8ff') {
    for (let i = 0; i < 10; i++) {
      const a = this.rng.range(0, Math.PI * 2);
      this.spawn({
        x, y, vx: Math.cos(a) * this.rng.range(0.4, 1.4), vy: Math.sin(a) * 0.5 - this.rng.range(0.8, 1.8),
        life: this.rng.range(0.35, 0.65), size: this.rng.range(1.2, 2.4),
        color, gravity: 5.5, kind: 'drop',
      });
    }
    this.ring(x, y, { color, life: 0.5, size: 0.18, grow: 1.6 });
  }

  inkSplat(x, y, color = '#14102a') {
    for (let i = 0; i < 22; i++) {
      const a = this.rng.range(0, Math.PI * 2);
      const v = this.rng.range(0.5, 3.2);
      this.spawn({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1,
        life: this.rng.range(0.4, 0.9), size: this.rng.range(1.6, 4.2),
        color, gravity: 4.5, drag: 1.2, kind: 'ink',
      });
    }
  }

  portalSwirl(x, y, color = '#8fd8ff') {
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2;
      this.spawn({
        x: x + Math.cos(a) * 0.42, y: y + Math.sin(a) * 0.42,
        vx: -Math.sin(a) * 2.6, vy: Math.cos(a) * 2.6,
        life: this.rng.range(0.5, 0.95), size: this.rng.range(1.6, 3),
        color, drag: 0.4, kind: 'spark',
      });
    }
  }

  flareBurst(x, y) {
    this.burst(x, y, { count: 60, color: '#ffe9a8', speed: 5.5, life: 1.1, size: 3 });
    this.burst(x, y, { count: 30, color: '#ff9d5c', speed: 3.4, life: 1.4, size: 2.4, gravity: -0.6 });
    this.ring(x, y, { color: '#fff3c9', life: 0.8, size: 0.4, grow: 7 });
  }

  /** Ambient dust motes drifting in the lantern light. */
  mote(x, y, color) {
    this.spawn({
      x, y, vx: this.rng.range(-0.14, 0.14), vy: this.rng.range(-0.2, -0.04),
      life: this.rng.range(2.2, 4.5), size: this.rng.range(0.9, 2),
      color, kind: 'mote',
    });
  }

  update(dt) {
    const alive = [];
    for (const p of this.items) {
      p.age += dt;
      if (p.age >= p.life) continue;
      const dragF = Math.max(0, 1 - (p.drag || 0) * dt);
      p.vx *= dragF; p.vy *= dragF;
      p.vy += (p.gravity || 0) * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      alive.push(p);
    }
    this.items = alive;
  }

  /** Draw in tile space; caller supplies tile->pixel transform via ctx. */
  draw(ctx, tilePx) {
    for (const p of this.items) {
      const t = 1 - p.age / p.life;
      ctx.save();
      ctx.globalAlpha = Math.min(1, t * 1.6);
      if (p.kind === 'ring') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(p.x * tilePx, p.y * tilePx, (p.size + (p.grow || 2) * (p.age / p.life)) * tilePx, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.kind === 'mote') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x * tilePx, p.y * tilePx, p.size, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = p.color;
        ctx.shadowColor = p.color;
        ctx.shadowBlur = p.kind === 'spark' ? 7 : 0;
        ctx.beginPath();
        ctx.arc(p.x * tilePx, p.y * tilePx, Math.max(0.6, p.size * (0.5 + t * 0.7)), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  clear() { this.items = []; }
}
