// Boot and the one loop: assets load, input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The game moves between four screens: title, play, paused and
// game over.
//
// ?seed=N fixes the pattern. ?shot=title|play|frenzy|end (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady for
// a screenshot.

import { BEST_KEY, LIVES, STEP } from './config.js';
import { createWorld, EVENT_BOSS, EVENT_BOSSKILL, EVENT_HIT, EVENT_KILL, EVENT_NEARMISS, EVENT_ORB, EVENT_OVER, EVENT_POWERUP, EVENT_WAVE } from './world.js';
import { ACTION_CONFIRM, ACTION_DASH, ACTION_MUTE, ACTION_PAUSE, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;

const ASSET_FILES = {
  bg: 'assets/bg-grove.jpg',
  moth: 'assets/moth-hero.png',
  wasp: 'assets/enemy-wasp.png',
  bat: 'assets/enemy-bat.png',
  boss: 'assets/boss-gloomshroom.png',
  orb: 'assets/orb-moonpetal.png',
  lantern: 'assets/powerup-lantern.png',
};

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(seed);
const audio = createAudio();

function loadImage(src) {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(image);
    image.src = src;
  });
}

async function loadAssets() {
  const entries = await Promise.all(
    Object.entries(ASSET_FILES).map(async ([key, src]) => [key, await loadImage(src)]),
  );
  return Object.fromEntries(entries);
}

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(renderer) {
  const scene = stageShot(shot, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame(renderer) {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    audio.unlock();
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce(`Playing. ${LIVES} lives.`);
  }

  function endGame() {
    screen = SCREEN_OVER;
    audio.gameOver();
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    announce(`Game over. ${world.state.deathReason} Score ${world.state.score}. Best ${best}.`);
  }

  function handleEvents(events) {
    if (events & EVENT_KILL) audio.kill();
    if (events & EVENT_BOSSKILL) audio.kill();
    if (events & EVENT_ORB) audio.pickup(world.state.orbs);
    if (events & EVENT_NEARMISS) audio.nearMiss();
    if (events & EVENT_HIT) audio.hit();
    if (events & EVENT_POWERUP) audio.powerup();
    if (events & EVENT_WAVE) audio.waveClear();
    if (events & EVENT_BOSS) audio.boss();
    if (events & EVENT_OVER) endGame();
    else if (events & EVENT_HIT) {
      announce(world.state.lives === 1 ? `Hit. ${world.state.deathReason} 1 life left.` : `Hit. ${world.state.deathReason} ${world.state.lives} lives left.`);
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) audio.setMuted(!audio.isMuted());
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { x: 0, y: 0 }, false, false, true);
      return;
    }
    const steer = input.steer(
      world.state.player.x + world.state.player.width / 2,
      world.state.player.y + world.state.player.height / 2,
      renderer.toField,
    );
    const actions = input.takeActions();
    const events = world.step(STEP, steer, steer.firing, Boolean(actions & ACTION_DASH), false);
    handleEvents(events);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best);
  }

  // Leaving the tab pauses a running game rather than letting wasps sting unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Mothlight. Press Space or click to start.');
  requestAnimationFrame(frame);
}

loadAssets().then((assets) => {
  const renderer = createRenderer(canvas, assets);
  if (shot) runShot(renderer);
  else runGame(renderer);
});
