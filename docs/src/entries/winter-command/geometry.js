const { sin, cos, PI } = Math,
  TAU = 2 * PI;
export function pine(add, rng, height, x, z, h) {
  const y = height(x, z);
  add("round", x, y + h * 0.386, z, 0.148, h * 0.91, 0.148, 0x5c4737);
  // Stagger the whorls, breaking up both the outline and the snow line.
  const seed = sin(x * 17 + z * 28);
  for (let i = 0; i < 7; i++) {
    const radius = h * (0.287 - 0.033 * i),
      py = y + h * (0.223 + 0.115 * i);
    for (let j = 0; j < 8; j++) {
      const a = (j * TAU) / 8 + i * 2.39 + seed + 0.24 * sin(j * 13 + i * 5);
      const len = radius * (0.81 + rng() * 0.46),
        tilt = -0.21 - 0.48 * rng() + i * 0.042;
      const roll = rng() - 0.5,
        r = 0.49 * len * cos(tilt);
      const cy = py + h * 0.034 * sin(j * 7 + i * 2) + len * 0.49 * sin(tilt);
      add(
        "bough",
        x + cos(a) * r,
        cy,
        z - sin(a) * r,
        len,
        len * 0.58,
        len * 0.91,
        j % 3 === 0 ? 0x36554a : 0x26433f,
        a,
        tilt,
        roll * 0.59,
        13 + 0.44 + 0.37 * roll,
      );
    }
  }
  for (let j = 0; j < 9; j++) {
    const a = 2.4 * j,
      r = h * (0.032 - 0.003 * j);
    add(
      "bough",
      x + cos(a) * r,
      y + h * (0.878 + j * 0.016),
      z - sin(a) * r,
      h * 0.091,
      h * 0.068,
      h * 0.067,
      0x304b42,
      a,
      0.14 + j * 0.14,
      0,
      13.4,
    );
  }
}
