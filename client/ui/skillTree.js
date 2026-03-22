/**
 * Rotworm Killer 3.0 - Skill Tree Panel v2
 * PoE-style node graph: scrollable SVG canvas, circular nodes, coloured edges.
 */

import { SKILLS, SKILL_GRAPH, SKILL_CATEGORIES, NODE_POSITIONS } from '../data/skills.js';
import { addPoint, unallocatePoint, canAddPoint, canUnallocatePoint, wouldOrphan,
         getLevel, isReachable,
         spAvailable, spSpent, spTotal, spGoldCost, spUnallocateFee,
         respecSpAvailable, spEarned, hellForgeSp } from '../systems/skills.js';
import { player, fmt } from '../systems/player.js';
import { saveNow }     from '../systems/save.js';

// ── Bonus-at-level helpers ───────────────────────────────────────────/** Returns the next character level at which the player gains a Skill Point. */
function _nextSpLevel(level) {
  if (level >= 300) return null;
  if (level < 100)  return level + 1;
  if (level < 200)  return 100 + (Math.floor((level - 100) / 2) + 1) * 2;
  const next = 200 + (Math.floor((level - 200) / 4) + 1) * 4;
  return next <= 300 ? next : null;
}
function _bonusAtLevel(id, lv) {
  const n = lv;
  switch (id) {
    case '1': return n === 0 ? '300ms CD' : `${Math.max(100, 300 - 22*(n-1))}ms CD`;
    case '2': return `+${n*10}% click DMG`;
    case '3': return n === 0 ? '0%' : `${n*10}% chance`;
    case '4': return n === 0 ? 'Inactive' : `${9+n}% chance / ${(4.5+0.5*n).toFixed(1)}s boost`;
    case '5': return n === 0 ? 'Inactive' : `cap +${n*10}% (per 1M clicks)`;
    case '6': return n === 0 ? '0%' : `${n}% chance`;
    case '7': return n === 0 ? 'Inactive' : `${Math.max(300, 800-50*n)}ms attack CD`;
    case '8': return n === 0 ? '50% wpn DMG' : `${50+5*n}% wpn DMG`;
    case '9': return n === 0 ? 'Inactive' : `${25+2.5*n}% HP DMG`;
    case '10': return n === 0 ? '10s CD' : `${(10-0.5*n).toFixed(1)}s fireball CD`;
    case '11': return n === 0 ? '0%' : `${n}% Hell's Core chance`;
    case '12': return n === 0 ? 'Inactive' : `${((0.005+0.005*n)*100).toFixed(1)}% boss instant kill`;
    case '13': return n === 0 ? '+0% gold' : `+${10+n}% gold`;
    case '14': return n === 0 ? '+0% exp' : `+${10+n}% exp`;
    case '15': return n === 0 ? '+0% drops' : `+${5+n}% drop rate`;
    case '16': return n === 0 ? '+0% potions' : `+${5+n}% potion duration`;
    case '17': return n === 0 ? '+0pp boss/uber' : `+${(0.5+0.5*n).toFixed(1)}pp boss / +${(0.25+0.25*n).toFixed(2)}pp uber`;
    case '18': return n === 0 ? 'Locked (Hell Forge)' : `Boss ${(1+0.1*Math.max(0,n-1)).toFixed(1)}% / Uber ${(2+0.1*Math.max(0,n-1)).toFixed(1)}% token drop`;
    default:   return '';
  }
}

function _bonusSummaryHTML(id, lv, maxPoints, color) {
  const rows = [];
  if (lv === 0) {
    rows.push(`<tr><td style="color:#555">Not learned</td><td style="color:#777">${_bonusAtLevel(id, 0)}</td></tr>`);
    rows.push(`<tr><td style="color:${color}">Lv 1</td><td>${_bonusAtLevel(id, 1)}</td></tr>`);
    rows.push(`<tr><td style="color:#f0b028">Lv ${maxPoints} (max)</td><td>${_bonusAtLevel(id, maxPoints)}</td></tr>`);
  } else if (lv >= maxPoints) {
    rows.push(`<tr><td style="color:#f0b028">Lv ${lv} (MAX)</td><td>${_bonusAtLevel(id, lv)}</td></tr>`);
  } else {
    rows.push(`<tr><td style="color:${color}">Lv ${lv} (now)</td><td>${_bonusAtLevel(id, lv)}</td></tr>`);
    rows.push(`<tr><td style="color:#aaffaa">Lv ${lv+1} (next)</td><td>${_bonusAtLevel(id, lv+1)}</td></tr>`);
    rows.push(`<tr><td style="color:#f0b028">Lv ${maxPoints} (max)</td><td>${_bonusAtLevel(id, maxPoints)}</td></tr>`);
  }
  return `<table class="sk-tip-bonus">${rows.join('')}</table>`;
}

// Canvas geometry
const CANVAS_W  = 780;
const CANVAS_H  = 820;
const NODE_R    = 34;   // radius of each skill circle
const ENTRY_R   = 22;   // radius of entry node

// â”€â”€ helpers â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
/** Display label: M1–M6, S&M1–6, E1–E6 */
function _skillLabel(id) {
  const n = Number(id);
  if (n >= 1  && n <= 6)  return `M${n}`;
  if (n >= 7  && n <= 12) return `S&M${n - 6}`;
  if (n >= 13 && n <= 18) return `E${n - 12}`;
  return String(id);
}

function _catColor(id) {
  const cat = SKILL_CATEGORIES.find(c => c.ids.includes(String(id)));
  return cat ? cat.color : '#888';
}

function _pos(id) {
  return NODE_POSITIONS[Number(id)] ?? { x: 0, y: 0 };
}

/** Shorten a color hex by 2 chars to make a dimmed version via alpha */
function _dimColor(hex) {
  return hex + '55';
}

// â”€â”€ Build panel DOM (once) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
export function buildSkillTree() {
  if (document.getElementById('skill-tree')) return;

  const panel = document.createElement('div');
  panel.id = 'skill-tree';
  panel.innerHTML = `
    <div class="sk-header">
      <span class="sk-title">&#9889; SKILLS</span>
      <span id="sk-sp-info" class="sk-sp-info"></span>
      <button id="sk-close" class="sk-close-btn">&#10005;</button>
    </div>
    <div class="sk-legend">
      <span class="sk-leg-item" style="color:#44aaff">&#9632; Summoning</span>
      <span class="sk-leg-item" style="color:#c44ef0">&#9632; Offensive Spells</span>
      <span class="sk-leg-item" style="color:#f0b028">&#9632; Economy</span>
      <span class="sk-leg-sep">|</span>
      <span class="sk-leg-hint">Click = allocate &nbsp;&nbsp; Right-click = remove</span>
    </div>
    <div class="sk-scroll-wrap" id="sk-scroll-wrap">
      <div class="sk-canvas-host" id="sk-canvas-host"
           style="position:relative;width:${CANVAS_W}px;height:${CANVAS_H}px;">
        <svg id="sk-svg"
             style="position:absolute;top:0;left:0;width:${CANVAS_W}px;height:${CANVAS_H}px;pointer-events:none;"
             viewBox="0 0 ${CANVAS_W} ${CANVAS_H}"
             xmlns="http://www.w3.org/2000/svg"></svg>
      </div>
    </div>
    <div id="sk-tooltip" class="sk-tooltip" style="display:none;"></div>
  `;
  document.body.appendChild(panel);
}

// â”€â”€ Rebuild (call on open and after every allocation) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
export function rebuildSkillTree() {
  _buildEdges();
  _buildNodes();
  _updateHeader();
}

// â”€â”€ SVG edges â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
function _buildEdges() {
  const svg = document.getElementById('sk-svg');
  if (!svg) return;
  svg.innerHTML = '';

  // Deduplicate bidirectional edges so we draw each line only once
  const drawn = new Set();

  Object.entries(SKILL_GRAPH).forEach(([srcStr, dsts]) => {
    const srcId = Number(srcStr);
    const { x: sx, y: sy } = _pos(srcId);
    const srcLv = srcId === 0 ? 1 : getLevel(String(srcId));

    dsts.forEach(dstId => {
      const key = [Math.min(srcId, dstId), Math.max(srcId, dstId)].join('-');
      if (drawn.has(key)) return;
      drawn.add(key);

      const { x: dx, y: dy } = _pos(dstId);
      const dstLv  = getLevel(String(dstId));
      const active = srcLv >= 1 && dstLv >= 1;
      const reachable = srcLv >= 1;
      const color = active
        ? _catColor(String(dstId))
        : reachable ? '#555' : '#2a2a2a';
      const width  = active ? 2.5 : 1.5;
      const opac   = active ? 0.9 : reachable ? 0.45 : 0.2;

      // Draw the line between the circle edges (not centres) for cleaner look
      const angle = Math.atan2(dy - sy, dx - sx);
      const r0    = srcId === 0 ? ENTRY_R : NODE_R;
      const r1    = dstId === 0 ? ENTRY_R : NODE_R;
      const x1    = sx + Math.cos(angle) * r0;
      const y1    = sy + Math.sin(angle) * r0;
      const x2    = dx - Math.cos(angle) * r1;
      const y2    = dy - Math.sin(angle) * r1;

      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('x1', x1.toFixed(1));
      line.setAttribute('y1', y1.toFixed(1));
      line.setAttribute('x2', x2.toFixed(1));
      line.setAttribute('y2', y2.toFixed(1));
      line.setAttribute('stroke', color);
      line.setAttribute('stroke-width', width);
      line.setAttribute('opacity', opac);
      line.setAttribute('stroke-linecap', 'round');
      svg.appendChild(line);
    });
  });
}

// â”€â”€ Node circles â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
function _buildNodes() {
  const host = document.getElementById('sk-canvas-host');
  if (!host) return;
  host.querySelectorAll('.sk-node').forEach(n => n.remove());

  // Entry node (node 0)
  const ep = _pos(0);
  const entry = document.createElement('div');
  entry.className = 'sk-node sk-node-entry';
  entry.style.cssText = `left:${ep.x - ENTRY_R}px;top:${ep.y - ENTRY_R}px;width:${ENTRY_R * 2}px;height:${ENTRY_R * 2}px;`;
  entry.innerHTML = `<span style="font-size:9px;color:#888;letter-spacing:1px;">START</span>`;
  host.appendChild(entry);

  // Skill nodes
  Object.entries(SKILLS).forEach(([id, skill]) => {
    const pos      = _pos(Number(id));
    const lv       = getLevel(id);
    const maxed    = lv >= skill.maxPoints;
    const reach    = isReachable(id);
    const color    = _catColor(id);
    const canBuy   = canAddPoint(id);
    const lvLocked = player.level < (skill.minLevel || 1);

    // Ring color based on state
    const borderColor = lv > 0
      ? color
      : (reach && !lvLocked ? color + '66' : '#333');

    // Background based on state
    let bg = '#0d0a06';
    if (maxed)              bg = '#1f1d08';
    else if (lv > 0)        bg = '#0e180e';
    else if (reach && !lvLocked) bg = '#110d0a';

    const el = document.createElement('div');
    el.className = [
      'sk-node',
      lv > 0                        ? 'sk-node-allocated' : '',
      maxed                         ? 'sk-node-maxed'     : '',
      (!reach || lvLocked) && lv === 0 ? 'sk-node-locked' : '',
      canBuy                        ? 'sk-node-available' : '',
    ].join(' ').trim();
    el.dataset.id = id;

    el.style.cssText = [
      `left:${pos.x - NODE_R}px`,
      `top:${pos.y - NODE_R}px`,
      `width:${NODE_R * 2}px`,
      `height:${NODE_R * 2}px`,
      `border-color:${borderColor}`,
      `background:${bg}`,
    ].join(';');

    // Inner text: number, name (short), level — or level required if locked by level
    const shortName = skill.name.length > 12 ? skill.name.slice(0, 11) + '\u2026' : skill.name;
    const lvText = lvLocked && lv === 0
      ? `<span class="sk-nd-lv" style="color:#cc4444;font-size:8px;">Lv${skill.minLevel}+</span>`
      : `<span class="sk-nd-lv" style="color:${maxed ? '#f0b028' : lv > 0 ? '#aaa' : '#444'}">${lv}/${skill.maxPoints}</span>`;

    el.innerHTML = `
      <span class="sk-nd-num" style="color:${color}">${_skillLabel(id)}</span>
      <span class="sk-nd-name" style="color:${lv > 0 ? '#fff' : (reach && !lvLocked) ? '#bbb' : '#555'}">${shortName}</span>
      ${lvText}
    `;

    // Tooltip on hover
    el.addEventListener('mouseenter', e => _showTooltip(e, id, skill, lv, maxed, reach, canBuy, color));
    el.addEventListener('mousemove',  e => _moveTooltip(e));
    el.addEventListener('mouseleave', () => _hideTooltip());

    // Allocate on click
    el.addEventListener('click', e => {
      e.stopPropagation();
      if (addPoint(id)) { rebuildSkillTree(); saveNow(true); }
    });

    // Remove on right-click
    el.addEventListener('contextmenu', e => {
      e.preventDefault();
      e.stopPropagation();
      if (unallocatePoint(id)) {
        rebuildSkillTree();
        saveNow(true);
      } else if (lv > 0) {
        el.classList.add('sk-node-error');
        setTimeout(() => el.classList.remove('sk-node-error'), 450);
      }
    });

    host.appendChild(el);
  });
}

// â”€â”€ Tooltip â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
function _showTooltip(e, id, skill, lv, maxed, reach, canBuy, color) {
  const tip = document.getElementById('sk-tooltip');
  if (!tip) return;

  const goldCost   = fmt(spGoldCost(spSpent()));
  const spLeft     = spAvailable();
  const lvLocked   = player.level < (skill.minLevel || 1);
  let   actionLine = '';
  if (maxed) {
    actionLine = `<div class="sk-tip-maxed">MAXED OUT</div>`;
  } else if (lvLocked) {
    actionLine = `<div class="sk-tip-locked">Requires Level <strong>${skill.minLevel}</strong> (you are ${player.level})</div>`;
  } else if (!reach) {
    actionLine = `<div class="sk-tip-locked">LOCKED &mdash; allocate a connected skill first</div>`;
  } else if (spLeft <= 0) {
    actionLine = `<div class="sk-tip-locked">No SP available (earn more by leveling up)</div>`;
  } else if (!canBuy) {
    actionLine = `<div class="sk-tip-locked">Need ${goldCost} gp to allocate</div>`;
  } else if (respecSpAvailable() > 0) {
    actionLine = `<div class="sk-tip-cost" style="color:#f0a030">&#9670; FREE &mdash; uses 1 respec point (${respecSpAvailable()} left)</div>`;
  } else {
    actionLine = `<div class="sk-tip-cost">Cost: ${goldCost} gp &nbsp;|&nbsp; ${spLeft} SP remaining</div>`;
  }

  const minLvLine = skill.minLevel > 1
    ? `<div class="sk-tip-detail" style="color:#aaa;margin-top:2px;">Required Level: <strong style="color:${player.level >= skill.minLevel ? '#4caf50' : '#e85555'}">${skill.minLevel}</strong></div>`
    : '';

  let removeLine = '';
  if (lv > 0) {
    const fee    = spUnallocateFee();
    const feeStr = fmt(fee);
    if (canUnallocatePoint(id)) {
      removeLine = `<div class="sk-tip-remove">Right-click to remove &mdash; Fee: ${feeStr} gp</div>`;
    } else if (wouldOrphan(id)) {
      removeLine = `<div class="sk-tip-locked">Cannot remove &mdash; would disconnect other skills</div>`;
    } else {
      removeLine = `<div class="sk-tip-locked">Remove fee: ${feeStr} gp &mdash; insufficient gold</div>`;
    }
  }

  const mobileRemove = (lv > 0 && canUnallocatePoint(id))
    ? `<div class="sk-tip-action"><button id="sk-tip-unalloc" class="sk-tip-btn">Remove point</button></div>`
    : '';

  tip.innerHTML = `
    <div class="sk-tip-header" style="color:${color}">${_skillLabel(id)}: ${skill.name}
      <span class="sk-tip-lv">${lv} / ${skill.maxPoints}</span>
    </div>
    <div class="sk-tip-cat">${skill.category}</div>
    <div class="sk-tip-desc">${skill.desc}</div>
    <div class="sk-tip-detail">${skill.detail}</div>
    ${_bonusSummaryHTML(id, lv, skill.maxPoints, color)}
    ${minLvLine}
    ${actionLine}
    ${removeLine}
    ${mobileRemove}
  `;
  tip.style.display = '';
  _moveTooltip(e);

  const unallocBtn = document.getElementById('sk-tip-unalloc');
  if (unallocBtn) {
    unallocBtn.addEventListener('click', () => {
      if (unallocatePoint(id)) {
        rebuildSkillTree();
        saveNow(true);
        _hideTooltip();
      }
    });
  }
}

function _moveTooltip(e) {
  const tip = document.getElementById('sk-tooltip');
  if (!tip || tip.style.display === 'none') return;
  const panel  = document.getElementById('skill-tree');
  const pr     = panel?.getBoundingClientRect() ?? { left: 0, top: 0, width: 600, height: 800 };
  const tw     = tip.offsetWidth  || 240;
  const th     = tip.offsetHeight || 120;
  let   tx     = e.clientX - pr.left + 12;
  let   ty     = e.clientY - pr.top  + 12;
  if (tx + tw > pr.width  - 8) tx = e.clientX - pr.left - tw - 12;
  if (ty + th > pr.height - 8) ty = e.clientY - pr.top  - th - 12;
  tip.style.left = `${tx}px`;
  tip.style.top  = `${ty}px`;
}

function _hideTooltip() {
  const tip = document.getElementById('sk-tooltip');
  if (tip) tip.style.display = 'none';
}

// â”€â”€ Header SP line â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
function _updateHeader() {
  const el = document.getElementById('sk-sp-info');
  if (!el) return;
  const respecSp = respecSpAvailable();
  const spent    = spSpent();
  const earnedSp = spAvailable() - respecSp;
  const lvl      = player.level;

  let html = `Skill Points: <span style="color:#e85555">Allocated (<strong>${spent}</strong>)</span>`;
  if (respecSp > 0) html += `&nbsp;&nbsp;<span style="color:#f0a030">Respec (<strong>${respecSp}</strong>)</span>`;
  if (earnedSp > 0) html += `&nbsp;&nbsp;<span style="color:#4caf50">Unallocated (<strong>${earnedSp}</strong>)</span>`;
  if (respecSp === 0 && earnedSp <= 0) html += `&nbsp;&nbsp;<span style="color:#666">No free SP</span>`;

  // SP progression hint
  const nextLvl = _nextSpLevel(lvl);
  if (nextLvl !== null) {
    html += `&nbsp;&nbsp;&mdash;&nbsp;<span style="color:#888">Next SP at <strong style="color:#bbb">level ${nextLvl}</strong></span>`;
  } else if (hellForgeSp() < 5) {
    html += `&nbsp;&nbsp;&mdash;&nbsp;<span style="color:#f0b028">Next SP via <strong>Hell Forge</strong> (${hellForgeSp()}/5 bought)</span>`;
  } else {
    html += `&nbsp;&nbsp;&mdash;&nbsp;<span style="color:#ffd700">★ SP maxed — 180 / 180!</span>`;
  }

  el.innerHTML = html;
}

// â”€â”€ Toggle â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
export function toggleSkillTree(force) {
  const panel = document.getElementById('skill-tree');
  if (!panel) return false;
  const open = force !== undefined ? force : !panel.classList.contains('open');
  panel.classList.toggle('open', open);
  if (open) rebuildSkillTree();
  return open;
}
