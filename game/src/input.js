// input.js — mouse and keyboard control for Toppleworks.
//
// The pointer is the main tool. Dragging lays a plank or a rope between
// two points; clicking drops a block, ball, wheel, pin or wrecker; the
// Move tool grabs the nearest particle and drags it (with the world
// paused while held, so placement is precise); Erase removes the part
// under the cursor. A 12 px snap grid keeps builds tidy, and holding
// Shift turns snapping off for fine placement.

export function makePointer(canvas) {
  const state = {
    x: 0, y: 0,
    down: false,
    dragStart: null, // {x, y} where the current drag began
    grabbed: null, // particle held by the Move tool
    hoverPart: null,
  };

  function toWorld(e) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  }

  function snap(v, on) {
    return on ? Math.round(v / 12) * 12 : v;
  }

  return {
    state,
    toWorld,
    snap,
    attach(handlers) {
      canvas.addEventListener('pointerdown', (e) => {
        const p = toWorld(e);
        state.down = true;
        state.dragStart = p;
        state.x = p.x;
        state.y = p.y;
        canvas.setPointerCapture(e.pointerId);
        handlers.onDown(p, e);
      });
      canvas.addEventListener('pointermove', (e) => {
        const p = toWorld(e);
        state.x = p.x;
        state.y = p.y;
        handlers.onMove(p, e);
      });
      canvas.addEventListener('pointerup', (e) => {
        const p = toWorld(e);
        state.down = false;
        const start = state.dragStart;
        state.dragStart = null;
        handlers.onUp(p, start, e);
      });
      canvas.addEventListener('pointerleave', () => {
        if (!state.down) state.dragStart = null;
      });
      window.addEventListener('keydown', (e) => handlers.onKey(e));
    },
  };
}

// Find the part whose nearest particle is within `radius` of a point.
export function partAt(parts, x, y, radius = 26) {
  let best = null;
  let bestD = radius;
  for (const part of parts) {
    for (const p of part.particles) {
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) { bestD = d; best = part; }
    }
  }
  return best;
}

// Find the nearest free particle end (plank end, rope tail, ball centre)
// for tying a rope onto an existing part.
export function nearestAnchor(parts, x, y, radius = 34) {
  let best = null;
  let bestD = radius;
  for (const part of parts) {
    for (const p of part.particles) {
      if (p.fixed) continue;
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) { bestD = d; best = p; }
    }
  }
  return best;
}
