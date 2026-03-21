import { WEAPONS }                        from '../data/config.js';
import { player, tryUnlockWeapon, equipWeapon, fmt } from '../systems/player.js';
import { markWeaponsSeen }               from '../ui/nav.js';
import { saveNow }                        from '../systems/save.js';

let _panelOpen  = false;
let _lastGold   = -1;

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

/** Called from game loop every frame — only rebuilds when gold changes. */
export function refreshShopGold() {
  if (!_panelOpen) return;
  if (player.gold === _lastGold) return;
  _lastGold = player.gold;
  refreshShop();
}

export function toggleShop(forceState) {
  _panelOpen = forceState !== undefined ? forceState : !_panelOpen;
  const panel = document.getElementById('weapon-shop');
  if (!panel) return;
  panel.classList.toggle('open', _panelOpen);
  if (_panelOpen) refreshShop();
}

export function refreshShop() {
  if (!_panelOpen) return;
  const meta = document.getElementById('shop-meta');
  const list = document.getElementById('shop-list');
  if (!list) return;
  _lastGold = player.gold;

  // Snapshot best-buyable every time the panel renders — this is the source of truth
  // for the nav glow. Works regardless of how the panel was opened or closed.
  markWeaponsSeen();

  meta.textContent = `Level ${player.level}  ·  ${fmt(player.gold)} gp`;
  list.innerHTML   = '';

  WEAPONS.forEach((w, i) => {
    const owned    = player.unlockedWeapons.has(i);
    const equipped = player.weaponIndex === i;
    const canLevel = player.level >= w.level;
    const canAfford = player.gold >= w.cost;

    const canBuy = !owned && canLevel && canAfford;
    const row = document.createElement('div');
    row.className = [
      'shop-row',
      canBuy   ? 'can-buy'  : '',
      owned    ? 'owned'    : (canBuy ? '' : 'locked'),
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
    btn.addEventListener('click', async () => {
      const idx = parseInt(btn.dataset.i);
      // Save current state first so a failed post-buy save can't lose pre-buy gold
      await saveNow(true);
      const res = tryUnlockWeapon(idx);
      if (res.ok) {
        equipWeapon(idx);
        refreshShop();
        saveNow(true);
      }
    });
  });

  list.querySelectorAll('.btn-equip').forEach(btn => {
    btn.addEventListener('click', () => {
      equipWeapon(parseInt(btn.dataset.i));
      refreshShop();
      saveNow(true);
    });
  });
}
