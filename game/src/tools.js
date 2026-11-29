// tools.js — the build tools of Toppleworks.
//
// Each tool turns pointer gestures into parts in the world. Tools keep a
// tiny undo history (the last 20 placements) so a misplaced plank costs
// one keypress instead of a rebuild. Placement rules live here too: a
// plank needs a minimum length, parts cannot spawn off-stage, and the
// Move tool freezes a grabbed particle so the player can pose a build
// exactly before letting physics take over.

import { makePlank, makeBlock, makeBall, makeWheel, makeRope, makePin, makeWrecker } from './materials.js';
import { partAt, nearestAnchor } from './input.js';

const MAX_PARTS = 220;
const MIN_PLANK = 24;

export function makeToolbelt(world, parts, hooks) {
  const undoStack = [];
  let current = 'plank';

  function pushUndo(part) {
    undoStack.push(part);
    if (undoStack.length > 20) undoStack.shift();
  }

  function addPart(part) {
    if (parts.length >= MAX_PARTS) {
      hooks.onMessage('Part limit reached — erase something first.');
      return null;
    }
    parts.push(part);
    pushUndo(part);
    hooks.onPlace();
    return part;
  }

  function undo() {
    const part = undoStack.pop();
    if (!part) return;
    const i = parts.indexOf(part);
    if (i >= 0) parts.splice(i, 1);
    part.remove(world);
    hooks.onMessage('Undid the last part.');
  }

  function eraseAt(x, y) {
    const part = partAt(parts, x, y, 30);
    if (!part) return false;
    const i = parts.indexOf(part);
    if (i >= 0) parts.splice(i, 1);
    part.remove(world);
    hooks.onErase();
    return true;
  }

  // A click (no drag) places a single part at the point.
  function click(tool, p, snapOn) {
    const x = snapOn ? Math.round(p.x / 12) * 12 : p.x;
    const y = snapOn ? Math.round(p.y / 12) * 12 : p.y;
    if (y > world.groundY + 40 || x < 8 || x > world.width - 8) return null;
    if (tool === 'block') return addPart(makeBlock(world, x, y));
    if (tool === 'ball') return addPart(makeBall(world, x, y));
    if (tool === 'wheel') return addPart(makeWheel(world, x, y));
    if (tool === 'pin') return addPart(makePin(world, x, y));
    if (tool === 'wrecker') return addPart(makeWrecker(world, x, y));
    return null;
  }

  // A drag places a two-point part: a plank between the ends, or a rope
  // from the start point (or the part under it) to the end point.
  function drag(tool, start, end, snapOn) {
    const sx = snapOn ? Math.round(start.x / 12) * 12 : start.x;
    const sy = snapOn ? Math.round(start.y / 12) * 12 : start.y;
    const ex = snapOn ? Math.round(end.x / 12) * 12 : end.x;
    const ey = snapOn ? Math.round(end.y / 12) * 12 : end.y;
    const len = Math.hypot(ex - sx, ey - sy);
    if (tool === 'plank') {
      if (len < MIN_PLANK) return null;
      return addPart(makePlank(world, sx, sy, ex, ey));
    }
    if (tool === 'rope') {
      if (len < MIN_PLANK) return null;
      const anchor = nearestAnchor(parts, sx, sy, 40);
      const rope = makeRope(world, sx, sy, ex, ey, Math.max(5, Math.round(len / 18)));
      if (anchor) {
        // Tie the rope head to the part it started on.
        const head = rope.head;
        head.x = anchor.x; head.y = anchor.y;
        head.px = anchor.px; head.py = anchor.py;
        world.sticks.push({ a: head, b: anchor, rest: 0, stiffness: 1, breakAt: 0, broken: false, kind: 'tie' });
      }
      return addPart(rope);
    }
    return null;
  }

  // Ghost preview shape for the drag in progress.
  function previewFor(tool, start, end) {
    if (!start || !end) return null;
    if (tool === 'plank') return { kind: 'plank', x0: start.x, y0: start.y, x1: end.x, y1: end.y };
    if (tool === 'rope') return { kind: 'rope', x0: start.x, y0: start.y, x1: end.x, y1: end.y };
    if (tool === 'block') return { kind: 'block', x: end.x, y: end.y, r: 23 };
    if (tool === 'ball') return { kind: 'ball', x: end.x, y: end.y, r: 16 };
    if (tool === 'wheel') return { kind: 'wheel', x: end.x, y: end.y, r: 20 };
    if (tool === 'wrecker') return { kind: 'ball', x: end.x, y: end.y, r: 26 };
    if (tool === 'pin') return { kind: 'ball', x: end.x, y: end.y, r: 7 };
    return null;
  }

  return {
    get current() { return current; },
    set current(t) { current = t; },
    undo, eraseAt, click, drag, previewFor,
    partsCount() { return parts.length; },
  };
}
