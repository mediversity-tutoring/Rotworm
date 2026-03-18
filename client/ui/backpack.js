/**
 * Rotworm Killer 3.0 — Backpack / Crafting Panel
 */
import { player } from '../systems/player.js';
import { fmt }    from '../systems/player.js';

const ESSENCE_ROWS = [
  { key: 'green',  emoji: '💚', label: 'Green Essence'  },
  { key: 'blue',   emoji: '💙', label: 'Blue Essence'   },
  { key: 'yellow', emoji: '💛', label: 'Yellow Essence' },
  { key: 'red',    emoji: '❤️',  label: 'Red Essence'    },
];

let _open = false;

export function buildBackpack() {
  if (document.getElementById('backpack-panel')) return;

  const panel = document.createElement('div');
  panel.id = 'backpack-panel';
  panel.innerHTML = `
    <div class="bp-header">
      <span class="bp-title">🎒 BACKPACK</span>
      <button id="bp-close" class="bp-close-btn">✕</button>
    </div>
    <div class="bp-section">
      <div class="bp-section-title">ESSENCES</div>
      ${ESSENCE_ROWS.map(e => `
        <div class="bp-row">
          <span class="bp-essence-icon">${e.emoji}</span>
          <span class="bp-essence-label">${e.label}</span>
          <span class="bp-essence-count" id="bp-essence-${e.key}">0</span>
        </div>
      `).join('')}
    </div>
    <div class="bp-section bp-crafting-soon">
      <div class="bp-section-title">CRAFTING</div>
      <div class="bp-coming-soon">⚒ Coming soon</div>
    </div>
  `;
  document.body.appendChild(panel);

  document.getElementById('bp-close').addEventListener('click', () => toggleBackpack(false));
}

export function toggleBackpack(force) {
  _open = force !== undefined ? force : !_open;
  const panel = document.getElementById('backpack-panel');
  if (!panel) return _open;
  panel.classList.toggle('open', _open);
  if (_open) refreshBackpack();
  return _open;
}

export function refreshBackpack() {
  ESSENCE_ROWS.forEach(e => {
    const el = document.getElementById(`bp-essence-${e.key}`);
    if (el) el.textContent = fmt(player.essences[e.key] || 0);
  });
}
