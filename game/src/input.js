// Keyboard and mouse, translated into the game's 1280x800 logical page.
// Held keys become a movement intention; clicks and key presses are handed
// to the main loop as events so screens can interpret them.

import { VIEW } from './world.js';

export class Input {
  constructor(canvas, handlers) {
    this.canvas = canvas;
    this.handlers = handlers;
    this.keys = new Set();
    this.mouse = { x: VIEW.width / 2, y: VIEW.height / 2, inside: false };
    this.bind();
  }

  toLogical(event) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * VIEW.width,
      y: ((event.clientY - rect.top) / rect.height) * VIEW.height,
    };
  }

  bind() {
    window.addEventListener('keydown', (event) => {
      const code = event.code;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
        event.preventDefault();
      }
      if (!event.repeat) this.handlers.onKey(code);
      this.keys.add(code);
      this.handlers.onGesture();
    });
    window.addEventListener('keyup', (event) => this.keys.delete(event.code));
    window.addEventListener('blur', () => this.keys.clear());
    this.canvas.addEventListener('mousemove', (event) => {
      const point = this.toLogical(event);
      this.mouse.x = point.x;
      this.mouse.y = point.y;
      this.mouse.inside = true;
    });
    this.canvas.addEventListener('mouseleave', () => { this.mouse.inside = false; });
    this.canvas.addEventListener('mousedown', (event) => {
      const point = this.toLogical(event);
      this.mouse.x = point.x;
      this.mouse.y = point.y;
      this.handlers.onGesture();
      this.handlers.onClick(point.x, point.y, event.button);
    });
    this.canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  }

  /** Current movement intention from held keys: {x, y, sprint}. */
  intention() {
    const k = this.keys;
    const x = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0)
      - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    const y = (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0)
      - (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0);
    const sprint = k.has('ShiftLeft') || k.has('ShiftRight');
    return { x, y, sprint };
  }
}
