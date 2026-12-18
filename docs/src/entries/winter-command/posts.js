import { trenchPost } from "./trench.js";
import { sectors } from "./routes.js";
const { sin, cos, floor } = Math;
const sites = {
  // Positions relative to the junction, in metres. Leave the carriageway clear.
  G5: {
    blue: [
      [15, -14],
      [44, 23],
      [66, -34],
      [29, 55],
      [82, -9],
      [74, 71],
      [41, -76],
      [87, 32],
      [114, -56],
      [99, 8],
      [124, 78],
      [74, -103],
    ],
    red: [
      [-52, 8],
      [-82, -31],
      [-49, 49],
      [-112, 35],
      [-101, -11],
      [-63, -70],
      [-72, 91],
      [-124, -52],
      [-119, 72],
      [-152, 4],
      [-14, -99],
      [-104, 119],
    ],
  },
  E8: {
    blue: [
      [24, 17],
      [72, -19],
      [19, -56],
      [62, 29],
      [90, 63],
      [49, -88],
    ],
    red: [
      [-56, -35],
      [-72, 22],
      [-86, -70],
      [-30, 65],
      [-123, 12],
      [-82, 97],
    ],
  },
};
const forward = [
  [-9, -25],
  [-14, 16],
  [-6, 46],
  [-6, -58],
  [-23, -77],
  [-19, 79],
];
export const facing = (side) => (side === "blue" ? 1 : -1);
// Each lane has a rally point and a position across the objective.
export const rally = 60,
  breach = 72;
export function post(key, side, index) {
  const [x, z] = sectors[key].at,
    sign = facing(side);
  const lane = (index - rally) % 12;
  const place = index >= rally ? forward[lane % 6] : sites[key]?.[side][index];
  let [u, v] = place || [
    sign * (65 + index * 5 + sin(index * 7) * 24),
    (index % 2 ? 1 : -1) * (26 + index * 5 + 13 * cos(index)),
  ];
  if (index >= rally) {
    if (sign < 0) u = -u;
    if (lane >= 6) {
      v += 11;
      u += sign * 12;
    }
    if (index >= breach) {
      if (key === "F2") return trenchPost(-sign, lane);
      u = -sign * (29 + 8 * (lane % 3));
      v *= 0.79;
    }
  }
  if (key === "F2") {
    if (index < 12) return trenchPost(sign, index);
    // Stagger the assault positions in the ground between the two banks.
    if (index >= rally) u = sign * (-3 + 3.1 * sin(index * 3.4));
  }
  if (!place && key !== "F2") {
    // Keep outlying sections in loose knots along the field boundaries.
    const sectorSeed = sectors[key].col * 11 + sectors[key].row * 7 + sign;
    const a = sectorSeed + index * 2.39;
    u = sign * (26 + Math.abs(46 * sin(a)) + 8 * (index % 4) + 5 * floor(index / 6));
    v = sin(a * 0.71) * 76 + cos(7 * a) * 18;
  }
  return { x: x + u, z: z + v, sign, yaw: 0.5 * sin(4 * index + sign), type: (index + (sign > 0 ? 1 : 0)) % 4 };
}
