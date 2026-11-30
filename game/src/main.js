// Emberfall Vale — boot and frame loop: wires input, audio and the HUD's
// clickable crafting buttons around the pure game logic, and stages the
// ?shot= scenes for screenshots. No game rules live here.
import { VIEW_W, VIEW_H } from './config.js';
import { createGame, update, startGame, restartGame, setSfx, pushMessage, isNight, SCREEN_TITLE, SCREEN_PLAY, SCREEN_WIN, SCREEN_OVER } from './game.js';
import { render, craftButtonRects } from './render.js';
import { createInput } from './input.js';
import { sfx, unlockAudio, toggleMute, setAmbient } from './audio.js';
import { craft } from './crafting.js';
import { stageShot } from './shots.js';

setSfx(sfx);

const canvas = document.getElementById('game');
canvas.width = VIEW_W;
canvas.height = VIEW_H;
const ctx = canvas.getContext('2d');
const input = createInput(canvas);
const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seedParam = Number(params.get('seed') || '20261201');

let game = createGame(seedParam);
let shotMode = false;
if (shotName) {
  shotMode = true;
  stageShot(shotName, game);
}
window.__emberfall = game;

function fitCanvas() {
  const scale = Math.min(window.innerWidth / VIEW_W, window.innerHeight / VIEW_H);
  canvas.style.width = `${Math.floor(VIEW_W * scale)}px`;
  canvas.style.height = `${Math.floor(VIEW_H * scale)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

canvas.addEventListener('contextmenu', (event) => {
  event.preventDefault();
  if (game.placing) {
    game.placing = null;
    pushMessage(game, 'Placement cancelled.', '#e8e4d8');
  }
});
window.addEventListener('pointerdown', unlockAudio, { once: false });
window.addEventListener('keydown', unlockAudio, { once: false });

let lastTime = performance.now();
let ambientTimer = 0;
let ambientNight = null;

function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  const time = now / 1000;

  // Title / end screens: Enter or click starts, R restarts.
  if (game.screen === SCREEN_TITLE) {
    if (input.consumePress('Enter') || input.clicked) {
      input.consumeClick();
      unlockAudio();
      startGame(game);
      sfx.click();
    }
  } else if (game.screen === SCREEN_WIN || game.screen === SCREEN_OVER) {
    if (input.consumePress('r') || input.consumePress('Enter')) {
      restartGame(game);
      sfx.click();
    }
    input.consumeClick();
  } else if (!shotMode) {
    // Crafting buttons (canvas HUD) eat the click before the game sees it.
    if (input.clicked) {
      const bx = input.clickX;
      const by = input.clickY;
      let hit = false;
      for (const b of craftButtonRects()) {
        if (bx >= b.x && bx <= b.x + b.w && by >= b.y && by <= b.y + b.h) {
          input.consumeClick();
          const result = craft(game, b.key);
          pushMessage(game, result.reason, result.ok ? '#9fe08a' : '#ff9a8a');
          if (result.ok) sfx[result.kind === 'cook' ? 'cook' : result.kind === 'place' ? 'click' : 'craft']();
          else sfx.denied();
          hit = true;
          break;
        }
      }
      if (!hit && game.placing && input.consumePress('Escape')) {
        game.placing = null;
        input.consumeClick();
        pushMessage(game, 'Placement cancelled.', '#e8e4d8');
      }
    }
    if (input.consumePress('m')) {
      const muted = toggleMute();
      pushMessage(game, muted ? 'Sound off.' : 'Sound on.', '#e8e4d8');
    }
    update(game, dt, input);
  }
  // Ambient drone follows day/night, retuned at most once a second.
  ambientTimer -= dt;
  const night = isNight(game);
  if (ambientTimer <= 0 && (ambientNight !== night || game.raining)) {
    ambientTimer = 1;
    ambientNight = night;
    setAmbient(night, game.raining);
  }
  render(ctx, game, input, time);
  input.endFrame();
  requestAnimationFrame(frame);
}

// One frame immediately so a headless screenshot never catches a blank page.
render(ctx, game, input, 0);
requestAnimationFrame(frame);
