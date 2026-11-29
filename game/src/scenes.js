// scenes.js — the pre-built scenes of Toppleworks.
//
// A sandbox that opens empty looks dumped, not built. So every mode opens
// with a real construction already standing: a tower to topple, a pit to
// bridge, a slope to roll down. The same builders also back the "Samples"
// buttons, so a player can load any of them mid-game and improve it.
// Scenes only call the materials module — they never touch the renderer.

import { makePlank, makeBlock, makeBall, makeWheel, makeRope, makePin, makeWrecker, makeTargetBlock } from './materials.js';
import { makeStick, addStick } from './physics.js';

// A tall tower of stone blocks with red target blocks on a high wooden
// platform, plus a wrecker ball hanging ready on the left.
export function buildTowerScene(world, parts) {
  const gy = world.groundY;
  const px = world.width * 0.62;
  const py = gy - 190;
  // The platform: two columns of stacked blocks, one deck plank resting
  // on their flat tops. (Two parallel deck planks sandwich the posts and
  // push each other apart; a single deck on flat block tops stands.)
  // Rows sit 53 px apart, not 47: a block is 46 px tall and the contact
  // zone is 7 px, so 47 px spawns the corners already inside the contact
  // and the separation explodes the stack. At 53 px each row lands soft.
  for (const colX of [px - 130, px + 130]) {
    for (let r = 0; r < 3; r++) {
      parts.push(makeBlock(world, colX, gy - 23 - r * 53));
    }
  }
  // The deck rests on the column tops: the columns' top edges are at
  // py+38, so the deck stick sits one contact zone (7 px) above them.
  // (A deck sunk into the column blocks shoves them apart on load.)
  parts.push(makePlank(world, px - 150, py + 31, px + 150, py + 31));
  // The tower itself: alternating blocks, red targets on top. Row 0
  // rests on the deck: its bottom corners sit exactly one contact zone
  // (7 px) above the deck stick, so the tower spawns standing on the
  // deck instead of dropping onto it. (Spawning it 42 px up and letting
  // it fall is what used to smash the platform on load.)
  const rows = 5;
  for (let r = 0; r < rows; r++) {
    const y = py + 1 - r * 53;
    const offset = r % 2 === 0 ? 0 : 24;
    for (let c = -1; c <= 1; c++) {
      const x = px + offset + c * 48;
      if (r >= 3) parts.push(makeTargetBlock(world, x, y));
      else parts.push(makeBlock(world, x, y));
    }
  }
  // A spare stack and a ball on the ground for immediate play.
  parts.push(makeBlock(world, world.width * 0.2, gy - 23));
  parts.push(makeBlock(world, world.width * 0.2, gy - 76));
  parts.push(makeBall(world, world.width * 0.32, gy - 16));
  // The wrecker, pinned to the sky, swaying above the tower.
  const wrecker = makeWrecker(world, px - 320, py - 60);
  parts.push(wrecker);
  return { hint: 'Tower loaded — drop the wrecker or build a catapult.' };
}

// A pit in the middle of the ground, a cargo ball on the left rim, and a
// half-built bridge starter so the player sees the idea at once.
export function buildBridgeScene(world, parts) {
  const gy = world.groundY;
  const pitX0 = world.width * 0.42;
  const pitX1 = world.width * 0.62;
  world.groundSlabs = [
    { x0: 0, x1: pitX0 },
    { x0: pitX1, x1: world.width },
  ];
  // Sky pins above the pit to hang ropes from.
  parts.push(makePin(world, (pitX0 + pitX1) / 2 - 60, 120));
  parts.push(makePin(world, (pitX0 + pitX1) / 2 + 60, 120));
  // Building material waiting on the rims: planks stacked flat on solid
  // ground (a plank jutting over the pit would tip straight in).
  parts.push(makePlank(world, pitX0 - 190, gy - 8, pitX0 - 30, gy - 8));
  parts.push(makePlank(world, pitX0 - 190, gy - 22, pitX0 - 30, gy - 22));
  parts.push(makePlank(world, pitX1 + 20, gy - 8, pitX1 + 170, gy - 8));
  // The cargo ball waits on the left.
  const cargo = makeBall(world, pitX0 - 160, gy - 18, 18);
  cargo.isCargo = true;
  cargo.draw.mat = 'cargo';
  parts.push(cargo);
  // A small tower on the right to play with once the bridge works.
  parts.push(makeBlock(world, pitX1 + 120, gy - 23));
  parts.push(makeBlock(world, pitX1 + 120, gy - 76));
  parts.push(makeBall(world, pitX1 + 220, gy - 16));
  return { hint: 'Pit ahead — finish the bridge, then roll the cargo across.' };
}

// A ramp of solid block steps on the left, a flat run, and a cart the
// player can finish, push, or rebuild entirely. The cart's deck is tied
// to its wheel axles with stiff sticks, so deck and wheels roll as one
// vehicle instead of sliding apart.
export function buildCartScene(world, parts) {
  const gy = world.groundY;
  // Block steps descending left to right: a ramp the cart can roll down.
  const steps = [
    [110, 2], [190, 2], [270, 1], [350, 1],
  ];
  for (const [x, rows] of steps) {
    for (let r = 0; r < rows; r++) {
      parts.push(makeBlock(world, x, gy - 23 - r * 53));
    }
  }
  // The cart: deck plank on two wheels, axles tied to the deck ends,
  // and a crate riding on top as cargo.
  const cx = 520;
  const deck = makePlank(world, cx - 70, gy - 46, cx + 70, gy - 46);
  parts.push(deck);
  const wheelL = makeWheel(world, cx - 48, gy - 20, 20);
  const wheelR = makeWheel(world, cx + 48, gy - 20, 20);
  parts.push(wheelL);
  parts.push(wheelR);
  addStick(world, makeStick(deck.anchorA, wheelL.center, { stiffness: 1, kind: 'axle' }));
  addStick(world, makeStick(deck.anchorB, wheelR.center, { stiffness: 1, kind: 'axle' }));
  parts.push(makeBlock(world, cx, gy - 92, 40));
  parts.push(makeBall(world, cx + 130, gy - 16, 14));
  // A few blocks to crash through near the flag.
  parts.push(makeBlock(world, world.width - 300, gy - 23));
  parts.push(makeBlock(world, world.width - 300, gy - 76));
  parts.push(makeBlock(world, world.width - 252, gy - 23));
  return { hint: 'Cart ready — push it down the ramp toward the flag.' };
}

// Free play opens on the tower scene: the most readable construction we
// have, already mid-sway, with tools waiting in the toolbar.
export function buildFreeScene(world, parts) {
  return buildTowerScene(world, parts);
}

export const SCENES = {
  free: buildFreeScene,
  tower: buildTowerScene,
  bridge: buildBridgeScene,
  cart: buildCartScene,
};
