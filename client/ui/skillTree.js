/**
 * Rotworm Killer 3.0 — Skill Tree Panel
 */

import { SKILLS, SKILL_COLS } from '../data/skills.js';
import { buySkill, getLevel, canBuyNext, requirementsMet } from '../systems/skills.js';
import { player } from '../systems/player.js';

const COL_TITLES = ['⚔ Auto / Physical', '🔥 Spells / Magic', '💰 Economy'];

function fmt(n) {
  if (n >= 1e9) return (n / 1e9).toFixed(1) + 'B';
  if (n >= 1e6) return (n / 1e6).toFixed(1) + 'M';
  if (n >= 1e3) return (n / 1e3).toFixed(0) + 'K';
  return String(n);
}

/** Build the panel DOM once and attach it to document.body. */
export function buildSkillTree() {
  if (document.getElementById('skill-tree')) return;

  const panel = document.createElement('div');
  panel.id = 'skill-tree';

  // Header
  const hdr = document.createElement('div');
  hdr.className = 'sk-header';
  hdr.innerHTML = `
    <span class="sk-title">⚡ SKILL TREE</span>
    <span id="sk-gold" class="sk-gold"></span>
    <button id="sk-close" class="sk-close-btn">✕</button>
  `;
  panel.appendChild(hdr);

  // Three scrollable columns
  const cols = document.createElement('div');
  cols.className = 'sk-cols';
  SKILL_COLS.forEach((_, ci) => {
    const col = document.createElement('div');
    col.className = 'sk-col';
    col.innerHTML = `<div class="sk-col-head">${COL_TITLES[ci]}</div>`;
    const body = document.createElement('div');
    body.className = 'sk-col-body';
    body.id = `sk-col-body-${ci}`;
    col.appendChild(body);
    cols.appendChild(col);
  });
  panel.appendChild(cols);

  document.body.appendChild(panel);
}

/** Rebuild all skill cards (call on open and after every purchase). */
export function rebuildSkillTree() {
  const goldEl = document.getElementById('sk-gold');
  if (goldEl) goldEl.textContent = `${fmt(player.gold)} gp`;

  SKILL_COLS.forEach((ids, ci) => {
    const body = document.getElementById(`sk-col-body-${ci}`);
    if (!body) return;
    body.innerHTML = '';

    ids.forEach(id => {
      const skill  = SKILLS[id];
      const lvl    = getLevel(id);
      const maxed  = lvl >= skill.maxLevel;
      const met    = requirementsMet(id);
      const canBuy = canBuyNext(id);
      const cost   = maxed ? 0 : skill.costs[lvl];
      const reqDesc = skill.requires
        ? Object.entries(skill.requires).map(([r, l]) => `${SKILLS[r]?.name ?? r} (×${l})`).join(', ')
        : '';

      const card = document.createElement('div');
      card.className = [
        'sk-card',
        !met   ? 'sk-locked' : '',
        maxed  ? 'sk-maxed'  : '',
      ].filter(Boolean).join(' ');
      // Prevent any click from reaching a locked card's children
      if (!met) card.style.pointerEvents = 'none';

      let btnHtml;
      if (maxed) {
        btnHtml = `<button class="sk-buy-btn" disabled>MAX</button>`;
      } else if (!met) {
        btnHtml = `<button class="sk-buy-btn" disabled>🔒 LOCKED</button>`;
      } else {
        btnHtml = `<button class="sk-buy-btn ${canBuy ? 'sk-available' : ''}" data-id="${id}" ${canBuy ? '' : 'disabled'}>BUY</button>`;
      }

      const reqLine = skill.requires
        ? (met
            ? `<div class="sk-req-met">✔ Requires: ${reqDesc}</div>`
            : `<div class="sk-req">🔒 Requires: ${reqDesc}</div>`)
        : '';

      card.innerHTML = `
        <div class="sk-card-top">
          <span class="sk-card-name">${skill.name}</span>
          <span class="sk-card-lvl">${lvl}/${skill.maxLevel}</span>
        </div>
        <div class="sk-card-desc">${skill.desc}</div>
        ${reqLine}
        <div class="sk-card-bot">
          ${maxed
            ? `<span class="sk-card-cost" style="color:#446622">✓ MASTERED</span>`
            : `<span class="sk-card-cost ${canBuy ? 'canafford' : ''}">${fmt(cost)} gp</span>`}
          ${btnHtml}
        </div>
      `;

      body.appendChild(card);
    });

    // Wire buy buttons for this column
    body.querySelectorAll('[data-id]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (buySkill(btn.dataset.id)) rebuildSkillTree();
      });
    });
  });
}

/**
 * Toggle the skill tree panel open/closed.
 * @param {boolean|undefined} force  true = open, false = close, undefined = toggle
 * @returns {boolean} new open state
 */
export function toggleSkillTree(force) {
  const panel = document.getElementById('skill-tree');
  if (!panel) return false;
  const open = force !== undefined ? force : !panel.classList.contains('open');
  panel.classList.toggle('open', open);
  if (open) rebuildSkillTree();
  return open;
}
