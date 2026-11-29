// sleep.js — sleeping bodies for Toppleworks.
//
// A verlet engine with point contacts can keep a stack standing for a
// second and then let it slump sideways: every contact is one corner
// against one edge, and the frame's own relaxation keeps redistributing
// the correction. Real engines solve the same problem the same way —
// they let a body fall asleep once it has come to rest.
//
// A part sleeps when every one of its particles has barely moved for 25
// steps in a row: its particles are pinned in place (fixed), so the part
// becomes a rock-solid support for whatever rests on it. A sleeping part
// wakes when a fast particle comes close (a wrecker ball, a falling
// block, a cart rolling in), when the player grabs it, or when the part
// it rests on wakes up — the wake check runs every frame, so a demolition
// ripples through a tower exactly the way a collapse should.

import { particleSpeed } from './physics.js';

const STILL_SPEED = 0.9; // px per step — slower than this counts as at rest
const STILL_STEPS = 25; // steps of stillness before a part falls asleep
const WAKE_SPEED = 5; // a particle this fast nearby wakes a sleeper
const WAKE_RADIUS = 70; // px — how close a fast particle must come

export function sleepPart(part) {
  if (part.sleeping) return;
  part.sleeping = true;
  part.stillSteps = 0;
  for (const p of part.particles) {
    p._savedInvMass = p.invMass;
    p.fixed = true;
    p.invMass = 0;
    p.px = p.x;
    p.py = p.y;
  }
}

export function wakePart(part) {
  if (!part.sleeping) return;
  part.sleeping = false;
  part.stillSteps = 0;
  for (const p of part.particles) {
    p.fixed = false;
    p.invMass = p._savedInvMass ?? p.invMass;
    p.px = p.x;
    p.py = p.y;
  }
}

function partMaxSpeed(part) {
  let m = 0;
  for (const p of part.particles) {
    const s = particleSpeed(p);
    if (s > m) m = s;
  }
  return m;
}

function nearFastParticle(part, parts) {
  for (const other of parts) {
    if (other === part || other.sleeping) continue;
    for (const q of other.particles) {
      if (particleSpeed(q) < WAKE_SPEED) continue;
      for (const p of part.particles) {
        const dx = p.x - q.x;
        const dy = p.y - q.y;
        if (dx * dx + dy * dy < WAKE_RADIUS * WAKE_RADIUS) return true;
      }
    }
  }
  return false;
}

// Wake every sleeping part with a particle near a point: used when the
// player erases a part, so whatever rested on it does not stay frozen
// in mid-air after its support is gone.
export function wakePartsNear(parts, x, y, radius) {
  for (const part of parts) {
    if (!part.sleeping) continue;
    for (const p of part.particles) {
      const dx = p.x - x;
      const dy = p.y - y;
      if (dx * dx + dy * dy < radius * radius) { wakePart(part); break; }
    }
  }
}

// Run once per frame, after the physics step. Sleeping is per part, so a
// tower can be half awake (the top still tumbling) and half asleep (the
// base already settled) — which is exactly how a real collapse looks.
export function updateSleep(parts) {
  for (const part of parts) {
    if (part.sleeping) {
      if (nearFastParticle(part, parts)) wakePart(part);
      continue;
    }
    if (partMaxSpeed(part) < STILL_SPEED) {
      part.stillSteps = (part.stillSteps || 0) + 1;
      if (part.stillSteps > STILL_STEPS) sleepPart(part);
    } else {
      part.stillSteps = 0;
    }
  }
}
