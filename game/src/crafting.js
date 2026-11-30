// Emberfall Vale — crafting and building: recipe costs, affordability,
// what each craft does to the player, and placement of structures.
// Kept apart from the loop so the recipes read as one clean table.
import { RECIPES, RESOURCE_NAMES } from './config.js';
import { nearestFire } from './world.js';

export const RECIPE_ORDER = ['axe', 'pickaxe', 'spear', 'campfire', 'wall', 'shelter', 'signal', 'torch', 'cook'];

export function canAfford(inv, key) {
  const recipe = RECIPES[key];
  if (!recipe) return false;
  for (const [res, n] of Object.entries(recipe.cost)) {
    if ((inv[res] || 0) < n) return false;
  }
  return true;
}

export function costText(key) {
  const recipe = RECIPES[key];
  return Object.entries(recipe.cost)
    .map(([res, n]) => `${n} ${RESOURCE_NAMES[res] || res}`)
    .join(' + ');
}

export function missingText(inv, key) {
  const recipe = RECIPES[key];
  const missing = [];
  for (const [res, n] of Object.entries(recipe.cost)) {
    if ((inv[res] || 0) < n) missing.push(`${n - (inv[res] || 0)} ${RESOURCE_NAMES[res] || res}`);
  }
  return missing.join(', ');
}

export function payCost(inv, key) {
  const recipe = RECIPES[key];
  for (const [res, n] of Object.entries(recipe.cost)) inv[res] -= n;
}

/**
 * Craft a tool or cook meat immediately. Placeables return 'place' so the
 * loop can enter ghost-placement mode; tools return 'crafted'.
 * Returns { ok, reason } — reason is a human line for the message log.
 */
export function craft(game, key) {
  const recipe = RECIPES[key];
  const p = game.player;
  if (!recipe) return { ok: false, reason: 'Unknown recipe.' };
  if (recipe.kind === 'tool' && key !== 'torch' && p.tools[key]) {
    return { ok: false, reason: `You already carry a ${recipe.name}.` };
  }
  if (key === 'signal' && game.world.structures.some((s) => s.kind === 'signal')) {
    return { ok: false, reason: 'Your Signal Fire already stands.' };
  }
  if (!canAfford(p.inv, key)) {
    return { ok: false, reason: `Need ${missingText(p.inv, key)} more.` };
  }
  if (key === 'cook') {
    const fire = nearestFire(game.world, game.player.x, game.player.y);
    if (!fire) return { ok: false, reason: 'Cook at a lit campfire.' };
    payCost(p.inv, key);
    p.inv.cooked = (p.inv.cooked || 0) + 1;
    game.stats.cooked += 1;
    return { ok: true, kind: 'cook', reason: 'Cooked meat ready. Restores 46 hunger.' };
  }
  if (recipe.kind === 'place') {
    payCost(p.inv, key);
    game.placing = key;
    return { ok: true, kind: 'place', reason: `Placing ${recipe.name} — click the ground to set it down.` };
  }
  payCost(p.inv, key);
  if (key === 'torch') {
    p.hasTorch = true;
    return { ok: true, kind: 'crafted', reason: 'Torch lit. Night is less dark now.' };
  }
  p.tools[key] = true;
  game.stats.crafted += 1;
  return { ok: true, kind: 'crafted', reason: `${recipe.name} crafted.` };
}

/** Set a structure down at (x, y). Walls block wolves; fires give light. */
export function placeStructure(game, key, x, y) {
  const recipe = RECIPES[key];
  const s = { kind: key, x, y, lit: key === 'campfire' || key === 'signal', hp: key === 'wall' ? 40 : 999 };
  if (key === 'campfire') s.radius = recipe.radius;
  if (key === 'signal') {
    s.radius = 220;
    game.stats.signalBuilt = true;
  }
  game.world.structures.push(s);
  game.stats.built += 1;
  game.placing = null;
  return s;
}

export function toolDamage(player) {
  if (player.tools.spear) return 22;
  if (player.tools.axe) return 13;
  return 6;
}

export function harvestPower(player, kind) {
  if (kind === 'tree') return player.tools.axe ? 2 : 1;
  if (kind === 'rock') return player.tools.pickaxe ? 2 : 1;
  return 1;
}
