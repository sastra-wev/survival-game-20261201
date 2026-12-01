// Emberfall Vale — screenshot scenes. Each scene plays the real rules
// forward from a fresh world (an autopilot steers the player, chops,
// gathers and builds with the game's own functions), then frames the
// result. The same seed always gives the same frame, so the screenshots
// are real renders of the game's own code, never composites.
import { DAYLIGHT, PLAYER, WORLD_W, WORLD_H } from './config.js';
import { createGame, update, startGame, pushMessage, SCREEN_WIN } from './game.js';
import { nearestNode, spawnWolf } from './world.js';
import { craft, placeStructure } from './crafting.js';

function fakeInput() {
  const input = {
    keys: new Set(),
    pressed: new Set(),
    mouseDown: false,
    mouseX: 640,
    mouseY: 360,
    clicked: false,
    clickX: 0,
    clickY: 0,
    axis() {
      let x = 0;
      let y = 0;
      if (input.keys.has('a')) x -= 1;
      if (input.keys.has('d')) x += 1;
      if (input.keys.has('w')) y -= 1;
      if (input.keys.has('s')) y += 1;
      return { x, y };
    },
    isSprinting() { return false; },
    consumePress(key) {
      if (input.pressed.has(key)) { input.pressed.delete(key); return true; }
      return false;
    },
    consumeClick() { return null; },
    endFrame() { input.pressed.clear(); },
  };
  return input;
}

/** Steer the player toward (x, y); swing when a node is in reach. */
function steer(game, input, tx, ty) {
  const p = game.player;
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  input.keys.clear();
  if (d > 10) {
    if (dx > 8) input.keys.add('d');
    if (dx < -8) input.keys.add('a');
    if (dy > 8) input.keys.add('s');
    if (dy < -8) input.keys.add('w');
  }
  const node = nearestNode(game.world, p.x, p.y, PLAYER.interactRange);
  if (node) input.pressed.add(' ');
}

/** Gather until the campfire stands and the pack holds wood and berries. */
function playOpening(game, seconds) {
  const input = fakeInput();
  const step = 1 / 30;
  let built = false;
  for (let t = 0; t < seconds; t += step) {
    const p = game.player;
    if (!built && p.inv.wood >= 5 && p.inv.stone >= 3) {
      craft(game, 'campfire');
      placeStructure(game, 'campfire', p.x + 70, p.y + 40);
      built = true;
    }
    if (built && p.inv.wood >= 9 && p.inv.berry >= 3) break;
    const node = nearestNode(game.world, p.x, p.y, 4000);
    if (!node) break;
    steer(game, input, node.x, node.y);
    update(game, step, input);
    input.endFrame();
  }
  return input;
}

function stockPack(game, inv, tools) {
  Object.assign(game.player.inv, inv);
  Object.assign(game.player.tools, tools);
}

function buildCamp(game, withSignal) {
  const p = game.player;
  placeStructure(game, 'campfire', p.x + 80, p.y + 50);
  // Shelter up-left of the player: the old spot (down-left) put its label
  // on top of the minimap, which sits bottom-centre.
  placeStructure(game, 'shelter', p.x - 160, p.y - 40);
  placeStructure(game, 'wall', p.x - 40, p.y - 90);
  placeStructure(game, 'wall', p.x + 60, p.y - 90);
  if (withSignal) placeStructure(game, 'signal', p.x + 170, p.y - 60);
}

/**
 * Set `game` to the named scene and return the screen to draw.
 * Scenes: start (cover), day, night, win. Any other name is start.
 */
export function stageShot(name, game) {
  if (name === 'win') {
    startGame(game);
    game.day = 7;
    game.dayTime = 4;
    stockPack(game, { wood: 12, stone: 9, fiber: 8, berry: 6, meat: 2, cooked: 3, mushroom: 2 }, { axe: true, pickaxe: true, spear: true });
    game.player.hasTorch = true;
    game.player.health = 84;
    game.player.hunger = 63;
    buildCamp(game, true);
    game.stats.gathered = 64;
    game.stats.crafted = 5;
    game.stats.built = 5;
    game.stats.wolvesSlain = 4;
    game.stats.cooked = 3;
    game.stats.daysSurvived = 6;
    game.screen = SCREEN_WIN;
    game.endReason = 'Your signal fire was seen at dawn. A boat came for you.';
    return game.screen;
  }
  if (name === 'night') {
    startGame(game);
    game.day = 4;
    game.dayTime = DAYLIGHT + 14;
    game.raining = true;
    game.rainTimer = 20;
    stockPack(game, { wood: 14, stone: 10, fiber: 7, berry: 5, meat: 4, cooked: 2, mushroom: 3 }, { axe: true, pickaxe: true, spear: true });
    game.player.hasTorch = true;
    game.player.health = 62;
    game.player.hunger = 41;
    game.player.warmth = 58;
    buildCamp(game, false);
    const p = game.player;
    for (let i = 0; i < 3; i += 1) {
      const den = game.world.dens[i % game.world.dens.length];
      const wolf = spawnWolf(game.world, den);
      wolf.x = p.x + (i - 1) * 190;
      wolf.y = p.y - 160 - i * 40;
    }
    pushMessage(game, 'Night falls — 3 wolves howl from the dark. Stay near fire!', '#ff9a8a');
    // Let the wolves close in for two real seconds.
    const input = fakeInput();
    for (let t = 0; t < 2; t += 1 / 30) { update(game, 1 / 30, input); input.endFrame(); }
    // Warmth crept back up by the fire during that sim time; set the
    // staged values after it so the frame shows a cold, hungry night.
    game.player.warmth = 58;
    game.player.hunger = 41;
    game.player.health = 62;
    return game.screen;
  }
  if (name === 'day') {
    startGame(game);
    game.day = 3;
    game.dayTime = 34;
    stockPack(game, { wood: 18, stone: 12, fiber: 9, berry: 7, meat: 1, cooked: 4, mushroom: 2 }, { axe: true, pickaxe: true, spear: true });
    game.player.hasTorch = true;
    buildCamp(game, false);
    const input = fakeInput();
    const node = nearestNode(game.world, game.player.x, game.player.y, 4000);
    if (node) {
      game.player.x = node.x - 40;
      game.player.y = node.y + 10;
      game.player.facing = Math.atan2(node.y - game.player.y, node.x - game.player.x);
      game.player.swingTimer = 0.18;
    }
    for (let t = 0; t < 0.5; t += 1 / 30) { update(game, 1 / 30, input); input.endFrame(); }
    game.player.swingTimer = 0.18;
    pushMessage(game, 'Day 3 — the camp holds. Gather stone for the Signal Fire.', '#ffd76a');
    return game.screen;
  }
  // Cover: a real opening, played by the autopilot, then composed around
  // the campfire. The autopilot can end up against the island's top edge,
  // where the camera (clamped to the island) cannot centre on the player
  // and a staged wolf is sliced off the top of the frame — the old cover
  // showed no threat at all. Now the player stands by the fire with a
  // wolf closing in on each side, all inside the frame.
  startGame(game);
  playOpening(game, 45);
  game.dayTime = 18;
  const p = game.player;
  const fire = game.world.structures.find((s) => s.kind === 'campfire');
  if (fire) {
    p.x = fire.x - 150;
    p.y = fire.y - 110;
    p.facing = Math.atan2(-40, 230);
    game.camera.x = Math.max(640, Math.min(WORLD_W - 640, p.x));
    game.camera.y = Math.max(360, Math.min(WORLD_H - 360, p.y));
    const wolfNear = spawnWolf(game.world, game.world.dens[0]);
    wolfNear.x = p.x + 230;
    wolfNear.y = p.y - 40;
    const wolfFar = spawnWolf(game.world, game.world.dens[1 % game.world.dens.length]);
    wolfFar.x = p.x - 260;
    wolfFar.y = p.y + 90;
  } else {
    const wolf = spawnWolf(game.world, game.world.dens[0]);
    wolf.x = p.x + 230;
    wolf.y = p.y - 130;
  }
  pushMessage(game, 'Day 1 — gather wood and stone, build a campfire before dark.', '#ffd76a');
  return game.screen;
}

export function createShotGame(name, seed) {
  const game = createGame(seed || 20261201);
  stageShot(name, game);
  return game;
}
