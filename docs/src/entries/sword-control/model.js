// The rendering rig and the collision queries share these world-space joints.
// In an actor's local space +x is right, +y is up and +z is forward.
import { enableBody, effort, driveBody, plant, impulse, deflect, damageMotor, recovery } from './motors.js';
import { weapons, builds, limits } from './equipment.js';
import { clamp, lerp, smoothstep, cross3, norm3 } from '../../gl-utils.js';

import { add, sub, mul, mix, dot, distance, up, unit, closest } from './math.js';
export { add, sub, mul, mix, closest } from './math.js';
import { solveContacts, shieldOverlap } from './contacts.js';
import { arenaRadius, constrainArena, support, surfaceHeight, detour } from './terrain.js';
import { formation } from './formation.js';
import { counterInput } from './counter.js';
import { sampleSwing, recordContact, impactPower, canFinish } from './swing.js';
export const STEP = 1 / 120;
export const MIN_SPEED = 2.25;
const guardX = 0.23,
  guardY = 0.72;

function actor(z, yaw, x, y, weapon, shield, build = 'knight') {
  return {
    pos: [0, 0, z],
    yaw,
    x,
    y,
    weapon,
    shield,
    build,
    size: builds[build].size,
    parts: { ...limits },
    vx: 0,
    vy: 0,
    reach: 0,
    gait: 0,
    hopPhase: 0,
    run: 0,
    strafe: 0,
    advance: 0,
    recoil: 0,
    guard: 0,
    guardLevel: 0,
    guardLoad: 0,
    guardRest: 0,
    health: 100,
    contact: null,
    touching: false,
    separation: 0,
    cooldown: 0,
    swing: false,
    motion: null,
    power: 0,
    travel: 0,
    roll: 0,
    stroke: null,
    latest: null,
    lastWhoosh: -1,
    trail: [],
    speed: 0,
    down: 0,
    stunned: 0,
    lift: 0,
    floor: 0,
    jumpV: 0,
    crouch: 0,
    flip: 0,
    flipRate: 0,
    tuck: 0,
    stagger: 0,
    stowed: false,
    off: [0, 0],
  };
}

function opponentState() {
  return {
    sequence: 0,
    phase: 0,
    plan: null,
    pursuit: 0,
    retreatReady: 0,
    combo: null,
    comboReady: 0,
    resolved: false,
    deflected: false,
    steelHeld: 0,
    shieldsHeld: 0,
  };
}

export function createGame(duel = false, arcade = false, locked = true, config = {}) {
  const {
    weapon = 'long',
    shield = false,
    enemy = 'long',
    guard = false,
    build = 'knight',
    moving = false,
    active = false,
  } = config;
  const player = actor(0.99, 0, arcade ? 0.88 : 0.13, arcade ? 0.04 : 0.74, weapon, shield);
  const rival = actor(-0.99, Math.PI, guardX, guardY, enemy, guard, build);
  const rivals = [rival];
  const count = duel && [2, 3].includes(config.opponents) ? config.opponents : 1;
  for (let i = 1; i < count; i++) {
    const other = actor(-1.36, Math.PI, guardX, guardY, enemy, guard, build);
    other.pos[0] = i === 1 ? -1.52 : 1.52;
    other.yaw += bearingTo(player, other);
    rivals.push(other);
  }
  const actors = [player, ...rivals];
  if (active) for (const fighter of actors) enableBody(fighter);
  const game = {
    active,
    player,
    rival,
    rivals,
    actors,
    duel,
    arcade,
    locked,
    moving,
    bearing: 0,
    trace: [],
    aim: [player.x, player.y],
    time: 0,
    remainder: 0,
    ...opponentState(),
    clip: 0,
    level: 0,
    freeze: 0,
    pendingJump: false,
    pendingFlip: false,
    hits: 0,
    clashes: 0,
    last: null,
    first: null,
    shake: 0,
    particles: [],
    pieces: [],
    sounds: [],
    result: null,
    reason: null,
    after: 0,
  };
  // Solo runs keep the original timing. In a group each opponent owns its
  // plan and contact timers, while the player and round clock are shared.
  if (count > 1) {
    game.pairs = rivals.map((rival, i) => ({
      ...opponentState(),
      player,
      rival,
      duel,
      active,
      last: null,
      sequence: i,
      phase: -i * 0.71,
      bearing: bearingTo(player, rival),
    }));
    game.focus = [...rival.pos];
  }
  for (const fighter of actors) fighter.pose = pose(fighter, 0);
  return game;
}

export function setMode(g, arcade) {
  if (g.arcade === arcade) return;
  g.arcade = arcade;
  g.clip = 0;
  g.aim = [g.player.x, g.player.y];
}

export function trigger(g, level = 0) {
  if (g.arcade && !g.clip && !g.result && !g.player.rig?.reaction) {
    g.clip = 0.74;
    g.level = level;
  }
}

// Intersection of two spheres with a pole vector to choose the bend.
export function hinge(a, b, pole, length) {
  const mid = mix(a, b, 0.5);
  const axis = norm3(...sub(b, a));
  const bend = norm3(...cross3(cross3(axis, pole), axis));
  return add(mid, mul(bend, Math.sqrt(Math.max(0, length ** 2 - distance(a, mid) ** 2))));
}

function axes(yaw) {
  return [
    [Math.cos(yaw), 0, Math.sin(yaw)],
    [Math.sin(yaw), 0, -Math.cos(yaw)],
  ];
}

function legs(a, local, hip, right, forward, hop) {
  const result = {};
  for (const side of [-1, 1]) {
    const part = side === 1 ? 'rightLeg' : 'leftLeg';
    if (!a.parts[part]) continue;
    const t = a.gait + (side < 0 ? Math.PI : 0);
    const stride = hop ? 0 : Math.sin(t) * 0.095 * a.run;
    const raised = Math.max(0, -Math.cos(t)) * 0.155 * a.run;
    const reference = local(
      side * (hop ? 0.08 : 0.23) + 0.57 * stride * a.strafe,
      0.107 + a.floor + a.lift + 0.39 * a.tuck + (hop ? hop.foot : raised),
      side * 0.13 + stride * a.advance,
    );
    const foot = plant(a, part, reference, !a.flip && (hop ? hop.foot < 0.006 : raised < 0.008));
    const joint = add(hip, mul(right, 0.146 * side));
    const knee = hinge(joint, foot, add(forward, mul(right, side * 0.25)), 0.45 + (a.size - 1) * 0.52);
    result[part] = { hip: joint, knee, foot };
  }
  return result;
}

// Pitch the joint targets before the body solver. The rendered pose and
// contact volumes then follow the same rotation, including mid-air turns.
function somersault(p, a, centre) {
  const angle = 2 * Math.PI * smoothstep(0, 1, a.flip) * Math.sign(a.flipRate);
  const c = Math.cos(angle),
    s = Math.sin(angle);
  const rotate = (v) => {
    const z = dot(v, p.forward);
    return add(
      mul(p.right, dot(v, p.right)),
      add(mul(up, c * v[1] - s * z), mul(p.forward, s * v[1] + c * z)),
    );
  };
  const transform = (v) => add(centre, rotate(sub(v, centre)));
  // The input has already steered the arm in the character's own frame.
  // Rotate its IK targets here, leaving the simulated joints and their
  // velocities in world space so they can lag behind the turning body.
  p.bodyUp = rotate(up);
  p.bodyForward = rotate(p.forward);
  for (const key of [
    'hip',
    'chest',
    'shoulder',
    'left',
    'head',
    'elbow',
    'hand',
    'leftElbow',
    'fist',
    'base',
    'tip',
  ])
    p[key] = transform(p[key]);
  p.dir = rotate(p.dir);
  if (p.armed && p.tip[1] < a.floor + 0.1) {
    // Fold the arm for clearance before solving the chain. Moving both
    // endpoints together preserves the requested direction and length.
    const gear = weapons[a.weapon];
    const clearance = a.floor + 0.1 - p.tip[1];
    const length = 0.375 + 0.08 * (a.size - 1);
    const reach = 2 * length - 0.002;
    const wrist = add(
      sub(p.hand, p.shoulder),
      add(mul(up, clearance), mul(p.right, Math.min(0.24, clearance * 0.55))),
    );
    const y = clamp(wrist[1], -reach, reach);
    const scale = Math.min(
      1,
      Math.sqrt(Math.max(0, reach * reach - y * y)) / (Math.hypot(wrist[0], wrist[2]) || 1),
    );
    p.hand = add(p.shoulder, [wrist[0] * scale, y, wrist[2] * scale]);
    p.elbow = hinge(p.shoulder, p.hand, rotate(sub(p.right, mul(up, 1.3))), length);
    p.base = add(p.hand, mul(p.dir, gear.start));
    p.tip = add(p.hand, mul(p.dir, gear.length));
    if (p.grip) {
      p.fist = sub(p.hand, mul(p.dir, p.grip));
      p.leftElbow = hinge(p.left, p.fist, rotate(sub(mul(p.right, -1), up)), 0.391);
    }
  }
  for (const leg of Object.values(p.legs))
    for (const key of ['hip', 'knee', 'foot']) leg[key] = transform(leg[key]);
  if (p.shield) {
    p.shield.n = rotate(p.shield.n);
    p.shield.up = p.bodyUp;
    p.shield.p = add(p.fist, mul(p.shield.n, 0.105));
  }
}

// Use the free arm as a counterweight. The pole and wrist are in body space,
// so somersaults carry the whole gesture with them.
function balanceHand(a, t, left, right, forward, wobble) {
  const stride = a.run * Math.sin(a.gait);
  const breath = Math.sin(t * 3.5 + a.yaw);
  const swing = clamp(a.vx / 7, -1, 1);
  const drift = clamp(a.strafe / 2.4, -1, 1);
  const lift = unit(a.lift * 2 + a.tuck + Math.abs(a.hopPhase ? Math.sin(a.hopPhase * Math.PI) : 0));
  const spread = unit(0.65 * Math.abs(swing) + 0.39 * Math.abs(drift) + lift + wobble + a.recoil * 0.4);
  const x = -0.23 - 0.28 * spread - 0.1 * drift - 0.07 * a.x + 0.02 * breath;
  const y = -0.24 + 0.26 * spread - 0.13 * a.y + 0.055 * breath + 0.08 * a.run - 0.18 * a.tuck;
  const z = 0.22 + 0.22 * stride - 0.23 * swing - 0.15 * a.reach + 0.075 * a.x + 0.045 * breath;
  const offset = add(mul(right, x), add(mul(up, y), mul(forward, z)));
  return add(left, mul(offset, Math.min(1, 0.75 / Math.hypot(...offset))));
}

function within(root, target, reach) {
  const d = sub(target, root);
  return add(root, mul(d, Math.min(1, reach / (Math.hypot(...d) || 1))));
}

// Both collision volumes and the mesh read these very same world joints.
export function pose(a, t, dt = 0) {
  const [right, forward] = axes(a.yaw);
  const local = (x, y, z) => add(add(a.pos, mul(right, x)), add([0, y, 0], mul(forward, z)));
  const oneLeg = !!a.parts.leftLeg !== !!a.parts.rightLeg;
  const grounded = !a.parts.leftLeg && !a.parts.rightLeg;
  const reaction = a.rig?.reaction;
  const dip = reaction?.dip ?? 0;
  const wobble = reaction?.lean ?? 0;
  // Flight takes a fixed share of each cycle, including when standing
  // still. During stance the knee compresses and the support foot plants.
  const phase = a.hopPhase;
  const u = Math.min(1, phase / 0.68);
  const height = 4 * u * (1 - u) * (0.145 + 0.065 * a.run);
  const hop =
    oneLeg && a.health && !a.lift && !reaction
      ? {
          foot: height * 1.24,
          hip: height - 0.078 * Math.sin(((phase - 0.68) / 0.32) * Math.PI) * Number(phase > 0.68),
        }
      : null;
  const sway = Math.sin(t * 2.7 + a.yaw) * 0.014;
  const bob = hop ? hop.hip - 0.06 : a.run * (0.04 * Math.abs(Math.sin(a.gait)) - 0.045);
  const tilt = a.rig?.offset ?? [0, 0];
  const sink = reaction ? 0.46 * dip : a.rig && !grounded ? (1 - a.rig.balance) * 0.29 : 0;
  const rise = a.floor + a.lift + bob - a.crouch * 0.4 - (grounded ? 0.66 : sink);
  const grow = a.size - 1;
  const bend = 0.38 * a.crouch + 0.3 * a.tuck;
  const lean = a.recoil * (a.rig ? 0.075 : 0.19) - 0.42 * Math.sin(bend);
  const drop = 1 - Math.cos(bend) + 0.28 * wobble;
  const bias = [tilt[0], 0, tilt[1]];
  const twist = 0.51 * a.x - 0.13;
  const [across, front] = axes(a.yaw + twist);
  const hip = local(0, 0.91 + rise + grow, 0);
  const chest = add(local(0, 1.33 + sway + rise + grow * 1.52 - drop * 0.42, 0.03 - lean), bias);
  const shoulder = add(chest, mul(across, 0.275 * a.size));
  const left = add(chest, mul(across, -0.275 * a.size));
  const head = add(
    local(
      0,
      1.68 + sway + rise + grow * 1.57 - drop * 0.77,
      0.07 - lean + 0.35 * Math.sin(bend) - wobble * 0.02,
    ),
    mul(bias, 1.2 + 0.49 * wobble),
  );
  const gear = weapons[a.weapon];
  const armed = !!a.parts.rightArm && !!a.health && !a.stowed;
  const blocking = a.guard;
  const hasShield = a.shield && a.parts.leftArm > 0 && !!a.health;
  const armYaw = a.x * 0.99 - 0.21 + wobble * 0.67;
  const armPower = effort(a, a.parts.rightArm ? 'rightArm' : 'leftArm');
  const pitch = a.stowed ? -1.32 : a.y * 0.78 - 0.15 - (1 - armPower) * 0.61 - 0.35 * dip;
  const arm = add(mul(axes(a.yaw + armYaw)[1], Math.cos(pitch)), mul(up, Math.sin(pitch)));
  const grip =
    armed &&
    gear.grip &&
    !hasShield &&
    effort(a, 'leftArm') > 0.4 &&
    effort(a, 'rightArm') > 0.35 &&
    Math.hypot(...a.off) < 0.08
      ? gear.grip
      : 0;
  let hand = add(shoulder, mul(arm, (0.599 + 0.135 * a.reach * armPower) * (0.84 + 0.16 * a.size)));
  // Bring the shared handle towards the centre of the torso. Both wrists
  // have to be reachable at once, including at the extremes of the sweep.
  if (grip) {
    hand = add(chest, add(mul(forward, 0.32), add(mul(across, 0.045), mul(arm, 0.29 + 0.11 * a.reach))));
    hand = within(shoulder, hand, 0.735 + 0.16 * grow);
  }
  const level = blocking * 0.4 * a.guardLevel;
  let fist = local(
    lerp(-0.52 - 0.07 * a.x, -0.075, blocking) + a.off[0] * 0.37 - wobble * 0.27,
    chest[1] - 0.485 + wobble * 0.27 + blocking * 0.405 + level + a.off[1] * 0.45,
    -0.08 + 0.625 * blocking - lean,
  );
  // A disarmed fighter can still shove with the other arm.
  if (a.health && !a.parts.rightArm && !blocking) fist = add(left, mul(arm, 0.48 + 0.255 * a.reach));
  const angle = a.yaw + 1.52 * a.x - 0.12;
  const floorAngle = Math.asin(clamp((0.045 - hand[1]) / gear.length, -1, 1));
  const elevation = Math.max(floorAngle, a.y * 1.12 - (a.rig?.kick ?? 0) - (1 - armPower) * 0.72);
  const dir = add(mul(axes(angle)[1], Math.cos(elevation)), mul(up, Math.sin(elevation)));
  if (grip) {
    hand = within(add(left, mul(dir, grip)), hand, 0.77);
    fist = sub(hand, mul(dir, grip));
  } else if (!hasShield && a.health && a.parts.rightArm && a.parts.leftArm) {
    // A deliberate off-hand input or a block takes precedence over balance.
    const manual = unit(Math.hypot(...a.off) + blocking);
    fist = within(left, mix(balanceHand(a, t, left, right, forward, wobble), fist, manual), 0.775);
  }
  const elbow = hinge(shoulder, hand, sub(right, mul(up, 1.3)), 0.375 + 0.08 * grow);
  const leftElbow = hinge(left, fist, sub(mul(right, -1), up), 0.391);
  const shieldNormal = axes(a.yaw - 1.42 * (1 - blocking) + a.off[0] * 0.56)[1];
  const shield = hasShield ? { p: add(fist, mul(shieldNormal, 0.105)), n: shieldNormal, r: 0.425 } : null;
  const base = armed ? add(hand, mul(dir, gear.start)) : fist;
  const tip = armed ? add(hand, mul(dir, gear.length)) : add(fist, mul(forward, hasShield ? 0.18 : 0.09));
  const legsNow = legs(a, local, hip, right, forward, hop);
  const p = {
    right,
    forward,
    bodyUp: up,
    bodyForward: forward,
    local,
    across,
    front,
    hip,
    chest,
    shoulder,
    head,
    left,
    fist,
    elbow,
    leftElbow,
    hand,
    dir,
    roll: a.roll,
    grip,
    base,
    tip,
    legs: legsNow,
    shield,
    armed,
    radius: armed ? (gear.axe ? 0.115 : 0.042) : hasShield ? 0.32 : 0.12,
  };
  if (a.flip) somersault(p, a, local(0, 1.02 + a.floor + a.lift + grow, 0));
  if (a.rig) {
    driveBody(a, p, dt, gear.length, gear.rate);
    if (p.armed) {
      p.dir = norm3(...sub(p.tip, p.hand));
      p.base = add(p.hand, mul(p.dir, gear.start));
    } else {
      p.base = p.fist;
      p.tip = add(p.fist, mul(p.bodyForward, hasShield ? 0.18 : 0.09));
    }
    if (p.shield) {
      p.shield.p = add(p.fist, mul(p.shield.n, 0.105));
    }
  }
  const zones = [];
  // Each pair of adjacent capsules shares a damage counter.
  function zone(part, p, q, r) {
    if (a.parts[part]) zones.push({ part, p, q, r });
  }
  zone('head', p.head, p.head, 0.219);
  zone('body', p.hip, a.flip ? mix(p.chest, p.hip, 0.175) : add(p.chest, [0, -0.074, 0]), 0.253);
  for (const [part, { hip, knee, foot }] of Object.entries(legsNow)) {
    zone(part, hip, knee, 0.14);
    zone(part, knee, foot, 0.126);
  }
  for (const [part, joint, bend, end] of [
    ['leftArm', p.left, p.leftElbow, p.fist],
    ['rightArm', p.shoulder, p.elbow, p.hand],
  ]) {
    zone(part, joint, bend, 0.139);
    zone(part, bend, end, 0.116);
  }
  p.zones = zones;
  return p;
}

function follow(a, x, y, reach, guard, level, dt) {
  if (a.rig?.reaction) {
    x = 0.6;
    y = -0.4;
    reach = 0;
    guard = false;
  }
  a.guardRest = Math.max(0, a.guardRest - dt);
  a.guardLoad = Math.max(0, a.guardLoad - dt * 0.42);
  if (a.guardRest > 0 || a.rig?.settling > 0) guard = false;
  const defense = effort(a, a.shield ? 'leftArm' : 'rightArm');
  a.guard = lerp(a.guard, guard ? Math.min(1, defense * 1.45) : 0, 1 - Math.exp(-22 * dt));
  if (a.guard < 0.005) a.guard = 0;
  a.guardLevel = level;
  if (guard && !a.shield && a.parts.rightArm) {
    x = -0.58;
    y = 0.12 + level * 0.36;
  }
  const power = effort(a, a.parts.rightArm ? 'rightArm' : 'leftArm');
  const rate = weapons[a.weapon].rate * (0.24 + 0.76 * power);
  // During a flip a deflection weakens the joint motors, but steering
  // must still update their targets before the body finishes rotating.
  if (a.rig?.blocked && !a.flip) {
    x = a.x;
    y = a.y;
  }
  const omega = 27 * rate;
  for (const [k, v, goal] of [
    ['x', 'vx', x],
    ['y', 'vy', y],
  ]) {
    a[v] = clamp(a[v] + dt * (omega * omega * (goal - a[k]) - 2 * omega * a[v]), -7.7 * rate, 7.7 * rate);
    a[k] = clamp(a[k] + a[v] * dt, -1, 1);
  }
  a.reach = lerp(a.reach, reach, 1 - Math.exp(-16 * dt));
  a.recoil = Math.max(0, a.recoil - dt * 3.1);
  a.cooldown = Math.max(0, a.cooldown - dt);
  a.stunned = Math.max(0, a.stunned - dt);
}

function move(a, b, side, front, dt) {
  const legs = Number(!!a.parts.leftLeg) + Number(!!a.parts.rightLeg);
  const speedScale =
    (legs === 2 ? 1 : legs === 1 ? 0.46 : 0) *
    (a.rig
      ? (0.1 + 0.45 * (effort(a, 'leftLeg') + effort(a, 'rightLeg'))) * (0.55 + 0.45 * a.rig.balance)
      : 1) *
    (1 - 0.55 * a.crouch) *
    (a.stunned ? 0.28 : 1);
  side *= speedScale;
  front = front * speedScale - a.stagger;
  a.stagger *= Math.exp(-dt * 9);
  const [r, f] = axes(a.yaw);
  const reaction = a.rig?.reaction;
  const k = 1 - Math.exp(-dt * 17);
  a.strafe = lerp(a.strafe, side, k);
  a.advance = lerp(a.advance, front, k);
  const before = a.pos;
  a.pos = add(a.pos, reaction ? reaction.offset : mul(add(mul(r, a.strafe), mul(f, a.advance)), dt));
  const delta = sub(a.pos, b.pos);
  const length = Math.hypot(...delta) || 1;
  if (length < 1.04) a.pos = add(b.pos, mul(delta, 1.04 / length));
  a.pos = constrainArena(a, a.pos);
  support(a);
  if (reaction) {
    a.run = a.advance = a.strafe = 0;
    return;
  }
  // A contact correction is not a new running impulse.
  const step = sub(a.pos, before);
  const velocity = mul(step, Math.min(1 / dt, 5 / (Math.hypot(...step) || dt)));
  a.strafe = dot(velocity, r);
  a.advance = dot(velocity, f);
  const speed = Math.hypot(...velocity);
  a.run = unit(speed / 2.1);
  a.gait += speed * dt * 4.9;
  updateHop(a, dt);
}

function updateHop(a, dt) {
  const oneLeg = !!a.parts.leftLeg !== !!a.parts.rightLeg;
  a.hopPhase = oneLeg && !a.lift && a.health ? (a.hopPhase + dt * (1.85 + 0.5 * a.run)) % 1 : 0;
}

function updatePose(a, time, dt) {
  const before = a.pose;
  a.pose = pose(a, time, dt);
  while (a.trail.length && time - a.trail[0].time >= 0.16) a.trail.shift();
  return before;
}

function burst(g, point, kind, amount, speed, zone) {
  g.last = { point, kind, amount, speed, zone, time: g.time };
  g.first ??= g.last;
  g.freeze = kind === 'clash' ? 0.055 : 0.039;
  g.shake = 0.06;
  for (let i = 0; i < 26; i++) {
    const angle = i * 2.4,
      r = 1 + (i % 7) * 0.53;
    g.particles.push({
      p: point,
      v: [r * Math.cos(angle), 1 + 3 * Math.sin(i * 1.3), r * Math.sin(angle)],
      life: 0.22 + 0.026 * (i % 9),
    });
  }
}

// Move both rigs back to the contact plane, even while the impact
// cooldown is running. Keep planted feet and the active solver in sync.
function separate(a, offset, time) {
  const before = a.pos;
  a.pos = constrainArena(a, add(a.pos, offset));
  support(a);
  offset = sub(a.pos, before);
  if (a.rig) {
    for (const n of Object.values(a.rig.nodes)) {
      n.p = add(n.p, offset);
      n.goal = add(n.goal, offset);
    }
    for (const id in a.rig.plant) a.rig.plant[id] = add(a.rig.plant[id], offset);
  }
  a.pose = pose(a, time);
}

function shields(g, pairState, a, b, prevA, prevB, dt) {
  const pair = shieldOverlap(a.pose.shield, b.pose.shield);
  pairState.shieldsHeld = Math.max(0, pairState.shieldsHeld - dt);
  if (!pair) return null;
  const { point, depth, normal } = pair;
  const delta = sub(a.pose.shield.p, b.pose.shield.p);
  const old = prevA.shield && prevB.shield ? sub(prevA.shield.p, prevB.shield.p) : delta;
  const speed = Math.max(0, dot(sub(old, delta), normal) / dt);
  const shift = (depth + 0.0002) * 0.5;
  // At the perimeter, the fighter with room left takes the displacement.
  const roomA = arenaRadius - Math.hypot(...a.pos);
  const roomB = arenaRadius - Math.hypot(...b.pos);
  const amount =
    roomA < shift && dot(a.pos, normal) > 0
      ? Math.max(0, roomA)
      : roomB < shift && dot(b.pos, normal) < 0
        ? 2 * shift - Math.max(0, roomB)
        : shift;
  separate(a, mul(normal, amount), g.time);
  separate(b, mul(normal, amount - 2 * shift), g.time);
  if (!pairState.shieldsHeld && speed > 0.65) {
    g.clashes++;
    a.stagger = b.stagger = Math.min(1.6, speed * 0.3);
    const load = clamp(speed * 0.53, 1.3, 4.2);
    impulse(a, 'leftArm', normal, load);
    impulse(b, 'leftArm', mul(normal, -1), load);
    burst(g, point, 'clash', 0, speed, null);
    g.last.material = 'shields';
    g.sounds.push('shieldClash');
  }
  pairState.shieldsHeld = 0.14;
  return { point, material: 'shields' };
}

function stop(g, state, a, b, point, shield, speed) {
  g.clashes++;
  if (a !== g.player || !shield) state.deflected = state.resolved = true;
  a.cooldown = 0.28;
  if (!shield) b.cooldown = 0.22;
  a.recoil = 0.8;
  a.stagger = 1.25;
  deflect(a);
  if (!shield) deflect(b);
  if (shield && b.guard > 0.15) {
    b.guardLoad += clamp(speed / 17, 0.22, 1);
    if (b.guardLoad >= 1.35) {
      b.guardRest = 1.1;
      b.guardLoad = 0;
    }
  }
  const load = clamp((speed - 14) * 0.3, 0, 2.4);
  impulse(b, shield ? 'leftArm' : 'rightArm', a.pose.forward, 2.1 + load);
  if (!shield && load > 0) impulse(a, 'rightArm', b.pose.forward, 2.1 + load);
  burst(g, point, 'clash', 0, speed, null);
  g.last.material = shield ? 'shield' : 'steel';
  g.last.shield = shield;
  g.last.defender = b === g.player ? 'player' : 'rival';
  g.sounds.push(shield ? 'block' : 'parry');
}

function shed(g, b, zone) {
  const pose = b.pose;
  function drop(part, centre, side, spin) {
    // Preserve the joints at separation so a tumbling piece stays rigid.
    g.pieces.push({
      part,
      pose,
      weapon: b.weapon,
      red: b !== g.player,
      centre,
      p: centre,
      side,
      v: add(mul(pose.right, side), add(mul(pose.forward, 0.67), [0, 1.58 + Math.abs(side) * 0.32, 0])),
      angle: 0,
      turn: 0,
      spin,
      landed: false,
    });
  }
  if (zone === 'gear') {
    if (pose.armed) drop('weapon', mix(pose.hand, pose.tip, 0.5), 1.44, 4);
    if (pose.shield) drop('shield', pose.shield.p, -1.47, 3);
    b.trail.length = 0;
    return;
  }
  if (zone === 'head') drop(zone, pose.head, 1.27, 5);
  if (zone.endsWith('Leg')) {
    const { hip, foot } = pose.legs[zone];
    drop(zone, mix(hip, foot, 0.5), zone === 'leftLeg' ? -1.35 : 1.35, 3.8);
  }
  if (zone === 'rightArm') {
    drop(zone, mix(pose.shoulder, pose.hand, 0.5), 1.25, 4.7);
    if (pose.armed) drop('weapon', mix(pose.hand, pose.tip, 0.5), 2.1, 3.2);
    b.trail.length = 0;
    b.cooldown = 0.55;
    b.touching = false;
    if (b === g.player) g.trace.length = 0;
  }
  if (zone === 'leftArm') {
    drop(zone, mix(pose.left, pose.fist, 0.5), -1.23, 4.4);
    if (pose.shield) drop('shield', pose.shield.p, -2.14, 3.5);
    b.shield = false;
  }
}

function hit(g, state, a, b, prev, prevTarget, contact, dt) {
  const p = a.pose;
  // A guard restrains attacks but keeps the shield and blade in the scene.
  const allowed =
    !a.stowed &&
    !a.rig?.reaction &&
    effort(a, p.armed ? 'rightArm' : 'leftArm') > 0.11 &&
    a.guard < 0.45 &&
    !a.stunned &&
    a.cooldown <= 0 &&
    (a.parts.rightArm || a.parts.leftArm);
  if (!p.armed && !a.parts.rightArm && prev.armed === p.armed) {
    // A surviving off-hand can still shove.
    for (const [i, z] of b.pose.zones.entries()) {
      const c = closest(p.base, p.tip, z.p, z.q);
      if (c.gap >= p.radius + z.r) continue;
      const old = prevTarget.zones[i];
      const delta = sub(c.p, mix(prev.base, prev.tip, c.s));
      const offset = old?.part === z.part ? sub(mix(z.p, z.q, c.t), mix(old.p, old.q, c.t)) : [0, 0, 0];
      contact = { point: c.p, zone: z.part, relative: sub(delta, offset) };
      break;
    }
  }
  if (contact?.stone) {
    if (!a.touching && !a.cooldown && -dot(contact.relative, contact.normal) / dt > 4) {
      a.cooldown = 0.16;
      deflect(a);
      g.sounds.push('stoneHit');
      for (let i = 0; i < 8; i++)
        g.particles.push({
          p: contact.point,
          v: [Math.sin(i * 2), 1 + i * 0.24, Math.cos(i * 2)],
          life: 0.2,
        });
    }
    a.separation = 0;
    a.touching = true;
    return;
  }
  if (!contact) {
    a.separation += dt;
    if (a.separation > 0.05) a.touching = false;
    return;
  }
  const entering = !a.touching;
  a.touching = true;
  a.separation = 0;
  if (!entering || !allowed || prev.armed !== p.armed || (a !== g.player && (!g.duel || state.resolved)))
    return;
  const { point, relative, zone: part } = contact;
  const speed = Math.hypot(...relative) / dt;
  if (contact.shield) {
    if (speed > MIN_SPEED || b.run > 0.7) {
      stop(g, state, a, b, point, true, speed);
      g.last.face = contact.face;
    }
    return;
  }
  const me = a === g.player;
  if (speed < MIN_SPEED) {
    if (me) {
      g.last = { point, kind: 'slow', amount: 0, speed, zone: part, time: g.time, face: contact.face };
      g.first ??= g.last;
    }
    return;
  }
  // Don't score a second hit just because a recovering rig returned to
  // a held pose. Normal movement and new player input can still register.
  if (b.rig && b.rig.settling > 0 && !a.stroke?.steering && a.run < 0.1) return;
  const face = contact.face ?? 'shove';
  const edged = face === 'edge';
  const power =
    (p.armed ? weapons[a.weapon].power : 0.72) * (0.4 + 0.6 * effort(a, p.armed ? 'rightArm' : 'leftArm'));
  const score = clamp(Math.round(speed * 1.47 * power * (me ? 1 : 0.73)), 5, p.armed ? 30 : 13);
  const amount =
    edged || face === 'shove' ? score : Math.max(2, Math.round(score * (face === 'back' ? 0.55 : 0.36)));
  a.cooldown = 0.285;
  b.recoil = 1;
  b.stagger = p.armed ? 0.87 : 2.6;
  if (me) g.hits++;
  else state.resolved = true;
  burst(g, point, me ? 'hit' : 'hurt', amount, speed, part);
  g.last.might = impactPower(a, contact, dt);
  g.last.face = face;
  const impact = !edged ? 'bluntHit' : me ? 'hitEnemy' : 'playerHurt';
  const incoming = norm3(...add(mul(norm3(...relative), 0.55), mul(p.forward, 0.8)));
  const shove = edged ? 1 : face === 'back' ? 1.58 : 1.32;
  impulse(b, part, incoming, 1.1 + score * 0.157 * shove);
  if (!g.duel && part === 'body') {
    g.sounds.push(impact);
    return;
  }
  const previous = b.parts[part];
  // A last point of local integrity cannot be chipped off by a brush.
  // An ordinary knockout is still possible with the helmet intact.
  const floor = !edged || (part === 'head' && !canFinish(a, contact, dt, g.time)) ? 1 : 0;
  b.parts[part] = Math.max(floor, previous - amount);
  g.last.effect = damageMotor(b, part, amount);
  if (g.last.effect) b.affectedAt = g.time;
  const hp = g.duel ? Math.max(0, b.health - amount) : b.health;
  if (previous && !b.parts[part] && part !== 'body') {
    shed(g, b, part);
    g.last.lost = part;
    b.stunned = 0.26;
    g.freeze = 0.074;
    g.sounds.push(part === 'head' ? 'helmBreak' : 'limbBreak');
    b.pose = pose(b, g.time);
  } else g.sounds.push(impact);
  const out = !b.parts.leftArm && !b.parts.rightArm;
  if (!b.parts.head || out || !hp) {
    shed(g, b, 'gear');
    impulse(b, 'body', mul(b.pose.forward, -1), 3.7);
    b.health = 0;
    b.pose = pose(b, g.time);
    if (me && g.rivals.some((other) => other.health)) {
      b.fellAt = g.time;
      b.contact = null;
      state.combo = null;
      return;
    }
    if (!me && g.pairs) g.rival = a;
    g.result = me ? 'win' : 'loss';
    g.reason = !b.parts.head ? 'head' : out ? 'arms' : 'ko';
    // Describe a full-power knockout without changing damage or the outcome.
    if (g.reason === 'ko' && g.last.might === 100) g.last.critical = true;
    g.endSound = me ? 'goalWin' : 'enemyKo';
  } else b.health = hp;
  // Keep the same impact layers in the live duel and both kinds of replay.
  if (!me && (state.combo || a.intent === 'replay') && edged && !g.last.lost) {
    g.sounds.push('hitEnemy');
    if (g.last.critical) g.sounds.push('bluntHit');
  }
  if (g.result) state.combo = null;
}

function animate(g, dt) {
  g.shake = Math.max(0, g.shake - dt * 0.42);
  for (const s of g.particles) {
    s.p = add(s.p, mul(s.v, dt));
    s.v[1] -= 10 * dt;
    s.life -= dt;
  }
  g.particles = g.particles.filter((s) => s.life > 0 && s.p[1] > 0);
  for (const piece of g.pieces) {
    if (piece.landed) continue;
    piece.p = add(piece.p, mul(piece.v, dt));
    piece.v[1] -= 10 * dt;
    piece.angle += piece.spin * dt;
    piece.turn += piece.side * dt;
    const floor = surfaceHeight(piece.p);
    const rest = 0.145 + (piece.p[1] - piece.v[1] * dt >= floor + 0.145 ? floor : 0);
    if (piece.p[1] < rest && piece.v[1] < 0) {
      if (!piece.bounced && !g.pieces.some((p) => p.bounced && p.pose === piece.pose))
        g.sounds.push('armourLand');
      piece.bouncedAt ??= g.time;
      piece.bounced = true;
      piece.p[1] = rest;
      piece.v = mul(piece.v, 0.47);
      piece.v[1] *= -0.5;
      piece.spin *= 0.3;
      if (piece.v[1] < 0.52) piece.landed = true;
    }
  }
}

function moveByInput(a, b, { x = 0, z = 0, quick = false }, dt) {
  const scale = (quick ? 4.7 : 2.65) / Math.max(1, Math.hypot(x, z));
  move(a, b, x * scale, z * scale, dt);
}

function controlRival(g, gap, dt, recorded, flank) {
  const a = g.player,
    b = g.rival;
  if (b.rig?.reaction) {
    if (g.combo) {
      g.combo = null;
      g.comboReady = g.time + 3.8;
    }
    g.plan = null;
    g.phase = g.pursuit = 0;
    g.resolved = g.deflected = false;
    b.intent = b.rig.reaction.phase;
    move(b, a, 0, 0, dt);
    follow(b, guardX, guardY, 0, false, 0, dt);
    return false;
  }
  // A two-sided replay can supply the rival's controls instead of AI decisions.
  // Both rigs still run through the same contact solver, cooldowns and recovery.
  if (recorded) {
    b.intent = 'replay';
    b.finishAim = recorded.aim;
    if (!b.touching && !b.cooldown) g.resolved = g.deflected = false;
    moveByInput(b, a, recorded, dt);
    follow(b, ...recorded.aim, recorded.extend ? 1 : 0, false, 0, dt);
    return true;
  }
  if (!g.duel) {
    b.intent = 'practice';
    const v = g.moving ? Math.sin(2.4 * g.time) : 0;
    move(b, a, 0, v * 2.7, dt);
    follow(b, guardX, guardY, 0, b.shield, 0, dt);
    return;
  }
  if (flank) {
    g.phase = g.pursuit = 0;
    g.plan = null;
    b.intent = flank.close ? 'cover' : 'flank';
    move(b, a, flank.x, flank.z, dt);
    const fake = flank.close ? Math.max(0, Math.sin(g.time * 4 + flank.side)) : 0;
    follow(b, guardX + flank.side * fake * 0.37, guardY - fake * 0.45, 0, b.shield, 0, dt);
    return false;
  }
  // Recover, approach, telegraph, swing, then make room for a reply.
  const reach = b.parts.rightArm ? weapons[b.weapon].length : 0.52;
  const distanceWanted = reach + 0.46;
  const side = g.sequence % 2 ? -1 : 1;
  const velocity = add(mul(a.pose.forward, a.advance), mul(a.pose.right, a.strafe));
  const inReach = gap < distanceWanted + (b.intent === 'detour' ? 0 : 0.15);
  const route = inReach ? null : detour(b, a, side, g.time, velocity);
  if (inReach) b.around = null;
  const counter = counterInput(g, gap, !!route, dt);
  if (counter) {
    b.intent = counter.swing ? 'combo' : 'windup';
    b.finishAim = counter.aim;
    if (!b.touching && !b.cooldown) g.resolved = g.deflected = false;
    move(b, a, counter.x, counter.z, dt);
    follow(b, ...counter.aim, counter.extend ? 1 : 0, false, 0, dt);
    return counter.swing;
  }
  // A decision persists for several ticks. The rival can give ground,
  // change sides and try a false start without tracking each input.
  const closing = dot(velocity, sub(b.pos, a.pos)) / Math.max(0.01, gap);
  const pressing = closing > 1.15 && gap < distanceWanted + 0.23;
  if (!g.plan && g.phase < 0.73 && pressing && g.time > g.retreatReady) {
    g.plan = { kind: 'yield', elapsed: 0, duration: 0.82, side };
    g.retreatReady = g.time + 2.8;
  }
  if (g.plan) {
    const plan = g.plan;
    plan.elapsed += dt;
    const t = plan.elapsed / plan.duration;
    const feint = plan.kind === 'feint';
    const retreat = plan.kind === 'yield';
    const orbit = plan.kind === 'circle';
    const room = arenaRadius - Math.hypot(...b.pos);
    const fake = feint ? smoothstep(0.08, 0.4, t) * (1 - smoothstep(0.42, 0.79, t)) : 0;
    const flank = plan.side * (orbit ? 1.55 : retreat ? 0.94 : 0.43);
    const wanted = distanceWanted + (retreat ? 0.99 : orbit ? 0.68 : 0.54) - fake * 0.65;
    let front = clamp((gap - wanted) * 4, -1.95, orbit ? 0.38 : 0.15);
    if (room < 0.7 && front < 0 && dot(b.pos, b.pose.forward) < 0) front = 0;
    b.intent = route ? 'detour' : plan.kind;
    move(b, a, route?.x ?? flank, route?.z ?? front, dt);
    follow(
      b,
      lerp(guardX, plan.side * 0.78, fake),
      lerp(guardY, 0.14, fake),
      fake * 0.32,
      b.shield && fake < 0.18,
      0,
      dt,
    );
    if (t >= 1) g.plan = null;
    return false;
  }
  const level = [0, 0.24, -0.36, 0, -0.32, 0.22][g.sequence % 6] + (1 - b.size) * 0.85 - a.crouch * 0.18;
  const p = g.phase;
  const period = 2.35 + (1 - weapons[b.weapon].rate) * 0.65;
  const ready = p >= 0.73 && p < 1.38;
  const strike = p >= 1.38 && p < 1.86;
  const wind = smoothstep(0.73, 1.15, p);
  const sweep = g.deflected ? 0 : smoothstep(1.38, 1.61, p);
  const recover = smoothstep(1.83, period, p);
  const defend = b.shield && (g.sequence % 3 !== 0 || p < 0.44) && p < 0.74;
  const target = distanceWanted + (p >= 1.79 ? 0.42 : 0);
  const forward = clamp((gap - target) * 5, -1.45, strike && closing < -0.55 ? 0.45 : 2.4);
  const navigate = route && !strike;
  b.intent = navigate
    ? 'detour'
    : strike
      ? 'strike'
      : ready
        ? 'windup'
        : p >= 1.86
          ? 'recover'
          : forward > 0.65
            ? 'approach'
            : 'guard';
  move(
    b,
    a,
    navigate ? route.x : (p < 0.78 ? 0.69 : ready ? 0.12 : 0) * side,
    navigate ? route.z : forward,
    dt,
  );
  follow(
    b,
    lerp(lerp(guardX, side * (1 - 2 * sweep), wind), guardX, recover),
    lerp(lerp(guardY, level, wind), guardY, recover),
    wind - recover,
    defend,
    0,
    dt,
  );
  const waiting = ready && p >= 1.1 && gap >= distanceWanted + 0.32 && (b.parts.rightLeg || b.parts.leftLeg);
  if (!b.stunned && !waiting) g.phase += dt;
  if (waiting) {
    g.pursuit += dt;
    if (g.pursuit > 0.83) {
      g.plan = { kind: 'circle', elapsed: 0, duration: 0.94, side: -side };
      g.phase = 0;
      g.pursuit = 0;
    }
  } else g.pursuit = 0;
  if (g.phase >= period) {
    g.phase -= period;
    g.sequence++;
    const wary = b.health < 55 || g.deflected || pressing;
    const kind =
      g.sequence % 3 === 0
        ? 'circle'
        : a.guard > 0.42 || g.sequence % 3 === 2
          ? 'feint'
          : wary
            ? 'yield'
            : 'circle';
    g.plan = {
      kind,
      elapsed: 0,
      duration: kind === 'feint' ? 1.16 : kind === 'yield' ? 1.02 : 1.28,
      side: a.strafe > 0.45 ? 1 : a.strafe < -0.45 ? -1 : side,
    };
    g.resolved = g.deflected = false;
  }
  return strike;
}

function jumpMotion(a, dt, crouch, jump, flip, backwards) {
  const supported = !!(a.parts.leftLeg || a.parts.rightLeg);
  if (jump && supported && !a.lift && !a.flip) a.jumpV = 3.75;
  a.lift = Math.max(0, a.lift + a.jumpV * dt);
  a.jumpV = a.lift ? a.jumpV - 10 * dt : 0;
  if (flip && a.lift && !a.flipRate) {
    const remaining = (a.jumpV + Math.sqrt(a.jumpV ** 2 + 20 * a.lift)) / 10;
    // A late flip finishes at ground level instead of snapping upright.
    a.flipRate = (backwards ? -1 : 1) / clamp(remaining, 0.42, 0.6);
  }
  if (a.flipRate) {
    a.flip = Math.min(1, a.flip + Math.abs(a.flipRate) * dt);
    if (a.flip >= 1 && !a.lift) a.flip = a.flipRate = 0;
  }
  a.tuck = Math.sin(Math.PI * a.flip) ** 2;
  const low = supported && crouch && !a.lift && !a.flip;
  a.crouch = lerp(a.crouch, low ? 1 : 0, 1 - Math.exp(-dt * (low ? 15 : 21)));
}

function settleActor(g, actor, dt) {
  const after = actor.fellAt === undefined ? g.after : g.time - actor.fellAt;
  actor.recoil = Math.max(0, actor.recoil - dt * 1.4);
  actor.run *= 0.92;
  if (!actor.health) {
    actor.down = smoothstep(0.02, 0.74, after);
    actor.y = lerp(actor.y, -1, 1 - Math.exp(-dt * 7));
    actor.x = lerp(actor.x, 0.69, 1 - Math.exp(-dt * 7));
  }
  if (actor.health) jumpMotion(actor, dt, false, false, false, false);
  else actor.lift = Math.max(0, actor.lift - dt * 3);
  updateHop(actor, dt);
  updatePose(actor, g.time, dt);
}

function bearingTo(a, b) {
  return Math.atan2(b.pos[0] - a.pos[0], a.pos[2] - b.pos[2]);
}

function chooseTarget(g) {
  const a = g.player;
  let best = Infinity;
  for (const b of g.rivals) {
    if (!b.health) continue;
    const facing = Math.cos(bearingTo(a, b) - a.yaw);
    const score =
      distance(a.pos, b.pos) + (1 - facing) * (g.locked ? 0.3 : 0.96) - (b === g.rival ? 0.34 : 0);
    if (score < best) {
      best = score;
      g.rival = b;
    }
  }
}

// A group shares one floor. Prevent flanking actors from walking through
// each other, including when a pillar blocks one side of the separation.
function spaceRivals(living) {
  for (let i = 0; i < living.length; i++)
    for (let j = i + 1; j < living.length; j++) {
      const p = living[i].rival,
        q = living[j].rival;
      const d = sub(q.pos, p.pos),
        gap = Math.hypot(...d),
        min = 0.47 * (p.size + q.size);
      if (gap >= min) continue;
      const n = gap ? mul(d, 1 / gap) : [1, 0, 0];
      const before = p.pos;
      p.pos = constrainArena(p, add(p.pos, mul(n, -(min - gap) * 0.5)));
      q.pos = constrainArena(q, add(q.pos, mul(n, min - gap + dot(sub(p.pos, before), n))));
      support(p);
      support(q);
    }
}

function tick(g, dt, input) {
  if (g.freeze > 0) {
    g.freeze -= dt;
    return;
  }
  g.time += dt;
  animate(g, dt);
  if (g.pairs && !g.result) chooseTarget(g);
  const a = g.player,
    b = g.rival;
  for (const actor of g.actors) {
    recovery(actor, dt);
    if (!g.result && actor.fellAt !== undefined) settleActor(g, actor, dt);
    const step = actor.rig?.reaction;
    if (step?.landed && !step.heard && actor.health) {
      step.heard = true;
      g.sounds.push('catchStep');
    }
  }
  if (g.result) {
    a.contact = b.contact = null;
    g.after += dt;
    // Finish the last motion, then lower the arm as the other rig falls.
    // Use the last target so a truncated export has the same follow-through.
    if ((b.intent === 'replay' || b.intent === 'combo') && b.health && b.finishAim) {
      const settle = smoothstep(0.18, 0.79, g.after);
      follow(
        b,
        lerp(b.finishAim[0], 0.8, settle),
        lerp(b.finishAim[1], -0.5, settle),
        1 - settle,
        false,
        0,
        dt,
      );
    }
    if (g.after > 0.42 && g.endSound) {
      g.sounds.push(g.endSound);
      g.endSound = null;
    }
    for (const actor of g.actors) settleActor(g, actor, dt);
    return;
  }
  const { z = 0, turn = 0, extend = false, block = false, level = 0, crouch = false } = input;
  const rotation = (input.roll ?? 0) - a.roll;
  a.roll += clamp(rotation, -dt * 18, dt * 18);
  const stowing = !!input.stowed && !!a.parts.rightArm;
  if (stowing !== a.stowed) {
    a.stowed = stowing;
    a.trail.length = 0;
    a.cooldown = 0.22;
    if (a.rig) delete a.rig.nodes.tip;
    g.trace.length = 0;
  }
  a.off = a.off.map((v, i) => lerp(v, input.off?.[i] ?? 0, 1 - Math.exp(-dt * 20)));
  const recovering = !!a.rig?.reaction;
  if (recovering) g.clip = 0;
  jumpMotion(a, dt, !recovering && crouch, !recovering && g.pendingJump, !recovering && g.pendingFlip, z < 0);
  g.pendingJump = g.pendingFlip = false;
  moveByInput(a, b, input, dt);
  const living = g.pairs ? g.pairs.filter((p) => p.rival.health) : [g];
  const flanks = g.pairs && !input.rival ? formation(g, living) : null;
  const motions = living.map((state) => {
    state.time = g.time;
    const rival = state.rival;
    const strike = controlRival(state, distance(a.pos, rival.pos), dt, input.rival, flanks?.get(state));
    return { state, rival, strike };
  });
  if (g.pairs) spaceRivals(living);
  for (const state of living) {
    const rival = state.rival;
    state.bearing = bearingTo(a, rival);
    if (!rival.rig?.reaction) rival.yaw = state.bearing + Math.PI;
  }
  if (g.pairs) {
    const delta = bearingTo(a, b) - g.bearing;
    g.bearing += clamp(Math.atan2(Math.sin(delta), Math.cos(delta)), -dt * 3.2, dt * 3.2);
    g.focus = mix(g.focus, b.pos, 1 - Math.exp(-9 * dt));
  }
  if (g.locked && !recovering) {
    const delta = g.bearing - a.yaw;
    a.yaw += clamp(Math.atan2(Math.sin(delta), Math.cos(delta)), -dt * 4, dt * 4);
  } else if (!recovering) a.yaw += turn * dt * 2.7;
  if (g.arcade) {
    const p = 0.74 - g.clip;
    const sweep = smoothstep(0.13, 0.41, p),
      reset = smoothstep(0.43, 0.74, p);
    follow(
      a,
      lerp(0.88 - 1.82 * sweep, 0.88, reset),
      lerp(g.level, 0.04, reset) + 0.84 * Math.sin(reset * Math.PI),
      g.clip > 0 ? 1 : 0,
      block,
      level,
      dt,
    );
    g.clip = Math.max(0, g.clip - dt);
  } else follow(a, ...g.aim, extend ? 1 : 0, block, level, dt);

  // Advance the player once, even when several independent rigs are in range.
  const prevA = updatePose(a, g.time, dt);
  for (const m of motions) {
    const other = m.rival;
    m.prev = updatePose(other, g.time, dt);
    const last = g.last;
    m.push = shields(g, m.state, a, other, prevA, m.prev, dt);
    if (g.last !== last) m.state.last = g.last;
  }
  sampleSwing(a, prevA, g.time, dt);
  let primary = motions[0];
  for (const m of motions) {
    const other = m.rival;
    sampleSwing(other, m.prev, g.time, dt);
    m.contacts = solveContacts(a, other, prevA, m.prev, dt);
    const { left, right, steel } = m.contacts;
    m.playerContact = left ?? steel ?? m.push;
    if (m.playerContact && (!primary.playerContact || (left && !primary.contacts.left))) primary = m;
    recordContact(a, left ?? steel, g.time, dt);
    recordContact(other, right ?? steel, g.time, dt);
    other.contact = right ?? steel ?? m.push;
  }
  a.contact = primary.playerContact;
  trackMotion(g, a, prevA, dt, true);
  for (const m of motions) trackMotion(g, m.rival, m.prev, dt, m.strike);
  const traced = input.rival ? b : a;
  if (traced.pose.armed) g.trace.push({ tip: traced.pose.tip, power: traced.power, time: g.time });
  while (g.trace.length && g.time - g.trace[0].time > 1) g.trace.shift();

  // One separation clock for the player's swing. An empty contact against
  // a distant actor must not re-arm it while the player is still in contact.
  for (const m of motions) {
    const last = g.last;
    resolvePair(g, m, prevA, dt, m === primary);
    if (last !== g.last) m.state.last = g.last;
    if (g.result) break;
  }
  if (g.pairs && !g.result && !g.rival.health) chooseTarget(g);
}

function trackMotion(g, actor, prev, dt, strike) {
  const p = actor.pose;
  if (p.armed) {
    actor.speed = prev.armed ? distance(p.tip, prev.tip) / dt : 0;
    actor.trail.push({ tip: p.tip, base: p.base, speed: actor.speed, time: g.time });
  } else actor.speed = 0;

  if (actor.pose.armed && actor.speed > 8 && !actor.swing && !actor.rig?.reaction && strike) {
    actor.swing = true;
    if (!actor.contact && !actor.cooldown && g.time - actor.lastWhoosh > 0.32) {
      g.sounds.push('slash');
      actor.lastWhoosh = g.time;
    }
  } else if (actor.speed < 4) actor.swing = false;
}

function resolvePair(g, { state, rival: b, prev: prevB, contacts }, prevA, dt, resolvePlayer) {
  const a = g.player;
  state.steelHeld = Math.max(0, state.steelHeld - dt);
  if (contacts.steel) {
    if (
      !state.steelHeld &&
      !a.cooldown &&
      !b.cooldown &&
      contacts.steel.speed > MIN_SPEED &&
      effort(a, 'rightArm') > 0.12 &&
      effort(b, 'rightArm') > 0.12
    ) {
      stop(g, state, b, a, contacts.steel.point, false, contacts.steel.speed);
    }
    state.steelHeld = 0.12;
  }
  if (resolvePlayer) hit(g, state, a, b, prevA, prevB, contacts.left, dt);
  if (!g.result && b.health && prevB.armed === b.pose.armed)
    hit(g, state, b, a, prevB, prevA, contacts.right, dt);
}

export function advance(g, dt, input = {}) {
  g.sounds.length = 0;
  // Keep one-shot events through hit stop and frames shorter than STEP.
  if (input.jump) g.pendingJump = true;
  if (input.flip) g.pendingFlip = true;
  g.remainder += dt;
  while (g.remainder >= STEP - 1e-10) {
    tick(g, STEP, input);
    g.remainder -= STEP;
  }
}
