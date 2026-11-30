// Emberfall Vale — the island: seeded generation of trees, rocks, berry
// bushes, grass tufts, ponds and wolf dens, plus the helpers the game loop
// uses to find, damage and harvest them. Pure logic, no DOM: Node can
// import this file to play-test the rules headlessly.
import { WORLD_W, WORLD_H, NODE_HITS, YIELD, WOLF } from './config.js';

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function random() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function scatter(random, count, margin, avoid) {
  const out = [];
  let guard = 0;
  while (out.length < count && guard < count * 40) {
    guard += 1;
    const x = margin + random() * (WORLD_W - margin * 2);
    const y = margin + random() * (WORLD_H - margin * 2);
    let ok = true;
    for (const a of avoid) {
      const dx = x - a.x;
      const dy = y - a.y;
      if (dx * dx + dy * dy < a.r * a.r) { ok = false; break; }
    }
    if (ok) out.push({ x, y });
  }
  return out;
}

export function createWorld(seed) {
  const random = mulberry32(seed);
  const spawn = { x: WORLD_W / 2, y: WORLD_H / 2 };
  const ponds = [
    { x: 420, y: 330, rx: 220, ry: 130 },
    { x: 2180, y: 1520, rx: 260, ry: 150 },
    { x: 2050, y: 380, rx: 170, ry: 110 },
  ];
  const avoid = [{ x: spawn.x, y: spawn.y, r: 180 }, ...ponds.map((p) => ({ x: p.x, y: p.y, r: Math.max(p.rx, p.ry) + 30 }))];

  const trees = scatter(random, 95, 70, avoid).map((p, i) => ({
    id: `tree${i}`, kind: 'tree', x: p.x, y: p.y, hp: NODE_HITS.tree,
    maxHp: NODE_HITS.tree, size: 26 + random() * 14, sway: random() * Math.PI * 2,
  }));
  const rocks = scatter(random, 48, 70, avoid).map((p, i) => ({
    id: `rock${i}`, kind: 'rock', x: p.x, y: p.y, hp: NODE_HITS.rock,
    maxHp: NODE_HITS.rock, size: 20 + random() * 14, shade: random(),
  }));
  const bushes = scatter(random, 38, 70, avoid).map((p, i) => ({
    id: `bush${i}`, kind: 'bush', x: p.x, y: p.y, hp: NODE_HITS.bush,
    maxHp: NODE_HITS.bush, berries: 3, size: 22 + random() * 8,
  }));
  const tufts = scatter(random, 80, 60, avoid).map((p, i) => ({
    id: `tuft${i}`, kind: 'tuft', x: p.x, y: p.y, hp: NODE_HITS.tuft,
    maxHp: NODE_HITS.tuft, size: 12 + random() * 8,
  }));
  const mushrooms = scatter(random, 22, 70, avoid).map((p, i) => ({
    id: `shroom${i}`, kind: 'mushroom', x: p.x, y: p.y, hp: 1, maxHp: 1, size: 10 + random() * 5,
  }));
  const dens = scatter(random, WOLF.denCount, 220, avoid).map((p, i) => ({
    id: `den${i}`, x: p.x, y: p.y,
  }));
  // Decorative ground patches, fixed at generation so the map reads the same.
  const patches = [];
  for (let i = 0; i < 90; i += 1) {
    patches.push({ x: random() * WORLD_W, y: random() * WORLD_H, r: 30 + random() * 70, tone: random() });
  }
  const flowers = [];
  for (let i = 0; i < 60; i += 1) {
    flowers.push({ x: random() * WORLD_W, y: random() * WORLD_H, hue: random() });
  }
  return {
    seed, random, spawn, ponds, trees, rocks, bushes, tufts, mushrooms,
    dens, patches, flowers,
    wolves: [], structures: [], pickups: [], particles: [], floaters: [],
  };
}

export function inPond(world, x, y) {
  for (const p of world.ponds) {
    const dx = (x - p.x) / p.rx;
    const dy = (y - p.y) / p.ry;
    if (dx * dx + dy * dy < 1) return true;
  }
  return false;
}

export function nearestNode(world, x, y, maxDist) {
  let best = null;
  let bestD = maxDist * maxDist;
  const lists = [world.trees, world.rocks, world.bushes, world.tufts, world.mushrooms];
  for (const list of lists) {
    for (const n of list) {
      if (n.hp <= 0) continue;
      const dx = n.x - x;
      const dy = n.y - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = n; }
    }
  }
  return best;
}

export function nearestWolf(world, x, y, maxDist) {
  let best = null;
  let bestD = maxDist * maxDist;
  for (const w of world.wolves) {
    if (w.hp <= 0) continue;
    const dx = w.x - x;
    const dy = w.y - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = w; }
  }
  return best;
}

export function nearestStructure(world, x, y, kind, maxDist) {
  let best = null;
  let bestD = maxDist * maxDist;
  for (const s of world.structures) {
    if (kind && s.kind !== kind) continue;
    const dx = s.x - x;
    const dy = s.y - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = s; }
  }
  return best;
}

export function nearestFire(world, x, y) {
  return nearestStructure(world, x, y, 'campfire', 170)
    || nearestStructure(world, x, y, 'signal', 220);
}

/** Harvest one hit on a node; returns the resource gained (or null). */
export function hitNode(world, node, damage) {
  node.hp -= damage;
  const kind = node.kind;
  if (node.hp > 0) return { kind, amount: 0, destroyed: false };
  const gained = YIELD[kind] || 1;
  if (kind === 'bush') {
    const berries = node.berries;
    node.berries = 0;
    return { kind: 'berry', amount: berries, destroyed: true };
  }
  if (kind === 'mushroom') return { kind: 'mushroom', amount: 2, destroyed: true };
  if (kind === 'tuft') return { kind: 'fiber', amount: gained, destroyed: true };
  if (kind === 'tree') return { kind: 'wood', amount: gained, destroyed: true };
  if (kind === 'rock') return { kind: 'stone', amount: gained, destroyed: true };
  return { kind, amount: gained, destroyed: true };
}

export function spawnWolf(world, den) {
  const id = `wolf${world.wolves.length}_${Math.floor(world.random() * 1e6)}`;
  const wolf = {
    id, x: den.x + (world.random() - 0.5) * 60, y: den.y + (world.random() - 0.5) * 60,
    hp: WOLF.maxHealth, maxHp: WOLF.maxHealth, biteTimer: 0, flash: 0,
    phase: world.random() * Math.PI * 2, target: null,
  };
  world.wolves.push(wolf);
  return wolf;
}

export function addParticles(world, x, y, color, count, speed) {
  for (let i = 0; i < count; i += 1) {
    const a = world.random() * Math.PI * 2;
    const s = speed * (0.4 + world.random() * 0.8);
    world.particles.push({
      x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 30,
      life: 0.5 + world.random() * 0.5, maxLife: 1, color, size: 2 + world.random() * 3,
    });
  }
}

export function addFloater(world, x, y, text, color) {
  world.floaters.push({ x, y, text, color: color || '#fff', life: 1.2, maxLife: 1.2 });
}
