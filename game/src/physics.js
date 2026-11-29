// physics.js — small verlet physics engine for Toppleworks.
//
// Bodies are built from point particles joined by distance constraints
// (sticks). Planks and blocks are particle frames; balls and wheels are
// single round particles; ropes are chains of light particles. The world
// steps gravity, integrates the particles, relaxes the constraints a few
// times, then resolves collisions against the ground segments and between
// round particles and sticks. Over-stretched breakable sticks snap, which
// is what lets a tower crumble instead of stretching like rubber.

export const GRAVITY = 1500; // px / s^2, tuned so planks feel heavy
export const AIR_DRAG = 0.999;

let nextParticleId = 1;

export function makeParticle(x, y, opts = {}) {
  return {
    x, y,
    px: x - (opts.vx || 0) * (1 / 60),
    py: y - (opts.vy || 0) * (1 / 60),
    r: opts.r || 4,
    invMass: opts.fixed ? 0 : (opts.invMass ?? 1),
    fixed: !!opts.fixed,
    friction: opts.friction ?? 0.4,
    restitution: opts.restitution ?? 0.15,
    group: opts.group || 0,
    id: opts.id || nextParticleId++,
  };
}

export function makeStick(a, b, opts = {}) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return {
    a, b,
    rest: Math.hypot(dx, dy),
    stiffness: opts.stiffness ?? 1,
    breakAt: opts.breakAt ?? 0, // 0 = never breaks; else max stretch ratio
    broken: false,
    kind: opts.kind || 'stick',
  };
}

export function makeWorld(width, height) {
  return {
    width, height,
    particles: [],
    sticks: [],
    circles: [], // round bodies: { p, r, kind, spin, angle }
    groundY: height - 90,
    // Ground is a list of {x0, x1} slabs at groundY, so a challenge can
    // leave a gap (a pit) that a bridge must span.
    groundSlabs: [{ x0: 0, x1: width }],
    time: 0,
    stepCount: 0,
  };
}

export function addParticle(world, p) {
  world.particles.push(p);
  return p;
}

export function addStick(world, s) {
  world.sticks.push(s);
  return s;
}

export function addCircle(world, p, kind) {
  const c = { p, r: p.r, kind, spin: 0, angle: 0 };
  world.circles.push(c);
  return c;
}

export function removeParticle(world, p) {
  world.particles = world.particles.filter((q) => q !== p);
  world.sticks = world.sticks.filter((s) => s.a !== p && s.b !== p);
  world.circles = world.circles.filter((c) => c.p !== p);
}

export function removeStick(world, s) {
  world.sticks = world.sticks.filter((q) => q !== s);
}

function integrate(world, dt) {
  for (const p of world.particles) {
    if (p.fixed || p.invMass === 0) continue;
    const vx = (p.x - p.px) * AIR_DRAG;
    const vy = (p.y - p.py) * AIR_DRAG;
    p.px = p.x;
    p.py = p.y;
    p.x += vx;
    p.y += vy + GRAVITY * dt * dt;
  }
}

function relaxStick(s) {
  if (s.broken) return;
  const { a, b } = s;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy) || 0.0001;
  if (s.breakAt > 0 && dist > s.rest * s.breakAt) {
    s.broken = true;
    return;
  }
  const diff = (dist - s.rest) / dist;
  const wSum = a.invMass + b.invMass;
  if (wSum === 0) return;
  // Weighted correction: a fixed end (invMass 0) does not move, a light
  // end moves more than a heavy one. Stiffness 1 = fully rigid per pass.
  const cx = dx * diff * s.stiffness;
  const cy = dy * diff * s.stiffness;
  a.x += cx * (a.invMass / wSum);
  a.y += cy * (a.invMass / wSum);
  b.x -= cx * (b.invMass / wSum);
  b.y -= cy * (b.invMass / wSum);
}

function collideGround(world, p) {
  if (p.fixed) return;
  const gy = world.groundY;
  for (const slab of world.groundSlabs) {
    if (p.x + p.r < slab.x0 || p.x - p.r > slab.x1) continue;
    if (p.y + p.r > gy) {
      const vy = p.y - p.py;
      p.y = gy - p.r;
      // Friction: bleed horizontal motion on a hard landing.
      const vx = p.x - p.px;
      p.px = p.x - vx * (1 - p.friction * 0.55);
      p.py = p.y + vy * p.restitution;
      if (Math.abs(vy) < 1.2) p.py = p.y;
    }
  }
  // Side walls keep everything on stage.
  if (p.x - p.r < 0) { p.x = p.r; p.px = p.x + (p.x - p.px) * 0.4; }
  if (p.x + p.r > world.width) { p.x = world.width - p.r; p.px = p.x + (p.x - p.px) * 0.4; }
  if (p.y - p.r < 0) { p.y = p.r; }
}

function collideCircles(world) {
  const cs = world.circles;
  for (let i = 0; i < cs.length; i++) {
    for (let j = i + 1; j < cs.length; j++) {
      const A = cs[i];
      const B = cs[j];
      const dx = B.p.x - A.p.x;
      const dy = B.p.y - A.p.y;
      const dist = Math.hypot(dx, dy);
      const min = A.r + B.r;
      if (dist === 0 || dist >= min) continue;
      const nx = dx / dist;
      const ny = dy / dist;
      const push = (min - dist) / 2;
      const wSum = A.p.invMass + B.p.invMass;
      if (wSum === 0) continue;
      A.p.x -= nx * push * (A.p.invMass / wSum) * 2;
      A.p.y -= ny * push * (A.p.invMass / wSum) * 2;
      B.p.x += nx * push * (B.p.invMass / wSum) * 2;
      B.p.y += ny * push * (B.p.invMass / wSum) * 2;
      // Kill the approach velocity along the normal (see
      // collideParticleStick), split by mass like the push.
      const rvn = ((B.p.x - B.p.px) - (A.p.x - A.p.px)) * nx + ((B.p.y - B.p.py) - (A.p.y - A.p.py)) * ny;
      if (rvn < 0) {
        const kill = rvn * 1.1;
        A.p.px -= nx * kill * (A.p.invMass / wSum);
        A.p.py -= ny * kill * (A.p.invMass / wSum);
        B.p.px += nx * kill * (B.p.invMass / wSum);
        B.p.py += ny * kill * (B.p.invMass / wSum);
      }
    }
  }
}

function collideCircleStick(world, c, s) {
  if (s.broken) return;
  // Only perimeter sticks are surfaces; a block's diagonal braces and a
  // cart's axle sticks are internal and never touched.
  if (s.kind !== 'edge' && s.kind !== 'beam') return;
  const { a, b } = s;
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const len2 = abx * abx + aby * aby || 1;
  let t = ((c.p.x - a.x) * abx + (c.p.y - a.y) * aby) / len2;
  t = Math.max(0, Math.min(1, t));
  const qx = a.x + abx * t;
  const qy = a.y + aby * t;
  const dx = c.p.x - qx;
  const dy = c.p.y - qy;
  const dist = Math.hypot(dx, dy);
  const min = c.r + 3; // stick has a small thickness
  if (dist === 0 || dist >= min) return;
  const nx = dx / dist;
  const ny = dy / dist;
  const push = min - dist;
  const wSum = c.p.invMass + (a.invMass + b.invMass) / 2;
  if (wSum === 0) return;
  c.p.x += nx * push * (c.p.invMass / wSum);
  c.p.y += ny * push * (c.p.invMass / wSum);
  // Kill the approach velocity (see collideParticleStick): otherwise a
  // fast ball tunnels through a plank instead of bouncing off it.
  const vnx = c.p.x - c.p.px;
  const vny = c.p.y - c.p.py;
  const vn = vnx * nx + vny * ny;
  if (vn < 0) {
    const kill = vn * (1 + c.p.restitution);
    c.p.px += nx * kill;
    c.p.py += ny * kill;
  }
  // Fixed ends (a sleeping body) do not move: the rest goes to the ball.
  const share = push * (1 - c.p.invMass / wSum);
  const wA = a.fixed ? 0 : 1 - t;
  const wB = b.fixed ? 0 : t;
  const wTotal = wA + wB || 1;
  a.x -= nx * share * (wA / wTotal) * 0.5;
  a.y -= ny * share * (wA / wTotal) * 0.5;
  b.x -= nx * share * (wB / wTotal) * 0.5;
  b.y -= ny * share * (wB / wTotal) * 0.5;
}

// A loose particle resting on a stick: the missing piece that lets a
// block sit on a plank, a plank sit on a post, and blocks stack on each
// other. Without it, every corner falls straight through every beam.
// Only the perimeter sticks are surfaces: a block's diagonal braces and
// a cart's axle sticks are internal, and letting a corner collide with
// them shoves the blocks apart sideways. Ropes are too thin to stand on,
// so they are skipped; a stick's own endpoints are skipped too (they
// define the stick).
function collideParticleStick(p, s) {
  if (s.broken) return;
  if (s.kind !== 'edge' && s.kind !== 'beam') return;
  if (p === s.a || p === s.b) return;
  const { a, b } = s;
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const len2 = abx * abx + aby * aby || 1;
  let t = ((p.x - a.x) * abx + (p.y - a.y) * aby) / len2;
  t = Math.max(0, Math.min(1, t));
  const qx = a.x + abx * t;
  const qy = a.y + aby * t;
  let dx = p.x - qx;
  let dy = p.y - qy;
  let dist = Math.hypot(dx, dy);
  const min = p.r + 3;
  if (dist >= min) return;
  if (dist === 0) { dx = 0; dy = -1; dist = 1; }
  const nx = dx / dist;
  const ny = dy / dist;
  const push = min - dist;
  const wSum = p.invMass + (a.invMass + b.invMass) / 2;
  if (wSum === 0) return;
  // A resting corner must win against the frame it sits on: the frame's
  // relaxation restores its shape by shoving the corner back down, so
  // the corner takes most of the correction (0.85) and the beam only a
  // little (0.15). A 50/50 split lets a stack wedge itself 30 px deep.
  // Fixed ends (a sleeping body, a pinned rope head) do not move at all:
  // the whole correction then goes to the loose particle.
  const bothFixed = a.fixed && b.fixed;
  const pShare = bothFixed ? 1 : 0.85;
  p.x += nx * push * pShare;
  p.y += ny * push * pShare;
  // Bleed a little velocity so a resting corner stops jittering.
  p.px += nx * push * pShare * 0.5;
  p.py += ny * push * pShare * 0.5;
  // Kill the approach velocity along the normal. A positional push alone
  // cannot stop a fast corner: it falls ~9 px a step, tunnels through
  // the 7 px contact zone in one step, and never comes back. Removing
  // the normal velocity (with a small bounce from restitution) is what
  // makes a block actually land on a beam instead of passing through it.
  const vnx = p.x - p.px;
  const vny = p.y - p.py;
  const vn = vnx * nx + vny * ny;
  if (vn < 0) {
    const kill = vn * (1 + p.restitution);
    p.px += nx * kill;
    p.py += ny * kill;
  }
  // Friction: without it a block slides straight off the beam below it.
  // Kill part of the particle's velocity along the stick, relative to the
  // stick's own motion, so a resting corner grips instead of sliding.
  const invLen = 1 / Math.sqrt(len2);
  const tx = abx * invLen;
  const ty = aby * invLen;
  const rvx = (p.x - p.px) - ((a.x - a.px + b.x - b.px) / 2);
  const rvy = (p.y - p.py) - ((a.y - a.py + b.y - b.py) / 2);
  const vt = rvx * tx + rvy * ty;
  const mu = 0.35;
  p.px += tx * vt * mu;
  p.py += ty * vt * mu;
  const share = push * (1 - pShare);
  const wA = a.fixed ? 0 : 1 - t;
  const wB = b.fixed ? 0 : t;
  const wTotal = wA + wB || 1;
  a.x -= nx * share * (wA / wTotal);
  a.y -= ny * share * (wA / wTotal);
  b.x -= nx * share * (wB / wTotal);
  b.y -= ny * share * (wB / wTotal);
}

// Loose particles also push each other apart, so two blocks never end up
// occupying the same spot. Pairs joined by a short stick (a rope tie)
// are left alone — the stick already decides their distance.
function collideParticles(world) {
  const ps = world.particles;
  const tied = new Set();
  for (const s of world.sticks) {
    if (s.rest < 12) tied.add(s.a.id < s.b.id ? s.a.id + ':' + s.b.id : s.b.id + ':' + s.a.id);
  }
  for (let i = 0; i < ps.length; i++) {
    for (let j = i + 1; j < ps.length; j++) {
      const A = ps[i];
      const B = ps[j];
      const key = A.id < B.id ? A.id + ':' + B.id : B.id + ':' + A.id;
      if (tied.has(key)) continue;
      const dx = B.x - A.x;
      const dy = B.y - A.y;
      const dist = Math.hypot(dx, dy);
      const min = A.r + B.r;
      if (dist >= min) continue;
      // Exactly on top of each other: separate along x, deterministically
      // by id, instead of skipping (skipping leaves them overlapped
      // forever, which is how two blocks ended up sharing one spot).
      const nx = dist === 0 ? (A.id < B.id ? 1 : -1) : dx / dist;
      const ny = dist === 0 ? 0 : dy / dist;
      const push = (min - dist) / 2;
      const wSum = A.invMass + B.invMass;
      if (wSum === 0) continue;
      A.x -= nx * push * (A.invMass / wSum) * 2;
      A.y -= ny * push * (A.invMass / wSum) * 2;
      B.x += nx * push * (B.invMass / wSum) * 2;
      B.y += ny * push * (B.invMass / wSum) * 2;
      // Kill the approach velocity along the normal (see
      // collideParticleStick), split by mass like the push.
      const rvn = ((B.x - B.px) - (A.x - A.px)) * nx + ((B.y - B.py) - (A.y - A.py)) * ny;
      if (rvn < 0) {
        const kill = rvn * 1.1;
        A.px -= nx * kill * (A.invMass / wSum);
        A.py -= ny * kill * (A.invMass / wSum);
        B.px += nx * kill * (B.invMass / wSum);
        B.py += ny * kill * (B.invMass / wSum);
      }
    }
  }
}

export function stepWorld(world, dt, onImpact) {
  integrate(world, dt);
  // A proper solver loop: relax the sticks, then resolve every contact,
  // and repeat. One pass lets a stack settle one layer at a time and then
  // slide apart; three passes let the contacts agree with each other, so
  // a tower stands instead of slumping sideways.
  for (let it = 0; it < 4; it++) {
    for (const s of world.sticks) relaxStick(s);
    for (const p of world.particles) collideGround(world, p);
    collideCircles(world);
    for (const c of world.circles) {
      for (const s of world.sticks) collideCircleStick(world, c, s);
    }
    for (const p of world.particles) {
      for (const s of world.sticks) collideParticleStick(p, s);
    }
    collideParticles(world);
  }
  world.sticks = world.sticks.filter((s) => !s.broken);
  for (const p of world.particles) collideGround(world, p);
  // Wheel spin follows horizontal travel; used by the renderer.
  for (const c of world.circles) {
    if (c.kind === 'wheel') {
      const vx = c.p.x - c.p.px;
      c.angle += vx / Math.max(c.r, 1);
      c.spin = vx;
    }
  }
  world.time += dt;
  world.stepCount++;
  if (onImpact) onImpact(world);
}

export function particleSpeed(p) {
  return Math.hypot(p.x - p.px, p.y - p.py);
}

export function clearWorld(world) {
  world.particles.length = 0;
  world.sticks.length = 0;
  world.circles.length = 0;
  world.groundSlabs = [{ x0: 0, x1: world.width }];
  world.time = 0;
  world.stepCount = 0;
}
