/**
 * Rotworm Killer 3.0 â€” Skill Tree Panel v2
 * Node-graph UI with SVG edges.
 */

import { SKILLS, SKILL_GRAPH, SKILL_CATEGORIES, NODE_POSITIONS } from '../data/skills.js';
import { addPoint, unallocatePoint, canAddPoint, canUnallocatePoint,
         getLevel, isReachable,
         spAvailable, spSpent, spTotal, spGoldCost } from '../systems/skills.js';
import { player, fmt } from '../systems/player.js';
import { saveNow }     from '../systems/save.js';

const CANVAS_W = 500;
const CANVAS_H = 660;
const NODE_W   = 88;
const NODE_H   = 68;

// Category color lookup by skill id
function _catColor(id) {
  const skill = SKILLS[id];
  if (!skill) return '#888';
  const cat = SKILL_CATEGORIES.find(c => c.ids.includes(id));
  return cat ? cat.color : '#888';
}

/** Build the panel DOM once. */
export function buildSkillTree() {
  if (document.getElementById('skill-tree')) return;

  const panel = document.createElement('div');
  panel.id = 'skill-tree';
  panel.innerHTML = `
    <div class="sk-header">
      <span class="sk-title">âš¡ SKILLS</span>
      <span id="sk-sp-info" class="sk-sp-info"></span>
      <button id="sk-close" class="sk-close-btn">âœ•</button>
    </div>
    <div id="sk-canvas" class="sk-canvas" style="position:relative;width:${CANVAS_W}px;height:${CANVAS_H}px;overflow:hidden;">
      <svg id="sk-svg" style="position:absolute;top:0;left:0;width:100%;height:100%;pointer-events:none;"
           xmlns="http://www.w3.org/2000/svg"></svg>
    </div>
    <div class="sk-footer">
      <span class="sk-hint">Left-click to add point Â· Right-click to remove</span>
    </div>
  `;
  document.body.appendChild(panel);
}

/** Rebuild nodes and edges. Call on open and after every purchase. */
export function rebuildSkillTree() {
  _rebuildEdges();
  _rebuildNodes();
  _updateHeader();
}

function _nodeCenter(id) {
  const pos = NODE_POSITIONS[Number(id)];
  return pos ? { x: pos.x, y: pos.y } : { x: 0, y: 0 };
}

function _rebuildNodes() {
  const canvas = document.getElementById('sk-canvas');
  if (!canvas) return;
  canvas.querySelectorAll('.sk-node').forEach(n => n.remove());

  // Entry node (id 0)
  const { x: ex, y: ey } = _nodeCenter(0);
  const entry = document.createElement('div');
  entry.className = 'sk-node sk-node-entry';
  entry.style.cssText = [
    `left:${ex - NODE_W / 2}px`,
    `top:${ey - 14}px`,
    `width:${NODE_W}px`,
  ].join(';');
  entry.innerHTML = `<div class="sk-entry-label">â–¼ START â–¼</div>`;
  canvas.appendChild(entry);

  // Skill nodes
  Object.entries(SKILLS).forEach(([id, skill]) => {
    const { x, y } = _nodeCenter(Number(id));
    const lv       = getLevel(id);
    const maxed    = lv >= skill.maxPoints;
    const reach    = isReachable(id);
    const color    = _catColor(id);

    const classes = ['sk-node'];
    if (lv > 0)             classes.push('sk-node-allocated');
    if (maxed)              classes.push('sk-node-maxed');
    if (!maxed && reach && lv === 0) classes.push('sk-node-reachable');
    if (!reach && lv === 0) classes.push('sk-node-locked');

    const el      = document.createElement('div');
    el.className  = classes.join(' ');
    el.dataset.id = id;
    el.style.cssText = [
      `left:${x - NODE_W / 2}px`,
      `top:${y - NODE_H / 2}px`,
      `width:${NODE_W}px`,
      `height:${NODE_H}px`,
      `border-color:${lv > 0 ? color : reach ? color + '88' : '#333'}`,
    ].join(';');

    const costLine = maxed
      ? `<div class="sk-node-cost" style="color:#f0b028">MAXED</div>`
      : reach
        ? `<div class="sk-node-cost">${fmt(spGoldCost(spSpent()))} gp</div>`
        : `<div class="sk-node-cost" style="color:#444">LOCKED</div>`;

    el.innerHTML = `
      <div class="sk-node-top">
        <span class="sk-node-num" style="color:${color}">#${id}</span>
        <span class="sk-node-lv" style="color:${maxed ? '#f0b028' : '#888'}">${lv}/${skill.maxPoints}</span>
      </div>
      <div class="sk-node-name" style="color:${lv > 0 ? '#fff' : reach ? '#ccc' : '#555'}">${skill.name}</div>
      ${costLine}
    `;
    el.title = `${skill.name} [${skill.category}]\n${skill.desc}\n\n${skill.detail}\n\nLevel: ${lv}/${skill.maxPoints}`;

    el.addEventListener('click', e => {
      e.stopPropagation();
      if (addPoint(id)) { rebuildSkillTree(); saveNow(true); }
    });
    el.addEventListener('contextmenu', e => {
      e.preventDefault();
      e.stopPropagation();
      if (unallocatePoint(id)) { rebuildSkillTree(); saveNow(true); }
    });

    canvas.appendChild(el);
  });
}

function _rebuildEdges() {
  const svg = document.getElementById('sk-svg');
  if (!svg) return;
  svg.innerHTML = '';

  Object.entries(SKILL_GRAPH).forEach(([srcStr, dsts]) => {
    const srcId  = Number(srcStr);
    const { x: sx, y: sy } = _nodeCenter(srcId);
    const srcLv  = srcId === 0 ? 1 : (getLevel(String(srcId)) ?? 0);

    dsts.forEach(dst => {
      const { x: dx, y: dy } = _nodeCenter(dst);
      const dstLv = getLevel(String(dst)) ?? 0;

      const active = srcLv >= 1 && dstLv >= 1;
      const reach  = srcLv >= 1;
      const color  = active ? _catColor(String(dst)) : reach ? '#444' : '#222';

      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('x1', sx);
      line.setAttribute('y1', sy);
      line.setAttribute('x2', dx);
      line.setAttribute('y2', dy);
      line.setAttribute('stroke', color);
      line.setAttribute('stroke-width', active ? '2' : '1');
      line.setAttribute('opacity',      active ? '0.85' : '0.3');
      svg.appendChild(line);
    });
  });
}

function _updateHeader() {
  const el = document.getElementById('sk-sp-info');
  if (!el) return;
  const avail = spAvailable();
  const spent = spSpent();
  const total = spTotal();
  el.textContent = `SP: ${avail} free Â· ${spent}/${total} Â· ${fmt(player.gold)} gp`;
  el.style.color = avail > 0 ? '#4caf50' : '#888';
}

/**
 * Toggle the skill tree panel.
 * @param {boolean|undefined} force  true=open, false=close, undefined=toggle
 */
export function toggleSkillTree(force) {
  const panel = document.getElementById('skill-tree');
  if (!panel) return false;
  const open = force !== undefined ? force : !panel.classList.contains('open');
  panel.classList.toggle('open', open);
  if (open) rebuildSkillTree();
  return open;
}


