const { sin, cos, PI } = Math,
  TAU = 2 * PI;
export function pine(add, rng, height, x, z, h) {
  const y = height(x, z);
  const seed = sin(x * 17 + z * 28);
  const leanX = 0.024 * sin(x * 3.7 + z * 1.9);
  const leanZ = 0.024 * cos(z * 4.1 - x * 2.3);
  const girth = 0.24 + h * 0.019;
  // 24-sided pine trunk ("round" keeps blowdown.js trunk layout) + flared gnarled root buttress + snow collar.
  add("round", x, y + h * 0.44, z, girth * 0.88, h * 0.9, girth * 0.88, 0x4b392c, seed * 3, leanX, leanZ, 18.2);
  add("bark", x, y + h * 0.15, z, girth * 1.12, h * 0.32, girth * 1.12, 0x48362a, seed * 3, leanX, leanZ, 18.2);
  add("drift", x + 0.14, y + 0.12, z - 0.1, girth * 4.2, 0.48, girth * 3.8, 0xd4dfe6, seed * 2, 0, 0, 1.05);

  // Dead broken lower stubs below the live needle canopy.
  for (let d = 0; d < 5; d++) {
    const a = d * 2.41 + seed * 2.7;
    const len = h * (0.075 + rng() * 0.065);
    const py = y + h * (0.11 + d * 0.028);
    add(
      "bark",
      x + cos(a) * len * 0.5,
      py - len * 0.12,
      z - sin(a) * len * 0.5,
      0.048,
      len,
      0.048,
      0x3d3026,
      a,
      -1.28 - 0.25 * rng(),
      0,
      18,
    );
  }

  // Seven staggered whorls of dense snow-laden conifer boughs.
  for (let i = 0; i < 7; i++) {
    const radius = h * (0.32 - 0.037 * i),
      py = y + h * (0.205 + 0.112 * i);
    const count = i < 3 ? 7 : 5;
    for (let j = 0; j < count; j++) {
      const a = (j * TAU) / count + i * 2.39 + seed + 0.26 * sin(j * 13 + i * 5);
      const len = radius * (0.86 + rng() * 0.48),
        tilt = -0.24 - 0.44 * rng() + i * 0.05;
      const roll = rng() - 0.5,
        r = 0.48 * len * cos(tilt);
      const cy = py + h * 0.034 * sin(j * 7 + i * 2) + len * 0.46 * sin(tilt);
      const tone = j % 3 === 0 ? 0x2f4d43 : j % 3 === 1 ? 0x223b37 : 0x1d3432;
      add(
        "bough",
        x + cos(a) * r,
        cy,
        z - sin(a) * r,
        len * 1.06,
        len * 0.62,
        len * 1.04,
        tone,
        a,
        tilt,
        roll * 0.58,
        13 + 0.44 + 0.36 * roll,
      );
    }
  }
  for (let j = 0; j < 8; j++) {
    const a = 2.4 * j + seed,
      r = h * (0.036 - 0.004 * j);
    add(
      "bough",
      x + cos(a) * r,
      y + h * (0.87 + j * 0.018),
      z - sin(a) * r,
      h * (0.104 - j * 0.005),
      h * 0.072,
      h * 0.078,
      0x2a443c,
      a,
      0.16 + j * 0.15,
      0,
      13.45,
    );
  }
}
