// materials.js — the buildable parts of Toppleworks.
//
// Every part is a small assembly of physics particles and sticks, plus a
// draw record the renderer uses. Parts are the game's vocabulary: wood
// planks and stone blocks for structures, balls and wheels for rolling
// things, rope for hanging and swinging, pins to anchor a build to the
// sky, and a heavy wrecker ball for knocking things down.
//
// A part record: { kind, particles, sticks, circles, draw, remove(world) }

import { makeParticle, makeStick, addParticle, addStick, addCircle, removeParticle } from './physics.js';

let nextPartId = 1;

function basePart(kind, draw) {
  return {
    id: nextPartId++,
    kind,
    particles: [],
    sticks: [],
    circles: [],
    sleeping: false,
    stillSteps: 0,
    draw,
    remove(world) {
      for (const p of [...this.particles]) removeParticle(world, p);
      this.particles.length = 0;
      this.sticks.length = 0;
      this.circles.length = 0;
    },
  };
}

function link(world, part, a, b, opts) {
  const s = makeStick(a, b, opts);
  part.sticks.push(s);
  addStick(world, s);
  return s;
}

function pinParticle(world, part, x, y, opts = {}) {
  const p = makeParticle(x, y, opts);
  part.particles.push(p);
  addParticle(world, p);
  return p;
}

// A wooden plank: two ends joined by a stiff stick, drawn as a beam with
// grain. Long planks sag a little under load (stiffness < 1) and snap
// when stretched past 1.6x — that snap is what makes collapses dramatic.
export function makePlank(world, x0, y0, x1, y1) {
  const len = Math.hypot(x1 - x0, y1 - y0);
  const part = basePart('plank', { shape: 'beam', w: len, thick: 10, mat: 'wood' });
  const a = pinParticle(world, part, x0, y0, { invMass: 1 / 6 });
  const b = pinParticle(world, part, x1, y1, { invMass: 1 / 6 });
  link(world, part, a, b, { stiffness: 0.9, breakAt: 1.6, kind: 'beam' });
  part.anchorA = a;
  part.anchorB = b;
  return part;
}

// A stone block: four corners, edges plus both diagonals so it holds its
// square shape while still tumbling as one chunk.
export function makeBlock(world, cx, cy, size = 46) {
  const h = size / 2;
  const part = basePart('block', { shape: 'rect', w: size, h: size, mat: 'stone' });
  const tl = pinParticle(world, part, cx - h, cy - h, { invMass: 1 / 10 });
  const tr = pinParticle(world, part, cx + h, cy - h, { invMass: 1 / 10 });
  const br = pinParticle(world, part, cx + h, cy + h, { invMass: 1 / 10 });
  const bl = pinParticle(world, part, cx - h, cy + h, { invMass: 1 / 10 });
  const corners = [tl, tr, br, bl];
  for (let i = 0; i < 4; i++) link(world, part, corners[i], corners[(i + 1) % 4], { stiffness: 1, kind: 'edge' });
  link(world, part, tl, br, { stiffness: 1, kind: 'diag' });
  link(world, part, tr, bl, { stiffness: 1, kind: 'diag' });
  part.corners = corners;
  part.cx = () => (tl.x + tr.x + br.x + bl.x) / 4;
  part.cy = () => (tl.y + tr.y + br.y + bl.y) / 4;
  return part;
}

// A bouncy rubber ball: one round particle, light and springy.
export function makeBall(world, x, y, r = 16) {
  const part = basePart('ball', { shape: 'circle', r, mat: 'rubber' });
  const p = pinParticle(world, part, x, y, { r, invMass: 1 / 3, restitution: 0.55, friction: 0.25 });
  part.circles.push(addCircle(world, p, 'ball'));
  part.center = p;
  return part;
}

// A wheel: a round particle with spokes, heavier than a ball so carts
// built on wheels roll instead of sliding.
export function makeWheel(world, x, y, r = 20) {
  const part = basePart('wheel', { shape: 'wheel', r, mat: 'steel' });
  const p = pinParticle(world, part, x, y, { r, invMass: 1 / 4, restitution: 0.25, friction: 0.6 });
  part.circles.push(addCircle(world, p, 'wheel'));
  part.center = p;
  return part;
}

// A rope: a chain of small light particles. The first link can be pinned
// to the sky (fixed) or tied to another part's particle by sharing it.
export function makeRope(world, x0, y0, x1, y1, links = 8) {
  const part = basePart('rope', { shape: 'rope', mat: 'rope' });
  let prev = null;
  for (let i = 0; i <= links; i++) {
    const t = i / links;
    const p = pinParticle(world, part, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, {
      r: 3, invMass: 1 / 1.5, friction: 0.1,
    });
    if (prev) link(world, part, prev, p, { stiffness: 1, kind: 'rope' });
    prev = p;
  }
  part.head = part.particles[0];
  part.tail = part.particles[part.particles.length - 1];
  return part;
}

// A sky pin: a fixed anchor particle a rope or plank end can hang from.
export function makePin(world, x, y) {
  const part = basePart('pin', { shape: 'pin', mat: 'iron' });
  const p = pinParticle(world, part, x, y, { r: 6, fixed: true });
  part.center = p;
  return part;
}

// The wrecker: a heavy steel ball on a short rope, swung or dropped onto
// a structure. Heavy means invMass small, so it shoves planks aside.
export function makeWrecker(world, x, y) {
  const rope = makeRope(world, x, y - 90, x, y, 6);
  const ball = makeBall(world, x, y, 26);
  ball.draw.mat = 'wrecker';
  ball.center.invMass = 1 / 14;
  ball.center.restitution = 0.2;
  // Tie the rope tail to the ball.
  const tail = rope.tail;
  link(world, ball, tail, ball.center, { stiffness: 1, kind: 'rope' });
  rope.head.fixed = true;
  rope.head.invMass = 0;
  const part = basePart('wrecker', { shape: 'wrecker', mat: 'wrecker' });
  part.particles = [...rope.particles, ...ball.particles];
  part.sticks = [...rope.sticks, ...ball.sticks];
  part.circles = [...ball.circles];
  part.ball = ball.center;
  part.remove = function (world) {
    rope.remove(world);
    ball.remove(world);
    this.particles.length = 0;
  };
  return part;
}

// A target block for the "topple the tower" challenge: a red stone block
// that counts as toppled once it falls below the platform line.
export function makeTargetBlock(world, cx, cy, size = 46) {
  const part = makeBlock(world, cx, cy, size);
  part.kind = 'target';
  part.draw.mat = 'target';
  part.startY = cy;
  return part;
}

export const PART_DEFS = {
  plank: { name: 'Plank', cost: 1, hint: 'Drag to lay a wooden plank between two points.' },
  block: { name: 'Block', cost: 2, hint: 'Click to drop a stone block. Stack them into towers.' },
  ball: { name: 'Ball', cost: 1, hint: 'Click to drop a bouncy ball. It rolls and knocks things over.' },
  wheel: { name: 'Wheel', cost: 2, hint: 'Click to drop a wheel. Put two under a plank to make a cart.' },
  rope: { name: 'Rope', cost: 1, hint: 'Drag from a pin or a part to hang a rope. Tie things together.' },
  pin: { name: 'Pin', cost: 1, hint: 'Click to hammer a sky pin. Ropes and planks can hang from it.' },
  wrecker: { name: 'Wrecker', cost: 3, hint: 'Click to drop a heavy wrecker ball. Great for demolitions.' },
  erase: { name: 'Erase', cost: 0, hint: 'Click a part to remove it. Drag to clear a whole area.' },
  move: { name: 'Move', cost: 0, hint: 'Drag parts around. Hold a part still to pin it in the air.' },
};
