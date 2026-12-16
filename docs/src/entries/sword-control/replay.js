import { createGame, advance, trigger, setMode, STEP } from './model.js';

import { defaults, shieldDuel } from './equipment.js';

// Record commands, not poses. Playing a tape with other equipment runs the
// identical sequence of inputs through a fresh simulation, including hit stop.
export function simulate(game, command) {
  setMode(game, command.arcade);
  game.locked = command.locked;
  game.aim = command.aim;
  if (command.attack !== null) trigger(game, command.attack);
  advance(game, STEP, command);
}

// A short manual exercise. Every collision, motor response and sound
// follows from the same commands as a live round.
export function exampleTape() {
  return Array.from({ length: 812 }, (_, i) => ({
    arcade: false,
    locked: true,
    attack: null,
    aim: [Math.floor(i / 78) % 2 ? -1 : 1, 0],
    // Follow the rival after the first recovery step.
    z: i >= 140 && i < 164 ? 1 : 0,
    off: [0, 0],
  }));
}

// The continuous take from the arena film. These are control changes at 120 Hz.
// The second jump, wrist roll and manual turn overlap. All hits are simulated.
function comboTape() {
  const aim = [
    [0, -1, 0],
    [157, 1, -0.75],
    [181, -1, -0.75],
    [215, 1, 0.2],
    [251, 1, 0.3],
    [282, -1, 0.2],
    [310, -1, 0.33],
    [423, 0.7, 0.3],
  ];
  return Array.from({ length: 452 + landingTicks }, (_, i) => {
    const [, x, y] = aim.findLast(([at]) => i >= at);
    const during = (a, b) => i >= a && i < b;
    const leap = during(142, 161);
    const step = during(272, 301);
    const spin = i >= 310;
    return {
      arcade: false,
      attack: null,
      aim: [x, y],
      locked: !(leap || step || spin),
      turn: leap ? 1 : step || spin ? -1 : 0,
      x: leap || step || during(331, 383) ? 1 : 0,
      z: leap || step ? 1 : i === 416 ? -1 : 0,
      quick: leap || spin,
      extend: during(149, 181) || during(206, 251) || i >= 274,
      crouch: during(310, 403),
      jump: i === 142 || i === 403,
      flip: i === 416,
      roll: spin ? Math.PI / 2 : 0,
    };
  });
}

// The return bout records both sets of controls. Input windows are half-open
// simulation ticks at 120 Hz. No hits, health changes or poses are keyed here.
function counterTape() {
  const sword = [
    [0, 0.13, 0.74],
    [46, -1, 0.33],
    [81, 0.13, 0.74],
    [88, 1, -0.4],
    [179, 0.13, 0.74],
    [182, -0.8, 0.4],
    [253, 0.13, 0.74],
    [261, 1, 0.4],
    [323, 0.13, 0.74],
    [329, 1, 0.4],
  ];
  const hatchet = [
    [0, 1, 0.1],
    [53, -1, 0.4],
    [81, 1, 0.55],
    [152, -1, -0.2],
    [179, 1, 0.85],
    [223, -1, -0.54],
    [253, -1, 0.55],
    [292, 1, -0.85],
    [323, 1, 0],
    [379, -1, 0.12],
  ];
  // Start, end, sideways and forward input.
  const warriorSteps = [
    [88, 112, 1, 0],
    [182, 205, -1, -1],
    [329, 338, 0, 1],
  ];
  const boarSteps = [
    [126, 158, 1, 1],
    [213, 229, -1, 1],
    [285, 299, 1, 1],
    [367, 393, 1, 1],
  ];
  return Array.from({ length: 391 + landingTicks }, (_, i) => {
    const during = (a, b) => i >= a && i < b;
    const aim = (keys) => keys.findLast(([at]) => i >= at).slice(1);
    const step = (windows) => {
      const current = windows.find(([start, end]) => during(start, end));
      return current ? { x: current[2], z: current[3] } : {};
    };
    return {
      locked: true,
      arcade: false,
      attack: null,
      aim: aim(sword),
      ...step(warriorSteps),
      rival: {
        aim: aim(hatchet),
        ...step(boarSteps),
        quick: i >= 81,
        extend:
          during(46, 81) || during(145, 179) || during(216, 253) || during(285, 323) || during(372, 408),
      },
    };
  });
}

export const examples = {
  1: { pl: 'Pojedynek', en: 'Duel' },
  combo: { pl: 'Cztery cięcia i salto', en: 'Four cuts and a flip' },
  counter: { pl: 'Kontra człeko-dzika', en: 'Boar counter' },
  finish: { pl: 'Finał · MP4', en: 'Finish · MP4' },
  edge: { pl: 'Miecz · ostrze', en: 'Sword · edge' },
  flat: { pl: 'Miecz · płaz', en: 'Sword · flat' },
  blade: { pl: 'Siekiera · ostrze', en: 'Hatchet · edge' },
  back: { pl: 'Siekiera · obuch', en: 'Hatchet · poll' },
  press: { pl: 'Docisk', en: 'Pressure' },
  jump: { pl: 'Skok i salto', en: 'Jump and flip' },
  spin: { pl: 'Salto bez ruchu ręką', en: 'Flip with fixed arm input' },
  hop: { pl: 'Jedna noga', en: 'One leg' },
  steel: { pl: 'Stal o stal', en: 'Steel on steel' },
  shield: { pl: 'Stal o tarczę', en: 'Steel on shield' },
  shields: { pl: 'Tarcza o tarczę', en: 'Shield on shield' },
};
export const isFlipDemo = (id) => id === 'jump' || id === 'spin' || id === 'combo';
export const comparesBalance = (id) => ['edge', 'flat', 'blade', 'back'].includes(id);
export function example(id = '1') {
  if (!Object.hasOwn(examples, id)) return null;
  const gear = { ...(id === 'combo' || id === 'counter' ? defaults : shieldDuel) };
  let tape;
  if (id === 'counter') {
    tape = counterTape();
  } else if (id === 'combo') {
    tape = comboTape();
  } else if (id === 'finish') {
    tape = Array.from({ length: 240 + landingTicks }, (_, i) => ({
      arcade: true,
      locked: true,
      aim: [0.88, 0.04],
      attack: i % 100 === 0 ? 0.23 : null,
    }));
  } else if (id === '1') {
    tape = exampleTape();
  } else {
    gear.guard = id === 'shield' || id === 'shields';
    if (id === 'steel' || id === 'press' || id === 'jump') gear.enemy = 'long';
    const axe = id === 'blade' || id === 'back';
    const compare = comparesBalance(id);
    if (axe) gear.weapon = 'hatchet';
    if (compare) gear.enemy = 'hatchet';
    const arcade = id === 'shield' || id === 'hop';
    const length = compare
      ? 258
      : isFlipDemo(id)
        ? 236
        : { hop: 475, press: 448, shield: 175, shields: 200, steel: 188 }[id];
    tape = Array.from({ length }, (_, i) => {
      const cmd = { locked: true, arcade, attack: null, aim: [0.13, 0.74] };
      if (compare) {
        cmd.roll = id === 'flat' ? Math.PI / 2 : id === 'back' ? Math.PI : 0;
        // Both views in a pair use the same path and footing.
        cmd.aim = [i < 54 ? 1 : -1, axe ? -0.28 : -0.24];
        cmd.z = axe && i >= 17 && i < 34 ? 1 : 0;
      }
      if (isFlipDemo(id)) {
        cmd.locked = false;
        cmd.crouch = i >= 20 && i < 80;
        cmd.jump = i === 80;
        cmd.flip = i === 102;
        if (id === 'spin') {
          // Make room before takeoff. Only the flip drives the swing.
          cmd.x = i < 72 ? 1 : 0;
        } else {
          cmd.z = i < 12 ? -1 : 0;
          if (i >= 104) cmd.aim = i < 135 ? [0.74, 0.74] : [0.13, 0.6];
          cmd.x = i >= 70 && i < 135 ? -1 : 0;
          cmd.turn = i >= 118 && i < 144 ? 1 : 0;
        }
      }
      if (id === 'hop') {
        if (i === 0 || i === 100) cmd.attack = -0.34;
        cmd.z = i >= 70 && i < 94 ? 1 : 0;
      }
      if (id === 'press') cmd.aim = [i > 385 ? 1 : Math.min(1, Math.max(-0.1, 1 - (i - 54) / 240)), 0];
      if (id === 'steel' && i >= 42) cmd.aim = [-0.5, 0];
      if (id === 'shield' && i === 24) cmd.attack = 0;
      if (id === 'shields') {
        cmd.block = true;
        cmd.z = i > 36 && i < 125 ? 1 : 0;
      }
      return cmd;
    });
  }
  const hasFinish = id === 'finish' || id === 'combo' || id === 'counter';
  const replay = new Replay(tape, id === '1' || hasFinish, gear);
  if (hasFinish) {
    replay.seek(tape.length);
    replay.playFinish();
  }
  replay.example = id;
  return replay;
}

// The last input is the one that decided the round. After that the
// simulation runs the landing autonomously, even if replay starts immediately.
export const landingTicks = 200;
export function roundReplay(tape, duel, gear, reference, finishAt) {
  const commands = tape.slice(0, finishAt || tape.length);
  if (finishAt) {
    const last = commands.at(-1);
    const idle = { locked: last.locked, arcade: last.arcade, aim: last.aim, attack: null };
    commands.push(...Array(landingTicks).fill(idle));
  }
  const r = new Replay(commands, duel, gear, reference);
  r.finishAt = finishAt;
  return r;
}

export class Replay {
  constructor(tape, duel, gear, reference) {
    this.reference = reference;
    this.tape = tape;
    this.gear = gear;
    this.duel = duel;
    this.playing = true;
    this.sounds = [];
    this.time = 0;
    this.seek(0);
  }
  // A two-sided recording follows the boar for MAX, inspection and gesture capture.
  get actor() {
    return this.tape[0].rival ? this.game.rival : this.game.player;
  }
  seek(frame, audible = false) {
    if (!audible) this.sounds.length = 0;
    const n = Math.max(0, Math.min(this.tape.length, Math.round(frame)));
    if (!this.game || n < this.frame) {
      this.frame = 0;
      const { arcade, locked } = this.tape[0];
      this.game = createGame(this.duel, arcade, locked, this.gear);
    }
    while (this.frame < n) {
      simulate(this.game, this.tape[this.frame++]);
      if (audible) {
        this.sounds.push(...this.game.sounds);
      }
      if (this.game.result && !this.finishAt) this.finishAt = this.frame;
      if (this.game.first && !this.contact) this.contact = this.frame;
      const reaction = this.game.rival.rig?.reaction ?? this.game.player.rig?.reaction;
      if (reaction && !this.stepFrame && reaction.t >= (reaction.buckle ? 0.38 : 0.255))
        this.stepFrame = this.frame;
      if (!this.invertedAt && this.game.player.flip >= 0.5) this.invertedAt = this.frame;
      const peak = this.actor.latest?.peak;
      if (peak && peak.power > (this.strongest?.power ?? 0))
        this.strongest = { power: peak.power, frame: this.frame };
    }
    if (this.frame === this.tape.length) this.playing = false;
    this.time = this.frame * STEP;
  }
  get finishStart() {
    return Math.max(0, (this.finishAt || 0) - Math.round(4 / STEP));
  }
  playFinish() {
    this.seek(this.finishStart);
    this.playing = true;
  }
  invertedFrame() {
    this.playing = false;
    const here = this.frame;
    if (!this.invertedAt) this.seek(this.tape.length);
    this.seek(this.invertedAt ?? here);
  }
  catchFrame() {
    const here = this.frame;
    this.playing = false;
    if (!this.stepFrame) this.seek(this.tape.length);
    this.seek(this.stepFrame ?? here);
  }
  peakFrame() {
    this.playing = false;
    const here = this.frame;
    if (!this.scanned) {
      this.seek(this.tape.length);
      this.scanned = true;
    }
    this.seek(this.strongest?.frame ?? here);
  }
  firstContact(extra = 0) {
    this.playing = false;
    if (!this.contact) this.seek(this.tape.length);
    if (this.contact) this.seek(this.contact + extra / STEP);
  }
  update(dt) {
    this.sounds.length = 0;
    if (!this.playing) return;
    const t = this.time + dt * 0.5;
    this.seek(Math.floor(t / STEP + 1e-8), true);
    this.time = t;
  }
}
