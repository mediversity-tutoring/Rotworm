/**
 * Rotworm Killer 3.0 — Achievements Panel
 */

import { player, fmt }          from '../systems/player.js';
import { ACHIEVEMENTS }         from '../data/achievements.js';
import { checkAchievements }    from '../systems/achievements.js';
import { WEAPONS }              from '../data/config.js';

let _open = false;

const TIER_LABELS = {
  alchemy: '⚗ Alchemy',
  kills:   '💀 Rotworm Kills',
  gold:    '💰 Gold Hoarder',
  weapons: '⚔ Weapons',
  magic:   '🔮 Summon & Magic',
  melee:   '⚔ Melee',
  econ:    '💹 Economy',
};

const TIER_ORDER = ['kills','weapons','melee','magic','econ','alchemy','gold'];

// These tiers: only the HIGHEST unlocked achievement is "active" — lower ones are superseded.
const REPLACEMENT_GROUPS = {
  alchemy: ['alchemy_1', 'alchemy_2', 'alchemy_3', 'alchemy_4'],
  kills:   ['kills_1',   'kills_2',   'kills_3'],
  gold:    ['gold_1',    'gold_2',    'gold_3'],
};
// Maps each achievement id to its replacement group key (if any)
const ACH_REPLACE_GROUP = {};
for (const [g, ids] of Object.entries(REPLACEMENT_GROUPS)) {
  for (const id of ids) ACH_REPLACE_GROUP[id] = g;
}
/** Returns the highest-tier unlocked achievement ID in a group, or null. */
function _activeInGroup(groupIds) {
  let active = null;
  for (const id of groupIds) {
    if (player.achievements.has(id)) active = id;
  }
  return active;
}

function _reqText(req) {
  switch (req.type) {
    case 'potionsCrafted': return `Craft ${fmt(req.value)} potions`;
    case 'totalKills':     return `Kill ${fmt(req.value)} monsters`;
    case 'goldHeld':       return `Hold ${fmt(req.value)} gp`;
    case 'allWeapons':     return 'Unlock all weapons';
    case 'treeUnlocked':   return `1 pt in all ${req.tree} skills`;
    case 'treeMaxed':      return `Max all ${req.tree} skills (10 pts each)`;
    default:               return '?';
  }
}

function _progress(req) {
  let cur = 0, max = 1;
  switch (req.type) {
    case 'potionsCrafted': cur = player.potionsCrafted ?? 0; max = req.value; break;
    case 'totalKills':     cur = player.totalKills ?? 0;     max = req.value; break;
    case 'goldHeld':       cur = player.gold ?? 0;           max = req.value; break;
    case 'allWeapons':     cur = player.unlockedWeapons?.size ?? 0; max = WEAPONS.length; break;
    default:               return null; // no progress bar for tree checks
  }
  return { cur: Math.min(cur, max), max };
}

export function buildAchievementsPanel() {
  if (document.getElementById('achievements-panel')) return;
  const panel = document.createElement('div');
  panel.id = 'achievements-panel';
  panel.innerHTML = `
    <div class="ach-header">
      <span class="ach-title">🏅 ACHIEVEMENTS</span>
      <button id="ach-close" class="ach-close-btn">✕</button>
    </div>
    <div id="ach-body" class="ach-body"></div>
  `;
  document.body.appendChild(panel);
  document.getElementById('ach-close').addEventListener('click', () => toggleAchievements(false));
}

export function toggleAchievements(force) {
  _open = force !== undefined ? force : !_open;
  const panel = document.getElementById('achievements-panel');
  if (!panel) return _open;
  panel.classList.toggle('open', _open);
  if (_open) _renderAchievements();
  return _open;
}

export function refreshAchievements() {
  if (_open) _renderAchievements();
}

function _renderAchievements() {
  const body = document.getElementById('ach-body');
  if (!body) return;

  checkAchievements();

  const totalCount   = ACHIEVEMENTS.length;
  const unlockedCount = ACHIEVEMENTS.filter(a => player.achievements.has(a.id)).length;

  // Group by tier
  const groups = {};
  for (const ach of ACHIEVEMENTS) {
    if (!groups[ach.tier]) groups[ach.tier] = [];
    groups[ach.tier].push(ach);
  }

  let html = `<div class="ach-summary">${unlockedCount} / ${totalCount} unlocked</div>`;

  for (const tierKey of TIER_ORDER) {
    const list = groups[tierKey];
    if (!list) continue;
    const tierLabel = TIER_LABELS[tierKey] ?? tierKey;
    html += `<div class="ach-group-title">${tierLabel}</div>`;
    for (const ach of list) {
      const unlocked = player.achievements.has(ach.id);
      const prog     = _progress(ach.req);
      const progBar  = prog
        ? `<div class="ach-progress-outer"><div class="ach-progress-inner" style="width:${Math.min(100, (prog.cur / prog.max) * 100).toFixed(1)}%"></div></div>
           <div class="ach-progress-text">${fmt(prog.cur)} / ${fmt(prog.max)}</div>`
        : '';

      // Work out the benefit label — for replacement groups, flag superseded tiers
      let benefitClass = '';
      let benefitText  = ach.benefit;
      const groupKey   = ACH_REPLACE_GROUP[ach.id];
      if (groupKey && unlocked) {
        const activeId = _activeInGroup(REPLACEMENT_GROUPS[groupKey]);
        if (ach.id === activeId) {
          benefitClass = 'ach-benefit-active';
          benefitText  = `✓ ACTIVE — ${ach.benefit}`;
        } else {
          benefitClass = 'ach-benefit-superseded';
          benefitText  = `${ach.benefit} (superseded by higher tier)`;
        }
      } else if (unlocked) {
        benefitClass = 'ach-benefit-active';
      }

      html += `
        <div class="ach-row ${unlocked ? 'ach-unlocked' : 'ach-locked'}">
          <div class="ach-icon">${unlocked ? '✅' : '🔒'}</div>
          <div class="ach-info">
            <div class="ach-name">${unlocked ? ach.name : '???'}</div>
            <div class="ach-req">${_reqText(ach.req)}</div>
            ${progBar}
            <div class="ach-benefit ${benefitClass}">${benefitText}</div>
          </div>
        </div>`;
    }
  }

  body.innerHTML = html;
}
