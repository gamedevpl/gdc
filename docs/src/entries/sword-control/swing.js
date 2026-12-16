import { sub, dot, unit } from './math.js';
import { weapons } from './equipment.js';
import { effort } from './motors.js';

// A game score, not a force measurement. Read the unconstrained pose once
// before contacts. Subtract hip translation but retain rotation of the rig.
export function sampleSwing(a, before, time, dt) {
  const p = a.pose;
  const delta = sub(sub(p.tip, before.tip), sub(p.hip, before.hip));
  const travel = Math.hypot(...delta);
  // Signed angular rates from the body axes at the fixed 120 Hz step.
  // They stay continuous at the upside-down pose and across a full turn.
  const yaw = dot(p.forward, before.right) / dt;
  const pitch = dot(p.bodyUp, before.bodyForward) / dt;
  const spin = Math.hypot(yaw, pitch);
  const drive = Math.hypot(a.vx, a.vy);
  const steering = drive > 0.95;
  const turning = spin > 0.95;
  const follow = a.followThrough;
  if (follow) {
    const sameArm = steering && a.vx * follow.x + a.vy * follow.y > 0;
    const sameTurn = turning && yaw * follow.yaw + pitch * follow.pitch > 0;
    // A fresh arm gesture can begin while the body keeps turning.
    if (!sameArm && (!sameTurn || (steering && !a.rig?.blocked))) a.followThrough = null;
  }
  const active =
    !a.followThrough &&
    p.armed &&
    before.armed &&
    !a.stunned &&
    !a.rig?.reaction &&
    a.guard < 0.4 &&
    !a.rig?.blocked &&
    (steering || turning) &&
    travel > dt * 2;
  if (!active || (a.motion && dot(a.motion, delta) < 0)) {
    a.travel = 0;
    a.power = 0;
    a.motion = null;
    a.stroke = null;
  }
  if (!active) return;
  if (!a.stroke) a.stroke = { start: time, path: [], peak: null, impact: null };
  a.motion = delta;
  a.travel += Math.min(travel, dt * 24);
  const gear = weapons[a.weapon];
  const strength = gear.power * effort(a, 'rightArm');
  // Travel already contains both motions. Only raise the input-based
  // ceiling, so opposing motions can still cancel each other.
  const speedLimit = drive * 3.8 + spin * gear.length;
  const score = Math.min(travel / dt, speedLimit) * strength * unit(a.travel / 1.05);
  a.power = Math.round(100 * unit(score / 26));
  const stroke = a.stroke;
  stroke.yaw = turning ? yaw : 0;
  stroke.pitch = turning ? pitch : 0;
  stroke.steering = steering;
  // Do not turn recoil or continued pressure after contact into a new maximum.
  if (stroke.impact) return;
  const sample = { point: [...p.tip], power: a.power, time };
  stroke.path.push(sample);
  if (stroke.path.length > 120) stroke.path.shift();
  if (!stroke.peak || sample.power > stroke.peak.power) stroke.peak = sample;
  // A short body turn can peak below the hand-only display threshold.
  if (a.power >= (turning ? 5 : 14)) a.latest = stroke;
}

export function recordContact(a, contact, time, dt) {
  if (!a.stroke || !contact || a.stroke.impact) return;
  // A collision can stop the solved tip for a few ticks even while the
  // same command continues. A held turn must not restart the peak.
  const { steering, yaw, pitch } = a.stroke;
  a.followThrough = { x: steering ? a.vx : 0, y: steering ? a.vy : 0, yaw, pitch };
  a.stroke.impact = { point: [...contact.point], time, power: impactPower(a, contact, dt) };
}

export function impactPower(a, contact, dt) {
  if (!a.stroke) return 0;
  if (!contact.normal || !contact.relative) return Math.round(a.power * unit((contact.speed ?? 0) / 14));
  const closing = Math.max(0, -dot(contact.relative, contact.normal) / dt);
  return Math.round(a.power * unit(closing / 14));
}

// Rotation can register a peak on its own. Preserve the active arm
// requirement for a finishing move.
export function canFinish(a, contact, dt, time) {
  return (
    a.pose.armed &&
    a.stroke?.steering &&
    a.travel >= 1.65 &&
    a.stroke.impact?.time === time &&
    impactPower(a, contact, dt) >= 74
  );
}
