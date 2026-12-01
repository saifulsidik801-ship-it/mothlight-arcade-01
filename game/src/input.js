// Keyboard and mouse, read every frame. WASD or arrows steer the moth, Space or mouse
// button fires, Shift dashes, P pauses, M mutes, Enter/Space confirms on panels. The
// mouse also steers: holding the button pulls the moth toward the cursor while firing.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;
export const ACTION_DASH = 8;

const CONFIRM_KEYS = new Set(['Space', 'Enter']);
const PAUSE_KEYS = new Set(['KeyP', 'Escape']);
const MUTE_KEYS = new Set(['KeyM']);
const DASH_KEYS = new Set(['ShiftLeft', 'ShiftRight']);
const MOVE_KEYS = {
  KeyW: [0, -1],
  ArrowUp: [0, -1],
  KeyS: [0, 1],
  ArrowDown: [0, 1],
  KeyA: [-1, 0],
  ArrowLeft: [-1, 0],
  KeyD: [1, 0],
  ArrowRight: [1, 0],
};

export function createInput(canvas) {
  const held = new Set();
  let actions = 0;
  let mouseDown = false;
  let mouseX = 0;
  let mouseY = 0;
  let mouseSeen = false;

  function key(code, down) {
    if (CONFIRM_KEYS.has(code) || PAUSE_KEYS.has(code) || MUTE_KEYS.has(code) || DASH_KEYS.has(code) || MOVE_KEYS[code]) {
      if (down) {
        if (CONFIRM_KEYS.has(code)) actions |= ACTION_CONFIRM;
        if (PAUSE_KEYS.has(code)) actions |= ACTION_PAUSE;
        if (MUTE_KEYS.has(code)) actions |= ACTION_MUTE;
        if (DASH_KEYS.has(code)) actions |= ACTION_DASH;
        held.add(code);
      } else {
        held.delete(code);
      }
    }
  }

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    key(event.code, true);
    if (MOVE_KEYS[event.code] || event.code === 'Space') event.preventDefault();
  });
  window.addEventListener('keyup', (event) => key(event.code, false));
  canvas.addEventListener('pointerdown', (event) => {
    mouseDown = true;
    mouseX = event.clientX;
    mouseY = event.clientY;
    mouseSeen = true;
    actions |= ACTION_CONFIRM;
  });
  window.addEventListener('pointerup', () => {
    mouseDown = false;
  });
  window.addEventListener('pointermove', (event) => {
    mouseX = event.clientX;
    mouseY = event.clientY;
    mouseSeen = true;
  });

  /** The steering vector this frame: keys first, mouse pull when the button is held. */
  function steer(mothX, mothY, toField) {
    let x = 0;
    let y = 0;
    for (const code of held) {
      const move = MOVE_KEYS[code];
      if (move) {
        x += move[0];
        y += move[1];
      }
    }
    if (x !== 0 || y !== 0) {
      const length = Math.hypot(x, y);
      return { x: x / length, y: y / length, firing: held.has('Space') || mouseDown };
    }
    if (mouseDown && mouseSeen) {
      const target = toField(mouseX, mouseY);
      const dx = target.x - mothX;
      const dy = target.y - mothY;
      const distance = Math.hypot(dx, dy);
      if (distance > 6) return { x: dx / distance, y: dy / distance, firing: true };
    }
    return { x: 0, y: 0, firing: held.has('Space') || mouseDown };
  }

  function takeActions() {
    const taken = actions;
    actions = 0;
    return taken;
  }

  return { steer, takeActions };
}
