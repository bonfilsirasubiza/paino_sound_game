import { C } from './tokens.js';
import * as utils from './utils.js';

const pool = utils.createPool(
  () => ({ x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 0, size: 0, color: C.hexffffff }),
  (p) => { p.x=p.y=p.vx=p.vy=p.life=p.maxLife=p.size=0; p.color=C.hexffffff; }
);

const particles = [];

export function emit(x, y, count = 10, color = C.hexffffff, speed = 150, life = 0.4) {
  for (let i = 0; i < count; i++) {
    const p = pool.acquire();
    p.x = x;
    p.y = y;
    const ang = Math.random() * Math.PI * 2;
    const sp = speed * (0.5 + Math.random() * 0.5);
    p.vx = Math.cos(ang) * sp;
    p.vy = Math.sin(ang) * sp;
    p.life = life;
    p.maxLife = life;
    p.size = 2 + Math.random() * 3;
    p.color = color;
    particles.push(p);
  }
}

export function update(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    if (p.life <= 0) {
      particles.splice(i, 1);
      pool.release(p);
      continue;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.98;
    p.vy *= 0.98;
  }
}

export function draw(ctx) {
  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];
    const alpha = Math.max(0, p.life / p.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}
