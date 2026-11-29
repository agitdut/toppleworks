// goals.js — the challenges of Toppleworks.
//
// Free Play is always available, but a sandbox gets its depth from goals
// beyond it. Each challenge names one clear objective, watches the world
// for it, and awards stars. A build can be broken and improved: failing a
// challenge leaves everything standing, so the player iterates on the
// same construction instead of starting over.

export const CHALLENGES = {
  free: {
    id: 'free',
    name: 'Free Play',
    objective: 'Build anything. No timer, no fail state — just physics.',
    hint: 'Try the sample builds on the right, or knock the tower down.',
  },
  tower: {
    id: 'tower',
    name: 'Topple the Tower',
    objective: 'Knock every red target block off the high platform.',
    hint: 'Drop a wrecker ball, or build a catapult from planks and a ball.',
  },
  bridge: {
    id: 'bridge',
    name: 'Bridge the Gap',
    objective: 'Get the cargo ball into the green zone across the pit.',
    hint: 'Span the pit with planks. Pins in the sky hold ropes — hang the bridge.',
  },
  cart: {
    id: 'cart',
    name: 'Cart Run',
    objective: 'Build a wheeled cart and roll it into the green flag zone.',
    hint: 'Two wheels under a plank make a cart. Give it a push — or a slope.',
  },
};

export function makeGoalState() {
  return {
    challengeId: 'free',
    stars: { free: 0, tower: 0, bridge: 0, cart: 0 },
    status: 'playing', // playing | won | failed
    message: '',
    progress: 0, // 0..1 toward the current objective
    wonAt: 0,
    attempts: 0,
  };
}

// How far a challenge has got, 0..1, from the live world. Pure: it only
// reads state, so the HUD can call it every frame.
export function measureProgress(goal, world, parts) {
  if (goal.challengeId === 'tower') {
    const targets = parts.filter((p) => p.kind === 'target');
    if (targets.length === 0) return 1;
    const platformY = world.groundY - 190;
    let down = 0;
    for (const t of targets) {
      // Down means off the platform, on the ground: a block merely
      // rotating mid-air (or tipped on its side up top) is still up.
      // Counting rotation as down used to declare the challenge won
      // while blocks were still tumbling above the platform.
      if (t.cy() > platformY + 40) down++;
    }
    return down / targets.length;
  }
  if (goal.challengeId === 'bridge') {
    const cargo = parts.find((p) => p.kind === 'ball' && p.isCargo);
    if (!cargo) return 0;
    const zone = goalZoneFor(world, goal.challengeId);
    if (!zone) return 0;
    const p = cargo.center;
    if (p.x > zone.x && p.x < zone.x + zone.w && p.y > zone.y && p.y < zone.y + zone.h) return 1;
    // Partial credit for crossing the pit.
    const pit = world.groundSlabs.length > 1 ? world.groundSlabs[0].x1 : world.width / 2;
    return Math.max(0, Math.min(0.9, (p.x - pit) / 320));
  }
  if (goal.challengeId === 'cart') {
    const zone = goalZoneFor(world, goal.challengeId);
    if (!zone) return 0;
    const wheels = parts.filter((p) => p.kind === 'wheel');
    if (wheels.length === 0) return 0;
    const farthest = Math.max(...wheels.map((w) => w.center.x));
    if (farthest > zone.x) return 1;
    return Math.max(0, Math.min(0.95, farthest / zone.x));
  }
  return 0;
}

// The green zone a challenge wants something inside, in world pixels.
export function goalZoneFor(world, challengeId) {
  if (challengeId === 'bridge') {
    const right = world.groundSlabs[1] || { x0: world.width - 260, x1: world.width };
    return { x: right.x0 + 30, y: world.groundY - 130, w: 150, h: 130, color: '#2ecc71', label: 'DROP ZONE' };
  }
  if (challengeId === 'cart') {
    return { x: world.width - 170, y: world.groundY - 130, w: 130, h: 130, color: '#2ecc71', label: 'FLAG ZONE' };
  }
  return null;
}

// Stars: 3 for a fast win, 2 for a solid one, 1 for getting there at all.
// Time is measured from the challenge start, so rebuilding quickly pays.
export function starsForWin(elapsedSeconds, partsUsed) {
  if (elapsedSeconds < 45 && partsUsed <= 14) return 3;
  if (elapsedSeconds < 120) return 2;
  return 1;
}

export function checkWin(goal, world, parts, elapsedSeconds) {
  if (goal.status === 'won') return false;
  const progress = measureProgress(goal, world, parts);
  goal.progress = progress;
  if (goal.challengeId !== 'free' && progress >= 1) {
    goal.status = 'won';
    goal.wonAt = performance.now();
    const stars = starsForWin(elapsedSeconds, parts.length);
    goal.stars[goal.challengeId] = Math.max(goal.stars[goal.challengeId], stars);
    goal.message = `Challenge complete — ${stars} star${stars > 1 ? 's' : ''}! Build it better or try the next one.`;
    return true;
  }
  return false;
}

export function resetGoal(goal, challengeId) {
  goal.challengeId = challengeId;
  goal.status = 'playing';
  goal.message = '';
  goal.progress = 0;
  goal.attempts++;
}
