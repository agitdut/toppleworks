// main.js — the entry point of Toppleworks.
//
// Wires everything together: the world, the renderer, the tools, the
// goals and the sound bank. Runs a fixed-step loop (60 Hz physics, render
// every animation frame), watches particle speeds for impacts (dust, a
// thud, a shake), and loads the opening scene from the URL so a screenshot
// run can stage a moment: ?scene=tower|bridge|cart stages that build,
// ?shot=1..4 stages the four showcase moments used for the entry photos.

import { makeWorld, stepWorld, particleSpeed, clearWorld } from './physics.js';
import { makeRenderer } from './renderer.js';
import { makeSoundBank } from './audio.js';
import { makePointer, partAt } from './input.js';
import { makeToolbelt } from './tools.js';
import { makeGoalState, measureProgress, goalZoneFor, checkWin, resetGoal } from './goals.js';
import { SCENES } from './scenes.js';
import { makeUi } from './ui.js';
import { makeWrecker } from './materials.js';
import { updateSleep, wakePart, sleepPart, wakePartsNear } from './sleep.js';

const canvas = document.getElementById('game');
const WORLD_W = 1280;
const WORLD_H = 720;

function fitCanvas() {
  canvas.width = WORLD_W;
  canvas.height = WORLD_H;
}

function main() {
  fitCanvas();
  const world = makeWorld(WORLD_W, WORLD_H);
  const parts = [];
  const sounds = makeSoundBank();
  const renderer = makeRenderer(canvas);
  const goal = makeGoalState();
  const pointer = makePointer(canvas);
  let paused = false;
  let demolishAt = 0;
  let challengeStart = performance.now();
  let preview = null;
  let heldParticle = null;
  let heldPart = null;

  const toolbelt = makeToolbelt(world, parts, {
    onPlace() { sounds.place(); },
    onErase() { sounds.thud(0.5); },
    onMessage(text) { ui.setStatus(text); },
  });

  const ui = makeUi({});

  function loadScene(sceneId, challengeId) {
    for (const part of [...parts]) part.remove(world);
    parts.length = 0;
    clearWorld(world);
    const builder = SCENES[sceneId] || SCENES.free;
    const info = builder(world, parts);
    // Pre-sleep the scene: a freshly built tower must stand exactly as
    // drawn, not spend its first second settling and slumping. Sleeping
    // pins every part in its spawned pose; the wake check thaws a part
    // the moment something fast comes near, so a wrecker hit still
    // brings the whole tower down. Wreckers stay awake — they have to
    // swing the moment the scene opens.
    for (const part of parts) {
      if (part.kind !== 'wrecker') sleepPart(part);
    }
    resetGoal(goal, challengeId || sceneId);
    challengeStart = performance.now();
    ui.setStatus(info.hint);
    updateChallengeButtons(challengeId || sceneId);
  }

  function updateChallengeButtons(activeId) {
    for (const b of document.querySelectorAll('#challenge-picker .challenge')) {
      b.classList.toggle('active', b.dataset.challenge === activeId);
    }
  }

  function stageShot(n) {
    // The four showcase moments, staged with the same builders the
    // player uses — nothing here is drawn by hand, the physics does it.
    if (n === 1) {
      loadScene('tower', 'tower');
      // A wrecker already in the air above the tower, about to land on it.
      dropWreckerOverTower();
    } else if (n === 2) {
      loadScene('cart', 'cart');
      // Let the cart roll: nudge it down the slope with a push.
      setTimeout(() => pushCart(), 600);
    } else if (n === 3) {
      loadScene('bridge', 'bridge');
    } else {
      // Demolition moment: the tower plus three wrecker balls in the air,
      // captured mid-collapse.
      loadScene('tower', 'free');
      for (let i = 0; i < 3; i++) {
        parts.push(makeWrecker(world, 300 + i * 300, 130));
      }
      renderer.addShake(4);
    }
  }

  function dropWreckerOverTower() {
    const w = makeWrecker(world, WORLD_W * 0.62 - 40, 170);
    parts.push(w);
    // Fling it toward the tower: the rope turns the push into a swing
    // that smashes the tower's side instead of landing on its roof.
    w.ball.px = w.ball.x - 5;
    w.ball.py = w.ball.y;
  }

  function pushCart() {
    for (const part of parts) {
      if (part.kind === 'wheel' || part.kind === 'plank') {
        wakePart(part);
        for (const p of part.particles) {
          if (!p.fixed) { p.px -= 3.2; }
        }
      }
    }
  }

  // ---- pointer wiring ----
  pointer.attach({
    onDown(p) {
      sounds.unlock();
      const tool = toolbelt.current;
      if (tool === 'move') {
        const part = partAt(parts, p.x, p.y, 30);
        if (part) {
          heldPart = part;
          // Grabbing a sleeping part wakes it first — a held body must
          // answer the pointer, not stay pinned to the air.
          wakePart(part);
          // Grab the nearest particle of the part and freeze it while held.
          let best = null;
          let bestD = 1e9;
          for (const q of part.particles) {
            const d = Math.hypot(q.x - p.x, q.y - p.y);
            if (d < bestD) { bestD = d; best = q; }
          }
          heldParticle = best;
          if (heldParticle) {
            heldParticle._savedInvMass = heldParticle.invMass;
            heldParticle.fixed = true;
            heldParticle.invMass = 0;
          }
        }
        return;
      }
      if (tool === 'erase') {
        if (toolbelt.eraseAt(p.x, p.y)) wakePartsNear(parts, p.x, p.y, 130);
        return;
      }
      preview = toolbelt.previewFor(tool, p, p);
    },
    onMove(p, e) {
      if (heldParticle) {
        heldParticle.x = p.x;
        heldParticle.y = p.y;
        heldParticle.px = p.x;
        heldParticle.py = p.y;
        return;
      }
      const tool = toolbelt.current;
      if (pointer.state.down && pointer.state.dragStart && (tool === 'plank' || tool === 'rope')) {
        preview = toolbelt.previewFor(tool, pointer.state.dragStart, p);
      } else if (tool === 'block' || tool === 'ball' || tool === 'wheel' || tool === 'wrecker' || tool === 'pin') {
        preview = toolbelt.previewFor(tool, p, p);
      } else {
        preview = null;
      }
      if (pointer.state.down && tool === 'erase') {
        if (toolbelt.eraseAt(p.x, p.y)) wakePartsNear(parts, p.x, p.y, 130);
      }
    },
    onUp(p, start, e) {
      if (heldParticle) {
        heldParticle.fixed = false;
        heldParticle.invMass = heldParticle._savedInvMass ?? 1;
        heldParticle = null;
        heldPart = null;
        return;
      }
      const tool = toolbelt.current;
      if (!start) { preview = null; return; }
      const dragged = Math.hypot(p.x - start.x, p.y - start.y) > 8;
      const snapOn = !e.shiftKey; // hold Shift for fine, unsnapped placement
      if (dragged && (tool === 'plank' || tool === 'rope')) {
        toolbelt.drag(tool, start, p, snapOn);
      } else if (!dragged) {
        toolbelt.click(tool, p, snapOn);
      }
      preview = null;
    },
    onKey(e) {
      if (e.key === ' ') { e.preventDefault(); togglePause(); }
      else if (e.key === 'z' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); toolbelt.undo(); }
      else if (e.key === 'Delete' || e.key === 'Backspace') { toolbelt.eraseAt(pointer.state.x, pointer.state.y); }
      else if (e.key >= '1' && e.key <= '9') {
        const order = ['move', 'plank', 'block', 'ball', 'wheel', 'rope', 'pin', 'wrecker', 'erase'];
        const t = order[Number(e.key) - 1];
        if (t) { toolbelt.current = t; ui.selectTool(t); }
      }
    },
  });

  // ---- controls ----
  function togglePause() {
    paused = !paused;
    document.getElementById('btn-pause').textContent = paused ? '▶ Play' : '⏸ Pause';
    ui.setStatus(paused ? 'Paused — build in peace, then press Play.' : 'Physics running.');
  }

  ui.buildToolbar((id) => { toolbelt.current = id; });
  ui.buildChallengePicker((id) => loadScene(id, id));
  ui.buildSampleButtons((id) => loadScene(id, goal.challengeId === 'free' ? id : goal.challengeId));
  ui.wireControls({
    onPause: togglePause,
    onReset: () => loadScene(goal.challengeId, goal.challengeId),
    onClear: () => {
      for (const part of [...parts]) part.remove(world);
      parts.length = 0;
      ui.setStatus('Cleared — an empty yard. Build something new.');
    },
    onUndo: () => toolbelt.undo(),
    onToggleSound: () => {
      sounds.setEnabled(!sounds.isEnabled());
      return sounds.isEnabled();
    },
    onDemolish: () => {
      // Drop three wrecker balls across the yard: the fun button.
      for (let i = 0; i < 3; i++) {
        parts.push(makeWrecker(world, 260 + i * 320, 120));
      }
      sounds.crack();
      renderer.addShake(8);
      ui.showBanner('Demolition dropped — watch it fall!', true);
    },
  });

  // ---- opening scene from the URL ----
  const params = new URLSearchParams(location.search);
  const shot = Number(params.get('shot') || 0);
  const scene = params.get('scene') || 'tower';
  if (shot >= 1 && shot <= 4) stageShot(shot);
  else loadScene(scene, scene === 'tower' || scene === 'bridge' || scene === 'cart' ? scene : 'free');

  // ---- impact detection: dust, thuds and shake from hard landings ----
  let prevSpeeds = new Map();
  function detectImpacts() {
    for (const p of world.particles) {
      const now = particleSpeed(p);
      const prev = prevSpeeds.get(p) || 0;
      const drop = prev - now;
      if (drop > 6 && p.y > world.groundY - p.r - 2) {
        renderer.addDust(p.x, p.y + p.r, Math.min(10, Math.round(drop / 2)), Math.min(1.6, drop / 8));
        sounds.thud(Math.min(1, drop / 14));
        if (drop > 16) renderer.addShake(Math.min(6, drop / 4));
      } else if (drop > 9) {
        sounds.thud(Math.min(0.7, drop / 18));
      }
      prevSpeeds.set(p, now);
    }
    if (prevSpeeds.size > 800) {
      prevSpeeds = new Map([...prevSpeeds.entries()].slice(-400));
    }
  }

  // ---- main loop: fixed 60 Hz physics, render every frame ----
  let last = performance.now();
  let acc = 0;
  const STEP = 1 / 60;
  function frame(now) {
    requestAnimationFrame(frame);
    let dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (!paused) {
      acc += dt;
      let n = 0;
      while (acc >= STEP && n < 4) {
        stepWorld(world, STEP);
        detectImpacts();
        acc -= STEP;
        n++;
      }
      if (n === 4) acc = 0;
      // Sleeping runs only while the world runs: a part paused mid-air
      // must not fall asleep and stay frozen after resume.
      updateSleep(parts);
    }
    const elapsed = (performance.now() - challengeStart) / 1000;
    goal.progress = measureProgress(goal, world, parts);
    if (checkWin(goal, world, parts, elapsed)) {
      sounds.win();
      ui.showBanner(goal.message, true);
    }
    ui.updateHud(goal, parts.length, elapsed);
    renderer.render(
      { world, parts, preview, goalZone: goalZoneFor(world, goal.challengeId), t: now / 1000 },
      dt,
    );
  }
  requestAnimationFrame(frame);

  // Expose a tiny handle for the screenshot harness and for debugging.
  window.toppleworks = {
    world, parts, goal,
    loadScene, stageShot,
    state: () => ({ parts: parts.length, challenge: goal.challengeId, progress: goal.progress }),
  };
}

// A module script runs before DOMContentLoaded, so guard against starting
// twice: once now (the DOM is already parsed) and once on the event.
let started = false;
function startOnce() {
  if (started) return;
  started = true;
  main();
}
document.addEventListener('DOMContentLoaded', startOnce);
if (document.readyState !== 'loading') startOnce();
