// The screenshot scenes behind ?shot=title|play|frenzy|end. Each one plays the real
// rules forward from a fresh world for a fixed time, steered by an autopilot, so the
// frame is what a real game looks like and the same seed always gives the same frame.
// Play and frenzy keep the busiest frame they meet (most enemies, bolts and petals on
// screen), not the last one, so the cover is dense. The end scene's pilot chases petals
// and never dodges, so it is caught out the way a hurried player is.

import { FIELD, STEP } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const TITLE_SECONDS = 6;
const PLAY_SECONDS = 22;
const FRENZY_SECONDS = 65;
const END_LIMIT_SECONDS = 600;

function mothCentre(state) {
  return {
    x: state.player.x + state.player.width / 2,
    y: state.player.y + state.player.height / 2,
  };
}

function nearestThreat(state) {
  const moth = mothCentre(state);
  let best = null;
  let bestDistance = Infinity;
  for (const enemy of state.enemies) {
    if (!enemy.active) continue;
    const cx = enemy.x + enemy.width / 2;
    const cy = enemy.y + enemy.height / 2;
    const distance = Math.hypot(cx - moth.x, cy - moth.y);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = { x: cx, y: cy, distance };
    }
  }
  for (const spore of state.spores) {
    if (!spore.active) continue;
    const distance = Math.hypot(spore.x - moth.x, spore.y - moth.y);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = { x: spore.x, y: spore.y, distance };
    }
  }
  return best;
}

function nearestOrb(state) {
  const moth = mothCentre(state);
  let best = null;
  let bestDistance = Infinity;
  for (const pickup of state.pickups) {
    if (!pickup.active || pickup.kind !== 'orb') continue;
    const cx = pickup.x + pickup.width / 2;
    const cy = pickup.y + pickup.height / 2;
    const distance = Math.hypot(cx - moth.x, cy - moth.y);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = { x: cx, y: cy, distance };
    }
  }
  return best;
}

/**
 * The autopilot. `skill` tunes it: flee is how far away a threat makes it run,
 * dashRange is how close a threat must be to spend the dash, chaseOrb turns petal
 * hunting on, firing holds the light bolts down.
 */
function autopilot(state, skill) {
  const moth = mothCentre(state);
  const threat = nearestThreat(state);
  let x = 0;
  let y = 0;
  let dash = false;
  if (threat && threat.distance < skill.flee) {
    const dx = moth.x - threat.x;
    const dy = moth.y - threat.y;
    const distance = Math.hypot(dx, dy) || 1;
    x = dx / distance;
    y = dy / distance;
    if (threat.distance < skill.dashRange) dash = true;
  } else if (skill.chaseOrb) {
    const orb = nearestOrb(state);
    if (orb) {
      const dx = orb.x - moth.x;
      const dy = orb.y - moth.y;
      const distance = Math.hypot(dx, dy);
      if (distance > 10) {
        x = dx / distance;
        y = dy / distance;
      }
    } else {
      const dx = FIELD.width / 2 - moth.x;
      const dy = FIELD.height * 0.55 - moth.y;
      const distance = Math.hypot(dx, dy);
      if (distance > 30) {
        x = dx / distance;
        y = dy / distance;
      }
    }
  }
  return { x, y, dash, firing: skill.firing };
}

/** How busy a frame is: enemies, bolts and petals on screen, later waves worth more. */
function actionScore(state) {
  let enemies = 0;
  for (const enemy of state.enemies) if (enemy.active) enemies += 1;
  let bolts = 0;
  for (const bolt of state.bolts) if (bolt.active) bolts += 1;
  let petals = 0;
  for (const pickup of state.pickups) if (pickup.active) petals += 1;
  const boss = state.bossActive ? 40 : 0;
  // The hero must be visible, not hiding behind the boss or at an edge, and not
  // mid-blink from a recent hit (the moth hides half its invulnerability).
  const moth = mothCentre(state);
  let hero = 0;
  if (state.player.invulnerable > 0) hero -= 25;
  if (moth.x > 200 && moth.x < 1080 && moth.y > 160 && moth.y < 560) hero += 12;
  for (const enemy of state.enemies) {
    if (enemy.active && enemy.kind === 'boss'
      && moth.x > enemy.x - 40 && moth.x < enemy.x + enemy.width + 40
      && moth.y > enemy.y - 40 && moth.y < enemy.y + enemy.height + 40) {
      hero -= 30;
    }
  }
  return enemies * 4 + bolts * 2 + petals + state.wave * 3 + boss + hero;
}

function runForward(world, seconds, skill) {
  const steps = Math.floor(seconds / STEP);
  let bestStep = 0;
  let bestScore = -1;
  let diedAt = -1;
  for (let i = 0; i < steps; i += 1) {
    const steer = autopilot(world.state, skill);
    const events = world.step(STEP, steer, steer.firing, steer.dash, false);
    const score = actionScore(world.state);
    if (score > bestScore) {
      bestScore = score;
      bestStep = i + 1;
    }
    if (events & EVENT_OVER) {
      diedAt = i + 1;
      break;
    }
  }
  return { bestStep, diedAt };
}

function replayTo(world, steps, skill) {
  for (let i = 0; i < steps; i += 1) {
    const steer = autopilot(world.state, skill);
    world.step(STEP, steer, steer.firing, steer.dash, false);
  }
}

/**
 * Set `world` to the named scene (title, play, frenzy or end; any other name is title)
 * and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'frenzy' && name !== 'end') {
    for (let i = 0; i < TITLE_SECONDS / STEP; i += 1) {
      world.step(STEP, { x: 0, y: 0 }, false, false, true);
    }
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'end') {
    const weak = { flee: 0, dashRange: 0, chaseOrb: true, firing: true };
    const run = runForward(world, END_LIMIT_SECONDS, weak);
    const steps = run.diedAt > 0 ? run.diedAt : run.bestStep;
    world.reset();
    replayTo(world, steps, weak);
    return { screen: SCREEN_OVER, best: world.state.score };
  }
  const skill = name === 'frenzy'
    ? { flee: 150, dashRange: 60, chaseOrb: true, firing: true }
    : { flee: 185, dashRange: 95, chaseOrb: true, firing: true };
  const seconds = name === 'frenzy' ? FRENZY_SECONDS : PLAY_SECONDS;
  const run = runForward(world, seconds, skill);
  // If the pilot died early, the busiest frame it met is still a real play frame.
  const steps = run.bestStep > 0 ? run.bestStep : 1;
  world.reset();
  replayTo(world, steps, skill);
  return { screen: SCREEN_PLAY, best: world.state.score };
}
