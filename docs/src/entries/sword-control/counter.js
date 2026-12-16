import { clamp } from '../../gl-utils.js';
import { effort } from './motors.js';

// Short gestures rather than replay ticks. Each follow-up requires a fresh
// collision. The regular movement, joint and collision solvers own the outcome.
const beats = [
  { from: [1, 0.75], to: [-1, -0.85], wind: 0.45, side: -1 },
  { from: [1, 0.45], to: [-1, -0.66], wind: 50 / 120, side: -1 },
  { from: [1, 0.81], to: [-1, 0.06], wind: 0.42, side: 1 },
  { from: [1, 0.85], to: [-1, -0.4], wind: 0.41, side: -1 },
];

// When the player has turned past the boar, circle the other way
// and change the rhythm. Commit to one route until the next opening.
const flank = [
  { from: [1, 0.81], to: [-1, 0.06], wind: 0.45, side: 1 },
  { from: [1, 0.81], to: [-1, 0.06], wind: 0.42, side: 1 },
  { from: [1, 0.85], to: [-1, -0.54], wind: 0.44, side: -1 },
  { from: [-1, 0.55], to: [1, -0.85], wind: 0.41, side: 1 },
];

function retire(g) {
  g.combo = null;
  // Rejoin the normal recovery, including its decision to yield or circle.
  g.phase = 1.86;
  g.pursuit = 0;
  g.comboReady = g.time + 4;
  g.deflected = g.resolved = true;
}

export function counterInput(g, gap, blocked, dt) {
  const { player: a, rival: b, last } = g;
  if (!g.active || b.weapon !== 'hatchet' || b.shield) return;
  const unsafe =
    blocked ||
    b.stunned ||
    effort(b, 'rightArm') < 0.58 ||
    !b.parts.leftLeg ||
    !b.parts.rightLeg ||
    b.rig.balance < 0.65 ||
    a.lift > 0.38 ||
    gap > 2.65 ||
    a.guard > 0.24;
  if (!g.combo) {
    if (unsafe || b.rig.blocked || g.plan || g.time < g.comboReady || b.rig.settling > 0) return;
    const recent = last && g.time - last.time < 0.21;
    const stagger = recent && last.kind === 'hurt' && last.amount >= 16 && !last.lost;
    const rebound =
      recent &&
      last.kind === 'clash' &&
      (last.material === 'steel' ||
        (last.material === 'shield' && last.defender === 'player' && a.rig.reaction));
    const stroke = a.latest;
    const sinceSwing = stroke ? g.time - stroke.path.at(-1).time : Infinity;
    const missed =
      g.time > 0.72 &&
      stroke &&
      !stroke.impact &&
      stroke.peak.power >= 66 &&
      sinceSwing > 0.045 &&
      sinceSwing < 0.13 &&
      !a.contact &&
      g.phase < 1.38 &&
      !b.cooldown &&
      gap < 2.22;
    if (!stagger && !rebound && !missed) return;
    const flanking = Math.sin(a.yaw - g.bearing) > 0.18;
    const longOpening = missed || (rebound && last.material === 'steel');
    g.combo = { flanking, index: 0, elapsed: 0, contact: last, limit: longOpening ? 4 : 3 };
    g.phase = g.pursuit = 0;
  }
  const plan = g.combo;
  const fresh = last !== plan.contact;
  const followUp =
    fresh && last?.kind === 'hurt' && last.amount >= 15 && !last.lost && plan.index + 1 < plan.limit;
  if (unsafe || b.contact?.stone || (fresh && !followUp)) {
    retire(g);
    return;
  }
  if (followUp) {
    plan.index++;
    plan.wait = 0;
    plan.elapsed = 0;
    plan.contact = last;
  }
  const beat = (plan.flanking ? flank : beats)[plan.index];
  const t = plan.elapsed;
  // Don't pin the other rig in an endless reaction. Hold the wind-up
  // until the player has a window to move or raise their guard.
  if (t >= beat.wind - 0.19 && t < beat.wind && a.rig.reaction) {
    plan.wait = (plan.wait ?? 0) + dt;
    if (plan.wait > 0.44) {
      retire(g);
      return;
    }
    return { aim: beat.from, extend: false, swing: false, x: 0, z: 0 };
  }
  plan.elapsed += dt;
  const swing = t >= beat.wind;
  if (t > beat.wind + 0.2) {
    retire(g);
    return;
  }
  const dash = plan.index > 0;
  const stride = t >= beat.wind - (dash ? 0.15 : 0.16) - 1e-6 && t < beat.wind + 0.03;
  const front = dash ? clamp((gap - 1.25) * 8, 0, 3.32) : clamp((gap - 1.96) * 6, 0, 3.8);
  return {
    aim: swing ? beat.to : beat.from,
    extend: t > beat.wind - 0.06,
    swing,
    x: stride ? beat.side * (dash ? 3.32 : 2.65) : 0,
    z: stride ? front : 0,
  };
}
