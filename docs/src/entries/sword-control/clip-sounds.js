// Deterministic mix for offline rendering. Keep sample names and levels in
// sync with the arena in audio.js, without the live pitch randomization.
export const clipSounds = {
  slash: [['sword_slash', 0.29, 0.92]],
  hitEnemy: [['hit_enemy', 0.64, 1.04]],
  limbBreak: [['knight_chomp', 1.13, 1]],
  helmBreak: [['knight_chomp', 1.13, 0.87]],
  armourLand: [['knight_scatter', 0.39, 1]],
  enemyKo: [['enemy_ko', 0.72, 1]],
  goalWin: [['goal_win', 0.76, 1]],
  catchStep: [
    ['land', 0.34, 0.8],
    ['knight_scatter', 0.1, 1.36],
  ],
  bluntHit: [['hammer_impact', 0.63, 0.74]],
  stoneHit: [
    ['hammer_impact', 0.39, 1.26],
    ['knight_scatter', 0.09, 1.3],
  ],
  shieldClash: [
    ['hammer_impact', 0.63, 0.82],
    ['shield_block', 0.49, 0.68],
    ['knight_scatter', 0.14, 0.72],
  ],
  block: [
    ['perfect_parry', 0.38, 0.69],
    ['shield_block', 0.7, 1],
  ],
  parry: [['perfect_parry', 0.84, 1]],
  playerHurt: [['player_hurt', 0.72, 1]],
};
