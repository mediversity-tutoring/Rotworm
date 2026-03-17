import { WEAPONS }                        from '../data/config.js';
import { player, tryUnlockWeapon, equipWeapon } from '../systems/player.js';

function fmt(n) {
  if (n >= 1_000_000_000) return (n / 1_000_000_000).toFixed(1).replace(/\.0$/, '') + 'B';
  if (n >= 1_000_000)     return (n / 1_000_000).toFixed(1).replace(/\.0$/, '') + 'M';
  if (n >= 1_000)         return (n / 1_000).toFixed(1).replace(/\.0$/, '') + 'K';
  return n.toLocaleString();
}

let _panelOpen = false;

export function buildWeaponShop() {
  const panel = document.createElement('div');
  panel.id    = 'weapon-shop';
  panel.innerHTML = `
    <div class="shop-header">
      <span class="shop-title">WEAPON SHOP</span>
      <button id="shop-close" title="Close">✕</button>
    </div>
    <div id="shop-meta" class="shop-meta"></div>
    <div id="shop-list"></div>
  `;
  document.body.appendChild(panel);

  document.getElementById('shop-close').addEventListener('click', () => toggleShop(false));
}

export function toggleShop(forceState) {
  _panelOpen = forceState !== undefined ? forceState : !_panelOpen;
  const panel = document.getElementById('weapon-shop');
  if (!panel) return;
  panel.classList.toggle('open', _panelOpen);
  if (_panelOpen) refreshShop();
}

export function refreshShop() {
  const meta = document.getElementById('shop-meta');
  const list = document.getElementById('shop-list');
  if (!list) return;

  meta.textContent = `Level ${player.level}  ·  ${fmt(player.gold)} gp`;
  list.innerHTML   = '';

  WEAPONS.forEach((w, i) => {
    const owned    = player.unlockedWeapons.has(i);
    const equipped = player.weaponIndex === i;
    const canLevel = player.level >= w.level;
    const canAfford = player.gold >= w.cost;

    const row = document.createElement('div');
    row.className = [
      'shop-row',
      owned    ? 'owned'    : 'locked',
      equipped ? 'equipped' : '',
    ].join(' ').trim();

    let actionHtml;
    if (owned) {
      actionHtml = equipped
        ? `<span class="eq-badge">EQ</span>`
        : `<button class="btn-equip" data-i="${i}">Equip</button>`;
    } else {
      let title = '';
      if (!canLevel)  title = `Need level ${w.level}`;
      else if (!canAfford) title = 'Not enough gold';
      actionHtml = `<button class="btn-buy ${canLevel && canAfford ? 'btn-buy-ready' : ''}" data-i="${i}"
        ${!canLevel || !canAfford ? 'disabled' : ''}
        title="${title}">Buy</button>`;
    }

    row.innerHTML = `
      <img src="${w.sprite}" class="shop-icon" alt="${w.name}" />
      <div class="shop-info">
        <div class="shop-name">${w.name}</div>
        <div class="shop-stats">${w.minDmg}–${w.maxDmg} dmg</div>
        <div class="shop-req ${canLevel ? '' : 'req-locked'}">Lv.${w.level}${w.cost > 0 ? ` · ${fmt(w.cost)} gp` : ' · Free'}</div>
      </div>
      <div class="shop-action">${actionHtml}</div>
    `;
    list.appendChild(row);
  });

  list.querySelectorAll('.btn-buy').forEach(btn => {
    btn.addEventListener('click', () => {
      const res = tryUnlockWeapon(parseInt(btn.dataset.i));
      if (res.ok) refreshShop();
    });
  });

  list.querySelectorAll('.btn-equip').forEach(btn => {
    btn.addEventListener('click', () => {
      equipWeapon(parseInt(btn.dataset.i));
      refreshShop();
    });
  });
}
