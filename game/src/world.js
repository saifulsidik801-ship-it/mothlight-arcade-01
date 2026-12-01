// MOTHLIGHT's rules and state, with no drawing and no browser in it: the ember moth,
// thornwasps, sporebats and the gloomshroom boss, light bolts, moonpetal orbs, waves,
// the combo chain that pays for risk, lives and the death that ends a run. step()
// advances one fixed step and returns what happened as bit flags, so the caller can
// react (sound, announcements) without the world knowing about screens or sound.
// Nothing here allocates after createWorld returns.

import {
  BAT, BOSS, COMBO, FIELD, HEART, LANTERN, LIVES, MAX_LIVES, MOTH, MOTES, ORB,
  WASP, WAVE,
} from './config.js';
import { createRandom } from './random.js';

export const KIND_WASP = 'wasp';
export const KIND_BAT = 'bat';
export const KIND_BOSS = 'boss';
export const KIND_ORB = 'orb';
export const KIND_LANTERN = 'lantern';
export const KIND_HEART = 'heart';

export const EVENT_HIT = 1;
export const EVENT_KILL = 2;
export const EVENT_ORB = 4;
export const EVENT_OVER = 8;
export const EVENT_WAVE = 16;
export const EVENT_BOSS = 32;
export const EVENT_POWERUP = 64;
export const EVENT_HEART = 128;
export const EVENT_NEARMISS = 256;
export const EVENT_DASH = 512;
export const EVENT_BOSSKILL = 1024;

const POOL_ENEMIES = 28;
const POOL_BOLTS = 48;
const POOL_SPORES = 32;
const POOL_PICKUPS = 24;
const POOL_PARTICLES = 240;
const POOL_POPUPS = 12;

function overlaps(a, b) {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

function centre(entity) {
  return { x: entity.x + entity.width / 2, y: entity.y + entity.height / 2 };
}

// The world owns its seeded random source and re-seeds it on every reset, so a fresh
// world with the same seed always plays the same game: a screenshot staged twice from
// the same seed stages the same frame.
export function createWorld(seed) {
  let random = createRandom(seed);
  const player = {
    x: 0, y: 0, vx: 0, vy: 0, width: MOTH.width, height: MOTH.height,
    invulnerable: 0, dashTime: 0, dashCooldown: 0, dashX: 1, dashY: 0,
    fireTimer: 0, spreadTimer: 0, facing: 1, wingPhase: 0,
  };
  const enemies = [];
  for (let i = 0; i < POOL_ENEMIES; i += 1) {
    enemies.push({
      active: false, kind: KIND_WASP, x: 0, y: 0, width: 0, height: 0, hp: 1,
      speed: 0, phase: 0, baseY: 0, fromLeft: true, dive: false, spitTimer: 0,
      flash: 0, nearMissed: false, sway: 0,
    });
  }
  const bolts = [];
  for (let i = 0; i < POOL_BOLTS; i += 1) bolts.push({ active: false, x: 0, y: 0, vx: 0, vy: 0 });
  const spores = [];
  for (let i = 0; i < POOL_SPORES; i += 1) spores.push({ active: false, x: 0, y: 0, vx: 0, vy: 0 });
  const pickups = [];
  for (let i = 0; i < POOL_PICKUPS; i += 1) {
    pickups.push({ active: false, kind: KIND_ORB, x: 0, y: 0, width: 0, height: 0, fall: 0, sway: 0 });
  }
  const particles = [];
  for (let i = 0; i < POOL_PARTICLES; i += 1) {
    particles.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 2, color: '#fff' });
  }
  const popups = [];
  for (let i = 0; i < POOL_POPUPS; i += 1) popups.push({ active: false, x: 0, y: 0, text: '', life: 0, color: '#fff' });
  const motes = [];
  for (let i = 0; i < MOTES; i += 1) {
    motes.push({
      x: random() * FIELD.width, y: random() * FIELD.height,
      drift: 8 + random() * 18, size: 1 + random() * 2.4, phase: random() * Math.PI * 2,
    });
  }

  const state = {
    player, enemies, bolts, spores, pickups, particles, popups, motes,
    score: 0, lives: LIVES, wave: 1, elapsed: 0,
    comboChain: 0, comboTimer: 0, comboMult: 1, bestCombo: 1,
    kills: 0, orbs: 0, nearMisses: 0,
    waveState: 'fight', waveTimer: 0, spawnTimer: 0, spawnQueue: 0, orbTimer: ORB.interval,
    bossActive: false, banner: '', bannerSub: '', bannerTimer: 0,
    shake: 0, flashRed: 0, deathReason: '',
    titleTime: 0,
  };

  function reset() {
    random = createRandom(seed);
    player.x = FIELD.width * 0.3;
    player.y = FIELD.height * 0.55;
    player.vx = 0;
    player.vy = 0;
    player.invulnerable = 0;
    player.dashTime = 0;
    player.dashCooldown = 0;
    player.fireTimer = 0;
    player.spreadTimer = 0;
    player.facing = 1;
    for (const e of enemies) e.active = false;
    for (const b of bolts) b.active = false;
    for (const s of spores) s.active = false;
    for (const p of pickups) p.active = false;
    for (const p of particles) p.active = false;
    for (const p of popups) p.active = false;
    state.score = 0;
    state.lives = LIVES;
    state.wave = 1;
    state.elapsed = 0;
    state.comboChain = 0;
    state.comboTimer = 0;
    state.comboMult = 1;
    state.bestCombo = 1;
    state.kills = 0;
    state.orbs = 0;
    state.nearMisses = 0;
    state.bossActive = false;
    state.shake = 0;
    state.flashRed = 0;
    state.deathReason = '';
    state.orbTimer = ORB.interval;
    startWave(1);
  }

  function startWave(n) {
    state.wave = n;
    state.waveState = 'fight';
    state.spawnQueue = WAVE.baseBudget + WAVE.budgetPerWave * (n - 1);
    state.spawnTimer = 0.6;
    state.banner = `WAVE ${n}`;
    state.bannerSub = n % 3 === 0 ? 'Something huge stirs in the dark…' : n === 1 ? 'Gather moonpetals. Dodge the thorns.' : 'The grove grows hungrier.';
    state.bannerTimer = 2.0;
    if (n % 3 === 0) spawnBoss();
  }

  function free(pool) {
    for (let i = 0; i < pool.length; i += 1) if (!pool[i].active) return pool[i];
    return null;
  }

  function burst(x, y, count, color, speed) {
    for (let i = 0; i < count; i += 1) {
      const p = free(particles);
      if (!p) return;
      const angle = random() * Math.PI * 2;
      const velocity = (0.3 + random() * 0.7) * speed;
      p.active = true;
      p.x = x;
      p.y = y;
      p.vx = Math.cos(angle) * velocity;
      p.vy = Math.sin(angle) * velocity;
      p.maxLife = 0.4 + random() * 0.5;
      p.life = p.maxLife;
      p.size = 2 + random() * 4;
      p.color = color;
    }
  }

  function popup(x, y, text, color) {
    const p = free(popups);
    if (!p) return;
    p.active = true;
    p.x = x;
    p.y = y;
    p.text = text;
    p.life = 0.95;
    p.color = color;
  }

  function spawnWasp() {
    const e = free(enemies);
    if (!e) return;
    const fromLeft = random() < 0.5;
    e.active = true;
    e.kind = KIND_WASP;
    e.width = WASP.width;
    e.height = WASP.height;
    e.hp = 1;
    e.speed = WASP.speed + WASP.speedPerWave * (state.wave - 1) + random() * 40;
    e.fromLeft = fromLeft;
    e.x = fromLeft ? -e.width : FIELD.width;
    e.baseY = 90 + random() * (FIELD.height - 200);
    e.y = e.baseY;
    e.phase = random() * Math.PI * 2;
    e.flash = 0;
    e.nearMissed = false;
  }

  function spawnBat() {
    const e = free(enemies);
    if (!e) return;
    e.active = true;
    e.kind = KIND_BAT;
    e.width = BAT.width;
    e.height = BAT.height;
    e.hp = 1;
    e.speed = BAT.speed + BAT.speedPerWave * (state.wave - 1) + random() * 30;
    e.x = 80 + random() * (FIELD.width - 160);
    e.y = -e.height;
    e.baseY = 0;
    e.phase = random() * Math.PI * 2;
    e.dive = false;
    e.flash = 0;
    e.nearMissed = false;
  }

  function spawnBoss() {
    const e = free(enemies);
    if (!e) return;
    e.active = true;
    e.kind = KIND_BOSS;
    e.width = BOSS.width;
    e.height = BOSS.height;
    e.hp = BOSS.hp + BOSS.hpPerWave * (state.wave / 3 - 1);
    e.speed = BOSS.speed;
    e.x = (FIELD.width - e.width) / 2;
    e.y = -e.height;
    e.baseY = 120;
    e.phase = 0;
    e.spitTimer = 2.0;
    e.flash = 0;
    e.nearMissed = true;
    state.bossActive = true;
  }

  function spawnOrb(x, y) {
    const p = free(pickups);
    if (!p) return;
    p.active = true;
    p.kind = KIND_ORB;
    p.width = ORB.size;
    p.height = ORB.size;
    p.x = x !== undefined ? x : 40 + random() * (FIELD.width - 80);
    p.y = y !== undefined ? y : -ORB.size;
    p.fall = ORB.fallSpeed;
    p.sway = random() * Math.PI * 2;
  }

  function spawnPickup(kind, x, y) {
    const p = free(pickups);
    if (!p) return;
    p.active = true;
    p.kind = kind;
    p.width = kind === KIND_LANTERN ? LANTERN.size : HEART.size;
    p.height = p.width;
    p.x = x;
    p.y = y;
    p.fall = kind === KIND_LANTERN ? LANTERN.fallSpeed : HEART.fallSpeed;
    p.sway = random() * Math.PI * 2;
  }

  function dropLoot(x, y) {
    const roll = random();
    if (roll < 0.14) spawnOrb(x, y);
    else if (roll < 0.2 && player.spreadTimer <= 0) spawnPickup(KIND_LANTERN, x, y);
    else if (roll < 0.24 && state.lives < MAX_LIVES) spawnPickup(KIND_HEART, x, y);
  }

  function chainScore(base) {
    state.comboChain += 1;
    state.comboTimer = COMBO.window;
    state.comboMult = Math.min(COMBO.max, 1 + Math.floor(state.comboChain / 3));
    if (state.comboMult > state.bestCombo) state.bestCombo = state.comboMult;
    return base * state.comboMult;
  }

  function nearestEnemy() {
    const moth = centre(player);
    let best = null;
    let bestDistance = 560;
    for (const e of enemies) {
      if (!e.active) continue;
      const c = centre(e);
      const distance = Math.hypot(c.x - moth.x, c.y - moth.y);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = e;
      }
    }
    return best;
  }

  function fireBolt(angle) {
    const b = free(bolts);
    if (!b) return;
    const moth = centre(player);
    b.active = true;
    b.x = moth.x - 3;
    b.y = moth.y - 3;
    b.vx = Math.cos(angle) * MOTH.boltSpeed;
    b.vy = Math.sin(angle) * MOTH.boltSpeed;
  }

  function fire() {
    const target = nearestEnemy();
    const moth = centre(player);
    let angle;
    if (target) {
      const c = centre(target);
      angle = Math.atan2(c.y - moth.y, c.x - moth.x);
    } else {
      angle = player.facing >= 0 ? 0 : Math.PI;
    }
    if (player.spreadTimer > 0) {
      fireBolt(angle - 0.24);
      fireBolt(angle);
      fireBolt(angle + 0.24);
    } else {
      fireBolt(angle);
    }
  }

  function killEnemy(e, events) {
    e.active = false;
    state.kills += 1;
    const gained = chainScore(e.kind === KIND_BOSS ? BOSS.points : e.kind === KIND_BAT ? BAT.points : WASP.points);
    state.score += gained;
    const c = centre(e);
    const color = e.kind === KIND_BOSS ? '#8dff5f' : e.kind === KIND_BAT ? '#b07cff' : '#ff5fd2';
    burst(c.x, c.y, e.kind === KIND_BOSS ? 60 : 22, color, 260);
    popup(c.x, c.y - 10, `+${gained}${state.comboMult > 1 ? ` x${state.comboMult}` : ''}`, color);
    dropLoot(c.x, c.y);
    if (e.kind === KIND_BOSS) {
      state.bossActive = false;
      spawnOrb(c.x - 60, c.y);
      spawnOrb(c.x + 60, c.y);
      spawnPickup(KIND_LANTERN, c.x, c.y - 40);
      return events | EVENT_BOSSKILL;
    }
    return events | EVENT_KILL;
  }

  function hurtPlayer(reason, events) {
    if (player.invulnerable > 0 || player.dashTime > 0) return events;
    state.lives -= 1;
    player.invulnerable = MOTH.invulnerable;
    state.shake = 0.55;
    state.flashRed = 0.5;
    state.deathReason = reason;
    state.comboChain = 0;
    state.comboMult = 1;
    burst(player.x + player.width / 2, player.y + player.height / 2, 26, '#ff5a6e', 300);
    if (state.lives <= 0) return events | EVENT_HIT | EVENT_OVER;
    return events | EVENT_HIT;
  }

  function stepPlayer(dt, steer, firing, dash) {
    if (dash && player.dashCooldown <= 0 && (steer.x !== 0 || steer.y !== 0)) {
      player.dashTime = MOTH.dashTime;
      player.dashCooldown = MOTH.dashCooldown;
      player.dashX = steer.x;
      player.dashY = steer.y;
      state.shake = Math.max(state.shake, 0.12);
    }
    if (player.dashCooldown > 0) player.dashCooldown -= dt;
    if (player.dashTime > 0) {
      player.dashTime -= dt;
      player.vx = player.dashX * MOTH.dashSpeed;
      player.vy = player.dashY * MOTH.dashSpeed;
    } else {
      player.vx += steer.x * MOTH.accel * dt;
      player.vy += steer.y * MOTH.accel * dt;
      const damp = Math.max(0, 1 - MOTH.friction * dt);
      player.vx *= damp;
      player.vy *= damp;
      const speed = Math.hypot(player.vx, player.vy);
      if (speed > MOTH.speed) {
        player.vx = (player.vx / speed) * MOTH.speed;
        player.vy = (player.vy / speed) * MOTH.speed;
      }
    }
    player.x = Math.min(FIELD.width - player.width - 8, Math.max(8, player.x + player.vx * dt));
    player.y = Math.min(FIELD.height - player.height - 8, Math.max(64, player.y + player.vy * dt));
    if (steer.x !== 0) player.facing = steer.x > 0 ? 1 : -1;
    player.wingPhase += dt * 14;
    if (player.invulnerable > 0) player.invulnerable -= dt;
    if (player.spreadTimer > 0) player.spreadTimer -= dt;

    player.fireTimer -= dt;
    if (firing && player.fireTimer <= 0) {
      fire();
      player.fireTimer = MOTH.fireInterval;
    }
  }

  function stepEnemies(dt, harmless) {
    const moth = centre(player);
    for (const e of enemies) {
      if (!e.active) continue;
      e.phase += dt;
      if (e.flash > 0) e.flash -= dt;
      if (e.kind === KIND_WASP) {
        e.x += (e.fromLeft ? 1 : -1) * e.speed * dt;
        e.y = e.baseY + Math.sin(e.phase * WASP.sineFreq) * WASP.sineAmp;
        if (e.x < -e.width - 20 || e.x > FIELD.width + 20) e.active = false;
      } else if (e.kind === KIND_BAT) {
        if (!e.dive) {
          e.y += e.speed * dt;
          e.x += Math.sin(e.phase * 3) * 40 * dt;
          if (Math.hypot(centre(e).x - moth.x, centre(e).y - moth.y) < 280) e.dive = true;
        } else {
          const c = centre(e);
          const dx = moth.x - c.x;
          const dy = moth.y - c.y;
          const distance = Math.hypot(dx, dy) || 1;
          e.x += (dx / distance) * BAT.diveSpeed * dt;
          e.y += (dy / distance) * BAT.diveSpeed * dt;
        }
        if (e.y > FIELD.height + 40) e.active = false;
      } else {
        // The gloomshroom drifts down to its perch, sways, and spits spores at the moth.
        if (e.y < e.baseY) e.y += e.speed * dt;
        e.x = (FIELD.width - e.width) / 2 + Math.sin(e.phase * 0.7) * 220;
        e.spitTimer -= dt;
        if (e.spitTimer <= 0 && e.y >= e.baseY - 4) {
          e.spitTimer = BOSS.spitInterval;
          const s = free(spores);
          if (s) {
            const c = centre(e);
            const dx = moth.x - c.x;
            const dy = moth.y - c.y;
            const distance = Math.hypot(dx, dy) || 1;
            s.active = true;
            s.x = c.x;
            s.y = c.y + 60;
            s.vx = (dx / distance) * BOSS.sporeSpeed;
            s.vy = (dy / distance) * BOSS.sporeSpeed;
          }
        }
      }
      // A close pass that does not touch pays for the risk (never on the title screen,
      // where nothing scores).
      if (!harmless && !e.nearMissed && e.kind !== KIND_BOSS) {
        const c = centre(e);
        const distance = Math.hypot(c.x - moth.x, c.y - moth.y);
        if (distance < COMBO.nearMissRadius + 26) {
          e.nearMissed = true;
          state.nearMisses += 1;
          state.score += COMBO.nearMissPoints;
          popup(moth.x, moth.y - 24, `CLOSE! +${COMBO.nearMissPoints}`, '#7fe7ff');
        }
      }
    }
  }

  function stepBolts(dt) {
    for (const b of bolts) {
      if (!b.active) continue;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.x < -20 || b.x > FIELD.width + 20 || b.y < -20 || b.y > FIELD.height + 20) b.active = false;
    }
    for (const s of spores) {
      if (!s.active) continue;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (s.x < -20 || s.x > FIELD.width + 20 || s.y < -20 || s.y > FIELD.height + 20) s.active = false;
    }
  }

  function stepPickups(dt) {
    for (const p of pickups) {
      if (!p.active) continue;
      p.sway += dt;
      p.y += p.fall * dt;
      p.x += Math.sin(p.sway * 2) * 12 * dt;
      if (p.y > FIELD.height + 30) p.active = false;
    }
  }

  function stepParticles(dt) {
    for (const p of particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.96;
      p.vy *= 0.96;
    }
    for (const p of popups) {
      if (!p.active) continue;
      p.life -= dt;
      p.y -= 34 * dt;
      if (p.life <= 0) p.active = false;
    }
    for (const m of motes) {
      m.x += m.drift * dt * 0.4;
      m.y -= m.drift * dt * 0.25;
      m.phase += dt;
      if (m.x > FIELD.width + 4) m.x = -4;
      if (m.y < -4) m.y = FIELD.height + 4;
    }
  }

  function collide(events) {
    // Bolts against enemies.
    for (const b of bolts) {
      if (!b.active) continue;
      for (const e of enemies) {
        if (!e.active) continue;
        if (b.x > e.x - 4 && b.x < e.x + e.width + 4 && b.y > e.y - 4 && b.y < e.y + e.height + 4) {
          b.active = false;
          e.hp -= 1;
          e.flash = 0.12;
          const c = centre(e);
          burst(b.x, b.y, 5, '#ffe9a8', 140);
          if (e.hp <= 0) events = killEnemy(e, events);
          break;
        }
      }
    }
    // Enemies and spores against the moth.
    for (const e of enemies) {
      if (!e.active) continue;
      if (overlaps(e, player)) {
        if (e.kind === KIND_WASP) {
          events = hurtPlayer('Stung by a thornwasp!', events);
          e.active = false;
          burst(centre(e).x, centre(e).y, 14, '#ff5fd2', 200);
        } else if (e.kind === KIND_BAT) {
          events = hurtPlayer('Snatched by a sporebat!', events);
          e.active = false;
          burst(centre(e).x, centre(e).y, 14, '#b07cff', 200);
        } else {
          events = hurtPlayer('Crushed by the Gloomshroom!', events);
          player.vy = 320;
        }
        if (events & EVENT_OVER) return events;
      }
    }
    for (const s of spores) {
      if (!s.active) continue;
      if (s.x > player.x - 6 && s.x < player.x + player.width + 6 && s.y > player.y - 6 && s.y < player.y + player.height + 6) {
        s.active = false;
        events = hurtPlayer('Caught in a spore cloud!', events);
        if (events & EVENT_OVER) return events;
      }
    }
    // Pickups against the moth.
    for (const p of pickups) {
      if (!p.active) continue;
      if (overlaps(p, player)) {
        p.active = false;
        const c = centre(p);
        if (p.kind === KIND_ORB) {
          state.orbs += 1;
          const gained = chainScore(ORB.points);
          state.score += gained;
          burst(c.x, c.y, 10, '#7fe7ff', 160);
          events |= EVENT_ORB;
        } else if (p.kind === KIND_LANTERN) {
          player.spreadTimer = LANTERN.spreadSeconds;
          popup(c.x, c.y - 10, 'LANTERN! Triple light!', '#ffc46b');
          burst(c.x, c.y, 18, '#ffc46b', 200);
          events |= EVENT_POWERUP;
        } else {
          state.lives = Math.min(MAX_LIVES, state.lives + 1);
          popup(c.x, c.y - 10, '+1 LIFE', '#8dff5f');
          burst(c.x, c.y, 18, '#8dff5f', 200);
          events |= EVENT_HEART;
        }
      }
    }
    return events;
  }

  function stepWaves(dt) {
    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) {
        state.comboChain = 0;
        state.comboMult = 1;
      }
    }
    if (state.bannerTimer > 0) state.bannerTimer -= dt;
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 1.8);
    if (state.flashRed > 0) state.flashRed = Math.max(0, state.flashRed - dt * 1.4);

    state.orbTimer -= dt;
    if (state.orbTimer <= 0) {
      spawnOrb();
      state.orbTimer = ORB.interval + random() * 0.7;
    }

    if (state.waveState === 'fight') {
      if (state.spawnQueue > 0) {
        state.spawnTimer -= dt;
        if (state.spawnTimer <= 0) {
          state.spawnQueue -= 1;
          if (state.wave === 1 || random() < 0.62) spawnWasp();
          else spawnBat();
          const interval = Math.max(WAVE.minInterval, WAVE.spawnInterval * (0.94 ** (state.wave - 1)));
          state.spawnTimer = interval + random() * 0.25;
        }
      } else {
        let anyEnemy = false;
        for (const e of enemies) if (e.active) anyEnemy = true;
        if (!anyEnemy) {
          const bonus = WAVE.clearBonus * state.wave;
          state.score += bonus;
          state.waveState = 'breather';
          state.waveTimer = WAVE.breather;
          state.banner = `WAVE ${state.wave} CLEAR!`;
          state.bannerSub = `Bonus +${bonus}`;
          state.bannerTimer = WAVE.breather;
          return EVENT_WAVE;
        }
      }
    } else {
      state.waveTimer -= dt;
      if (state.waveTimer <= 0) startWave(state.wave + 1);
    }
    return 0;
  }

  /**
   * One fixed step. `steer` is a unit vector, `firing` holds the light bolts, `dash`
   * is a one-frame dash request. With `harmless` set (the title screen's backdrop) the
   * grove drifts and the moth circles, but nothing touches the player and nothing scores.
   */
  function step(dt, steer, firing, dash, harmless) {
    state.elapsed += dt;
    stepParticles(dt);
    if (harmless) {
      state.titleTime += dt;
      player.x = FIELD.width * 0.5 + Math.cos(state.titleTime * 0.5) * 260 - player.width / 2;
      player.y = FIELD.height * 0.52 + Math.sin(state.titleTime * 0.8) * 70 - player.height / 2;
      player.wingPhase += dt * 14;
      state.orbTimer -= dt;
      if (state.orbTimer <= 0) {
        spawnOrb();
        state.orbTimer = ORB.interval + random() * 0.7;
      }
      if (random() < dt * 0.5) spawnWasp();
      stepEnemies(dt, true);
      stepPickups(dt);
      return 0;
    }
    let events = 0;
    if (dash) events |= EVENT_DASH;
    stepPlayer(dt, steer, firing, dash);
    stepEnemies(dt, false);
    stepBolts(dt);
    stepPickups(dt);
    events |= stepWaves(dt);
    events = collide(events);
    return events;
  }

  reset();
  return { state, reset, step };
}
