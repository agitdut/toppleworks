// renderer.js — draws Toppleworks on a 2D canvas.
//
// Everything is drawn procedurally: the sky, hills and clouds are painted
// gradients and shapes, and every material (wood grain, stone, steel,
// rope) is a small offscreen pattern or a shaded shape, so the game needs
// no image files at all. The renderer also owns the juice: dust puffs on
// hard landings, a short screen shake on big impacts, and the ghost preview
// of the part the player is about to place.

export function makeRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const patterns = buildMaterialPatterns(ctx);
  const dust = []; // {x, y, vx, vy, life, size}
  let shake = 0;
  let shakeX = 0;
  let shakeY = 0;

  function buildMaterialPatterns(c) {
    const wood = c.createPattern(woodTile(c), 'repeat');
    const stone = c.createPattern(stoneTile(c), 'repeat');
    return { wood, stone };
  }

  function woodTile(c) {
    const t = document.createElement('canvas');
    t.width = 64; t.height = 32;
    const g = t.getContext('2d');
    g.fillStyle = '#b07a3e';
    g.fillRect(0, 0, 64, 32);
    g.strokeStyle = 'rgba(90, 52, 14, 0.55)';
    g.lineWidth = 1.4;
    for (let i = 0; i < 5; i++) {
      const y = 4 + i * 6 + Math.sin(i * 2.1) * 1.5;
      g.beginPath();
      g.moveTo(0, y);
      g.bezierCurveTo(20, y + 2, 44, y - 2, 64, y + 1);
      g.stroke();
    }
    g.fillStyle = 'rgba(70, 40, 10, 0.5)';
    g.beginPath(); g.ellipse(20, 15, 3, 2, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(48, 9, 2.4, 1.6, 0, 0, Math.PI * 2); g.fill();
    return t;
  }

  function stoneTile(c) {
    const t = document.createElement('canvas');
    t.width = 48; t.height = 48;
    const g = t.getContext('2d');
    g.fillStyle = '#8d97a3';
    g.fillRect(0, 0, 48, 48);
    g.strokeStyle = 'rgba(40, 46, 56, 0.5)';
    g.lineWidth = 2;
    g.strokeRect(1, 1, 46, 46);
    g.fillStyle = 'rgba(255,255,255,0.10)';
    g.fillRect(3, 3, 42, 6);
    g.fillStyle = 'rgba(0,0,0,0.12)';
    for (let i = 0; i < 14; i++) {
      g.beginPath();
      g.arc(4 + ((i * 13) % 42), 6 + ((i * 29) % 38), 1.6, 0, Math.PI * 2);
      g.fill();
    }
    return t;
  }

  function addDust(x, y, n = 6, power = 1) {
    for (let i = 0; i < n; i++) {
      dust.push({
        x: x + (Math.random() - 0.5) * 14,
        y: y - Math.random() * 4,
        vx: (Math.random() - 0.5) * 90 * power,
        vy: -Math.random() * 60 * power,
        life: 0.55 + Math.random() * 0.3,
        max: 0.85,
        size: 3 + Math.random() * 5 * power,
      });
    }
    if (dust.length > 220) dust.splice(0, dust.length - 220);
  }

  function addShake(amount) {
    shake = Math.min(14, shake + amount);
  }

  function drawBackground(w, h, groundY, t) {
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#7ec3ee');
    sky.addColorStop(0.55, '#bfe3f7');
    sky.addColorStop(0.78, '#ffe9b8');
    sky.addColorStop(1, '#ffd9a0');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
    // Sun with a soft halo.
    const sx = w - 150;
    const sy = 92;
    const halo = ctx.createRadialGradient(sx, sy, 10, sx, sy, 120);
    halo.addColorStop(0, 'rgba(255, 236, 160, 0.9)');
    halo.addColorStop(1, 'rgba(255, 236, 160, 0)');
    ctx.fillStyle = halo;
    ctx.fillRect(sx - 120, sy - 120, 240, 240);
    ctx.fillStyle = '#ffdf6b';
    ctx.beginPath(); ctx.arc(sx, sy, 34, 0, Math.PI * 2); ctx.fill();
    // Drifting clouds.
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 4; i++) {
      const cx = ((i * 340 + t * 12) % (w + 260)) - 130;
      const cy = 60 + i * 42;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 52, 16, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 34, cy + 6, 36, 12, 0, 0, Math.PI * 2);
      ctx.ellipse(cx - 36, cy + 7, 30, 11, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Rolling hills.
    ctx.fillStyle = '#8fc97e';
    ctx.beginPath();
    ctx.moveTo(0, groundY);
    for (let x = 0; x <= w; x += 40) {
      ctx.lineTo(x, groundY - 46 - Math.sin(x * 0.006 + 1.2) * 26);
    }
    ctx.lineTo(w, groundY);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#7cbd6b';
    ctx.beginPath();
    ctx.moveTo(0, groundY);
    for (let x = 0; x <= w; x += 40) {
      ctx.lineTo(x, groundY - 18 - Math.sin(x * 0.009 + 4) * 12);
    }
    ctx.lineTo(w, groundY);
    ctx.closePath();
    ctx.fill();
  }

  function drawGround(world, w, h) {
    const gy = world.groundY;
    for (const slab of world.groundSlabs) {
      ctx.fillStyle = '#6b4a2b';
      ctx.fillRect(slab.x0, gy, slab.x1 - slab.x0, h - gy);
      ctx.fillStyle = '#7d5a35';
      ctx.fillRect(slab.x0, gy, slab.x1 - slab.x0, 10);
      ctx.fillStyle = '#58a34a';
      ctx.fillRect(slab.x0, gy - 6, slab.x1 - slab.x0, 10);
      ctx.fillStyle = '#6fbf5e';
      for (let x = slab.x0 + 8; x < slab.x1; x += 26) {
        ctx.fillRect(x, gy - 12, 3, 8);
        ctx.fillRect(x + 8, gy - 10, 2, 6);
      }
    }
  }

  function drawPlank(part) {
    const a = part.anchorA;
    const b = part.anchorB;
    const ang = Math.atan2(b.y - a.y, b.x - a.x);
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    ctx.save();
    ctx.translate((a.x + b.x) / 2, (a.y + b.y) / 2);
    ctx.rotate(ang);
    ctx.fillStyle = patterns.wood;
    ctx.strokeStyle = '#6d4420';
    ctx.lineWidth = 1.5;
    roundRect(-len / 2, -5, len, 10, 4);
    ctx.fill();
    ctx.stroke();
    // Bolt heads at both ends.
    ctx.fillStyle = '#4a2f14';
    ctx.beginPath(); ctx.arc(-len / 2 + 8, 0, 2.4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(len / 2 - 8, 0, 2.4, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawBlock(part) {
    const cs = part.corners;
    ctx.beginPath();
    ctx.moveTo(cs[0].x, cs[0].y);
    for (let i = 1; i < 4; i++) ctx.lineTo(cs[i].x, cs[i].y);
    ctx.closePath();
    if (part.draw.mat === 'target') {
      ctx.fillStyle = '#c0392b';
      ctx.fill();
      ctx.strokeStyle = '#7b1f14';
      ctx.lineWidth = 2;
      ctx.stroke();
      // Target cross so the goal block reads instantly.
      const cx = part.cx();
      const cy = part.cy();
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx - 12, cy); ctx.lineTo(cx + 12, cy);
      ctx.moveTo(cx, cy - 12); ctx.lineTo(cx, cy + 12);
      ctx.stroke();
    } else {
      ctx.fillStyle = patterns.stone;
      ctx.fill();
      ctx.strokeStyle = '#4c5563';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.beginPath(); ctx.arc(cs[0].x + 8, cs[0].y + 8, 3, 0, Math.PI * 2); ctx.fill();
    }
  }

  function drawCircleBody(part) {
    const c = part.circles[0];
    const p = c.p;
    const r = c.r;
    if (part.draw.mat === 'wrecker') {
      const g = ctx.createRadialGradient(p.x - r * 0.35, p.y - r * 0.35, r * 0.15, p.x, p.y, r);
      g.addColorStop(0, '#9aa5b1');
      g.addColorStop(0.6, '#5b6673');
      g.addColorStop(1, '#2e343c');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#1d2126';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath(); ctx.arc(p.x - r * 0.35, p.y - r * 0.4, r * 0.22, 0, Math.PI * 2); ctx.fill();
      return;
    }
    if (part.kind === 'wheel') {
      ctx.fillStyle = '#2f3540';
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#171b21';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = '#d7dde6';
      ctx.beginPath(); ctx.arc(p.x, p.y, r * 0.55, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#8b95a5';
      ctx.lineWidth = 2.5;
      for (let i = 0; i < 5; i++) {
        const a = c.angle + (i * Math.PI * 2) / 5;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x + Math.cos(a) * r * 0.92, p.y + Math.sin(a) * r * 0.92);
        ctx.stroke();
      }
      ctx.fillStyle = '#2f3540';
      ctx.beginPath(); ctx.arc(p.x, p.y, r * 0.16, 0, Math.PI * 2); ctx.fill();
      return;
    }
    const g = ctx.createRadialGradient(p.x - r * 0.35, p.y - r * 0.4, r * 0.15, p.x, p.y, r);
    g.addColorStop(0, '#ff8a7a');
    g.addColorStop(0.55, '#e8442e');
    g.addColorStop(1, '#8f1d10');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(120, 20, 8, 0.7)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath(); ctx.arc(p.x - r * 0.35, p.y - r * 0.4, r * 0.2, 0, Math.PI * 2); ctx.fill();
  }

  function drawRope(part) {
    ctx.strokeStyle = '#a67c3d';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(part.particles[0].x, part.particles[0].y);
    for (let i = 1; i < part.particles.length; i++) {
      ctx.lineTo(part.particles[i].x, part.particles[i].y);
    }
    ctx.stroke();
    ctx.fillStyle = '#6d4c1d';
    ctx.beginPath(); ctx.arc(part.head.x, part.head.y, 4, 0, Math.PI * 2); ctx.fill();
  }

  function drawPin(part) {
    const p = part.center;
    ctx.fillStyle = '#3a3f47';
    ctx.beginPath(); ctx.arc(p.x, p.y, 7, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#d7dde6';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(p.x, p.y, 7, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#d7dde6';
    ctx.beginPath(); ctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2); ctx.fill();
  }

  function drawWrecker(part) {
    const ropePart = { particles: part.particles.slice(0, part.particles.length - 1) };
    drawRope({ particles: ropePart.particles, head: part.particles[0] });
    const ball = { kind: 'ball', circles: part.circles, draw: { mat: 'wrecker' } };
    drawCircleBody(ball);
  }

  function drawGoalZone(zone) {
    if (!zone) return;
    ctx.save();
    ctx.globalAlpha = 0.28 + Math.sin(performance.now() / 300) * 0.08;
    ctx.fillStyle = zone.color || '#2ecc71';
    ctx.fillRect(zone.x, zone.y, zone.w, zone.h);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = zone.color || '#2ecc71';
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 8]);
    ctx.strokeRect(zone.x, zone.y, zone.w, zone.h);
    ctx.setLineDash([]);
    ctx.fillStyle = '#123f22';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(zone.label || 'GOAL', zone.x + zone.w / 2, zone.y - 10);
    ctx.restore();
  }

  function drawPreview(preview) {
    if (!preview) return;
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.strokeStyle = '#1d4ed8';
    ctx.fillStyle = 'rgba(59, 130, 246, 0.35)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 5]);
    if (preview.kind === 'plank') {
      ctx.beginPath();
      ctx.moveTo(preview.x0, preview.y0);
      ctx.lineTo(preview.x1, preview.y1);
      ctx.stroke();
      ctx.beginPath(); ctx.arc(preview.x0, preview.y0, 5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(preview.x1, preview.y1, 5, 0, Math.PI * 2); ctx.fill();
    } else if (preview.kind === 'rope') {
      ctx.beginPath();
      ctx.moveTo(preview.x0, preview.y0);
      ctx.lineTo(preview.x1, preview.y1);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(preview.x, preview.y, preview.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawDust(dt) {
    for (let i = dust.length - 1; i >= 0; i--) {
      const d = dust[i];
      d.life -= dt;
      if (d.life <= 0) { dust.splice(i, 1); continue; }
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.vy += 120 * dt;
      ctx.globalAlpha = Math.max(0, d.life / d.max) * 0.55;
      ctx.fillStyle = '#cbb694';
      ctx.beginPath(); ctx.arc(d.x, d.y, d.size * (1 + (d.max - d.life)), 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function render(state, dt) {
    const { world, parts, preview, goalZone, t } = state;
    const w = canvas.width;
    const h = canvas.height;
    shake *= 0.86;
    if (shake < 0.2) shake = 0;
    shakeX = (Math.random() - 0.5) * shake;
    shakeY = (Math.random() - 0.5) * shake;
    ctx.save();
    ctx.translate(shakeX, shakeY);
    drawBackground(w, h, world.groundY, t);
    drawGoalZone(goalZone);
    // Pins and ropes under everything, then planks, blocks, balls, wheels.
    for (const part of parts) if (part.kind === 'pin') drawPin(part);
    for (const part of parts) if (part.kind === 'rope') drawRope(part);
    for (const part of parts) if (part.kind === 'plank') drawPlank(part);
    for (const part of parts) if (part.kind === 'block' || part.kind === 'target') drawBlock(part);
    for (const part of parts) if (part.kind === 'wrecker') drawWrecker(part);
    for (const part of parts) if (part.kind === 'ball' || part.kind === 'wheel') drawCircleBody(part);
    drawGround(world, w, h);
    drawDust(dt);
    drawPreview(preview);
    ctx.restore();
  }

  return { render, addDust, addShake };
}
