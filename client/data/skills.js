/**
 * Rotworm Killer 3.0 — Skill Tree Definitions
 * Three columns: 0 = Auto/Physical, 1 = Spells/Magic, 2 = Economy
 *
 * Cost formula (from skills.txt):
 *   BaseCost(Tier) = 100 × 3^(Tier-1)   Col 2 (Economy) uses ×2 base
 *   Cost(n)        = floor(BaseCost × 1.5^(n-1))
 *
 * Pre-computed arrays:
 *   T1 (100):  [100,150,225,338,507,760,1139,1708,2565,3844]
 *   T2 (300):  [300,450,675,1012,1518,2277,3415,5123,7684,11526]
 *   T3 (900):  [900,1350,2025,3037,4556,6834,10251,15376,23064,34596]
 *   T4 (2700): [2700,4050,6075,9112,13668,20502,30753,46129,69194,103791]
 *   EC1 (200): [200,300,450,675,1012,1518,2277,3415,5123,7687]
 *   EC2 (600): [600,900,1350,2025,3037,4556,6834,10251,15376,23064]
 *   EC3 (1800):[1800,2700,4050,6075,9112,13668,20502,30753,46129,69194]
 *   EC4 (5400):[5400,8100,12150,18225,27337,41006,61509,92263,138395,207593]
 */

export const SKILLS = {
  // ── Column 0 — Auto-Attack & Physical DPS ─────────────────────────
  A1:  { id:'A1',  col:0, row:0,  name:'Auto-Attack Unlock',      maxLevel:10, requires:null,        desc:'−0.05s auto-attack cooldown/lvl (0.70s→0.20s)',          costs:[100,150,225,338,507,760,1139,1708,2565,3844] },
  A2:  { id:'A2',  col:0, row:1,  name:'Auto-Attack Damage',       maxLevel:10, requires:{A1:1},      desc:'+10% auto-attack damage/lvl (+100% total)',              costs:[300,450,675,1012,1518,2277,3415,5123,7684,11526] },
  A3:  { id:'A3',  col:0, row:2,  name:'Multi-Target Automation',  maxLevel:10, requires:{A2:1},      desc:'+10% chance to hit +1 extra monster/lvl (100% max)',    costs:[900,1350,2025,3037,4556,6834,10251,15376,23064,34596] },
  A4:  { id:'A4',  col:0, row:3,  name:'Hyper Automation',         maxLevel:10, requires:{A3:1},      desc:'+10% auto dmg & +10% 3rd target chance/lvl',            costs:[2700,4050,6075,9112,13668,20502,30753,46129,69194,103791] },

  K1:  { id:'K1',  col:0, row:4,  name:'Strike Training',          maxLevel:10, requires:{A4:1},      desc:'+20% click damage/lvl (+200% total)',                    costs:[100,150,225,338,507,760,1139,1708,2565,3844] },
  K2:  { id:'K2',  col:0, row:5,  name:'Precision Execution',      maxLevel:10, requires:{K1:1},      desc:'+1% monster max HP as bonus click dmg/lvl',              costs:[300,450,675,1012,1518,2277,3415,5123,7684,11526] },
  K3:  { id:'K3',  col:0, row:6,  name:'Cleaving Blows',           maxLevel:10, requires:{K2:1},      desc:'+1% max HP AoE click dmg to non-bosses/lvl',            costs:[900,1350,2025,3037,4556,6834,10251,15376,23064,34596] },
  K4:  { id:'K4',  col:0, row:7,  name:'Double Strike Instinct',   maxLevel:10, requires:{K3:1},      desc:'+3% double-strike chance on click/lvl',                 costs:[2700,4050,6075,9112,13668,20502,30753,46129,69194,103791] },
  K5:  { id:'K5',  col:0, row:8,  name:'Combo Meter',              maxLevel:10, requires:{K4:1},      desc:'−0.02s manual attack cooldown/lvl (0.30s→0.10s)',       costs:[100,150,225,338,507,760,1139,1708,2565,3844] },
  K6:  { id:'K6',  col:0, row:9,  name:'Adrenaline Reset',         maxLevel:10, requires:{K5:1},      desc:'+2% chance to reset manual cd on kill/lvl',             costs:[300,450,675,1012,1518,2277,3415,5123,7684,11526] },
  K7:  { id:'K7',  col:0, row:10, name:'Sweeping Strikes',         maxLevel:10, requires:{K6:1},      desc:'+3% chance to splash +1 extra target on click/lvl',     costs:[900,1350,2025,3037,4556,6834,10251,15376,23064,34596] },
  K8:  { id:'K8',  col:0, row:11, name:'Whirlwind Extension',      maxLevel:10, requires:{K7:1},      desc:'+2% chance to splash +2 more targets on click/lvl',     costs:[2700,4050,6075,9112,13668,20502,30753,46129,69194,103791] },
  K9:  { id:'K9',  col:0, row:12, name:'Decapitation Chance',      maxLevel:10, requires:{K8:1},      desc:'+0.5% instant-kill boss chance on click/lvl',           costs:[100,150,225,338,507,760,1139,1708,2565,3844] },
  K10: { id:'K10', col:0, row:13, name:'Endless Challenge',        maxLevel:10, requires:{K9:1},      desc:'+1% chance to force uber boss on next respawn/lvl',     costs:[300,450,675,1012,1518,2277,3415,5123,7684,11526] },
  K11: { id:'K11', col:0, row:14, name:'Battlefield Purge',        maxLevel:10, requires:{K10:1},     desc:'+5% chance for boss kills to wipe all non-bosses/lvl',  costs:[900,1350,2025,3037,4556,6834,10251,15376,23064,34596] },
  K12: { id:'K12', col:0, row:15, name:'Momentum Overdrive',       maxLevel:10, requires:{K11:1},     desc:'+0.0001% permanent weapon dmg per click/lvl',           costs:[2700,4050,6075,9112,13668,20502,30753,46129,69194,103791] },

  // ── Column 1 — Spells & Magic DPS ──────────────────────────────────
  C1:  { id:'C1',  col:1, row:0,  name:'Fireball Mastery',         maxLevel:10, requires:null,        desc:'+5% max HP fireball dmg/lvl — unlocks Fireball (10%→60%)', costs:[100,150,225,338,507,760,1139,1708,2565,3844] },
  C2:  { id:'C2',  col:1, row:1,  name:'Fireball Cooldown',        maxLevel:10, requires:{C1:1},      desc:'−1s fireball cooldown/lvl (20s→10s)',                   costs:[300,450,675,1012,1518,2277,3415,5123,7684,11526] },
  C3:  { id:'C3',  col:1, row:2,  name:'Fireball Annihilation',    maxLevel:10, requires:{C2:1},      desc:'+2% instakill non-boss enemies on fireball/lvl',         costs:[900,1350,2025,3037,4556,6834,10251,15376,23064,34596] },
  C4:  { id:'C4',  col:1, row:3,  name:'Ember of Renewal',         maxLevel:10, requires:{C3:1},      desc:'+2% chance to instantly reset Fireball cd/lvl',          costs:[2700,4050,6075,9112,13668,20502,30753,46129,69194,103791] },

  S1:  { id:'S1',  col:1, row:4,  name:'Magic Missile',            maxLevel:10, requires:{C4:1},      desc:'+7% max HP dmg & −0.5s cooldown/lvl — unlocks Missile',  costs:[100,150,225,338,507,760,1139,1708,2565,3844] },
  S2:  { id:'S2',  col:1, row:5,  name:'Heavy Magic Missile',      maxLevel:10, requires:{S1:1},      desc:'−0.5s cd & +0.5 targets/lvl',                           costs:[300,450,675,1012,1518,2277,3415,5123,7684,11526] },
  S3:  { id:'S3',  col:1, row:6,  name:'Triple Missile Chance',    maxLevel:10, requires:{S2:1},      desc:'+5% chance to fire 3 extra missiles on cast/lvl',       costs:[900,1350,2025,3037,4556,6834,10251,15376,23064,34596] },
  S4:  { id:'S4',  col:1, row:7,  name:'Ultimate Explosion',       maxLevel:10, requires:{S3:1},      desc:'+3% chance to wipe all non-bosses per missile cast/lvl', costs:[2700,4050,6075,9112,13668,20502,30753,46129,69194,103791] },

  S6:  { id:'S6',  col:2, row:4,  name:'Mystic Salvaging',         maxLevel:10, requires:{B4:1},      desc:'+5% essence & core drop chance/lvl',                     costs:[16200,24300,36450,54675,82012,123018,184527,276791,415186,622779] },
  S8:  { id:'S8',  col:2, row:5,  name:'Grand Alchemist',          maxLevel:10, requires:{S6:1},      desc:'+2% chance on boss kill to trigger random potion/lvl',   costs:[145800,218700,328050,492075,738112,1107168,1660752,2491128,3736692,5605038] },

  S9:  { id:'S9',  col:1, row:8,  name:'Bane of Titans',           maxLevel:10, requires:{S4:1},      desc:'+2% bonus damage vs bosses/lvl (+20% total)',            costs:[100,150,225,338,507,760,1139,1708,2565,3844] },
  S10: { id:'S10', col:1, row:9,  name:'Arcane Weakening',         maxLevel:10, requires:{S9:1},      desc:'+2% increased boss damage taken/lvl (+20% total)',       costs:[300,450,675,1012,1518,2277,3415,5123,7684,11526] },
  S11: { id:'S11', col:1, row:10, name:'Sudden Death',             maxLevel:10, requires:{S10:1},     desc:'−45s cooldown/lvl (600s→150s) — unlocks Sudden Death',  costs:[900,1350,2025,3037,4556,6834,10251,15376,23064,34596] },
  S12: { id:'S12', col:1, row:11, name:'Essence Gathering',        maxLevel:10, requires:{S11:1},     desc:'+3s double-damage duration after Sudden Death/lvl (30s→60s)', costs:[2700,4050,6075,9112,13668,20502,30753,46129,69194,103791] },

  // ── Column 2 — Economy & Utility ───────────────────────────────────
  B1:  { id:'B1',  col:2, row:0,  name:'Wealth Training',          maxLevel:10, requires:null,        desc:'+5% gold from all kills/lvl (+50% total)',               costs:[200,300,450,675,1012,1518,2277,3415,5123,7687] },
  B2:  { id:'B2',  col:2, row:1,  name:'Experience Mastery',       maxLevel:10, requires:{B1:1},      desc:'+5% exp from all kills/lvl (+50% total)',                costs:[600,900,1350,2025,3037,4556,6834,10251,15376,23064] },
  B3:  { id:'B3',  col:2, row:2,  name:'Material Harvesting',      maxLevel:10, requires:{B2:1},      desc:'+5% material drop chance/lvl (future use)',              costs:[1800,2700,4050,6075,9112,13668,20502,30753,46129,69194] },
  B4:  { id:'B4',  col:2, row:3,  name:'Boss Attraction',          maxLevel:10, requires:{B3:1},      desc:'+2% boss spawn & +1% uber spawn chance/lvl',             costs:[5400,8100,12150,18225,27337,41006,61509,92263,138395,207593] },
};

/** Skill IDs in UI display order per column */
export const SKILL_COLS = [
  ['A1','A2','A3','A4','K1','K2','K3','K4','K5','K6','K7','K8','K9','K10','K11','K12'],
  ['C1','C2','C3','C4','S1','S2','S3','S4','S9','S10','S11','S12'],
  ['B1','B2','B3','B4','S6','S8'],
];
