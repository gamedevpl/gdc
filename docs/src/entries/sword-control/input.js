import { clamp } from '../../gl-utils.js';

function dead(value = 0) {
  return Math.sign(value) * clamp((Math.abs(value) - 0.16) / 0.84, 0, 1);
}

// A standard twin-stick pad or a two-axis joystick. Use only a pad which
// has actually moved, so leaving it plugged in never steals the mouse.
export function readPad(pad) {
  if (!pad) return {};
  const b = (i) => !!pad.buttons[i]?.pressed;
  const dual = pad.mapping === 'standard' || pad.axes.length >= 4;
  if (!dual) {
    return {
      dir: dead(pad.axes[0]) || dead(pad.axes[1]) ? [dead(pad.axes[0]), -dead(pad.axes[1])] : null,
      jump: b(0),
      stow: b(1),
      start: b(2),
      block: b(3),
      extend: b(4),
      x: Number(b(15)) - Number(b(14)),
      z: Number(b(12)) - Number(b(13)),
    };
  }
  const rx = dead(pad.axes[2]),
    ry = -dead(pad.axes[3]);
  return {
    turn: Number(b(15)) - Number(b(14)),
    x: dead(pad.axes[0]),
    z: -dead(pad.axes[1]),
    dir: rx || ry ? [rx, ry] : null,
    block: b(4) || b(6),
    extend: b(5) || b(7),
    attack: b(0),
    start: b(9),
    off: b(2),
    jump: b(1),
    stow: b(3),
  };
}
// Keep press/release edges until the next physics step. A tap can fit
// between two frames. Releasing an aerial press must never launch again.
export class JumpInput {
  held = new Set();
  primed = false;
  jump = false;
  flip = false;
  crouched = false;

  press(source, airborne) {
    this.held.add(source);
    if (this.held.size !== 1) return;
    if (airborne || this.jump) this.flip = true;
    else {
      this.crouched = false;
      this.primed = true;
    }
  }
  release(source, cancelled = false) {
    if (!this.held.delete(source) || this.held.size) return;
    if (this.primed && !cancelled) this.jump = true;
    this.primed = false;
  }
  consume() {
    const edges = { jump: this.jump, flip: this.flip };
    this.jump = this.flip = false;
    return edges;
  }
}

// Physical keys only. Keep the same input path as the real keypad, including
// simultaneous presses, dual-arm selection and the three Arcade blocks.
const common = {
  KeyN: 'Numpad0',
  Slash: 'NumpadDivide',
  Semicolon: 'KeyK',
  KeyY: 'KeyL',
};
function grid(codes, extra = {}) {
  const keys = {};
  codes.forEach((code, i) => {
    keys[code] = 'Numpad' + '789456123'[i];
  });
  return { ...keys, ...common, ...extra };
}
export const layouts = {
  right: grid(['KeyU', 'KeyI', 'KeyO', 'KeyJ', 'KeyK', 'KeyL', 'KeyM', 'Comma', 'Period']),
  left: grid(['KeyQ', 'KeyW', 'KeyE', 'KeyA', 'KeyS', 'KeyD', 'KeyZ', 'KeyX', 'KeyC'], {
    ArrowUp: 'KeyW',
    ArrowDown: 'KeyS',
    ArrowLeft: 'KeyA',
    ArrowRight: 'KeyD',
    Comma: 'KeyQ',
    Period: 'KeyE',
    KeyJ: 'KeyQ',
    KeyL: 'KeyE',
    KeyI: 'KeyC',
    KeyO: 'KeyX',
    KeyK: 'KeyZ',
  }),
  digits: grid(['Digit7', 'Digit8', 'Digit9', 'KeyU', 'KeyI', 'KeyO', 'KeyJ', 'KeyK', 'KeyL']),
  pad: {},
};
export function keyboardLayout(preference, mac, detected) {
  if (Object.hasOwn(layouts, preference)) return preference;
  return mac && !detected ? 'right' : 'pad';
}

// Map each physical press once, never recursively. On the left layout
// W means Numpad8 but ArrowUp still drives the original W action.
export function laptopHeld(keys, layout) {
  const mapped = new Set();
  for (const code of keys) mapped.add(layouts[layout][code] ?? code);
  return mapped;
}

// A continuous run of held keypad keys belongs to the hand selected
// by its first key. Set iteration order also makes the newest key win.
export function keypad(keys, dual, owner) {
  let dir = null;
  for (const key of keys) {
    if (!/^Numpad[1-9]$/.test(key)) continue;
    const i = Number(key.slice(-1)) - 1;
    owner ??= dual && i % 3 === 0 ? 'left' : 'right';
    dir = i === 4 ? [0, -1] : [(i % 3) - 1, Math.floor(i / 3) - 1];
  }
  return { dir, owner: dir ? owner : null };
}

export function armTarget(cursor, e, layout, w, h, relative) {
  const radius = layout.span * 0.36 * (e.type === 'touch' ? 0.7 : 1);
  const x = relative ? cursor[0] + (e.dx || 0) / radius : (e.x - layout.cx * w) / radius;
  const y = relative ? cursor[1] - (e.dy || 0) / radius : (layout.cy * h - e.y) / radius;
  return [clamp(x, -1, 1), clamp(y, -1, 1)];
}
export function armTrack(replay) {
  const commands = replay.tape.slice(Math.max(0, replay.frame - 120), replay.frame);
  const start = commands.findLastIndex((c) => c.arcade) + 1;
  return commands
    .slice(start)
    .map((command) => command.rival ?? command)
    .map(({ aim, off, extend, block, level, roll }) => ({
      aim,
      off,
      extend,
      block,
      level,
      ...(roll === undefined ? {} : { roll }),
    }));
}
