// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred. The generated art is painted on
// pure black, so sprites are drawn additively ('lighter'): the black vanishes into the
// grove and only the glow remains. The HUD sits on a dark band so it reads at a glance,
// even shrunk to a contact sheet: score at the top centre, wave at the top left, lives
// as little moths in the top-right corner.

import { FIELD, FONT, LIVES, PALETTE } from './config.js';
import { KIND_BAT, KIND_BOSS, KIND_HEART, KIND_LANTERN, KIND_ORB, KIND_WASP } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const LIFE_ICON = 30;
const LIFE_GAP = 6;

export function createRenderer(canvas, assets) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const fonts = new Map();
  let time = 0;

  function font(size, weight) {
    const key = `${weight || 400}:${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight || 400} ${size}px ${FONT}`);
    return fonts.get(key);
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function text(value, x, y, size, color, align, weight, glow) {
    context.font = font(size, weight);
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    if (glow) {
      context.shadowColor = glow;
      context.shadowBlur = 14;
    } else {
      context.shadowBlur = 0;
    }
    context.fillStyle = color;
    context.fillText(value, x, y);
    context.shadowBlur = 0;
  }

  function drawSprite(image, x, y, width, height, flip, squash) {
    if (!image || !image.naturalWidth) return;
    context.save();
    context.translate(x + width / 2, y + height / 2);
    if (flip) context.scale(-1, 1);
    if (squash) context.scale(1, squash);
    context.drawImage(image, -width / 2, -height / 2, width, height);
    context.restore();
  }

  function drawGlowDot(x, y, radius, color, alpha) {
    const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, color);
    gradient.addColorStop(1, 'rgba(0,0,0,0)');
    context.globalAlpha = alpha;
    context.fillStyle = gradient;
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fill();
    context.globalAlpha = 1;
  }

  function drawBackdrop(state) {
    if (!assets.bg || !assets.bg.naturalWidth) {
      context.fillStyle = PALETTE.backdrop;
      context.fillRect(0, 0, FIELD.width, FIELD.height);
      return;
    }
    // The grove is wider than the field, so it pans gently with the moth: parallax.
    const scale = 0.68;
    const width = 2048 * scale;
    const height = 1152 * scale;
    const pan = (state.player.x / FIELD.width) * (width - FIELD.width);
    context.drawImage(assets.bg, -pan, (FIELD.height - height) / 2, width, height);
    context.fillStyle = 'rgba(4, 10, 18, 0.10)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
  }

  function drawMotes(state) {
    context.globalCompositeOperation = 'lighter';
    for (const mote of state.motes) {
      const alpha = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(mote.phase * 2));
      context.globalAlpha = alpha;
      context.fillStyle = '#ffe9a8';
      context.beginPath();
      context.arc(mote.x, mote.y, mote.size, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
    context.globalCompositeOperation = 'source-over';
  }

  function drawPickups(state) {
    context.globalCompositeOperation = 'lighter';
    for (const p of state.pickups) {
      if (!p.active) continue;
      const cx = p.x + p.width / 2;
      const cy = p.y + p.height / 2;
      if (p.kind === KIND_ORB) {
        const pulse = 1 + 0.12 * Math.sin(time * 5 + p.sway);
        drawGlowDot(cx, cy, 34, 'rgba(127, 231, 255, 0.55)', 0.9);
        drawSprite(assets.orb, p.x - (p.width * pulse - p.width) / 2, p.y - (p.height * pulse - p.height) / 2, p.width * pulse, p.height * pulse, false, 0);
      } else if (p.kind === KIND_LANTERN) {
        drawGlowDot(cx, cy, 46, 'rgba(255, 196, 107, 0.6)', 0.9);
        // The lantern art is tall: draw it narrower than its square pickup box.
        drawSprite(assets.lantern, cx - p.width * 0.36, p.y, p.width * 0.72, p.height, false, 0);
      } else if (p.kind === KIND_HEART) {
        drawGlowDot(cx, cy, 40, 'rgba(141, 255, 95, 0.6)', 0.9);
        drawHeart(cx, cy, 15, '#8dff5f');
      }
    }
    context.globalCompositeOperation = 'source-over';
  }

  function drawHeart(cx, cy, size, color) {
    context.save();
    context.translate(cx, cy);
    context.scale(size / 16, size / 16);
    context.fillStyle = color;
    context.shadowColor = color;
    context.shadowBlur = 12;
    context.beginPath();
    context.moveTo(0, 5);
    context.bezierCurveTo(-11, -4, -6, -12, 0, -6);
    context.bezierCurveTo(6, -12, 11, -4, 0, 5);
    context.closePath();
    context.fill();
    context.restore();
  }

  function drawEnemies(state) {
    for (const e of state.enemies) {
      if (!e.active) continue;
      const cx = e.x + e.width / 2;
      const cy = e.y + e.height / 2;
      // A dark halo first, so the glow reads against bright foliage.
      drawGlowDot(cx, cy, e.width * 0.95, 'rgba(0, 0, 0, 0.5)', 0.85);
    }
    context.globalCompositeOperation = 'lighter';
    for (const e of state.enemies) {
      if (!e.active) continue;
      const cx = e.x + e.width / 2;
      const cy = e.y + e.height / 2;
      if (e.kind === KIND_WASP) {
        drawGlowDot(cx, cy, 40, 'rgba(255, 95, 210, 0.35)', 0.8);
        drawSprite(assets.wasp, e.x, e.y, e.width, e.height, e.fromLeft, 1);
      } else if (e.kind === KIND_BAT) {
        const flap = 1 + 0.14 * Math.sin(e.phase * 10);
        drawGlowDot(cx, cy, 48, 'rgba(176, 124, 255, 0.35)', 0.8);
        drawSprite(assets.bat, e.x, e.y, e.width, e.height, false, flap);
      } else if (e.kind === KIND_BOSS) {
        const bob = Math.sin(e.phase * 1.4) * 8;
        drawGlowDot(cx, cy + 40, 150, 'rgba(141, 255, 95, 0.3)', 0.9);
        drawSprite(assets.boss, e.x, e.y + bob, e.width, e.height, false, 0);
        // Boss health bar, right under the cap.
        const barWidth = 110;
        const ratio = Math.max(0, e.hp / 14);
        context.globalCompositeOperation = 'source-over';
        context.fillStyle = 'rgba(4, 10, 18, 0.7)';
        context.fillRect(cx - barWidth / 2, e.y + bob + e.height - 8, barWidth, 8);
        context.fillStyle = '#8dff5f';
        context.fillRect(cx - barWidth / 2, e.y + bob + e.height - 8, barWidth * ratio, 8);
        context.globalCompositeOperation = 'lighter';
      }
      if (e.flash > 0) drawGlowDot(cx, cy, e.width * 0.7, 'rgba(255,255,255,0.8)', 0.7);
    }
    context.globalCompositeOperation = 'source-over';
  }

  function drawShots(state) {
    context.globalCompositeOperation = 'lighter';
    context.lineCap = 'round';
    for (const b of state.bolts) {
      if (!b.active) continue;
      const tail = 30;
      const length = Math.hypot(b.vx, b.vy) || 1;
      const tx = b.x - (b.vx / length) * tail;
      const ty = b.y - (b.vy / length) * tail;
      context.strokeStyle = 'rgba(255, 180, 80, 0.45)';
      context.lineWidth = 9;
      context.beginPath();
      context.moveTo(tx, ty);
      context.lineTo(b.x, b.y);
      context.stroke();
      context.strokeStyle = '#ffe9a8';
      context.lineWidth = 4;
      context.beginPath();
      context.moveTo(tx, ty);
      context.lineTo(b.x, b.y);
      context.stroke();
      drawGlowDot(b.x, b.y, 14, 'rgba(255, 214, 110, 0.8)', 0.9);
    }
    for (const s of state.spores) {
      if (!s.active) continue;
      drawGlowDot(s.x, s.y, 16, 'rgba(141, 255, 95, 0.85)', 0.9);
      context.fillStyle = '#d6ffb0';
      context.beginPath();
      context.arc(s.x, s.y, 4, 0, Math.PI * 2);
      context.fill();
    }
    context.globalCompositeOperation = 'source-over';
  }

  function drawMoth(state) {
    const player = state.player;
    if (player.invulnerable > 0 && Math.floor(player.invulnerable * 12) % 2 === 0) return;
    const cx = player.x + player.width / 2;
    const cy = player.y + player.height / 2;
    const flap = 1 + 0.08 * Math.sin(player.wingPhase);
    const tilt = Math.max(-0.25, Math.min(0.25, player.vy * 0.0006));
    // A dark halo first, so the hero reads against bright foliage.
    drawGlowDot(cx, cy, 150, 'rgba(0, 0, 0, 0.65)', 0.9);
    context.globalCompositeOperation = 'lighter';
    drawGlowDot(cx, cy, 110, 'rgba(255, 196, 107, 0.5)', 0.85);
    // The hero draws larger than its hitbox: bold on screen, fair in the rules.
    const visualWidth = player.width * 1.35;
    const visualHeight = player.height * 1.35;
    context.save();
    context.translate(cx, cy);
    context.rotate(tilt);
    context.scale(player.facing, flap);
    if (assets.moth && assets.moth.naturalWidth) {
      context.drawImage(assets.moth, -visualWidth / 2, -visualHeight / 2, visualWidth, visualHeight);
    }
    context.restore();
    context.globalCompositeOperation = 'source-over';
    // Dash cooldown: a thin gold arc under the moth while it recharges.
    if (player.dashCooldown > 0) {
      const ratio = 1 - player.dashCooldown / 1.1;
      context.strokeStyle = 'rgba(255, 196, 107, 0.85)';
      context.lineWidth = 4;
      context.beginPath();
      context.arc(cx, cy + 44, 16, -Math.PI / 2, -Math.PI / 2 + ratio * Math.PI * 2);
      context.stroke();
    }
  }

  function drawParticles(state) {
    context.globalCompositeOperation = 'lighter';
    for (const p of state.particles) {
      if (!p.active) continue;
      context.globalAlpha = Math.max(0, p.life / p.maxLife);
      context.fillStyle = p.color;
      context.beginPath();
      context.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
    context.globalCompositeOperation = 'source-over';
    for (const p of state.popups) {
      if (!p.active) continue;
      context.globalAlpha = Math.min(1, p.life * 2);
      text(p.text, p.x, p.y, 22, p.color, 'center', 700, p.color);
      context.globalAlpha = 1;
    }
  }

  function drawHud(state, best) {
    // Dark band so the numbers read over any foliage.
    const band = context.createLinearGradient(0, 0, 0, 68);
    band.addColorStop(0, 'rgba(4, 10, 18, 0.72)');
    band.addColorStop(1, 'rgba(4, 10, 18, 0)');
    context.fillStyle = band;
    context.fillRect(0, 0, FIELD.width, 68);

    text(`WAVE ${state.wave}`, 24, 40, 28, PALETTE.gold, 'left', 800, '#ffc46b');
    const score = String(state.score);
    text(score, FIELD.width / 2, 42, 38, PALETTE.text, 'center', 800, '#ffc46b');
    text('SCORE', FIELD.width / 2, 14, 13, PALETTE.muted, 'center', 700);
    if (state.comboMult > 1) {
      text(`COMBO x${state.comboMult}`, FIELD.width / 2, 66, 20, PALETTE.cyan, 'center', 800, '#7fe7ff');
      context.fillStyle = 'rgba(127, 231, 255, 0.35)';
      context.fillRect(FIELD.width / 2 - 50, 72, 100 * Math.max(0, state.comboTimer / 2.5), 4);
    }
    if (state.player.spreadTimer > 0) {
      text('TRIPLE LIGHT!', FIELD.width / 2 + 170, 40, 18, PALETTE.gold, 'left', 800);
    }

    // Lives: little moths in the top-right corner.
    const firstLife = FIELD.width - 24 - LIVES * (LIFE_ICON + LIFE_GAP) + LIFE_GAP;
    text('LIVES', firstLife - 12, 40, 20, PALETTE.muted, 'right', 700);
    for (let life = 0; life < LIVES; life += 1) {
      const x = firstLife + life * (LIFE_ICON + LIFE_GAP);
      if (life < state.lives) {
        if (assets.moth && assets.moth.naturalWidth) {
          context.globalAlpha = 0.95;
          context.drawImage(assets.moth, x, 18, LIFE_ICON, LIFE_ICON);
          context.globalAlpha = 1;
        } else {
          context.fillStyle = PALETTE.gold;
          context.fillRect(x, 18, LIFE_ICON, LIFE_ICON);
        }
      } else {
        context.strokeStyle = 'rgba(159, 216, 201, 0.4)';
        context.lineWidth = 2;
        context.strokeRect(x, 18, LIFE_ICON, LIFE_ICON);
      }
    }
    text(`BEST ${best}`, FIELD.width - 24, FIELD.height - 16, 16, PALETTE.muted, 'right', 600);
    text('WASD / mouse — move · SPACE / click — fire · SHIFT — dash · P — pause', 24, FIELD.height - 16, 15, PALETTE.muted, 'left', 600);
  }

  function drawBanner(state) {
    if (state.bannerTimer <= 0 || !state.banner) return;
    const alpha = Math.min(1, state.bannerTimer);
    context.globalAlpha = alpha;
    text(state.banner, FIELD.width / 2, 190, 56, PALETTE.gold, 'center', 900, '#ffc46b');
    if (state.bannerSub) text(state.bannerSub, FIELD.width / 2, 228, 22, PALETTE.text, 'center', 600);
    context.globalAlpha = 1;
  }

  function drawPanel(title, lines, prompt, accent) {
    const width = 680;
    const height = 170 + lines.length * 36 + 70;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, width, height);
    text(title, FIELD.width / 2, y + 78, 52, accent || PALETTE.text, 'center', 900, accent || undefined);
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], FIELD.width / 2, y + 132 + i * 36, 22, PALETTE.muted, 'center', 600);
    }
    text(prompt, FIELD.width / 2, y + height - 34, 24, PALETTE.gold, 'center', 700, '#ffc46b');
  }

  /** Paint one frame: the grove, then the HUD or a panel for the screen the game is on. */
  function draw(state, screen, best) {
    time += 1 / 60;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    const shakeX = state.shake > 0 ? (Math.random() * 2 - 1) * state.shake * 14 : 0;
    const shakeY = state.shake > 0 ? (Math.random() * 2 - 1) * state.shake * 14 : 0;
    context.setTransform(view.scale, 0, 0, view.scale, view.x + shakeX * view.scale, view.y + shakeY * view.scale);
    drawBackdrop(state);
    drawMotes(state);
    drawPickups(state);
    drawEnemies(state);
    drawShots(state);
    drawMoth(state);
    drawParticles(state);
    if (state.flashRed > 0) {
      context.fillStyle = `rgba(255, 40, 60, ${state.flashRed * 0.28})`;
      context.fillRect(0, 0, FIELD.width, FIELD.height);
    }
    if (screen === SCREEN_TITLE) {
      // The hero, large, over the drifting grove.
      if (assets.moth && assets.moth.naturalWidth) {
        context.globalCompositeOperation = 'lighter';
        context.drawImage(assets.moth, FIELD.width / 2 - 190, 92, 380, 300);
        context.globalCompositeOperation = 'source-over';
      }
      text('MOTHLIGHT', FIELD.width / 2, 470, 78, PALETTE.gold, 'center', 900, '#ffc46b');
      text('Keeper of the Last Lantern', FIELD.width / 2, 508, 26, PALETTE.text, 'center', 600);
      text('Gather moonpetals. Blast thornwasps and sporebats.', FIELD.width / 2, 556, 21, PALETTE.muted, 'center', 600);
      text('Graze them CLOSE for bonus points — risk feeds the combo.', FIELD.width / 2, 584, 21, PALETTE.muted, 'center', 600);
      text('WASD / arrows or mouse — move · SPACE / click — fire · SHIFT — dash', FIELD.width / 2, 624, 20, PALETTE.cyan, 'center', 700);
      if (best > 0) text(`BEST ${best}`, FIELD.width / 2, 656, 20, PALETTE.muted, 'center', 700);
      text('Press SPACE or click to begin', FIELD.width / 2, 696, 24, PALETTE.gold, 'center', 700, '#ffc46b');
      return;
    }
    drawHud(state, best);
    drawBanner(state);
    if (screen === SCREEN_PAUSED) {
      drawPanel('PAUSED', ['The grove waits for you.'], 'Press P to keep flying', PALETTE.cyan);
    } else if (screen === SCREEN_OVER) {
      const lines = [
        state.deathReason || 'The grove went dark.',
        `Wave ${state.wave} · ${state.kills} foes banished · Best combo x${state.bestCombo}`,
        `Best ${best}`,
      ];
      // A wide panel with the final score as the biggest thing on it.
      const width = 720;
      const height = 372;
      const x = (FIELD.width - width) / 2;
      const y = (FIELD.height - height) / 2;
      context.fillStyle = PALETTE.panel;
      context.fillRect(x, y, width, height);
      context.strokeStyle = PALETTE.panelEdge;
      context.lineWidth = 2;
      context.strokeRect(x, y, width, height);
      text('GAME OVER', FIELD.width / 2, y + 76, 56, PALETTE.red, 'center', 900, '#ff5a6e');
      text('FINAL SCORE', FIELD.width / 2, y + 126, 20, PALETTE.muted, 'center', 700);
      text(String(state.score), FIELD.width / 2, y + 192, 68, PALETTE.gold, 'center', 900, '#ffc46b');
      text(lines[0], FIELD.width / 2, y + 240, 22, PALETTE.text, 'center', 600);
      text(lines[1], FIELD.width / 2, y + 272, 20, PALETTE.muted, 'center', 600);
      text(lines[2], FIELD.width / 2, y + 302, 20, PALETTE.muted, 'center', 600);
      text('Press SPACE to fly again', FIELD.width / 2, y + height - 30, 24, PALETTE.gold, 'center', 700, '#ffc46b');
    }
  }

  /** Window (CSS) pixels in, playfield pixels out, through the letterbox transform. */
  function toField(clientX, clientY) {
    const ratio = window.devicePixelRatio || 1;
    return {
      x: (clientX * ratio - view.x) / view.scale,
      y: (clientY * ratio - view.y) / view.scale,
    };
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, toField };
}
