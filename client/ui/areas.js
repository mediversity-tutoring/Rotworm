import { AREAS }            from '../data/config.js';
import { player, travelTo } from '../systems/player.js';

function fmt(n) {
  if (n >= 1_000_000_000) return (n / 1_000_000_000).toFixed(1).replace(/\.0$/, '') + 'B';
  if (n >= 1_000_000)     return (n / 1_000_000).toFixed(1).replace(/\.0$/, '') + 'M';
  if (n >= 1_000)         return (n / 1_000).toFixed(1).replace(/\.0$/, '') + 'K';
  return n.toLocaleString();
}

let _panelOpen = false;
let _onTravel  = null;

export function buildTravelPanel(onTravel) {
  _onTravel = onTravel;
  const panel = document.createElement('div');
  panel.id    = 'travel-panel';
  panel.innerHTML = `
    <div class="shop-header">
      <span class="shop-title">TRAVEL</span>
      <button id="travel-close" title="Close">✕</button>
    </div>
    <div id="travel-meta" class="shop-meta"></div>
    <div id="travel-list"></div>
  `;
  document.body.appendChild(panel);
  document.getElementById('travel-close').addEventListener('click', () => toggleTravel(false));
}

export function toggleTravel(forceState) {
  _panelOpen = forceState !== undefined ? forceState : !_panelOpen;
  const panel = document.getElementById('travel-panel');
  if (!panel) return;
  panel.classList.toggle('open', _panelOpen);
  if (_panelOpen) rebuildTravelList();
}

/** Called from game loop — only updates the meta bar, never destroys the list. */
export function refreshTravel() {
  if (!_panelOpen) return;
  const meta = document.getElementById('travel-meta');
  if (meta) meta.textContent = `Level ${player.level}  ·  ${fmt(player.gold)} gp`;
}

/** Full rebuild — called on open and after a successful travel. */
export function rebuildTravelList() {
  const meta = document.getElementById('travel-meta');
  const list = document.getElementById('travel-list');
  if (!list) return;

  meta.textContent = `Level ${player.level}  ·  ${fmt(player.gold)} gp`;
  list.innerHTML   = '';

  AREAS.forEach((area, i) => {
    const isCurrent  = player.areaIndex    === i;
    const isUnlocked = i <= player.maxAreaIndex;
    const isNext     = i === player.maxAreaIndex + 1;
    const isFuture   = i > player.maxAreaIndex + 1;
    const canLevel   = player.level >= area.minLevel;
    const canAfford  = player.gold  >= area.cost;

    const row = document.createElement('div');
    row.className = [
      'travel-row',
      isCurrent  ? 'travel-current'  : '',
      isFuture   ? 'travel-locked'   : '',
    ].join(' ').trim();

    let actionHtml;
    if (isCurrent) {
      actionHtml = `<span class="travel-here">HERE</span>`;
    } else if (isUnlocked) {
      actionHtml = `<button class="travel-btn travel-back" data-i="${i}">Go</button>`;
    } else if (isNext) {
      if (!canLevel) {
        actionHtml = `<button class="travel-btn" disabled>Lv.${area.minLevel}</button>`;
      } else if (!canAfford) {
        actionHtml = `<button class="travel-btn" disabled>${fmt(area.cost)} gp</button>`;
      } else {
        actionHtml = `<button class="travel-btn travel-ready" data-i="${i}">Travel</button>`;
      }
    } else {
      actionHtml = `<span class="travel-locked-badge">🔒 Lv.${area.minLevel}</span>`;
    }

    row.innerHTML = `
      <img src="${area.monster.sprite}" class="shop-icon" alt="${area.monster.name}" />
      <div class="shop-info">
        <div class="shop-name">${area.name}</div>
        <div class="shop-stats">${area.monster.name}</div>
        <div class="shop-req ${(isUnlocked || (isNext && canLevel)) ? '' : 'req-locked'}">
          Lv.${area.minLevel}${area.cost > 0 ? ` · ${fmt(area.cost)} gp` : ' · Starting area'}
        </div>
      </div>
      <div class="shop-action">${actionHtml}</div>
    `;
    list.appendChild(row);
  });

  list.querySelectorAll('.travel-btn:not([disabled])').forEach(btn => {
    btn.addEventListener('click', () => {
      const ok = travelTo(parseInt(btn.dataset.i));
      if (ok && _onTravel) _onTravel();
      if (ok) rebuildTravelList();
    });
  });
}
