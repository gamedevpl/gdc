// Keep the tactical overlay and picking in CSS coordinates. Only the
// WebGL backing store responds to sustained frame pressure.
const budgets = [810000, 1050000, 1390000, 1850000, 2470000, 3300000, 4400000, 5900000, 8000000];

export function resolution() {
  let tier = 2,
    slow = 0,
    frames = 0,
    good = 0,
    cooldown = 0;
  let width = 0,
    height = 0,
    pixels = 0;
  function scale(w, h) {
    if (w !== width || h !== height) {
      width = w;
      height = h;
      pixels = w * h;
      frames = slow = good = 0;
      const ceiling = budgets.findIndex((n) => n >= pixels);
      tier = ceiling < 0 ? 2 : Math.min(ceiling, 2);
    }
    return Math.min(1, Math.sqrt(budgets[tier] / Math.max(1, pixels)));
  }
  function sample(ms) {
    if (ms <= 0 || ms > 150 || !pixels) return;
    if (cooldown > 0) {
      cooldown--;
      return;
    }
    frames++;
    if (ms > 24) slow++;
    if (frames < 24) return;
    if (slow >= 9 && tier > 0) {
      tier--;
      good = 0;
      cooldown = 24;
    } else if (slow === 0 && tier < budgets.length - 1 && pixels > budgets[tier]) {
      // A short quiet spell between explosions should not resize the canvas.
      if (++good >= 48) {
        tier++;
        good = 0;
        cooldown = 12;
      }
    } else good = 0;
    frames = slow = 0;
  }
  return { scale, sample };
}
