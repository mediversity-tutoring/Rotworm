/**
 * Rotworm Killer 3.0 — Backpack / Crafting Panel
 */
import { player, fmt }                              from '../systems/player.js';
import { getActivePotions, POTION_NAMES, POTION_EMOJI, activatePotion } from '../systems/potions.js';
import { saveNow } from '../systems/save.js';
import {
  CRAFTING_RECIPES, TIER_GROUPS,
  getActiveRecipe, canCraft, consumeCraftingMaterials, refundCraftingMaterials, formatIngredients,
} from '../data/crafting.js';
import { renderHellForgeBody } from './hellforge.js';
import { renderForgeBody }     from './forge.js';

const ESSENCE_ROWS = [
  { key: 'green',  emoji: '💚', label: 'Green Essence'  },
  { key: 'blue',   emoji: '💙', label: 'Blue Essence'   },
  { key: 'yellow', emoji: '💛', label: 'Yellow Essence' },
  { key: 'red',    emoji: '❤️',  label: 'Red Essence'    },
];

let _open            = false;
let _activeTier      = 1; // currently displayed crafting tier tab
let _activePanelTab  = 'alchemy'; // 'alchemy' | 'hellforge' | 'forge'

// ── Build panel DOM ────────────────────────────────────────────────

export function buildBackpack() {
  if (document.getElementById('backpack-panel')) return;

  const panel = document.createElement('div');
  panel.id = 'backpack-panel';
  panel.innerHTML = `
    <div class="bp-header">
      <span class="bp-title">⚗ CRAFTING</span>
      <button id="bp-close" class="bp-close-btn">✕</button>
    </div>

    <div class="bp-panel-tabs">
      <button class="bp-panel-tab bp-panel-tab-active" data-ptab="alchemy">⚗ Alchemist Lab</button>
      <button class="bp-panel-tab" data-ptab="forge">🔨 Forge</button>
      <button class="bp-panel-tab" data-ptab="hellforge">🔥 Hell Forge</button>
    </div>
    <div id="bp-tab-alchemy">
      <div class="bp-section">
        <div class="bp-section-title">ESSENCES</div>
        ${ESSENCE_ROWS.map(e => `
          <div class="bp-row">
            <span class="bp-essence-icon">${e.emoji}</span>
            <span class="bp-essence-label">${e.label}</span>
            <span class="bp-essence-count" id="bp-essence-${e.key}">0</span>
          </div>
        `).join('')}
        <div class="bp-row">
          <span class="bp-essence-icon">🔮</span>
          <span class="bp-essence-label">Boss Core</span>
          <span class="bp-essence-count" id="bp-core-boss">0</span>
        </div>
        <div class="bp-row">
          <span class="bp-essence-icon">💜</span>
          <span class="bp-essence-label">Uber Core</span>
          <span class="bp-essence-count" id="bp-core-uber">0</span>
        </div>
      </div>

      <div class="bp-section">
        <div class="bp-section-title">ACTIVE POTIONS</div>
        <div id="bp-active-potions" class="bp-active-potions">
          <span class="bp-none-label">— none active —</span>
        </div>
      </div>

      <div class="bp-section bp-crafting-section">
        <div class="bp-section-title">CRAFTING</div>
        <div class="bp-tier-tabs" id="bp-tier-tabs">
          ${TIER_GROUPS.map(g => `
            <button class="bp-tab${g.tier === 1 ? ' bp-tab-active' : ''}" data-tier="${g.tier}">${g.label}</button>
          `).join('')}
        </div>
        <div id="bp-crafting-content" class="bp-crafting-content"></div>
      </div>
    </div>

    <!-- Hell Forge tab -->
    <div id="bp-tab-hellforge" style="display:none">
      <div id="bp-hf-body" class="hf-body" style="padding:10px 0"></div>
    </div>

    <!-- Forge tab -->
    <div id="bp-tab-forge" style="display:none">
      <div id="bp-forge-body"></div>
    </div>
  `;
  document.body.appendChild(panel);

  document.getElementById('bp-close').addEventListener('click', () => toggleBackpack(false));

  // Panel-level tab switching (Alchemy / Hell Forge)
  panel.querySelector('.bp-panel-tabs').addEventListener('click', e => {
    const btn = e.target.closest('.bp-panel-tab');
    if (!btn) return;
    _activePanelTab = btn.dataset.ptab;
    panel.querySelectorAll('.bp-panel-tab').forEach(
      b => b.classList.toggle('bp-panel-tab-active', b.dataset.ptab === _activePanelTab)
    );
    document.getElementById('bp-tab-alchemy').style.display   = _activePanelTab === 'alchemy'   ? '' : 'none';
    document.getElementById('bp-tab-hellforge').style.display = _activePanelTab === 'hellforge' ? '' : 'none';
    document.getElementById('bp-tab-forge').style.display     = _activePanelTab === 'forge'     ? '' : 'none';
    if (_activePanelTab === 'alchemy')   _renderCraftingContent();
    if (_activePanelTab === 'hellforge') renderHellForgeBody(document.getElementById('bp-hf-body'));
    if (_activePanelTab === 'forge')     renderForgeBody(document.getElementById('bp-forge-body'));
  });

  document.getElementById('bp-tier-tabs').addEventListener('click', e => {
    const btn = e.target.closest('.bp-tab');
    if (!btn) return;
    _activeTier = Number(btn.dataset.tier);
    document.querySelectorAll('.bp-tab').forEach(
      b => b.classList.toggle('bp-tab-active', Number(b.dataset.tier) === _activeTier)
    );
    _renderCraftingContent();
  });

  // Event delegation on the container — survives innerHTML replacement
  document.getElementById('bp-crafting-content').addEventListener('click', e => {
    const btn = e.target.closest('.bp-craft-btn');
    if (!btn || btn.disabled) return;
    const type  = btn.dataset.type;
    const check = canCraft(type, player);
    if (!check.ok) return;

    consumeCraftingMaterials(type, player);
    if (!activatePotion(type)) {
      // Crafting failed because potion of this category is already active.
      // Refund costs and update UI.
      refundCraftingMaterials(type, player);
      _renderCraftingContent();
      _renderActivePotions();
      _updateCounts();
      _showCraftToast('Potion already active');
      return;
    }

    player.potionsCrafted = (player.potionsCrafted ?? 0) + 1;

    _renderCraftingContent();
    _renderActivePotions();
    _updateCounts();
    _showCraftToast(CRAFTING_RECIPES[type].name);
    saveNow(true); // save immediately so potionsCrafted and active potion persist on refresh
  });
}

// ── Toggle ─────────────────────────────────────────────────────────────

export function toggleBackpack(force) {
  _open = force !== undefined ? force : !_open;
  const panel = document.getElementById('backpack-panel');
  if (!panel) return _open;
  panel.classList.toggle('open', _open);
  if (_open) {
    if (_activePanelTab === 'hellforge') {
      renderHellForgeBody(document.getElementById('bp-hf-body'));
    } else if (_activePanelTab === 'forge') {
      renderForgeBody(document.getElementById('bp-forge-body'));
    } else {
      refreshBackpack();
      _renderCraftingContent();
    }
  }
  return _open;
}

// ── Refresh ─────────────────────────────────────────────────────────────

export function refreshBackpack() {
  if (!_open) return; // don't rebuild DOM when panel is hidden
  if (_activePanelTab === 'hellforge') {
    renderHellForgeBody(document.getElementById('bp-hf-body'));
    return;
  }
  if (_activePanelTab === 'forge') {
    renderForgeBody(document.getElementById('bp-forge-body'));
    return;
  }
  _updateCounts();
  _renderActivePotions();
  _updateCraftButtons();
  // NOTE: Do NOT call _renderCraftingContent() here — it replaces innerHTML
  // every frame, which destroys buttons mid-click and prevents craft clicks
  // from ever registering. Crafting content is rendered on open, tab switch,
  // and after a successful craft instead.
}

function _updateCraftButtons() {
  document.querySelectorAll('.bp-craft-btn').forEach(btn => {
    const type = btn.dataset.type;
    if (!type) return;
    const check = canCraft(type, player);
    btn.disabled = !check.ok;
    btn.classList.toggle('bp-craft-ready', check.ok);
    btn.title = check.ok ? 'Craft this potion' : (check.reason || 'Cannot craft');
    btn.textContent = check.ok ? '⚗ CRAFT' : `⚗ ${check.reason ?? 'Cannot craft'}`;
  });
}

function _updateCounts() {
  ESSENCE_ROWS.forEach(e => {
    const el = document.getElementById(`bp-essence-${e.key}`);
    if (el) el.textContent = fmt(player.essences[e.key] || 0);
  });
  const bossEl = document.getElementById('bp-core-boss');
  const uberEl = document.getElementById('bp-core-uber');
  if (bossEl) bossEl.textContent = fmt(player.bossCores ?? 0);
  if (uberEl) uberEl.textContent = fmt(player.uberCores ?? 0);
}

// ── Active potions widget ──────────────────────────────────────────────

function _renderActivePotions() {
  const container = document.getElementById('bp-active-potions');
  if (!container) return;

  const active  = getActivePotions();
  const entries = Object.values(active);
  if (entries.length === 0) {
    container.innerHTML = '<span class="bp-none-label">— none active —</span>';
    return;
  }

  container.innerHTML = entries.map(({ type, remainingMs }) => {
    const name  = POTION_NAMES[type] ?? type;
    const cat   = (POTION_EMOJI[type] || null)
      ? type
      : Object.keys(POTION_EMOJI).find(k => type.toLowerCase().startsWith(k)) ?? 'wealth';
    const emoji = POTION_EMOJI[cat] ?? '🧪';
    const secs  = Math.ceil(remainingMs / 1000);
    const mins  = Math.floor(secs / 60);
    const s     = secs % 60;
    const timer = `${mins}:${String(s).padStart(2, '0')}`;
    return `<div class="bp-active-row">
      <span class="bp-active-icon">${emoji}</span>
      <span class="bp-active-name">${name}</span>
      <span class="bp-active-timer">${timer}</span>
    </div>`;
  }).join('');
}

// ── Crafting content ───────────────────────────────────────────────────

function _renderCraftingContent() {
  const container = document.getElementById('bp-crafting-content');
  if (!container) return;

  const group = TIER_GROUPS.find(g => g.tier === _activeTier);
  if (!group) return;

  container.innerHTML = group.potions.map(type => {
    const recipe  = CRAFTING_RECIPES[type];
    const ing     = getActiveRecipe(type);
    const check   = canCraft(type, player);
    const locked  = player.level < recipe.levelReq;
    const ingStr  = formatIngredients(ing);
    const goldStr = fmt(recipe.goldCost);

    return `<div class="bp-recipe${locked ? ' bp-recipe-locked' : ''}" title="${recipe.name}&#10;${recipe.effect}&#10;Duration: 5 minutes | Min level: ${recipe.levelReq} | Gold: ${goldStr} gp">
      <div class="bp-recipe-name">${recipe.name}</div>
      <div class="bp-recipe-effect">${recipe.effect}</div>
      <div class="bp-recipe-ing">
        ${ingStr}<span class="bp-recipe-gold"> + ${goldStr} gp</span>
      </div>
      ${locked
        ? `<div class="bp-recipe-lock">🔒 Requires level ${recipe.levelReq}</div>`
        : `<button class="bp-craft-btn${check.ok ? ' bp-craft-ready' : ''}"
              data-type="${type}"
              ${check.ok ? '' : 'disabled'}
              title="${check.ok ? 'Craft this potion' : (check.reason ?? '')}">
             ${check.ok ? '⚗ CRAFT' : `⚗ ${check.reason ?? 'Cannot craft'}`}
           </button>`
      }
    </div>`;
  }).join('');
  // No per-button listeners here — handled by delegation in buildBackpack()
}

function _showCraftToast(name) {
  const el = document.createElement('div');
  el.className = 'craft-toast';
  el.textContent = `⚗ Crafted: ${name}`;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 3000);
}
