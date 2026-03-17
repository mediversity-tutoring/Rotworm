// Game Board
export const TILE_SIZE   = 32;
export const BOARD_COLS  = 15;
export const BOARD_ROWS  = 15;
export const BOARD_W     = TILE_SIZE * BOARD_COLS; // 480
export const BOARD_H     = TILE_SIZE * BOARD_ROWS; // 480

// Combat
export const ATTACK_COOLDOWN = 300; // ms between attacks

// Monster respawn
export const RESPAWN_DELAY = 2000; // ms

// Weapon
export const WEAPON = {
  name:   'Club',
  sprite: 'sprites/weapons/club.gif',
  minDmg: 3,
  maxDmg: 5,
};

// Monster definitions
export const RAT_DEF = {
  name:    'Rat',
  sprite:  'sprites/monsters/rat.gif',
  maxHp:   10,
  exp:     5,
  goldMin: 1,
  goldMax: 3,
  size:    32,
};
