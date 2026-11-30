// Emberfall Vale — the game itself: state, the survival loop, wolf AI,
// day/night, weather, hunger/warmth, crafting hooks and win/lose.
// Pure logic (no DOM, no canvas): the browser wires input/audio around it
// and Node can import it to play-test the rules headlessly.
import {
  WORLD_W, WORLD_H, DAY_LENGTH, DAYLIGHT, DAYS_TO_WIN, PLAYER, WOLF,
  HUNGER_DRAIN, STARVE_DAMAGE, COLD_DAMAGE, WARMTH_NIGHT_DRAIN,
  WARMTH_RAIN_DRAIN, WARMTH_FIRE_RESTORE, SLEEP_HEAL, FOOD, TOOL_DAMAGE,
} from './config.js';
import { createWorld, nearestNode, nearestWolf, nearestStructure, nearestFire, hitNode, spawnWolf, addParticles, addFloater, inPond } from './world.js';
import { craft, placeStructure, toolDamage, harvestPower } from './crafting.js';

const noopSfx = new Proxy({}, { get: () => () => {} });
let sfx = noopSfx;
export function setSfx(obj) { sfx = obj || noopSfx; }

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_WIN = 'win';
export const SCREEN_OVER = 'over';

export function createGame(seed) {
  const world = createWorld(seed || 20261201);
  const game = {
    screen: SCREEN_TITLE,
    paused: false,
    seed: seed || 20261201,
    world,
    day: 1,
    dayTime: 12,
    totalTime: 0,
    raining: false,
    rainTimer: 40 + world.random() * 60,
    rainChance: 0.35,
    player: {
      x: world.spawn.x, y: world.spawn.y, facing: -Math.PI / 2,
      health: PLAYER.maxHealth, hunger: PLAYER.maxHunger,
      warmth: PLAYER.maxWarmth, stamina: PLAYER.maxStamina,
      inv: { wood: 0, stone: 0, fiber: 0, berry: 0, meat: 0, cooked: 0, mushroom: 0 },
      tools: { axe: false, pickaxe: false, spear: false },
      hasTorch: false,
      swingTimer: 0, harvestTimer: 0, attackTimer: 0, hurtFlash: 0, walkPhase: 0, moving: false,
    },
    placing: null,
    moveTarget: null,
    messages: [],
    stats: { gathered: 0, crafted: 0, built: 0, wolvesSlain: 0, cooked: 0, signalBuilt: false, daysSurvived: 0 },
    camera: { x: world.spawn.x, y: world.spawn.y },
    wolfSpawnTimer: 0,
    nightSpawned: false,
    endReason: '',
    shake: 0,
  };
  pushMessage(game, 'Survive 7 days. Build a Signal Fire, then live to see dawn.', '#ffd76a');
  return game;
}

export function pushMessage(game, text, color) {
  game.messages.push({ text, color: color || '#e8e4d8', ttl: 5 });
  if (game.messages.length > 4) game.messages.shift();
}

export function isNight(game) { return game.dayTime >= DAYLIGHT; }
export function dayProgress(game) { return game.dayTime / DAY_LENGTH; }

function clampPlayer(game) {
  const p = game.player;
  p.x = Math.max(24, Math.min(WORLD_W - 24, p.x));
  p.y = Math.max(24, Math.min(WORLD_H - 24, p.y));
}

function tryEat(game) {
  const p = game.player;
  const inv = p.inv;
  if (inv.cooked > 0) { inv.cooked -= 1; p.hunger = Math.min(100, p.hunger + FOOD.cookedMeat); pushMessage(game, 'Ate cooked meat. +46 hunger.', '#9fe08a'); }
  else if (inv.berry > 0) { inv.berry -= 1; p.hunger = Math.min(100, p.hunger + FOOD.berry); pushMessage(game, 'Ate berries. +18 hunger.', '#9fe08a'); }
  else if (inv.mushroom > 0) { inv.mushroom -= 1; p.hunger = Math.min(100, p.hunger + FOOD.mushroom); pushMessage(game, 'Ate a mushroom. +10 hunger.', '#9fe08a'); }
  else { pushMessage(game, 'Nothing to eat — gather berries from bushes.', '#ff9a8a'); sfx.denied(); return; }
  sfx.eat();
}

function sleepAtShelter(game) {
  const p = game.player;
  const shelter = nearestStructure(game.world, p.x, p.y, 'shelter', 90);
  if (!shelter) { pushMessage(game, 'Sleep in a Shelter — build one first (key 6).', '#ff9a8a'); sfx.denied(); return; }
  if (!isNight(game)) { pushMessage(game, 'You can only sleep at night.', '#ff9a8a'); sfx.denied(); return; }
  game.dayTime = DAYLIGHT - 0.5;
  p.health = Math.min(100, p.health + SLEEP_HEAL);
  p.hunger = Math.max(0, p.hunger - 15);
  p.warmth = 100;
  game.world.wolves.length = 0;
  pushMessage(game, 'You slept through the night. +22 health.', '#9fe08a');
  sfx.sleep();
}

function swingTool(game) {
  const p = game.player;
  if (p.attackTimer > 0 || p.harvestTimer > 0) return;
  const wolf = nearestWolf(game.world, p.x, p.y, PLAYER.attackRange + 14);
  if (wolf) {
    p.attackTimer = PLAYER.attackCooldown;
    p.swingTimer = 0.25;
    const dmg = toolDamage(p);
    wolf.hp -= dmg;
    wolf.flash = 0.2;
    const dx = wolf.x - p.x;
    const dy = wolf.y - p.y;
    const d = Math.hypot(dx, dy) || 1;
    wolf.x += (dx / d) * 26;
    wolf.y += (dy / d) * 26;
    addParticles(game.world, wolf.x, wolf.y, '#ff5a4e', 8, 160);
    addFloater(game.world, wolf.x, wolf.y - 20, `-${dmg}`, '#ff8a7a');
    sfx.chop();
    if (wolf.hp <= 0) {
      game.world.wolves = game.world.wolves.filter((w) => w !== wolf);
      game.stats.wolvesSlain += 1;
      game.world.pickups.push({ kind: 'meat', amount: 2, x: wolf.x, y: wolf.y });
      addFloater(game.world, wolf.x, wolf.y - 30, 'Wolf slain! +2 Raw Meat', '#ffd76a');
      pushMessage(game, 'Wolf slain — it dropped raw meat. Cook it at a campfire.', '#ffd76a');
      sfx.wolfDie();
    }
    return;
  }
  const node = nearestNode(game.world, p.x, p.y, PLAYER.interactRange);
  if (node) {
    p.harvestTimer = PLAYER.harvestCooldown;
    p.swingTimer = 0.25;
    const power = harvestPower(p, node.kind);
    const before = node.hp;
    const result = hitNode(game.world, node, power);
    addParticles(game.world, node.x, node.y, node.kind === 'tree' ? '#7ec850' : node.kind === 'rock' ? '#b8b0a0' : '#e86a9a', 7, 130);
    sfx[node.kind === 'rock' ? 'mine' : 'chop']();
    if (result.destroyed) {
      const key = result.kind === 'berry' ? 'berry' : result.kind === 'mushroom' ? 'mushroom' : result.kind;
      p.inv[key] = (p.inv[key] || 0) + result.amount;
      game.stats.gathered += result.amount;
      addFloater(game.world, node.x, node.y - 24, `+${result.amount} ${key}`, '#ffd76a');
      if (result.kind === 'berry') pushMessage(game, `Gathered ${result.amount} berries. Press E to eat.`, '#9fe08a');
      sfx.pickup();
    } else if (before !== node.hp) {
      addFloater(game.world, node.x, node.y - 24, `${node.hp}/${node.maxHp}`, '#fff');
    }
  }
}

function updateWolves(game, dt) {
  const p = game.player;
  for (const wolf of [...game.world.wolves]) {
    wolf.flash = Math.max(0, wolf.flash - dt);
    wolf.biteTimer = Math.max(0, wolf.biteTimer - dt);
    wolf.phase += dt * 6;
    const dx = p.x - wolf.x;
    const dy = p.y - wolf.y;
    const dist = Math.hypot(dx, dy);
    if (dist > WOLF.senseRange) continue;
    // Fire keeps wolves at bay: a wolf will not close in on a player who
    // stands in firelight — it circles the fire and snarls instead. This
    // is what makes the campfire worth building before dark.
    const fire = nearestFire(game.world, wolf.x, wolf.y);
    if (fire) {
      const fireRadius = (fire.kind === 'signal' ? 220 : 150) + 25;
      const wolfToFire = Math.hypot(wolf.x - fire.x, wolf.y - fire.y);
      const playerToFire = Math.hypot(p.x - fire.x, p.y - fire.y);
      if (wolfToFire < fireRadius + 30 && playerToFire < fireRadius + 20) {
        const ang = Math.atan2(wolf.y - fire.y, wolf.x - fire.x) + dt * 0.8;
        const tx = fire.x + Math.cos(ang) * (fireRadius + 10);
        const ty = fire.y + Math.sin(ang) * (fireRadius + 10);
        const tdx = tx - wolf.x;
        const tdy = ty - wolf.y;
        const td = Math.hypot(tdx, tdy) || 1;
        wolf.x += (tdx / td) * WOLF.speed * 0.7 * dt;
        wolf.y += (tdy / td) * WOLF.speed * 0.7 * dt;
        continue;
      }
    }
    // A wooden wall in the way gets chewed instead of the player.
    const wall = nearestStructure(game.world, wolf.x, wolf.y, 'wall', 46);
    if (wall && dist > 60) {
      if (wolf.biteTimer <= 0) {
        wolf.biteTimer = WOLF.biteCooldown;
        wall.hp -= 8;
        addParticles(game.world, wall.x, wall.y, '#c89a5a', 6, 120);
        if (wall.hp <= 0) {
          game.world.structures = game.world.structures.filter((s) => s !== wall);
          addFloater(game.world, wall.x, wall.y, 'Wall destroyed!', '#ff9a8a');
        }
      }
      continue;
    }
    if (dist > 34) {
      wolf.x += (dx / dist) * WOLF.speed * dt;
      wolf.y += (dy / dist) * WOLF.speed * dt;
    } else if (wolf.biteTimer <= 0) {
      wolf.biteTimer = WOLF.biteCooldown;
      p.health -= WOLF.biteDamage;
      p.hurtFlash = 0.35;
      game.shake = 6;
      addParticles(game.world, p.x, p.y, '#ff5a4e', 10, 180);
      addFloater(game.world, p.x, p.y - 26, `-${WOLF.biteDamage} HP`, '#ff8a7a');
      pushMessage(game, 'A wolf bit you! Fight back with Space or a spear.', '#ff9a8a');
      sfx.wolfBite();
      sfx.hurt();
    }
    if (inPond(game.world, wolf.x, wolf.y)) { wolf.x -= (dx / dist) * WOLF.speed * dt * 2; wolf.y -= (dy / dist) * WOLF.speed * dt * 2; }
  }
}

function updateDayNight(game, dt) {
  const wasNight = isNight(game);
  game.dayTime += dt;
  game.totalTime += dt;
  if (game.dayTime >= DAY_LENGTH) {
    game.dayTime = 0;
    game.day += 1;
    game.stats.daysSurvived = game.day - 1;
    game.nightSpawned = false;
    // Rescue only comes after the full 7 days: a signal fire lit early
    // still means holding the vale until the dawn of Day 8.
    if (game.stats.signalBuilt && game.day > DAYS_TO_WIN) {
      game.screen = SCREEN_WIN;
      game.endReason = 'Your signal fire was seen at dawn. A boat came for you.';
      sfx.win();
      return;
    }
    pushMessage(game, `Day ${game.day} — the vale wakes. ${DAYS_TO_WIN - game.day + 1} days left to signal rescue.`, '#ffd76a');
    if (game.world.wolves.length > 0) {
      game.world.wolves.length = 0;
      pushMessage(game, 'Dawn breaks. The wolves melt back into the trees.', '#9fe08a');
    }
  }
  const nowNight = isNight(game);
  if (nowNight && !wasNight && !game.nightSpawned) {
    game.nightSpawned = true;
    const count = Math.min(6, 1 + Math.floor(game.day / 2));
    for (let i = 0; i < count; i += 1) {
      const den = game.world.dens[i % game.world.dens.length];
      spawnWolf(game.world, den);
    }
    pushMessage(game, `Night falls — ${count} ${count === 1 ? 'wolf' : 'wolves'} howl from the dark. Stay near fire!`, '#ff9a8a');
    sfx.wolfSpawn();
    sfx.growl();
  }
  if (nowNight) {
    game.wolfSpawnTimer -= dt;
    const cap = Math.min(6, 1 + Math.floor(game.day / 2));
    if (game.wolfSpawnTimer <= 0 && game.world.wolves.length < cap) {
      game.wolfSpawnTimer = 25;
      const den = game.world.dens[Math.floor(game.world.random() * game.world.dens.length)];
      spawnWolf(game.world, den);
    }
  }
}

function updateNeeds(game, dt) {
  const p = game.player;
  p.hunger = Math.max(0, p.hunger - HUNGER_DRAIN * dt);
  if (p.hunger <= 0) {
    p.health -= STARVE_DAMAGE * dt;
    if (Math.floor(game.totalTime * 2) !== Math.floor((game.totalTime - dt) * 2)) {
      pushMessage(game, 'You are starving! Eat berries or cooked meat (E).', '#ff9a8a');
    }
  }
  const night = isNight(game);
  const fire = nearestFire(game.world, p.x, p.y);
  if (fire) {
    p.warmth = Math.min(100, p.warmth + WARMTH_FIRE_RESTORE * dt);
  } else {
    if (night) p.warmth = Math.max(0, p.warmth - WARMTH_NIGHT_DRAIN * dt);
    if (game.raining) p.warmth = Math.max(0, p.warmth - WARMTH_RAIN_DRAIN * dt);
  }
  if (p.warmth <= 0) {
    p.health -= COLD_DAMAGE * dt;
    if (Math.floor(game.totalTime * 2) !== Math.floor((game.totalTime - dt) * 2)) {
      pushMessage(game, 'You are freezing! Warm up at a campfire.', '#ff9a8a');
    }
  }
  if (p.health <= 0) {
    p.health = 0;
    game.screen = SCREEN_OVER;
    game.endReason = `You fell on day ${game.day}. The vale keeps your story.`;
    sfx.lose();
  }
}

function updateWeather(game, dt) {
  game.rainTimer -= dt;
  if (game.rainTimer <= 0) {
    if (!game.raining && game.world.random() < game.rainChance) {
      game.raining = true;
      game.rainTimer = 18 + game.world.random() * 20;
      pushMessage(game, 'Rain rolls in. Warmth drains faster — find fire or shelter.', '#9fc4e8');
    } else {
      game.raining = false;
      game.rainTimer = 35 + game.world.random() * 70;
    }
  }
}

function updatePickups(game, dt) {
  const p = game.player;
  for (const pk of [...game.world.pickups]) {
    const dx = p.x - pk.x;
    const dy = p.y - pk.y;
    const d = Math.hypot(dx, dy);
    if (d < 110 && d > 1) {
      pk.x += (dx / d) * 220 * dt;
      pk.y += (dy / d) * 220 * dt;
    }
    if (d < 28) {
      p.inv[pk.kind] = (p.inv[pk.kind] || 0) + pk.amount;
      game.stats.gathered += pk.amount;
      addFloater(game.world, pk.x, pk.y - 18, `+${pk.amount} ${pk.kind}`, '#ffd76a');
      game.world.pickups = game.world.pickups.filter((q) => q !== pk);
      sfx.pickup();
    }
  }
}

function updateParticles(game, dt) {
  for (const pt of [...game.world.particles]) {
    pt.life -= dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy += 60 * dt;
    if (pt.life <= 0) game.world.particles = game.world.particles.filter((q) => q !== pt);
  }
  for (const f of [...game.world.floaters]) {
    f.life -= dt;
    f.y -= 34 * dt;
    if (f.life <= 0) game.world.floaters = game.world.floaters.filter((q) => q !== f);
  }
  for (const m of [...game.messages]) {
    m.ttl -= dt;
    if (m.ttl <= 0) game.messages = game.messages.filter((q) => q !== m);
  }
}

/** One fixed step of the game. `input` is the createInput() object. */
export function update(game, dt, input) {
  if (game.screen !== SCREEN_PLAY) return;
  // Pause toggles before the paused early-return, or P could never unpause.
  if (input.consumePress('p') || input.consumePress('Escape')) {
    if (!game.placing) { game.paused = !game.paused; return; }
    game.placing = null;
    pushMessage(game, 'Placement cancelled.', '#e8e4d8');
  }
  if (game.paused) return;
  const p = game.player;
  p.swingTimer = Math.max(0, p.swingTimer - dt);
  p.harvestTimer = Math.max(0, p.harvestTimer - dt);
  p.attackTimer = Math.max(0, p.attackTimer - dt);
  p.hurtFlash = Math.max(0, p.hurtFlash - dt);
  game.shake = Math.max(0, game.shake - dt * 22);

  // Crafting keys 1..9, eat, sleep, mute, pause.
  for (const key of ['1', '2', '3', '4', '5', '6', '7', '8', '9']) {
    if (input.consumePress(key)) {
      const order = ['axe', 'pickaxe', 'spear', 'campfire', 'wall', 'shelter', 'signal', 'torch', 'cook'];
      const recipeKey = order[Number(key) - 1];
      const result = craft(game, recipeKey);
      pushMessage(game, result.reason, result.ok ? '#9fe08a' : '#ff9a8a');
      if (result.ok) sfx[result.kind === 'cook' ? 'cook' : result.kind === 'place' ? 'click' : 'craft']();
      else sfx.denied();
    }
  }
  if (input.consumePress('e')) tryEat(game);
  if (input.consumePress('f')) sleepAtShelter(game);
  if (input.consumePress('m')) { /* mute handled by main.js */ }

  // Mouse: crafting buttons are handled by main.js; here a click sets a
  // move target, or places a structure when in placement mode.
  const click = input.consumeClick();
  if (click && !game.placing) {
    const world = screenToWorld(game, click.x, click.y);
    game.moveTarget = world;
  }
  if (click && game.placing) {
    const world = screenToWorld(game, click.x, click.y);
    if (inPond(game.world, world.x, world.y)) {
      pushMessage(game, 'Too wet to build there — pick dry ground.', '#ff9a8a');
      sfx.denied();
    } else {
      placeStructure(game, game.placing, world.x, world.y);
      pushMessage(game, `${game.placing === 'signal' ? 'Signal Fire built! Rescue comes at dawn of Day 8 — hold the line.' : 'Built. It stands against the night.'}`, '#9fe08a');
      sfx.build();
      sfx.fire();
      game.placing = null;
    }
  }

  // Movement: keys win over click-to-move.
  const axis = input.axis();
  let mx = axis.x;
  let my = axis.y;
  if (mx === 0 && my === 0 && game.moveTarget) {
    const dx = game.moveTarget.x - p.x;
    const dy = game.moveTarget.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d < 14) {
      game.moveTarget = null;
      const node = nearestNode(game.world, p.x, p.y, PLAYER.interactRange);
      if (node) swingTool(game);
    } else {
      mx = dx / d;
      my = dy / d;
    }
  }
  const mag = Math.hypot(mx, my);
  if (mag > 0) {
    mx /= Math.max(1, mag);
    my /= Math.max(1, mag);
    p.facing = Math.atan2(my, mx);
    const sprinting = input.isSprinting() && p.stamina > 1;
    const speed = sprinting ? PLAYER.sprintSpeed : PLAYER.walkSpeed;
    p.stamina = sprinting ? Math.max(0, p.stamina - 26 * dt) : Math.min(100, p.stamina + 16 * dt);
    const nx = p.x + mx * speed * dt;
    const ny = p.y + my * speed * dt;
    if (!inPond(game.world, nx, p.y)) p.x = nx;
    if (!inPond(game.world, p.x, ny)) p.y = ny;
    p.moving = true;
    p.walkPhase += dt * (sprinting ? 13 : 9);
  } else {
    p.moving = false;
    p.stamina = Math.min(100, p.stamina + 16 * dt);
  }
  clampPlayer(game);

  if (input.consumePress(' ') || input.mouseDown) swingTool(game);

  updateDayNight(game, dt);
  if (game.screen !== SCREEN_PLAY) return;
  updateNeeds(game, dt);
  updateWeather(game, dt);
  updateWolves(game, dt);
  updatePickups(game, dt);
  updateParticles(game, dt);

  // Camera follows the player, clamped to the island.
  game.camera.x = Math.max(640, Math.min(WORLD_W - 640, p.x));
  game.camera.y = Math.max(360, Math.min(WORLD_H - 360, p.y));
}

export function screenToWorld(game, sx, sy) {
  return {
    x: sx + game.camera.x - 640,
    y: sy + game.camera.y - 360,
  };
}

export function worldToScreen(game, wx, wy) {
  return {
    x: wx - game.camera.x + 640,
    y: wy - game.camera.y + 360,
  };
}

export function startGame(game) {
  game.screen = SCREEN_PLAY;
  pushMessage(game, 'Day 1 — gather wood and stone, build a campfire before dark.', '#ffd76a');
}

export function restartGame(game) {
  const fresh = createGame(game.seed + 1);
  Object.keys(game).forEach((k) => delete game[k]);
  Object.assign(game, fresh);
  game.screen = SCREEN_PLAY;
}

export { TOOL_DAMAGE };
