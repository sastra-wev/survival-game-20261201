// Emberfall Vale — tuning constants. One place for every number the
// survival loop runs on, so balance changes never touch the logic.
export const VIEW_W = 1280;
export const VIEW_H = 720;
export const WORLD_W = 2600;
export const WORLD_H = 1900;
export const TILE = 48;

// A full day lasts 120 seconds: 78 s of daylight, 42 s of night.
export const DAY_LENGTH = 120;
export const DAYLIGHT = 78;
export const DAYS_TO_WIN = 7;

export const PLAYER = {
  radius: 16,
  walkSpeed: 175,
  sprintSpeed: 265,
  maxHealth: 100,
  maxHunger: 100,
  maxWarmth: 100,
  maxStamina: 100,
  interactRange: 64,
  attackRange: 58,
  attackCooldown: 0.45,
  harvestCooldown: 0.5,
};

export const WOLF = {
  radius: 15,
  speed: 142,
  maxHealth: 30,
  biteDamage: 7,
  biteCooldown: 1.4,
  senseRange: 460,
  denCount: 3,
};

// Hunger drains 100 points in about 7 minutes; an empty stomach hurts.
export const HUNGER_DRAIN = 100 / 420;
export const STARVE_DAMAGE = 2.2;
export const COLD_DAMAGE = 1.6;
export const WARMTH_NIGHT_DRAIN = 100 / 150;
export const WARMTH_RAIN_DRAIN = 100 / 90;
export const WARMTH_FIRE_RESTORE = 26;
export const SLEEP_HEAL = 22;

export const FOOD = { berry: 18, cookedMeat: 46, mushroom: 10 };

// Tool damage per swing, and how many hits each resource node takes.
export const TOOL_DAMAGE = { hand: 6, axe: 13, pickaxe: 15, spear: 22 };
export const NODE_HITS = { tree: 4, rock: 5, bush: 1, tuft: 1 };
export const YIELD = { tree: 3, rock: 3, bush: 3, tuft: 2 };

export const RECIPES = {
  axe: { name: 'Wood Axe', cost: { wood: 2, stone: 1 }, key: '1', kind: 'tool' },
  pickaxe: { name: 'Stone Pick', cost: { wood: 3, stone: 2 }, key: '2', kind: 'tool' },
  spear: { name: 'Hunter Spear', cost: { wood: 2, fiber: 2 }, key: '3', kind: 'tool' },
  campfire: { name: 'Campfire', cost: { wood: 5, stone: 3 }, key: '4', kind: 'place', radius: 150 },
  wall: { name: 'Wood Wall', cost: { wood: 4 }, key: '5', kind: 'place', radius: 0 },
  shelter: { name: 'Shelter', cost: { wood: 8, fiber: 4 }, key: '6', kind: 'place', radius: 0 },
  signal: { name: 'Signal Fire', cost: { wood: 15, stone: 8, fiber: 6 }, key: '7', kind: 'place', radius: 0 },
  torch: { name: 'Torch', cost: { wood: 1, fiber: 1 }, key: '8', kind: 'tool' },
  cook: { name: 'Cook Meat', cost: { meat: 1 }, key: '9', kind: 'cook' },
};

export const RESOURCE_NAMES = {
  wood: 'Wood', stone: 'Stone', fiber: 'Fiber',
  berry: 'Berries', meat: 'Raw Meat', cooked: 'Cooked Meat', mushroom: 'Mushroom',
};

export const WIN_TEXT = 'Rescued at dawn — you survived Emberfall Vale!';
