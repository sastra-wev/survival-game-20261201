// Emberfall Vale — everything the player sees: the island, its creatures,
// day/night light, rain, and the full HUD (health, hunger, warmth,
// inventory, crafting, objective), plus title / pause / win / lose screens.
// Canvas only; the game logic never draws.
import { VIEW_W, VIEW_H, WORLD_W, WORLD_H, DAY_LENGTH, DAYLIGHT, DAYS_TO_WIN, RECIPES } from './config.js';
import { RECIPE_ORDER, costText, canAfford } from './crafting.js';
import { isNight, dayProgress, worldToScreen, SCREEN_TITLE, SCREEN_WIN, SCREEN_OVER } from './game.js';

const CRAFT_BUTTONS = [];
export function craftButtonRects() { return CRAFT_BUTTONS; }

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// World labels (dens, structures, the name tag) stay inside the frame: a
// label anchored to an object near the viewport edge used to be sliced in
// half at the screen edge. Call after setting the label's font, with
// textAlign 'center'. Labels that would land underneath the HUD — the craft
// panel on the right, the inventory bar bottom-left, the top bars — are
// skipped outright: a half-hidden label reads worse than none.
function drawWorldLabel(ctx, text, x, y) {
  const w = ctx.measureText(text).width;
  const cx = Math.max(w / 2 + 6, Math.min(VIEW_W - w / 2 - 6, x));
  const cy = Math.max(14, Math.min(VIEW_H - 6, y));
  if (cy < 110) return;
  if (cy > VIEW_H - 90 && cx < 400) return;
  if (cx + w / 2 > 1040 && cy > 340) return;
  ctx.fillText(text, cx, cy);
}

function bar(ctx, x, y, w, h, frac, fill, label, value) {
  ctx.fillStyle = 'rgba(10,14,10,0.72)';
  roundRect(ctx, x - 2, y - 2, w + 4, h + 4, 5);
  ctx.fill();
  ctx.fillStyle = '#2a2f24';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w * Math.max(0, Math.min(1, frac)), h);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + 6, y + h / 2 + 0.5);
  ctx.textAlign = 'right';
  ctx.fillText(String(value), x + w - 6, y + h / 2 + 0.5);
}

function drawGround(ctx, game) {
  const cam = game.camera;
  const ox = cam.x - VIEW_W / 2;
  const oy = cam.y - VIEW_H / 2;
  ctx.fillStyle = '#567a38';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Mown checker of grass tones for texture.
  ctx.fillStyle = 'rgba(0,0,0,0.05)';
  const tile = 96;
  const x0 = Math.floor(ox / tile) * tile;
  const y0 = Math.floor(oy / tile) * tile;
  for (let x = x0; x < ox + VIEW_W + tile; x += tile) {
    for (let y = y0; y < oy + VIEW_H + tile; y += tile) {
      if (((x / tile) + (y / tile)) % 2 === 0) ctx.fillRect(x - ox, y - oy, tile, tile);
    }
  }
  for (const patch of game.world.patches) {
    const sx = patch.x - ox;
    const sy = patch.y - oy;
    if (sx < -120 || sx > VIEW_W + 120 || sy < -120 || sy > VIEW_H + 120) continue;
    ctx.fillStyle = patch.tone > 0.5 ? 'rgba(120,96,52,0.35)' : 'rgba(40,70,30,0.35)';
    ctx.beginPath();
    ctx.ellipse(sx, sy, patch.r, patch.r * 0.6, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const f of game.world.flowers) {
    const sx = f.x - ox;
    const sy = f.y - oy;
    if (sx < -10 || sx > VIEW_W + 10 || sy < -10 || sy > VIEW_H + 10) continue;
    ctx.fillStyle = ['#e8e46a', '#e89ac8', '#fff'][Math.floor(f.hue * 3) % 3];
    ctx.beginPath();
    ctx.arc(sx, sy, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const pond of game.world.ponds) {
    const sx = pond.x - ox;
    const sy = pond.y - oy;
    ctx.fillStyle = '#3a6ea8';
    ctx.beginPath();
    ctx.ellipse(sx, sy, pond.rx, pond.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.beginPath();
    ctx.ellipse(sx - pond.rx * 0.25, sy - pond.ry * 0.3, pond.rx * 0.5, pond.ry * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(20,40,60,0.6)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(sx, sy, pond.rx, pond.ry, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawTree(ctx, t, ox, oy, time) {
  const sx = t.x - ox;
  const sy = t.y - oy;
  const sway = Math.sin(time * 1.2 + t.sway) * 2;
  ctx.fillStyle = '#6b4a2a';
  ctx.fillRect(sx - 4, sy - 6, 8, 22);
  ctx.fillStyle = '#2f6b2f';
  ctx.beginPath();
  ctx.arc(sx + sway, sy - 22, t.size * 0.75, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3f8a3a';
  ctx.beginPath();
  ctx.arc(sx + sway - 8, sy - 12, t.size * 0.45, 0, Math.PI * 2);
  ctx.arc(sx + sway + 9, sy - 14, t.size * 0.5, 0, Math.PI * 2);
  ctx.fill();
  if (t.hp < t.maxHp) drawHpPips(ctx, sx, sy - 48, t.hp, t.maxHp);
}

function drawHpPips(ctx, x, y, hp, maxHp) {
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fillRect(x - 16, y, 32, 5);
  ctx.fillStyle = '#ffd76a';
  ctx.fillRect(x - 16, y, 32 * (hp / maxHp), 5);
}

function drawRock(ctx, r, ox, oy) {
  const sx = r.x - ox;
  const sy = r.y - oy;
  ctx.fillStyle = r.shade > 0.5 ? '#8d8578' : '#7a7268';
  ctx.beginPath();
  ctx.moveTo(sx - r.size, sy + r.size * 0.5);
  ctx.lineTo(sx - r.size * 0.5, sy - r.size * 0.7);
  ctx.lineTo(sx + r.size * 0.6, sy - r.size * 0.6);
  ctx.lineTo(sx + r.size, sy + r.size * 0.4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.beginPath();
  ctx.moveTo(sx - r.size * 0.5, sy - r.size * 0.7);
  ctx.lineTo(sx + r.size * 0.2, sy - r.size * 0.65);
  ctx.lineTo(sx - r.size * 0.1, sy - r.size * 0.1);
  ctx.closePath();
  ctx.fill();
  if (r.hp < r.maxHp) drawHpPips(ctx, sx, sy - r.size - 12, r.hp, r.maxHp);
}

function drawBush(ctx, b, ox, oy) {
  const sx = b.x - ox;
  const sy = b.y - oy;
  ctx.fillStyle = '#2c6b34';
  ctx.beginPath();
  ctx.arc(sx - 10, sy, 14, 0, Math.PI * 2);
  ctx.arc(sx + 10, sy, 14, 0, Math.PI * 2);
  ctx.arc(sx, sy - 10, 15, 0, Math.PI * 2);
  ctx.fill();
  if (b.berries > 0) {
    ctx.fillStyle = '#e83a5a';
    for (let i = 0; i < b.berries; i += 1) {
      ctx.beginPath();
      ctx.arc(sx - 10 + i * 10, sy - 6 + (i % 2) * 8, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawTuft(ctx, t, ox, oy, time) {
  const sx = t.x - ox;
  const sy = t.y - oy;
  const sway = Math.sin(time * 2 + t.x) * 2;
  ctx.strokeStyle = '#c8b45a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(sx - 6, sy);
  ctx.quadraticCurveTo(sx - 8 + sway, sy - 12, sx - 5 + sway, sy - 16);
  ctx.moveTo(sx, sy);
  ctx.quadraticCurveTo(sx + sway, sy - 14, sx + 2 + sway, sy - 18);
  ctx.moveTo(sx + 6, sy);
  ctx.quadraticCurveTo(sx + 8 + sway, sy - 11, sx + 6 + sway, sy - 15);
  ctx.stroke();
}

function drawMushroom(ctx, m, ox, oy) {
  const sx = m.x - ox;
  const sy = m.y - oy;
  ctx.fillStyle = '#e8ddc0';
  ctx.fillRect(sx - 2, sy - 4, 4, 8);
  ctx.fillStyle = '#d84040';
  ctx.beginPath();
  ctx.arc(sx, sy - 4, m.size, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(sx - 3, sy - 8, 1.6, 0, Math.PI * 2);
  ctx.arc(sx + 3, sy - 9, 1.6, 0, Math.PI * 2);
  ctx.fill();
}

function drawDen(ctx, d, ox, oy) {
  const sx = d.x - ox;
  const sy = d.y - oy;
  if (sx < -60 || sx > VIEW_W + 60 || sy < -50 || sy > VIEW_H + 50) return;
  ctx.fillStyle = '#5a5148';
  ctx.beginPath();
  ctx.ellipse(sx, sy, 46, 30, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#120e0a';
  ctx.beginPath();
  ctx.ellipse(sx, sy + 6, 26, 16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  drawWorldLabel(ctx, 'WOLF DEN', sx, sy - 36);
}

function drawStructure(ctx, s, ox, oy, time) {
  const sx = s.x - ox;
  const sy = s.y - oy;
  if (s.kind === 'campfire' || s.kind === 'signal') {
    const big = s.kind === 'signal';
    const r = big ? 34 : 24;
    ctx.fillStyle = '#8d8578';
    for (let i = 0; i < 7; i += 1) {
      const a = (i / 7) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(sx + Math.cos(a) * r, sy + Math.sin(a) * r * 0.7, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#6b4a2a';
    ctx.lineWidth = big ? 7 : 5;
    ctx.beginPath();
    ctx.moveTo(sx - 14, sy + 6); ctx.lineTo(sx + 14, sy - 6);
    ctx.moveTo(sx + 14, sy + 6); ctx.lineTo(sx - 14, sy - 6);
    ctx.stroke();
    const flick = Math.sin(time * 9 + s.x) * 3 + Math.sin(time * 13) * 2;
    const h = (big ? 46 : 30) + flick;
    const grad = ctx.createRadialGradient(sx, sy - 10, 2, sx, sy - 10, 60);
    grad.addColorStop(0, 'rgba(255,190,80,0.85)');
    grad.addColorStop(1, 'rgba(255,120,20,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(sx, sy - 10, 60, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff7a1e';
    ctx.beginPath();
    ctx.moveTo(sx, sy - h);
    ctx.quadraticCurveTo(sx + 12, sy - 14, sx, sy);
    ctx.quadraticCurveTo(sx - 12, sy - 14, sx, sy - h);
    ctx.fill();
    ctx.fillStyle = '#ffd76a';
    ctx.beginPath();
    ctx.moveTo(sx, sy - h * 0.55);
    ctx.quadraticCurveTo(sx + 6, sy - 8, sx, sy);
    ctx.quadraticCurveTo(sx - 6, sy - 8, sx, sy - h * 0.55);
    ctx.fill();
    if (big) {
      ctx.fillStyle = 'rgba(200,200,200,0.35)';
      ctx.beginPath();
      ctx.ellipse(sx + Math.sin(time * 0.7) * 8, sy - 70, 10, 26, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      drawWorldLabel(ctx, 'SIGNAL FIRE', sx, sy - 96);
    }
  } else if (s.kind === 'wall') {
    ctx.fillStyle = '#8a6a3c';
    ctx.fillRect(sx - 26, sy - 20, 52, 34);
    ctx.fillStyle = '#6b4a2a';
    ctx.fillRect(sx - 26, sy - 20, 52, 5);
    ctx.fillRect(sx - 26, sy - 3, 52, 4);
    ctx.fillRect(sx - 26, sy + 9, 52, 5);
    if (s.hp < 40) drawHpPips(ctx, sx, sy - 28, s.hp, 40);
  } else if (s.kind === 'shelter') {
    ctx.fillStyle = '#a8763e';
    ctx.beginPath();
    ctx.moveTo(sx - 34, sy + 16);
    ctx.lineTo(sx, sy - 30);
    ctx.lineTo(sx + 34, sy + 16);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#120e0a';
    ctx.beginPath();
    ctx.moveTo(sx - 12, sy + 16);
    ctx.lineTo(sx, sy - 8);
    ctx.lineTo(sx + 12, sy + 16);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    drawWorldLabel(ctx, 'SHELTER', sx, sy - 38);
  }
}

function drawWolf(ctx, game, w, ox, oy, time) {
  const sx = w.x - ox;
  const sy = w.y - oy;
  const bob = Math.sin(time * 8 + w.phase) * 2;
  // Threat marker: a red ring and '!' over a wolf near the player, so the
  // danger reads at a glance — grey fur on green grass does not.
  const p = game.player;
  const nearPlayer = Math.hypot(w.x - p.x, w.y - p.y) < 500;
  if (nearPlayer) {
    ctx.fillStyle = 'rgba(255,46,46,0.22)';
    ctx.beginPath();
    ctx.ellipse(sx, sy + 12, 30, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,46,46,0.6)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(sx, sy + 12, 30, 12, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ff2e2e';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('!', sx, sy - 30 + bob);
  }
  ctx.fillStyle = w.flash > 0 ? '#ffffff' : '#6e6a66';
  ctx.beginPath();
  ctx.ellipse(sx, sy + bob, 22, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(sx + 20, sy - 6 + bob, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(sx + 14, sy - 14 + bob); ctx.lineTo(sx + 17, sy - 22 + bob); ctx.lineTo(sx + 21, sy - 13 + bob);
  ctx.moveTo(sx + 22, sy - 14 + bob); ctx.lineTo(sx + 25, sy - 22 + bob); ctx.lineTo(sx + 28, sy - 13 + bob);
  ctx.fill();
  ctx.strokeStyle = w.flash > 0 ? '#fff' : '#6e6a66';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(sx - 20, sy + bob);
  ctx.quadraticCurveTo(sx - 32, sy - 6 + bob, sx - 28, sy - 14 + bob);
  ctx.stroke();
  ctx.fillStyle = '#ff2e2e';
  ctx.beginPath();
  ctx.arc(sx + 23, sy - 8 + bob, 2.2, 0, Math.PI * 2);
  ctx.fill();
  if (w.hp < w.maxHp) drawHpPips(ctx, sx, sy - 30, w.hp, w.maxHp);
}

function drawPlayer(ctx, game, ox, oy, time) {
  const p = game.player;
  const sx = p.x - ox;
  const sy = p.y - oy;
  const bob = p.moving ? Math.sin(p.walkPhase) * 3 : Math.sin(time * 2) * 1.5;
  const blink = p.hurtFlash > 0 && Math.floor(time * 12) % 2 === 0;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(sx, sy + 14, 15, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  // Cloak body.
  ctx.fillStyle = blink ? '#ff6a5a' : '#2e7d6b';
  ctx.beginPath();
  ctx.moveTo(sx, sy - 26 + bob);
  ctx.quadraticCurveTo(sx + 15, sy - 10, sx + 12, sy + 12);
  ctx.lineTo(sx - 12, sy + 12);
  ctx.quadraticCurveTo(sx - 15, sy - 10, sx, sy - 26 + bob);
  ctx.fill();
  // Hood + face.
  ctx.fillStyle = blink ? '#ff6a5a' : '#256b5c';
  ctx.beginPath();
  ctx.arc(sx, sy - 24 + bob, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f0c8a0';
  ctx.beginPath();
  ctx.arc(sx + Math.cos(p.facing) * 3, sy - 23 + bob + Math.sin(p.facing) * 3, 7, 0, Math.PI * 2);
  ctx.fill();
  // Tool in hand, swinging.
  const swing = p.swingTimer > 0 ? Math.sin((0.25 - p.swingTimer) / 0.25 * Math.PI) * 1.2 : 0;
  const toolAngle = p.facing - 0.6 + swing;
  const hx = sx + Math.cos(toolAngle) * 20;
  const hy = sy - 8 + bob + Math.sin(toolAngle) * 20;
  ctx.strokeStyle = '#8a6a3c';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(sx, sy - 8 + bob);
  ctx.lineTo(hx, hy);
  ctx.stroke();
  ctx.fillStyle = p.tools.spear ? '#c8c8d8' : p.tools.axe ? '#9aa0b0' : '#b8b0a0';
  ctx.beginPath();
  ctx.arc(hx, hy, 5, 0, Math.PI * 2);
  ctx.fill();
  if (p.hasTorch) {
    const grad = ctx.createRadialGradient(sx, sy, 4, sx, sy, 90);
    grad.addColorStop(0, 'rgba(255,190,90,0.28)');
    grad.addColorStop(1, 'rgba(255,150,40,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(sx, sy, 90, 0, Math.PI * 2);
    ctx.fill();
  }
  // Name tag so the hero reads at a glance.
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  drawWorldLabel(ctx, 'S A S T R A', sx, sy - 40 + bob);
}

function drawLighting(ctx, game, time) {
  const night = isNight(game);
  if (!night) {
    // Soft dusk tint in the last minutes of daylight.
    const prog = dayProgress(game);
    if (prog > 0.55) {
      ctx.fillStyle = `rgba(255,120,40,${(prog - 0.55) * 0.35})`;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
    return;
  }
  // The night overlay lives on its own canvas: punching light holes with
  // destination-out there keeps the world beneath intact.
  if (!drawLighting.lightCanvas) {
    drawLighting.lightCanvas = document.createElement('canvas');
    drawLighting.lightCanvas.width = VIEW_W;
    drawLighting.lightCanvas.height = VIEW_H;
  }
  const light = drawLighting.lightCanvas;
  const lctx = light.getContext('2d');
  const nightDepth = Math.min(1, (game.dayTime - DAYLIGHT) / 12);
  lctx.clearRect(0, 0, VIEW_W, VIEW_H);
  lctx.globalCompositeOperation = 'source-over';
  lctx.fillStyle = `rgba(8,12,34,${0.45 * nightDepth})`;
  lctx.fillRect(0, 0, VIEW_W, VIEW_H);
  lctx.globalCompositeOperation = 'destination-out';
  const p = game.player;
  const ps = worldToScreen(game, p.x, p.y);
  const lights = [{ x: ps.x, y: ps.y, r: p.hasTorch ? 250 : 170 }];
  for (const s of game.world.structures) {
    if (s.kind === 'campfire' || s.kind === 'signal') {
      const sp = worldToScreen(game, s.x, s.y);
      lights.push({ x: sp.x, y: sp.y, r: s.kind === 'signal' ? 280 : 210 });
    }
  }
  for (const l of lights) {
    const g = lctx.createRadialGradient(l.x, l.y, 10, l.x, l.y, l.r);
    g.addColorStop(0, 'rgba(0,0,0,0.95)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    lctx.fillStyle = g;
    lctx.beginPath();
    lctx.arc(l.x, l.y, l.r, 0, Math.PI * 2);
    lctx.fill();
  }
  lctx.globalCompositeOperation = 'source-over';
  ctx.drawImage(light, 0, 0);
  // Moon glow.
  ctx.fillStyle = 'rgba(220,225,255,0.9)';
  ctx.beginPath();
  ctx.arc(1120, 90, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(180,190,220,0.9)';
  ctx.beginPath();
  ctx.arc(1112, 84, 6, 0, Math.PI * 2);
  ctx.arc(1128, 98, 4, 0, Math.PI * 2);
  ctx.fill();
}

function drawRain(ctx, game, time) {
  if (!game.raining) return;
  ctx.strokeStyle = 'rgba(180,200,230,0.5)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let i = 0; i < 90; i += 1) {
    const x = ((i * 137 + time * 420) % (VIEW_W + 40)) - 20;
    const y = ((i * 251 + time * 900) % (VIEW_H + 40)) - 20;
    ctx.moveTo(x, y);
    ctx.lineTo(x - 6, y + 18);
  }
  ctx.stroke();
}

function drawMinimap(ctx, game) {
  const mw = 150;
  const mh = 110;
  const x = VIEW_W / 2 - mw / 2;
  const y = VIEW_H - mh - 32;
  ctx.fillStyle = 'rgba(10,14,10,0.75)';
  roundRect(ctx, x - 4, y - 4, mw + 8, mh + 8, 6);
  ctx.fill();
  ctx.fillStyle = '#4a6b32';
  ctx.fillRect(x, y, mw, mh);
  ctx.fillStyle = '#3a6ea8';
  for (const pond of game.world.ponds) {
    ctx.beginPath();
    ctx.ellipse(x + (pond.x / WORLD_W) * mw, y + (pond.y / WORLD_H) * mh, (pond.rx / WORLD_W) * mw, (pond.ry / WORLD_H) * mh, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const s of game.world.structures) {
    ctx.fillStyle = s.kind === 'signal' ? '#ffd76a' : s.kind === 'campfire' ? '#ff7a1e' : '#c8b45a';
    ctx.fillRect(x + (s.x / WORLD_W) * mw - 2, y + (s.y / WORLD_H) * mh - 2, 4, 4);
  }
  for (const w of game.world.wolves) {
    ctx.fillStyle = '#ff2e2e';
    ctx.beginPath();
    ctx.arc(x + (w.x / WORLD_W) * mw, y + (w.y / WORLD_H) * mh, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(x + (game.player.x / WORLD_W) * mw, y + (game.player.y / WORLD_H) * mh, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(x + (game.player.x / WORLD_W) * mw, y + (game.player.y / WORLD_H) * mh, 6, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 10px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('MAP', x + mw / 2, y - 8);
}

function resourceIcon(ctx, kind, x, y) {
  ctx.save();
  ctx.translate(x, y);
  if (kind === 'wood') {
    ctx.fillStyle = '#8a6a3c';
    ctx.fillRect(-7, -4, 14, 8);
    ctx.fillStyle = '#6b4a2a';
    ctx.fillRect(-7, -4, 3, 8);
  } else if (kind === 'stone') {
    ctx.fillStyle = '#9a9184';
    ctx.beginPath();
    ctx.moveTo(-7, 4); ctx.lineTo(-3, -6); ctx.lineTo(6, -5); ctx.lineTo(7, 4);
    ctx.closePath(); ctx.fill();
  } else if (kind === 'fiber') {
    ctx.strokeStyle = '#c8b45a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-6, 6); ctx.lineTo(-6, -6);
    ctx.moveTo(0, 6); ctx.lineTo(0, -7);
    ctx.moveTo(6, 6); ctx.lineTo(6, -6);
    ctx.stroke();
  } else if (kind === 'berry') {
    ctx.fillStyle = '#e83a5a';
    ctx.beginPath();
    ctx.arc(-3, -2, 4, 0, Math.PI * 2);
    ctx.arc(4, 2, 4, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'meat') {
    ctx.fillStyle = '#b05a3a';
    ctx.beginPath();
    ctx.ellipse(0, 0, 8, 5, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e8ddc0';
    ctx.beginPath();
    ctx.arc(7, -4, 2.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'cooked') {
    ctx.fillStyle = '#7a3a1e';
    ctx.beginPath();
    ctx.ellipse(0, 0, 8, 5, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffd76a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-4, -6); ctx.quadraticCurveTo(-2, -11, 0, -6);
    ctx.moveTo(2, -6); ctx.quadraticCurveTo(4, -11, 6, -6);
    ctx.stroke();
  } else if (kind === 'mushroom') {
    ctx.fillStyle = '#d84040';
    ctx.beginPath();
    ctx.arc(0, -2, 6, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#e8ddc0';
    ctx.fillRect(-2, -2, 4, 6);
  }
  ctx.restore();
}

function drawHUD(ctx, game, input) {
  const p = game.player;
  // Vital bars, top-left.
  bar(ctx, 16, 16, 210, 18, p.health / 100, '#d84040', '♥ HEALTH', Math.ceil(p.health));
  bar(ctx, 16, 40, 210, 18, p.hunger / 100, '#e8862e', '🍖 HUNGER', Math.ceil(p.hunger));
  bar(ctx, 16, 64, 210, 18, p.warmth / 100, '#4aa8e8', '🔥 WARMTH', Math.ceil(p.warmth));
  bar(ctx, 16, 88, 210, 14, p.stamina / 100, '#7ec850', '⚡ STAMINA', Math.ceil(p.stamina));
  if (p.health < 30) {
    ctx.fillStyle = `rgba(216,64,64,${0.12 + 0.08 * Math.sin(game.totalTime * 6)})`;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
  // Day + time dial, top-center.
  const cx = VIEW_W / 2;
  ctx.fillStyle = 'rgba(10,14,10,0.72)';
  roundRect(ctx, cx - 130, 12, 260, 52, 8);
  ctx.fill();
  ctx.fillStyle = '#ffd76a';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`DAY ${game.day} / ${DAYS_TO_WIN}`, cx, 32);
  const prog = dayProgress(game);
  ctx.fillStyle = '#3a4436';
  ctx.fillRect(cx - 100, 44, 200, 5);
  ctx.fillStyle = isNight(game) ? '#b8c4e8' : '#ffd76a';
  ctx.fillRect(cx - 100, 44, 200 * prog, 5);
  ctx.fillStyle = '#fff';
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillText(isNight(game) ? '🌙 NIGHT — wolves hunt' : game.raining ? '🌧 RAIN — stay warm' : '☀️ DAYLIGHT — gather & build', cx, 59);
  // Sun/moon marker on the dial.
  const mx = cx - 100 + 200 * prog;
  ctx.fillStyle = isNight(game) ? '#dfe6ff' : '#ffdf5a';
  ctx.beginPath();
  ctx.arc(mx, 46.5, 6, 0, Math.PI * 2);
  ctx.fill();
  // Objective, top-right.
  const signalDone = game.stats.signalBuilt;
  const objLines = [
    signalDone ? '✓ Signal Fire built' : '○ Build Signal Fire (key 7)',
    signalDone ? '✓ Rescue at dawn of Day 8' : `○ Survive to Day ${DAYS_TO_WIN}`,
    `○ Wolves slain: ${game.stats.wolvesSlain}`,
  ];
  ctx.fillStyle = 'rgba(10,14,10,0.72)';
  roundRect(ctx, VIEW_W - 268, 12, 252, 20 + objLines.length * 18, 8);
  ctx.fill();
  ctx.fillStyle = '#ffd76a';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('OBJECTIVE', VIEW_W - 256, 28);
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillStyle = '#e8e4d8';
  objLines.forEach((line, i) => ctx.fillText(line, VIEW_W - 256, 48 + i * 18));
  // Inventory, bottom-left. Short labels: the full names ('Raw Meat',
  // 'Cooked Meat') are wider than their 52 px slots and ran together.
  const SHORT_NAMES = { wood: 'Wood', stone: 'Stone', fiber: 'Fiber', berry: 'Berry', meat: 'Meat', cooked: 'Cooked', mushroom: 'Shroom' };
  const inv = p.inv;
  const kinds = ['wood', 'stone', 'fiber', 'berry', 'meat', 'cooked', 'mushroom'];
  const slot = 52;
  ctx.fillStyle = 'rgba(10,14,10,0.72)';
  roundRect(ctx, 12, VIEW_H - 78, kinds.length * slot + 12, 66, 8);
  ctx.fill();
  kinds.forEach((kind, i) => {
    const x = 24 + i * slot;
    const y = VIEW_H - 66;
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(x, y, 44, 44);
    resourceIcon(ctx, kind, x + 22, y + 16);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(inv[kind] || 0), x + 22, y + 38);
    ctx.font = '9px system-ui, sans-serif';
    ctx.fillStyle = '#c8c4b8';
    ctx.fillText(SHORT_NAMES[kind], x + 22, y + 54);
  });
  // Crafting panel, bottom-right.
  CRAFT_BUTTONS.length = 0;
  const bw = 208;
  const bh = 30;
  const bx = VIEW_W - bw - 16;
  let by = VIEW_H - 16 - RECIPE_ORDER.length * (bh + 4);
  ctx.fillStyle = 'rgba(10,14,10,0.78)';
  roundRect(ctx, bx - 8, by - 26, bw + 16, RECIPE_ORDER.length * (bh + 4) + 30, 8);
  ctx.fill();
  ctx.fillStyle = '#ffd76a';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('CRAFT & BUILD', bx, by - 10);
  RECIPE_ORDER.forEach((key) => {
    const recipe = RECIPES[key];
    const afford = canAfford(inv, key);
    const owned = key !== 'torch' && recipe.kind === 'tool' && p.tools[key];
    const isPlacing = game.placing === key;
    ctx.fillStyle = isPlacing ? '#ffd76a' : afford && !owned ? 'rgba(126,200,80,0.25)' : 'rgba(255,255,255,0.07)';
    roundRect(ctx, bx, by, bw, bh, 5);
    ctx.fill();
    ctx.strokeStyle = isPlacing ? '#ffd76a' : 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = owned ? '#9fe08a' : afford ? '#fff' : '#9a968c';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`[${recipe.key}] ${recipe.name}${owned ? ' ✓' : ''}`, bx + 8, by + 12);
    ctx.font = '10px system-ui, sans-serif';
    ctx.fillStyle = '#c8c4b8';
    ctx.fillText(costText(key), bx + 8, by + 24);
    CRAFT_BUTTONS.push({ key, x: bx, y: by, w: bw, h: bh });
    by += bh + 4;
  });
  // Messages above the crafting panel.
  ctx.textAlign = 'left';
  let my = VIEW_H - 16 - RECIPE_ORDER.length * (bh + 4) - 34 - game.messages.length * 21;
  game.messages.forEach((m) => {
    ctx.font = '12px system-ui, sans-serif';
    const w = ctx.measureText(m.text).width + 12;
    const mx = VIEW_W - 16 - w;
    ctx.fillStyle = 'rgba(10,14,10,0.65)';
    roundRect(ctx, mx, my - 12, w, 18, 4);
    ctx.fill();
    ctx.fillStyle = m.color;
    ctx.fillText(m.text, mx + 6, my);
    my += 21;
  });
  // Placement ghost hint, under the day dial.
  if (game.placing) {
    ctx.fillStyle = '#ffd76a';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`Placing ${RECIPES[game.placing].name} — click the ground (right-click / Esc to cancel)`, VIEW_W / 2, 84);
  }
  // Controls hint, top-left under the vital bars.
  ctx.fillStyle = 'rgba(10,14,10,0.6)';
  roundRect(ctx, 12, 110, 348, 34, 6);
  ctx.fill();
  ctx.fillStyle = '#e8e4d8';
  ctx.font = '11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('WASD move · Click ground to walk & gather · Space chop / fight', 20, 122);
  ctx.fillText('E eat · 1-9 craft & build · F sleep at shelter · P pause · M mute', 20, 136);
  drawMinimap(ctx, game);
  // Hurt flash.
  if (p.hurtFlash > 0) {
    ctx.fillStyle = `rgba(216,40,40,${p.hurtFlash * 0.5})`;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
}

function drawTitle(ctx, game, time) {
  ctx.fillStyle = '#1c2a1a';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Painted backdrop: hills, moon, pines, fire glow.
  ctx.fillStyle = '#2a4a2e';
  ctx.beginPath();
  ctx.moveTo(0, 520);
  ctx.quadraticCurveTo(320, 380, 640, 500);
  ctx.quadraticCurveTo(960, 600, 1280, 460);
  ctx.lineTo(1280, 720); ctx.lineTo(0, 720);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#16241a';
  ctx.beginPath();
  ctx.moveTo(0, 600);
  ctx.quadraticCurveTo(400, 480, 800, 580);
  ctx.quadraticCurveTo(1100, 660, 1280, 560);
  ctx.lineTo(1280, 720); ctx.lineTo(0, 720);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e8e4d8';
  ctx.beginPath();
  ctx.arc(1050, 130, 52, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 14; i += 1) {
    const x = 90 + i * 82;
    const h = 90 + ((i * 37) % 70);
    ctx.fillStyle = '#0f1c10';
    ctx.beginPath();
    ctx.moveTo(x - 26, 640); ctx.lineTo(x, 640 - h); ctx.lineTo(x + 26, 640);
    ctx.closePath(); ctx.fill();
  }
  const flick = Math.sin(time * 8) * 4;
  const grad = ctx.createRadialGradient(640, 620, 4, 640, 620, 180);
  grad.addColorStop(0, 'rgba(255,170,60,0.9)');
  grad.addColorStop(1, 'rgba(255,120,20,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(640, 620, 180, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ff7a1e';
  ctx.beginPath();
  ctx.moveTo(640, 600 - flick);
  ctx.quadraticCurveTo(660, 630, 640, 640);
  ctx.quadraticCurveTo(620, 630, 640, 600 - flick);
  ctx.fill();
  ctx.fillStyle = '#ffd76a';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('EMBERFALL VALE', 640, 150);
  ctx.fillStyle = '#ffd76a';
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillText('A survival game — gather, craft, build, and live to see dawn.', 640, 190);
  ctx.fillStyle = '#e8e4d8';
  ctx.font = '16px system-ui, sans-serif';
  const lines = [
    'Survive 7 days on a wild island. Chop wood, mine stone, pick berries.',
    'Craft an axe, a spear and a campfire. Wolves hunt at night — stay near fire.',
    'Build the SIGNAL FIRE and live until dawn to be rescued.',
    '',
    'WASD / arrows — move      Click — walk & gather      Space — chop / fight',
    'E — eat      1-9 — craft & build      F — sleep in a shelter      P — pause',
  ];
  lines.forEach((line, i) => ctx.fillText(line, 640, 250 + i * 26));
  if (Math.floor(time * 2) % 2 === 0) {
    ctx.fillStyle = '#ffd76a';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText('— Press ENTER or CLICK to begin —', 640, 450);
  }
}

function drawEnd(ctx, game, won) {
  ctx.fillStyle = won ? 'rgba(20,40,20,0.82)' : 'rgba(30,10,10,0.82)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = '#ffd76a';
  ctx.font = 'bold 52px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(won ? 'RESCUED!' : 'THE VALE CLAIMS YOU', 640, 220);
  ctx.fillStyle = '#e8e4d8';
  ctx.font = '19px system-ui, sans-serif';
  ctx.fillText(game.endReason, 640, 268);
  const s = game.stats;
  const rows = [
    `Days survived: ${s.daysSurvived}   •   Resources gathered: ${s.gathered}`,
    `Items crafted: ${s.crafted}   •   Structures built: ${s.built}   •   Wolves slain: ${s.wolvesSlain}`,
    `Meals cooked: ${s.cooked}`,
  ];
  rows.forEach((row, i) => ctx.fillText(row, 640, 330 + i * 30));
  ctx.fillStyle = '#ffd76a';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('Press R to play again', 640, 470);
}

export function render(ctx, game, input, time) {
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  if (game.screen === SCREEN_TITLE) {
    drawTitle(ctx, game, time);
    return;
  }
  const shakeX = game.shake > 0 ? (Math.random() - 0.5) * game.shake : 0;
  const shakeY = game.shake > 0 ? (Math.random() - 0.5) * game.shake : 0;
  ctx.save();
  ctx.translate(shakeX, shakeY);
  const cam = game.camera;
  const ox = cam.x - VIEW_W / 2;
  const oy = cam.y - VIEW_H / 2;
  drawGround(ctx, game);
  // World edge: darker border so the island reads as an island.
  ctx.strokeStyle = 'rgba(10,20,10,0.8)';
  ctx.lineWidth = 8;
  ctx.strokeRect(-ox, -oy, WORLD_W, WORLD_H);
  const drawables = [];
  for (const t of game.world.trees) if (t.hp > 0) drawables.push({ y: t.y, fn: () => drawTree(ctx, t, ox, oy, time) });
  for (const r of game.world.rocks) if (r.hp > 0) drawables.push({ y: r.y, fn: () => drawRock(ctx, r, ox, oy) });
  for (const b of game.world.bushes) if (b.hp > 0) drawables.push({ y: b.y, fn: () => drawBush(ctx, b, ox, oy) });
  for (const t of game.world.tufts) if (t.hp > 0) drawables.push({ y: t.y, fn: () => drawTuft(ctx, t, ox, oy, time) });
  for (const m of game.world.mushrooms) if (m.hp > 0) drawables.push({ y: m.y, fn: () => drawMushroom(ctx, m, ox, oy) });
  for (const d of game.world.dens) drawables.push({ y: d.y, fn: () => drawDen(ctx, d, ox, oy) });
  for (const s of game.world.structures) drawables.push({ y: s.y, fn: () => drawStructure(ctx, s, ox, oy, time) });
  for (const pk of game.world.pickups) {
    drawables.push({ y: pk.y, fn: () => { const sp = worldToScreen(game, pk.x, pk.y); resourceIcon(ctx, pk.kind, sp.x, sp.y); } });
  }
  for (const w of game.world.wolves) drawables.push({ y: w.y, fn: () => drawWolf(ctx, game, w, ox, oy, time) });
  drawables.push({ y: game.player.y, fn: () => drawPlayer(ctx, game, ox, oy, time) });
  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.fn();
  // Particles and floaters.
  for (const pt of game.world.particles) {
    const sp = worldToScreen(game, pt.x, pt.y);
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, pt.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (const f of game.world.floaters) {
    const sp = worldToScreen(game, f.x, f.y);
    ctx.globalAlpha = Math.max(0, f.life / f.maxLife);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, sp.x, sp.y);
  }
  ctx.globalAlpha = 1;
  // Placement ghost.
  if (game.placing && input) {
    const world = { x: input.mouseX + game.camera.x - 640, y: input.mouseY + game.camera.y - 360 };
    ctx.globalAlpha = 0.55;
    drawStructure(ctx, { kind: game.placing, x: world.x, y: world.y, hp: 999 }, ox, oy, time);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = '#ffd76a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(input.mouseX, input.mouseY, 26, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
  drawLighting(ctx, game, time);
  drawRain(ctx, game, time);
  drawHUD(ctx, game, input);
  if (game.paused) {
    ctx.fillStyle = 'rgba(10,14,10,0.7)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = '#ffd76a';
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', 640, 330);
    ctx.fillStyle = '#e8e4d8';
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillText('Press P to keep surviving', 640, 372);
  }
  if (game.screen === SCREEN_WIN) drawEnd(ctx, game, true);
  if (game.screen === SCREEN_OVER) drawEnd(ctx, game, false);
}
