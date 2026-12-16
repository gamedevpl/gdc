// All dimensions, scores and timing are in the lab's own simulation units.
export const weapons = {
  long: { pl: 'Długi miecz', en: 'Longsword', length: 1.34, start: 0.14, rate: 1, power: 1 },
  short: { pl: 'Krótki miecz', en: 'Short sword', length: 0.92, start: 0.12, rate: 1.29, power: 1.02 },
  hatchet: { pl: 'Siekiera', en: 'Hatchet', length: 1.03, start: 0.76, rate: 1.12, power: 1.19, axe: 0.25 },
  axe: {
    pl: 'Topór',
    en: 'Battle axe',
    length: 1.4,
    start: 1.02,
    rate: 0.78,
    power: 1.43,
    axe: 0.35,
    double: true,
    grip: 0.275,
  },
};
export const builds = {
  squire: { pl: 'Warchlak', en: 'Boarling', size: 0.77 },
  knight: { pl: 'Człeko-dzik', en: 'Boar warrior', size: 1 },
  giant: { pl: 'Odynec', en: 'Great boar', size: 1.24 },
};
export const limits = { head: 32, body: 100, leftArm: 24, rightArm: 24, leftLeg: 26, rightLeg: 26 };
export const parts = {
  pl: {
    head: 'Głowa',
    body: 'Tułów',
    leftArm: 'Lewa ręka',
    rightArm: 'Prawa ręka',
    leftLeg: 'Lewa noga',
    rightLeg: 'Prawa noga',
  },
  en: {
    head: 'Head',
    body: 'Torso',
    leftArm: 'Left arm',
    rightArm: 'Right arm',
    leftLeg: 'Left leg',
    rightLeg: 'Right leg',
  },
};
export const defaults = {
  opponents: 1,
  weapon: 'long',
  shield: true,
  enemy: 'hatchet',
  guard: false,
  build: 'knight',
  moving: false,
  active: true,
  relative: false,
  dual: false,
};
// Keep the timing of the earlier recorded demonstrations and shield comparisons.
export const shieldDuel = { ...defaults, enemy: 'axe', guard: true };
export function settings(params) {
  const values = {};
  for (const [key, fallback] of Object.entries(defaults)) {
    const value = params.get(key);
    if (key === 'opponents') {
      values[key] = [2, 3].includes(Number(value)) ? Number(value) : 1;
      continue;
    }
    values[key] =
      typeof fallback === 'boolean'
        ? value === null
          ? fallback
          : value === '1'
        : Object.hasOwn(key === 'build' ? builds : weapons, value)
          ? value
          : fallback;
  }
  return values;
}
