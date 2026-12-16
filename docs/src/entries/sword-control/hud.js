import { cross3 } from '../../gl-utils.js';
import { add, dot, mul } from './math.js';
import { faces } from './faces.js';
import { examples } from './replay.js';
import { capacity, limbs } from './motors.js';
import { limits, parts, weapons, builds } from './equipment.js';
import { projectToScreen } from '../../studio-gl.js';

export function movementPad(audio) {
  const el = document.createElement('div');
  el.id = 'sword-pad';
  el.style.cssText =
    'position:fixed;z-index:2;pointer-events:auto;touch-action:none;width:90px;height:90px;border:2px solid #8ce2ff99;border-radius:50%;background:#14162570;display:grid;place-items:center';
  const knob = el.appendChild(document.createElement('div'));
  knob.style.cssText =
    'width:36px;height:36px;border-radius:50%;border:2px solid #b2ffff;background:#2c535bd9';
  const pad = {
    x: 0,
    z: 0,
    mount() {
      document.querySelector('.stage').append(el);
      window.addEventListener('blur', pad.reset);
    },
    remove() {
      pad.reset();
      el.remove();
      window.removeEventListener('blur', pad.reset);
    },
    reset() {
      pad.x = pad.z = 0;
      knob.style.transform = '';
    },
    place(f, hidden) {
      el.hidden = !!hidden;
      if (el.isConnected) {
        el.style.left = f.left + 16 + 'px';
        el.style.top = f.bottom - 112 + 'px';
      }
    },
  };
  function drag(e) {
    if (!el.hasPointerCapture(e.pointerId)) return;
    const r = el.getBoundingClientRect();
    const x = e.clientX - r.left - 45,
      z = r.top + 45 - e.clientY;
    const length = Math.max(32, Math.hypot(x, z));
    pad.x = x / length;
    pad.z = z / length;
    knob.style.transform = 'translate(' + pad.x * 30 + 'px,' + -pad.z * 30 + 'px)';
  }
  el.onpointerdown = (e) => {
    audio.unlock();
    el.setPointerCapture(e.pointerId);
    drag(e);
  };
  el.onpointermove = drag;
  el.onlostpointercapture = pad.reset;
  return pad;
}

// CSS pixels on a fixed scale. A weak swing should still look thinner
// than a strong one even when both have a gold peak.
export function traceWidth(power, small = false) {
  return 1.3 + ((small ? 7 : 10.7) * power) / 100;
}

export function drawSwingTrace(ctx, path, peak, project, small, cyan, gold, ink) {
  const points = path.map(({ point, power }) => {
    const p = project(point);
    return p && { x: p.x, y: p.y, radius: traceWidth(power, small) / 2, power };
  });
  // Each pair of samples forms a taper with round ends. Fill the whole
  // path at once to avoid seams at the joins and on tight curves.
  function ribbon(threshold, color, outline) {
    ctx.beginPath();
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1],
        b = points[i];
      if (!a || !b || Math.max(a.power, b.power) < threshold) continue;
      const angle = Math.atan2(b.y - a.y, b.x - a.x) - Math.PI / 2;
      ctx.moveTo(b.x + b.radius * Math.cos(angle), b.y + b.radius * Math.sin(angle));
      ctx.arc(b.x, b.y, b.radius, angle, angle + Math.PI);
      ctx.arc(a.x, a.y, a.radius, angle + Math.PI, angle + 2 * Math.PI);
      ctx.closePath();
    }
    if (outline) {
      ctx.lineJoin = 'round';
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = ink;
      ctx.stroke();
    }
    ctx.fillStyle = color;
    ctx.fill();
  }
  ribbon(0, cyan, true);
  ribbon(peak.power * 0.95, gold, false);
}

export function drawHud(
  ctx,
  g,
  f,
  w,
  h,
  vp,
  lang,
  { inspect, ready, setup, review, touch, cleanReplay, balanceDemo, actor = g.player },
) {
  if (setup) return;
  const showStatus = review || (!ready && !g.result);
  const pl = lang === 'pl';
  const x = f.cx * w;
  const small = f.width < 530;
  const y = w > 780 ? 90 : 74;
  const number = (v, d = 1) => (pl ? v.toFixed(d).replace('.', ',') : v.toFixed(d));
  const cyan = '#76fbfb',
    red = '#ff7762',
    gold = '#ffd07e',
    ink = '#161427';
  ctx.save();
  function label(msg, x, y, color, size = 14, align = 'center') {
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.font = 'bold ' + size + 'px Proxima, sans-serif';
    ctx.fillText(msg, x, y);
  }
  function panel(x, y, width, height) {
    ctx.fillStyle = '#141325e6';
    ctx.fillRect(x, y, width, height);
    ctx.strokeStyle = '#ffcb775c';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, width - 1, height - 1);
  }
  const t = (p, e) => (pl ? p : e);
  const span = Math.min(f.width * 0.48, 290);
  const height = small ? 51 : 60;
  const project = (p) => projectToScreen(vp, ...p, w, h);
  function stroke(a, b, color, width) {
    ctx.beginPath();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.moveTo(...a);
    ctx.lineTo(...b);
    ctx.stroke();
  }
  function status(a, sign) {
    const color = sign === 1 ? cyan : red;
    const pos = x - span * sign;
    const left = pos + sign * (small ? 30 : 42);
    const end = x - sign * (small ? 18 : 24);
    const align = sign === 1 ? 'left' : 'right';
    const name = sign === 1 ? t('TY', 'YOU') : builds[a.build][lang].toUpperCase();
    const kit = !a.health
      ? '—'
      : a.stowed
        ? t('Schowana', 'Stowed')
        : a.parts.rightArm
          ? weapons[a.weapon][lang]
          : t('Bez broni', 'Disarmed');
    const guard = a.pose.shield ? (small && span < 171 ? '  ◆' : t(' + tarcza', ' + shield')) : '';
    const remaining =
      sign === -1 && g.pairs ? g.rivals.filter((r) => r.health).length + '/' + g.rivals.length : '';
    const title = remaining
      ? (small ? t('DZIKI ', 'BOARS ') : name + ' · ') + remaining
      : g.duel
        ? name
        : sign === 1
          ? t('TRENING', 'PRACTICE')
          : t('TRAFIENIA', 'HITS');
    const intent =
      sign === -1 &&
      inspect &&
      g.duel &&
      !g.result &&
      !small &&
      {
        approach: t('podejście', 'approach'),
        guard: t('blok', 'guard'),
        windup: t('zamach', 'windup'),
        strike: t('atak', 'attack'),
        recover: t('powrót', 'recover'),
        circle: t('okrążanie', 'circle'),
        flank: t('obejście bokiem', 'flank'),
        cover: t('osłona', 'cover'),
        yield: t('odskok', 'retreat'),
        feint: t('zwód', 'feint'),
        detour: t('obejście', 'detour'),
      }[a.intent];
    label(intent ? title + ' · ' + intent : title, left, y - 14, color, small ? 11 : 13, align);
    if (!g.duel || inspect) {
      label(
        g.duel ? a.health : sign === 1 ? '∞' : g.hits,
        end,
        y - 14,
        '#fff6df',
        small ? 12 : 15,
        sign === 1 ? 'right' : 'left',
      );
    }
    ctx.fillStyle = '#59465b';
    ctx.fillRect(left, y - 2, end - left, inspect ? 5 : 1);
    if (inspect) {
      ctx.fillStyle = color;
      ctx.fillRect(left, y - 2, (end - left) * (a.health / 100), 5);
    }
    const phase = a.rig?.reaction?.phase;
    const reaction =
      phase === 'step'
        ? t('Krok ratunkowy', 'Catch step')
        : phase === 'buckle'
          ? t('Ugięcie nóg', 'Buckling')
          : phase === 'rise'
            ? t('Powrót do pionu', 'Recovering')
            : null;
    label(reaction ?? kit + guard, left, y + 14, reaction ? gold : '#ffefd2', small ? 10.5 : 13, align);
    // Anatomical left/right are shown from the fighter's back for both sides.
    ctx.save();
    ctx.translate(pos + sign * (small ? 15 : 21), y);
    if (small) ctx.scale(0.82, 0.82);
    const max = a.rig ? capacity : limits;
    const partColor = (k) =>
      a.parts[k] === 0
        ? '#423844'
        : a.motor?.[k]?.signal < 1
          ? '#ed81ff'
          : a.parts[k] < max[k] * 0.48
            ? '#ff8b38'
            : a.parts[k] < max[k]
              ? gold
              : color;
    ctx.lineCap = 'round';
    stroke([0, -16], [0, -14], partColor('head'), 8);
    stroke([0, -6], [0, 2], partColor('body'), 9);
    for (const s of [-1, 1]) {
      const key = s > 0 ? 'right' : 'left';
      stroke([s * 7, -7], [s * 10, 3], partColor(key + 'Arm'), 4.4);
      stroke([s * 3, 6], [s * 5, 17], partColor(key + 'Leg'), 5);
    }
    ctx.restore();
  }
  function header() {
    panel(x - span, y - height / 2, 2 * span, height);
    status(g.player, 1);
    status(g.rival, -1);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.PI * 0.25);
    ctx.fillStyle = gold;
    const d = small ? 10 : 14;
    ctx.fillRect(-d, -d, 2 * d, 2 * d);
    ctx.fillStyle = ink;
    ctx.fillRect(1 - d, 1 - d, 2 * d - 2, 2 * d - 2);
    for (let i = 0; i < 2; i++) {
      ctx.rotate(Math.PI / 2);
      stroke([-d * 0.72, 0], [d * 0.7, 0], gold, 2);
      stroke([-d * 0.41, -d * 0.32], [-d * 0.41, d * 0.32], gold, 2);
    }
    ctx.restore();
  }
  function motorReadout(a, sign) {
    if (!showStatus || !a.rig || !a.health || f.height < 190) return;
    const id = limbs.find((k) => a.parts[k] && a.motor[k].signal < 1) || a.affected;
    if (!id || !a.parts[id]) return;
    const m = a.motor[id],
      age = g.time - (a.affectedAt ?? 0);
    if (!inspect && !review && age > 2.65) return;
    const bw = span - (small ? 7 : 22),
      bx = x + (sign < 0 ? -span : span - bw);
    const by = y + height / 2 + 6;
    const disabled = m.signal < 1;
    const color = disabled ? '#ed97ff' : gold;
    const title =
      parts[lang][id] +
      ' · ' +
      (!m.signal
        ? t('brak kontroli', 'no control')
        : disabled
          ? t('powrót', 'recovering')
          : t('osłabienie', 'weak'));
    panel(bx, by, bw, small ? 46 : 54);
    label(title, bx + bw / 2, by + 10, color, small ? 10.5 : 13);
    const bar = (offset, value, caption, col) => {
      const start = bx + (small ? 45 : 62);
      const width = bw - (small ? 80 : 107);
      label(caption, bx + 7, by + offset, '#fff0d3', small ? 10 : 12, 'left');
      ctx.fillStyle = '#59465b';
      ctx.fillRect(start, by + offset - 2.5, width, 5);
      ctx.fillStyle = col;
      ctx.fillRect(start, by + offset - 2.5, width * value, 5);
      label(Math.round(value * 100) + '%', bx + bw - 6, by + offset, col, small ? 10 : 12, 'right');
    };
    bar(small ? 24 : 27, m.strength, t('Siła', 'Force'), gold);
    bar(small ? 37 : 42, m.signal, t('Sygnał', 'Signal'), '#e799ff');
  }
  motorReadout(g.player, -1);
  motorReadout(g.rival, 1);
  if (inspect || (review && !cleanReplay)) {
    // Draw the projected capsules from the model with rounded line ends.
    for (const [a, col] of [
      [g.rival, red],
      [g.player, cyan],
    ]) {
      const s = a.rig?.reaction;
      if (s) {
        const ring = (p, r, color) => {
          const c = project(p);
          if (!c) return;
          ctx.beginPath();
          ctx.ellipse(c.x, c.y, r, r * 0.49, 0, 0, Math.PI * 2);
          ctx.strokeStyle = color;
          ctx.lineWidth = 2.5;
          ctx.stroke();
        };
        const lead = a.pose.legs[s.lead]?.foot;
        const trail = a.pose.legs[s.trail]?.foot;
        if (trail) ring(trail, 15, cyan);
        if (lead) {
          ring(lead, 16, gold);
          const from = project(s.points[s.lead]),
            to = project(lead);
          if (from && to) {
            ctx.save();
            ctx.setLineDash([4, 3]);
            stroke([from.x, from.y], [to.x, to.y], gold, 2);
            ctx.restore();
          }
        }
        if (inspect) {
          const c = project(s.predicted),
            hip = project(a.pose.hip);
          if (c && hip) {
            stroke([hip.x, hip.y], [c.x, c.y], '#ffe18fb0', 1.8);
            ring(s.predicted, 9, '#ffecb9');
          }
        }
      }
      if (balanceDemo && !inspect) continue;
      for (const z of a.pose.zones) {
        const c = project(z.p),
          b = project(z.q),
          edge = project([z.p[0], z.p[1] + z.r, z.p[2]]);
        if (!c || !b || !edge || !a.health) continue;
        ctx.lineCap = 'round';
        const diameter = Math.abs(c.y - edge.y) * 2;
        const tint =
          a.motor?.[z.part]?.signal < 1
            ? '#ef86ff'
            : a.parts[z.part] < (a.rig ? capacity : limits)[z.part]
              ? gold
              : col;
        stroke([c.x, c.y], [b.x + 0.001, b.y], tint + '60', diameter);
        stroke([c.x, c.y], [b.x + 0.001, b.y], ink + '70', Math.max(1, diameter - 4));
      }
      const disk = a.pose.shield;
      if (disk) {
        const { p, n, r } = disk;
        const vertical = a.pose.bodyUp,
          horizontal = cross3(vertical, n);
        ctx.beginPath();
        for (let i = 0; i <= 36; i++) {
          const angle = (i * Math.PI) / 18,
            s = r * Math.sin(angle);
          const q = project(add(p, add(mul(horizontal, s), mul(vertical, r * Math.cos(angle)))));
          if (q) ctx.lineTo(q.x, q.y);
        }
        ctx.strokeStyle = gold;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
    let prev = null;
    ctx.lineCap = 'round';
    for (const sample of g.trace) {
      const q = project(sample.tip);
      if (q && prev) {
        ctx.globalAlpha = Math.max(0, 0.95 - (g.time - sample.time) * 0.85);
        stroke([prev.x, prev.y], [q.x, q.y], cyan, traceWidth(sample.power, small));
      }
      prev = q;
    }
    ctx.globalAlpha = 1;
    const s = small ? 30 : 42,
      px = w - s - 17,
      py = y + height / 2 + s + 18 + (g.rival.affected && f.width < 780 ? 55 : 0);
    if ((!balanceDemo || inspect) && f.height > 240 && (f.width > 360 || f.height > 345)) {
      panel(px - s - 4, py - s - 4, 2 * s + 8, 2 * s + 8);
      for (const v of [-1, 0, 1]) {
        stroke([px - s, py + v * s], [px + s, py + v * s], '#cfddff38', 1);
        stroke([px + v * s, py - s], [px + v * s, py + s], '#cfddff38', 1);
      }
      const [x0, y0] = actor.recordedAim ?? g.aim;
      if (!g.arcade) {
        stroke([px + s * x0 - 5, py - s * y0], [px + s * x0 + 5, py - s * y0], gold, 2);
        stroke([px + s * x0, py - s * y0 - 5], [px + s * x0, py - s * y0 + 5], gold, 2);
      }
      // Show the physical direction after deflection and motor loss.
      if (actor.pose.armed) {
        const { dir, right, bodyForward, bodyUp } = actor.pose;
        const dy = dot(dir, bodyUp);
        const yaw = Math.atan2(dot(dir, right), dot(dir, bodyForward)) + 0.12;
        const limit = (v) => Math.max(-1, Math.min(1, v));
        const u = limit(Math.atan2(Math.sin(yaw), Math.cos(yaw)) / 1.52);
        const v = limit(Math.asin(limit(dy)) / 1.12);
        ctx.fillStyle = cyan;
        ctx.beginPath();
        ctx.arc(px + s * u, py - s * v, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  const swing = actor.latest;
  if (swing && !ready && (!balanceDemo || inspect || !g.rival.rig?.reaction)) {
    const { peak, path, impact } = swing;
    const age = g.time - (impact ?? path.at(-1)).time;
    const detailed = inspect || review;
    if (age < (detailed ? 2 : 0.78)) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, ((detailed ? 2 : 0.78) - age) * 4);
      drawSwingTrace(ctx, path, peak, project, small, cyan, gold, ink);
      ctx.shadowColor = ink;
      ctx.shadowBlur = 3;
      const c = project(peak.point);
      const q = impact && detailed ? project(impact.point) : null;
      if (c) {
        const direction = c.x < (q?.x ?? x) ? -1 : 1;
        const tx = Math.min(w - 54, Math.max(f.left + 54, c.x + direction * 48));
        const ty = Math.max(y + height / 2 + (detailed ? 32 : 20), Math.min(f.bottom - 80, c.y - 24));
        stroke([c.x, c.y], [tx, ty], gold, 1.3);
        const size = small ? 7 : 9;
        ctx.beginPath();
        ctx.moveTo(c.x, c.y - size);
        ctx.lineTo(c.x + size, c.y);
        ctx.lineTo(c.x, c.y + size);
        ctx.lineTo(c.x - size, c.y);
        ctx.closePath();
        ctx.strokeStyle = ink;
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.fillStyle = gold;
        ctx.fill();
        panel(tx - 38, ty - (detailed ? 26 : 11), 76, detailed ? 38 : 23);
        label('MAX ' + peak.power + '%', tx, ty - (detailed ? 14 : 0), gold, 13);
        if (detailed)
          label('+' + Math.round((peak.time - swing.start) * 1000) + ' ms', tx, ty + 1, '#fff2dc', 12);
      }
      if (q) {
        ctx.beginPath();
        ctx.arc(q.x, q.y, 7, 0, Math.PI * 2);
        ctx.strokeStyle = cyan;
        ctx.lineWidth = 2;
        ctx.stroke();
        const offset = actor === g.rival && c ? (q.x < c.x ? -96 : 96) : 0;
        const px = Math.min(w - 59, Math.max(f.left + 59, q.x + offset));
        if (offset) stroke([q.x, q.y], [px, q.y + 27], cyan, 1.3);
        panel(px - 54, q.y + 15, 108, 23);
        label(t('Kontakt ', 'Contact ') + impact.power + '%', px, q.y + 27, cyan, 13);
      }
      ctx.restore();
    }
  }
  const last = g.last;
  const age = last ? g.time - last.time : Infinity;
  const clash = last?.kind === 'clash',
    slow = last?.kind === 'slow';
  const notice = clash
    ? examples[last.material][lang]
    : slow
      ? t('Dotknięcie', 'Touch')
      : parts[lang][last?.zone];
  const side = faces[last?.face]?.[lang];
  const touchPoint = g.player.contact?.point ?? g.rival.contact?.point;
  if ((review || inspect) && (touchPoint || age < 0.87)) {
    const c = project(touchPoint ?? last.point);
    if (c) {
      ctx.beginPath();
      ctx.arc(c.x, c.y, 9, 0, Math.PI * 2);
      ctx.strokeStyle = gold;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
  // On small replay screens the contact strip already names the surface.
  // Leave the space at the point of impact for the MAX and contact markers.
  const compactReplay = small && review && !cleanReplay && !inspect;
  if (age < 0.87 && (!compactReplay || last.lost || last.critical)) {
    const p = project(last.point);
    if (p) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, (0.87 - age) * 4);
      ctx.shadowColor = ink;
      ctx.shadowBlur = 6;
      label(
        last.critical
          ? t('KRYTYK', 'CRITICAL')
          : last.lost
            ? '− ' + notice
            : clash || slow
              ? notice
              : inspect
                ? (side ?? '') + ' −' + last.amount
                : (side ?? notice),
        Math.min(w - 80, Math.max(f.left + 80, p.x)),
        p.y - 34 - 68 * age,
        last.kind === 'hurt' ? red : gold,
        slow ? 17 : 23,
      );
      ctx.restore();
    }
  }
  if (!review && !g.result && g.player.stowed) {
    panel(x - 98, f.bottom - 60, 196, 34);
    label(t('PPM · Dobądź', 'Right click · Draw'), x, f.bottom - 43, gold, 14);
  }
  if (!ready && !g.result && f.height > 245 && !g.player.stowed) {
    const info = last
      ? (side && !clash ? side + ' · ' + notice : notice) + '  ·  ' + number(last.speed) + ' m/s'
      : review
        ? t('Złoty romb · szczyt zamachu', 'Gold diamond · swing peak')
        : g.arcade
          ? t('Kliknij na wybranej wysokości', 'Click high, middle or low')
          : touch
            ? t('Przeciągnij, by ruszyć ręką', 'Drag to move your arm')
            : t('Shift lub LPM · blok', 'Shift or left click · block');
    if (review) {
      if (!cleanReplay && f.height > 350 && !(g.player.affected || g.rival.affected)) {
        panel(x - 110, y + height / 2 + 6, 220, 28);
        label(info, x, y + height / 2 + 20, gold, 13);
      }
    } else if (!touch || f.width > 460) {
      const bw = Math.min(f.width - 26, 250),
        px = w - bw - (touch ? 106 : 16),
        py = f.bottom - 72;
      panel(px, py, bw, 56);
      label(
        g.arcade ? 'ARCADE' : g.active ? 'VSIM + IK' : t('RĘCZNIE', 'FREEHAND'),
        px + 12,
        py + 17,
        cyan,
        12,
        'left',
      );
      label(number(g.player.speed) + ' m/s', px + bw - 12, py + 17, '#fff5dc', 15, 'right');
      label(info, px + 12, py + 38, last?.kind === 'hurt' ? red : gold, 13, 'left');
    }
  }
  // Keep the status bars legible when the trace crosses the top of the view.
  if (showStatus) header();
  ctx.restore();
}
