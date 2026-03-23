/**
 * Rotworm Killer 3.0 — Client Entry Point
 */

import { BOARD_W, BOARD_H, TILE_SIZE, monsterCount, AREAS }  from './data/config.js';
import { Monster }                                           from './systems/monster.js';
import { tryAttack, applySuddenDeath, processKillReward } from './systems/combat.js';
import { loadState, player, resetProgress, gainExp, gainGold, gainEssence,
         settings, fmt,
         setExpGainedCallback, setGoldGainedCallback, setKillCallback, setClickCallback,
         setBossKillCallback, setUberKillCallback,
         gainLootItem, consumeLootItem }                               from './systems/player.js';
import { apiMe, apiLoad }                                    from './systems/auth.js';
import { startAutoSave, saveNow }                            from './systems/save.js';
import { buildHud, refreshHud }                              from './ui/hud.js';
import { buildWeaponShop, toggleShop, refreshShop, refreshShopGold } from './ui/weapons.js';
import { buildTravelPanel, toggleTravel, refreshTravel,
         rebuildTravelList }                                  from './ui/areas.js';
import { buildNavCol, refreshNavCol }                        from './ui/nav.js';
import { buildAuthModal, buildResetModal }                   from './ui/auth.js';
import { buildSkillTree, toggleSkillTree }                   from './ui/skillTree.js';
import * as spells                                           from './systems/spells.js';
import { initArcher, tickArcher, getArcherLastAttack, consumeArcherAttack } from './systems/archer.js';
import { buildHellForge, toggleHellForge, refreshHellForge } from './ui/hellforge.js';
import { buildBackpack, toggleBackpack, refreshBackpack }   from './ui/backpack.js';
import { deserializePotions, getMadnessMonsterBonus, activatePotion,
         activateBuff }                                             from './systems/potions.js';
import { setPotionDurationMultFn }                          from './systems/potions.js';
import { initRewards, openRewardsModal, refreshRewardBtn }  from './ui/rewards.js';
import * as sk                                                        from './systems/skills.js';
import { potionDurationMult, suddenDeathEnabled, suddenDeathChance }   from './systems/skills.js';
import { buildScoreboardPanel, toggleScoreboard,
         setScoreboardUsername, initSessionStats,
         recordSessionKill, recordSessionExp,
         recordSessionGold, recordSessionClick,
         recordSessionBossKill, recordSessionUberKill,
         buildRateOverlay, refreshRateOverlay }                                       from './ui/scoreboard.js';
import { checkAnnouncements, showAllAnnouncements }              from './ui/announcements.js';
import { Chest, rollChestLoot, applyChestLoot }                  from './systems/chests.js';
// CHEST_LOOT_ITEMS for loot panel sprite lookup
import { CHEST_LOOT_ITEMS, LOOT_CANONICAL }                                from './data/loot.js';
import { buildAchievementsPanel, toggleAchievements, refreshAchievements } from './ui/achievements.js';
import { checkAchievements }                                               from './systems/achievements.js';


async function init() {
  console.log('[Rotworm v3.1] init() starting');
  // ── Auth ─────────────────────────────────────────────────────
  // Handle password-reset links (/?reset=TOKEN) before the normal auth check
  const _urlParams  = new URLSearchParams(window.location.search);
  const _resetToken = _urlParams.get('reset');
  if (_resetToken) history.replaceState(null, '', '/');

  const me = await apiMe().catch(() => ({ loggedIn: false }));
  let username;
  if (_resetToken) {
    username = await buildResetModal(_resetToken) ?? await buildAuthModal();
  } else {
    username = me.loggedIn ? me.username : await buildAuthModal();
  }

  const isGuest = username === null;

  // ── Wire potion duration multiplier (skill 16) ────────────────────────
  setPotionDurationMultFn(potionDurationMult);

  // ── Load saved state (with server-computed offline gains) ────────────────────────
  let _offlineGains = null;
  if (!isGuest) {
    try {
      const state = await apiLoad();
      console.log('[Rotworm v3.1] apiLoad result:', state ? `level=${state.level} gold=${state.gold} err=${state.error}` : 'null');
      if (state && !state.error) {
        const offlineGold        = state.offlineGold         || 0;
        const offlineExp         = state.offlineExp          || 0;
        const offlineEssences    = state.offlineEssences     || {};
        const offlineBossCores   = state.offlineBossCores    || 0;
        const offlineUberCores   = state.offlineUberCores    || 0;
        const offlineIronOre     = state.offlineIronOre      || 0;
        const offlineSoulOrb     = state.offlineSoulOrb      || 0;
        const offlineMagicSulph  = state.offlineMagicSulphur || 0;
        const offlineHellTokens  = state.offlineHellTokens   || 0;
        const hasOffline = offlineGold > 0 || offlineExp > 0 || Object.keys(offlineEssences).length > 0
          || offlineBossCores > 0 || offlineUberCores > 0 || offlineIronOre > 0
          || offlineSoulOrb > 0 || offlineMagicSulph > 0 || offlineHellTokens > 0;
        if (hasOffline) {
          state.gold = (state.gold || 0) + offlineGold;
          state.exp  = (state.exp  || 0) + offlineExp;
          if (!state.essences) state.essences = {};
          for (const [k, v] of Object.entries(offlineEssences)) {
            state.essences[k] = (state.essences[k] || 0) + v;
          }
          // Boss materials: server returns OLD row values in load(); apply deltas manually
          // (gold/exp/essences above follow the same pattern)
          state.bossCores    = (state.bossCores    || 0) + offlineBossCores;
          state.uberCores    = (state.uberCores    || 0) + offlineUberCores;
          state.ironOre      = (state.ironOre      || 0) + offlineIronOre;
          state.soulOrb      = (state.soulOrb      || 0) + offlineSoulOrb;
          state.magicSulphur = (state.magicSulphur || 0) + offlineMagicSulph;
          state.hellTokens   = (state.hellTokens   || 0) + offlineHellTokens;
          _offlineGains = {
            gold: offlineGold, exp: offlineExp,
            seconds: state.offlineSeconds || 0,
            essences: offlineEssences,
            bossCores:    offlineBossCores,
            uberCores:    offlineUberCores,
            ironOre:      offlineIronOre,
            soulOrb:      offlineSoulOrb,
            magicSulphur: offlineMagicSulph,
            hellTokens:   offlineHellTokens,
          };
        }
        if (state.potions) deserializePotions(state.potions, state.offlineSeconds || 0);
        loadState(state);  // normalises level-ups from offline exp
        // Initialise rewards system with server-confirmed claim timestamps
        initRewards(player.hourlyClaimedAt, player.dailyClaimedAt);
        // Show rewards nav button once player reaches level 8
        if (player.level >= 8) {
          const rewardsBtn = document.getElementById('nav-rewards');
          if (rewardsBtn) rewardsBtn.style.display = '';
        }
        // Server already wrote offline gains to DB — sync client state back to
        // the normalised player object so saveNow() sends the correct values.
        if (_offlineGains) {
          state.gold  = player.gold;
          state.exp   = player.exp;
          state.level = player.level;
          saveNow();
        }
      }
    } catch (_) { /* first visit or network issue — start fresh */ }
  }

  // ── Session stats & scoreboard setup ─────────────────────────────────
  setScoreboardUsername(username);
  initSessionStats();
  setExpGainedCallback(recordSessionExp);
  setGoldGainedCallback(recordSessionGold);
  setKillCallback(recordSessionKill);
  setClickCallback(recordSessionClick);
  setBossKillCallback(recordSessionBossKill);
  setUberKillCallback(recordSessionUberKill);
  // ── Announcements (show popup if unseen news exist) ────────────────
  checkAnnouncements();
  // ── Board ─────────────────────────────────────────────────────
  const board = document.getElementById('game-board');
  board.style.width  = `${BOARD_W}px`;
  board.style.height = `${BOARD_H}px`;

  // ── Archer ────────────────────────────────────────────────────
  initArcher(board);

  function updateBoardBg() {
    board.style.backgroundImage = `url('${AREAS[player.areaIndex].floor}')`;
  }
  updateBoardBg();

  // ── HUD ───────────────────────────────────────────────────────
  buildHud(username, isGuest);
  refreshHud();  // show correct level immediately (not wait for game loop)

  // ── Rate overlay (top-right of game board) ────────────────────
  buildRateOverlay(board);

  // ── Game log (below the game board) ──────────────────────────
  const gameCol = document.createElement('div');
  gameCol.id = 'game-col';
  board.parentElement.insertBefore(gameCol, board);
  gameCol.appendChild(board);
  const gameLog = document.createElement('div');
  gameLog.id = 'game-log';
  gameCol.appendChild(gameLog);

  const _LOG_MAX = 60;
  function logEvent(text, color = '#c8c8c8') {
    const entry = document.createElement('div');
    entry.className = 'log-entry';
    entry.innerHTML = `<span class="log-text" style="color:${color}">${text}</span>`;
    gameLog.appendChild(entry);
    while (gameLog.children.length > _LOG_MAX) gameLog.removeChild(gameLog.firstChild);
    gameLog.scrollTop = gameLog.scrollHeight;
  }

  // AFK log: show offline gains in-game log (defined here so it can call logEvent)
  function _showOfflineLog(gains) {
    if (!gains) return;
    const { gold, exp, seconds, essences, bossCores, uberCores, ironOre, soulOrb, magicSulphur, hellTokens } = gains;
    const time = seconds >= 3600
      ? `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}m`
      : `${Math.floor(seconds / 60)}m ${Math.floor(seconds % 60)}s`;
    logEvent(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`, '#444');
    logEvent(`⏰ <b>AFK Progress</b> — Away for <b>${time}</b>`, '#88bbff');
    if (gold > 0)  logEvent(`&nbsp;&nbsp;💰 +${fmt(gold)} gold`, '#ffd700');
    if (exp > 0)   logEvent(`&nbsp;&nbsp;⭐ +${fmt(exp)} exp`,  'var(--exp-color)');
    const EEMOJI = { green: '💚', blue: '💙', yellow: '💛', red: '❤️' };
    if (essences) Object.entries(essences).filter(([, v]) => v > 0).forEach(([k, v]) =>
      logEvent(`&nbsp;&nbsp;${EEMOJI[k] || k} +${v} ${k} essence`, '#c0d8ff'));
    if (bossCores > 0)    logEvent(`&nbsp;&nbsp;🔮 +${bossCores} Boss Core${bossCores > 1 ? 's' : ''}`, '#cc88ff');
    if (uberCores > 0)    logEvent(`&nbsp;&nbsp;💜 +${uberCores} Uber Core${uberCores > 1 ? 's' : ''}`, '#ff88ff');
    if (hellTokens > 0)   logEvent(`&nbsp;&nbsp;🪙 +${hellTokens} Hell Token${hellTokens > 1 ? 's' : ''}`, '#f0b028');
    if (ironOre > 0)      logEvent(`&nbsp;&nbsp;⛏️ +${ironOre} Iron Ore`, '#a0c4ff');
    if (soulOrb > 0)      logEvent(`&nbsp;&nbsp;🫧 +${soulOrb} Soul Orb`, '#a0c4ff');
    if (magicSulphur > 0) logEvent(`&nbsp;&nbsp;⚗️ +${magicSulphur} Magic Sulphur`, '#a0c4ff');
    logEvent(`&nbsp;&nbsp;<i style="color:#555">Chest loot requires active gameplay (not collected offline)</i>`, '#555');
    logEvent(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`, '#444');
  }

  // ── Loot panel (right of game board) ─────────────────────────
  const _lootItemMap = {
    ...Object.fromEntries(CHEST_LOOT_ITEMS.map(i => [i.id, i])),
    ...LOOT_CANONICAL,
  };
  // fallback emojis for items without sprites
  const _LOOT_EMOJI = {
    ess_green5: '💚', ess_blue5: '💙', ess_red5: '❤️', ess_yel3: '💛', hell_token: '🪙',
  };

  function buildLootPanel() {
    const panel = document.createElement('div');
    panel.id = 'loot-panel';
    const title = document.createElement('div');
    title.className = 'loot-panel-title';
    title.textContent = '📦 Loot';
    const items = document.createElement('div');
    items.id = 'loot-panel-items';
    panel.appendChild(title);
    panel.appendChild(items);
    document.getElementById('app').appendChild(panel);
    refreshLootPanel();
  }

  function refreshLootPanel() {
    const el = document.getElementById('loot-panel-items');
    if (!el) return;
    el.innerHTML = '';
    if (!player.lootInventory || player.lootInventory.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'loot-empty';
      empty.textContent = 'Empty';
      el.appendChild(empty);
      return;
    }
    player.lootInventory.forEach(slot => {
      const row  = document.createElement('div');
      row.className = 'loot-item-row';
      const desc = _lootItemMap[slot.id]?.desc || slot.desc;
      if (desc) row.title = desc;
      const icon = document.createElement('span');
      icon.className = 'loot-item-icon';
      if (slot.sprite) {
        const img = document.createElement('img');
        img.src = slot.sprite;
        img.style.cssText = 'width:20px;height:20px;object-fit:contain;image-rendering:pixelated;';
        img.draggable = false;
        icon.appendChild(img);
      } else {
        icon.textContent = _LOOT_EMOJI[slot.id] || '📦';
      }
      const info = document.createElement('span');
      info.className = 'loot-item-info';
      info.textContent = slot.label;
      if (slot.count > 1) {
        const cnt = document.createElement('span');
        cnt.className   = 'loot-item-count';
        cnt.textContent = ` ×${slot.count}`;
        info.appendChild(cnt);
      }
      const btn = document.createElement('button');
      btn.className   = 'loot-use-btn';
      btn.textContent = 'USE';
      btn.addEventListener('click', () => _useLootItem(slot.id));
      row.appendChild(icon);
      row.appendChild(info);
      row.appendChild(btn);
      el.appendChild(row);
    });
  }

  function _addLootItem(item) {
    gainLootItem(item);
    refreshLootPanel();
  }

  function _useLootItem(id) {
    // Small potions from alchemist bag — activate via potion system
    if (id === 'pot_wealth_sm') {
      if (!consumeLootItem(id)) return;
      activatePotion('wealthSmall');
      spawnFloater(BOARD_W / 2, BOARD_H / 3, '💰 Wealth Potion!', '#ffd700');
      logEvent('🧪 Used: <b>Small Potion of Wealth</b> (+25% gold for 5 min)', '#ffd700');
      refreshLootPanel();
      return;
    }
    if (id === 'pot_wisdom_sm') {
      if (!consumeLootItem(id)) return;
      activatePotion('wisdomSmall');
      spawnFloater(BOARD_W / 2, BOARD_H / 3, '📚 Wisdom Potion!', '#88eeaa');
      logEvent('🧪 Used: <b>Small Potion of Wisdom</b> (+25% EXP for 5 min)', '#88eeaa');
      refreshLootPanel();
      return;
    }
    if (id === 'pot_swift_sm') {
      if (!consumeLootItem(id)) return;
      activatePotion('swiftnessSmall');
      spawnFloater(BOARD_W / 2, BOARD_H / 3, '⚡ Swiftness Potion!', '#44ccff');
      logEvent('🧪 Used: <b>Small Potion of Swiftness</b> (-5% cooldowns for 5 min)', '#44ccff');
      refreshLootPanel();
      return;
    }
    // Large potions from daily alchemist bag
    if (id === 'pot_wealth_lg') {
      if (!consumeLootItem(id)) return;
      activatePotion('wealthLarge');
      spawnFloater(BOARD_W / 2, BOARD_H / 3, '💰 Large Wealth Potion!', '#ffd700');
      logEvent('🧪 Used: <b>Large Potion of Wealth</b> (+50% gold for 5 min)', '#ffd700');
      refreshLootPanel();
      return;
    }
    if (id === 'pot_wisdom_lg') {
      if (!consumeLootItem(id)) return;
      activatePotion('wisdomLarge');
      spawnFloater(BOARD_W / 2, BOARD_H / 3, '📚 Large Wisdom Potion!', '#88eeaa');
      logEvent('🧪 Used: <b>Large Potion of Wisdom</b> (+50% EXP for 5 min)', '#88eeaa');
      refreshLootPanel();
      return;
    }
    if (id === 'pot_swift_lg') {
      if (!consumeLootItem(id)) return;
      activatePotion('swiftnessLarge');
      spawnFloater(BOARD_W / 2, BOARD_H / 3, '⚡ Large Swiftness Potion!', '#44ccff');
      logEvent('🧪 Used: <b>Large Potion of Swiftness</b> (-10% cooldowns for 5 min)', '#44ccff');
      refreshLootPanel();
      return;
    }
    // SD runes only work when a boss/uber is alive on the board
    if (id === 'sd' || id === 'sd1' || id === 'sd3') {
      const needed  = monsterCount(player.level) + getMadnessMonsterBonus();
      const alive   = monsters.slice(0, needed).filter(e => e.m.alive).map(e => e.m);
      if (!alive.some(m => m.type !== 'regular')) {
        spawnFloater(BOARD_W / 2, BOARD_H / 3, '☠ SD needs a boss!', '#ff4444');
        logEvent('☠ SD rune failed — no boss or uber boss on the board!', '#ff4444');
        return;
      }
    }
    if (!consumeLootItem(id)) return;
    const itemDef = _lootItemMap[id] || { label: id };
    const action = applyChestLoot(id);
    spawnFloater(BOARD_W / 2, BOARD_H / 3, `✨ ${itemDef.label}`, '#ffd700');
    logEvent(`✨ Used: <b>${itemDef.label}</b>`, '#ffd700');
    if (action) {
      const needed  = monsterCount(player.level) + getMadnessMonsterBonus();
      const alive   = monsters.slice(0, needed).filter(e => e.m.alive).map(e => e.m);
      const regular = alive.filter(m => m.type === 'regular');
      if (action.rune === 'lmm' && alive.length > 0) {
        const regulars = alive.filter(m => m.type === 'regular');
        if (regulars.length === 0) {
          spawnFloater(BOARD_W / 2, BOARD_H / 3, '❄ LMM: no targets!', '#884444');
        } else {
          const tgt = regulars[Math.floor(Math.random() * regulars.length)];
          tgt.takeDamage(tgt.hp);
          _spawnSpellHit(tgt.x + tgt.size / 2, tgt.y + tgt.size / 2, 'sprites/effects/heavy_magic_missile.gif');
          if (!tgt.alive) {
            const r = processKillReward(tgt);
            spawnFloater(tgt.x + tgt.size / 2, tgt.y - 4,  '❄ LMM!',         '#88ccff');
            spawnFloater(tgt.x + tgt.size / 2, tgt.y - 18, `+${r.exp} exp`,   'var(--exp-color)');
            spawnFloater(tgt.x + tgt.size / 2, tgt.y - 32, `+${r.gold} gp`,   'var(--gold-color)');
            if (r.essence) spawnFloater(tgt.x + tgt.size / 2, tgt.y - 46, `+1 ${r.essence}`, '#c8c8c8');
            if (r.chest)   _spawnChest(r.chest, tgt.x + tgt.size / 2, tgt.y);
          } else {
            spawnFloater(tgt.x + tgt.size / 2, tgt.y - 4, '❄ LMM!', '#88ccff');
          }
        }
      } else if (action.rune === 'hmm') {
        const targets = alive.filter(m => m.alive && m.type === 'regular').slice();
        if (targets.length === 0) {
          spawnFloater(BOARD_W / 2, BOARD_H / 3, '💥 HMM: no targets!', '#884444');
        }
        for (let h = 0; h < 3 && targets.length > 0; h++) {
          const idx = Math.floor(Math.random() * targets.length);
          const tgt = targets.splice(idx, 1)[0];
          tgt.takeDamage(tgt.hp);
          _spawnSpellHit(tgt.x + tgt.size / 2, tgt.y + tgt.size / 2, 'sprites/effects/heavy_magic_missile.gif');
          if (!tgt.alive) {
            const r = processKillReward(tgt);
            spawnFloater(tgt.x + tgt.size / 2, tgt.y - 4,  '💥 HMM!',         '#88ccff');
            spawnFloater(tgt.x + tgt.size / 2, tgt.y - 18, `+${r.exp} exp`,   'var(--exp-color)');
            spawnFloater(tgt.x + tgt.size / 2, tgt.y - 32, `+${r.gold} gp`,   'var(--gold-color)');
            if (r.essence) spawnFloater(tgt.x + tgt.size / 2, tgt.y - 46, `+1 ${r.essence}`, '#c8c8c8');
            if (r.chest)   _spawnChest(r.chest, tgt.x + tgt.size / 2, tgt.y);
          } else {
            spawnFloater(tgt.x + tgt.size / 2, tgt.y - 4, '💥 HMM!', '#88ccff');
          }
        }
      } else if (action.rune === 'explosion') {
        spawnExplosionOverlay();
        regular.forEach(m => {
          m.takeDamage(m.hp);
          if (!m.alive) {
            const r = processKillReward(m);
            spawnFloater(m.x + m.size / 2, m.y - 4,  '💥 EXPLOSION!', '#ff6600');
            spawnFloater(m.x + m.size / 2, m.y - 18, `+${r.exp} exp`,  'var(--exp-color)');
            spawnFloater(m.x + m.size / 2, m.y - 32, `+${r.gold} gp`,  'var(--gold-color)');
            if (r.chest) _spawnChest(r.chest, m.x + m.size / 2, m.y);
          } else {
            spawnFloater(m.x + m.size / 2, m.y - 4, '💥 EXPLOSION!', '#ff6600');
          }
        });
      } else if (action.rune === 'sd') {
        player.pendingSDRunes = (player.pendingSDRunes || 0) + action.count;
        const sdMsg = action.count > 1 ? `☠ ×${action.count} SD ready!` : '☠ SD ready!';
        spawnFloater(BOARD_W / 2, BOARD_H / 3, sdMsg, '#ff2244');
      }
    }
    refreshLootPanel();
  }

  // ── Reward application (hourly / daily claim) ─────────────────────
  let _lastGoldExpRewardAt = 0;

  function _canUseGoldExpReward() {
    const now = Date.now();
    if (now - _lastGoldExpRewardAt < 90000) {
      spawnFloater(BOARD_W / 2, BOARD_H / 3, '⏱ Wait 90s before using another Gold/EXP item', '#ff4444');
      return false;
    }
    _lastGoldExpRewardAt = now;
    return true;
  }

  function _applyReward(rewardId) {
    switch (rewardId) {
      case 'gold_pouch': {
        if (_canUseGoldExpReward()) {
          const item = CHEST_LOOT_ITEMS.find(i => i.id === 'gold_pouch');
          if (item) gainLootItem(item);
          logEvent('🎁 <b>Gold Pouch</b> added to Loot tab — USE it to collect gold!', '#ffd700');
          spawnFloater(BOARD_W / 2, BOARD_H / 3, '📦 Gold Pouch → Loot!', '#ffd700');
          refreshLootPanel();
        }
        break;
      }
      case 'exp_gem': {
        if (_canUseGoldExpReward()) {
          const item = CHEST_LOOT_ITEMS.find(i => i.id === 'exp_gem');
          if (item) gainLootItem(item);
          logEvent('🎁 <b>Experience Gem</b> added to Loot tab — USE it to collect exp!', '#88eeaa');
          spawnFloater(BOARD_W / 2, BOARD_H / 3, '📦 Exp Gem → Loot!', 'var(--exp-color)');
          refreshLootPanel();
        }
        break;
      }
      case 'ess_pack':
        for (let i = 0; i < 3; i++) gainEssence('green');
        for (let i = 0; i < 2; i++) gainEssence('blue');
        gainEssence('yellow');
        logEvent('🎁 <b>Essence Pack</b> collected! +3💚 +2💙 +1💛', '#c0d8ff');
        break;
      case 'forge_pack':
        player.ironOre      = (player.ironOre      || 0) + 1;
        player.soulOrb      = (player.soulOrb      || 0) + 1;
        player.magicSulphur = (player.magicSulphur || 0) + 1;
        logEvent('🎁 <b>Forging Pack</b> collected! +1 Iron Ore, +1 Soul Orb, +1 Magic Sulphur', '#a0c4ff');
        break;
      case 'alchemist_bag':
        gainLootItem({ id: 'pot_wealth_sm',  ...LOOT_CANONICAL['pot_wealth_sm']  });
        gainLootItem({ id: 'pot_wisdom_sm',  ...LOOT_CANONICAL['pot_wisdom_sm']  });
        gainLootItem({ id: 'pot_swift_sm',   ...LOOT_CANONICAL['pot_swift_sm']   });
        logEvent('🎁 <b>Alchemist Bag</b> collected! 3 potions added to Loot.', '#d4a0ff');
        refreshLootPanel();
        break;
      case 'atk_boost':
        activateBuff('buff_atk');
        logEvent('🎁 <b>Attack Boost</b> active! +10% click & archer damage for 5 min.', '#ff9944');
        spawnFloater(BOARD_W / 2, BOARD_H / 3, '⚔ ATK +10%!', '#ff9944');
        break;
      case 'cdr_boost':
        activateBuff('buff_cdr');
        logEvent('🎁 <b>CDR Boost</b> active! -10% all cooldowns for 5 min.', '#44ccff');
        spawnFloater(BOARD_W / 2, BOARD_H / 3, '⚡ CDR -10%!', '#44ccff');
        break;
      case 'exp_boost':
        activateBuff('buff_exp');
        logEvent('🎁 <b>Double EXP</b> active! ×2 EXP from kills for 5 min.', '#88eeaa');
        spawnFloater(BOARD_W / 2, BOARD_H / 3, '★ ×2 EXP!', '#88eeaa');
        break;
      case 'loot_boost':
        activateBuff('buff_loot');
        logEvent('🎁 <b>Double Loot</b> active! ×2 gold, essences & mats for 5 min.', '#ffd700');
        spawnFloater(BOARD_W / 2, BOARD_H / 3, '💰 ×2 Loot!', '#ffd700');
        break;
      case 'rune_pack':
        for (let i = 0; i < 3; i++) gainLootItem({ id: 'lmm', ...LOOT_CANONICAL['lmm'] });
        for (let i = 0; i < 2; i++) gainLootItem({ id: 'hmm', ...LOOT_CANONICAL['hmm'] });
        gainLootItem({ id: 'sd', ...LOOT_CANONICAL['sd'] });
        logEvent('🎁 <b>Rune Pack</b> collected! 3×LMM + 2×HMM + 1×SD added to Loot.', '#cc88ff');
        refreshLootPanel();
        break;

      // ── Daily reward cases ───────────────────────────────────────
      case 'ultimate_gold_pouch': {
        const item = LOOT_CANONICAL['ultimate_gold_pouch'];
        if (item) gainLootItem({ id: 'ultimate_gold_pouch', ...item });
        logEvent('🎁 <b>Ultimate Gold Pouch</b> added to Loot — USE to collect gold × 1000 your level!', '#ffd700');
        spawnFloater(BOARD_W / 2, BOARD_H / 3, '📦 Ult. Gold Pouch → Loot!', '#ffd700');
        refreshLootPanel();
        break;
      }
      case 'ultimate_exp_gem': {
        const item = LOOT_CANONICAL['ultimate_exp_gem'];
        if (item) gainLootItem({ id: 'ultimate_exp_gem', ...item });
        logEvent('🎁 <b>Ultimate Exp Gem</b> added to Loot — USE to collect 75% XP to next level!', '#88eeaa');
        spawnFloater(BOARD_W / 2, BOARD_H / 3, '📦 Ult. Exp Gem → Loot!', 'var(--exp-color)');
        refreshLootPanel();
        break;
      }
      case 'big_ess_pack':
        for (let i = 0; i < 10; i++) gainEssence('green');
        for (let i = 0; i < 7;  i++) gainEssence('blue');
        for (let i = 0; i < 5;  i++) gainEssence('yellow');
        for (let i = 0; i < 3;  i++) gainEssence('red');
        logEvent('🎁 <b>Big Essence Pack</b>! +10💚 +7💙 +5💛 +3❤️', '#c0d8ff');
        break;
      case 'big_forge_pack':
        player.ironOre      = (player.ironOre      || 0) + 5;
        player.soulOrb      = (player.soulOrb      || 0) + 5;
        player.magicSulphur = (player.magicSulphur || 0) + 5;
        logEvent('🎁 <b>Big Forging Pack</b>! +5 Iron Ore, +5 Soul Orb, +5 Magic Sulphur', '#a0c4ff');
        break;
      case 'big_alchemist_bag':
        gainLootItem({ id: 'pot_wealth_lg', ...LOOT_CANONICAL['pot_wealth_lg'] });
        gainLootItem({ id: 'pot_wisdom_lg', ...LOOT_CANONICAL['pot_wisdom_lg'] });
        gainLootItem({ id: 'pot_swift_lg',  ...LOOT_CANONICAL['pot_swift_lg']  });
        logEvent('🎁 <b>Large Alchemist Bag</b>! 3 large potions added to Loot.', '#d4a0ff');
        refreshLootPanel();
        break;
      case 'atk_boost_long':
        activateBuff('buff_atk', 60 * 60 * 1000);
        logEvent('🎁 <b>Attack Boost (60 min)</b> active! +15% archer damage for 1 hour.', '#ff9944');
        spawnFloater(BOARD_W / 2, BOARD_H / 3, '⚔ ATK +15% (1h)!', '#ff9944');
        break;
      case 'big_rune_pack':
        for (let i = 0; i < 20; i++) gainLootItem({ id: 'lmm', ...LOOT_CANONICAL['lmm'] });
        for (let i = 0; i < 10; i++) gainLootItem({ id: 'hmm', ...LOOT_CANONICAL['hmm'] });
        for (let i = 0; i < 5;  i++) gainLootItem({ id: 'sd',  ...LOOT_CANONICAL['sd']  });
        logEvent('🎁 <b>Large Rune Pack</b>! 20×LMM + 10×HMM + 5×SD added to Loot.', '#cc88ff');
        refreshLootPanel();
        break;
      case 'cdr_boost_long':
        activateBuff('buff_cdr', 60 * 60 * 1000);
        logEvent('🎁 <b>CDR Boost (60 min)</b> active! -15% all cooldowns for 1 hour.', '#44ccff');
        spawnFloater(BOARD_W / 2, BOARD_H / 3, '⚡ CDR -15% (1h)!', '#44ccff');
        break;
      case 'dmg_boost_long':
        activateBuff('buff_atk', 60 * 60 * 1000);
        logEvent('🎁 <b>Damage Boost (60 min)</b> active! +15% click & archer damage for 1 hour.', '#ff9944');
        spawnFloater(BOARD_W / 2, BOARD_H / 3, '⚔ DMG +15% (1h)!', '#ff9944');
        break;
      case 'exp_boost_long':
        activateBuff('buff_exp', 60 * 60 * 1000);
        logEvent('🎁 <b>Double EXP (60 min)</b> active! ×2 EXP from kills for 1 hour.', '#88eeaa');
        spawnFloater(BOARD_W / 2, BOARD_H / 3, '★ ×2 EXP (1h)!', '#88eeaa');
        break;
      case 'loot_boost_long':
        activateBuff('buff_loot', 60 * 60 * 1000);
        logEvent('🎁 <b>Double Loot (60 min)</b> active! ×2 gold, essences & mats for 1 hour.', '#ffd700');
        spawnFloater(BOARD_W / 2, BOARD_H / 3, '💰 ×2 Loot (1h)!', '#ffd700');
        break;
      default:
        logEvent(`🎁 Reward collected: <b>${rewardId}</b>`, '#c8c8c8');
    }
    refreshHud();
  }

  buildLootPanel();

  // ── Nav column ────────────────────────────────────────────────
  buildNavCol(
    () => { toggleShop(); toggleTravel(false); toggleSkillTree(false); toggleBackpack(false);
            document.getElementById('nav-skills')?.classList.remove('active');
            document.getElementById('nav-backpack')?.classList.remove('active');
            refreshShop(); },
    () => { toggleTravel(); toggleShop(false); toggleSkillTree(false); toggleBackpack(false);
            document.getElementById('nav-skills')?.classList.remove('active');
            document.getElementById('nav-backpack')?.classList.remove('active'); },
    () => { const open = toggleSkillTree();
            if (open) { toggleShop(false); toggleTravel(false); toggleBackpack(false);
                        document.getElementById('nav-backpack')?.classList.remove('active'); } },
    () => { const open = toggleBackpack();
            if (open) { toggleShop(false); toggleTravel(false); toggleSkillTree(false);
                        document.getElementById('nav-skills')?.classList.remove('active'); } },
    () => { const open = toggleScoreboard();
            if (open) { toggleShop(false); toggleTravel(false); toggleSkillTree(false); toggleBackpack(false);
                        document.getElementById('nav-skills')?.classList.remove('active');
                        document.getElementById('nav-backpack')?.classList.remove('active'); } },
    () => { const open = toggleAchievements();
            if (open) { toggleShop(false); toggleTravel(false); toggleSkillTree(false); toggleBackpack(false); toggleScoreboard(false);
                        document.getElementById('nav-skills')?.classList.remove('active');
                        document.getElementById('nav-backpack')?.classList.remove('active');
                        document.getElementById('nav-score')?.classList.remove('active'); } },
    () => { openRewardsModal(
              async (type) => {
                const res = await fetch('/api/claim-reward', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ type }),
                });
                if (!res.ok) {
                  const err = await res.json().catch(() => ({}));
                  throw new Error(err.error || `HTTP ${res.status}`);
                }
                return res.json();
              },
              (rewardId) => {
                _applyReward(rewardId);
                saveNow(true);
                refreshRewardBtn();
              }
            ); },
  );

  document.getElementById('nav-announce').addEventListener('click', showAllAnnouncements);

  // ── Skill tree panel ───────────────────────────────────────
  buildSkillTree();
  document.getElementById('sk-close')?.addEventListener('click', () => {
    toggleSkillTree(false);
    document.getElementById('nav-skills')?.classList.remove('active');
  });

  // ── Hell Forge panel ─────────────────────────────────────
  buildHellForge();

  // ── Backpack / Crafting panel ─────────────────────────────
  buildBackpack();
  document.getElementById('bp-close')?.addEventListener('click', () => {
    document.getElementById('nav-backpack')?.classList.remove('active');
  });

  // ── Achievements panel ────────────────────────────────────
  buildAchievementsPanel();
  document.getElementById('ach-close')?.addEventListener('click', () => {
    document.getElementById('nav-achievements')?.classList.remove('active');
  });

  // ── Scoreboard / Stats panel ──────────────────────────────
  buildScoreboardPanel();

  // ── Close-all helper (ESC / click-outside) ────────────────
  function closeAllPanels() {
    toggleShop(false);
    toggleTravel(false);
    toggleSkillTree(false);
    toggleBackpack(false);
    toggleScoreboard(false);
    toggleAchievements(false);
    document.getElementById('nav-weapons')?.classList.remove('active');
    document.getElementById('nav-travel')?.classList.remove('active');
    document.getElementById('nav-skills')?.classList.remove('active');
    document.getElementById('nav-backpack')?.classList.remove('active');
    document.getElementById('nav-score')?.classList.remove('active');
    document.getElementById('nav-achievements')?.classList.remove('active');
  }

  // Stop clicks inside panels from reaching the document listener.
  // Must be done AFTER buildWeaponShop/buildTravelPanel etc. are called.
  // We defer this to after all panels are built at the end of init.
  function wirePanelClickGuards() {
    ['weapon-shop', 'travel-panel', 'skill-tree', 'backpack-panel', 'scoreboard-panel', 'hellforge-panel']
      .forEach(id => document.getElementById(id)
        ?.addEventListener('click', e => e.stopPropagation()));
  }

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') closeAllPanels();
  });

  document.addEventListener('click', e => {
    const navCol = document.getElementById('nav-col');
    if (navCol?.contains(e.target)) return;
    closeAllPanels();
  });

  // ── Offline AFK log ────────────────────────────────────────
  if (_offlineGains) {
    _showOfflineLog(_offlineGains);
  }

  // ── Weapon shop ───────────────────────────────────────────────
  buildWeaponShop();

  // ── Travel panel ─────────────────────────────────────────────
  buildTravelPanel(() => { updateBoardBg(); refreshShop(); rebuildTravelList(); });

  // ── Floating numbers ──────────────────────────────────────────
  function spawnFloater(x, y, text, color) {
    if (text.endsWith(' gp')  && !settings.showGold) return;
    if (text.endsWith(' exp') && !settings.showExp)  return;
    if ((text.startsWith('-') || text.startsWith('☠') || text.startsWith('★')) && !settings.showDmg) return;
    if (text.startsWith('+1 ') && !text.endsWith(' gp') && !text.endsWith(' exp') && !settings.showLoot) return;
    const el       = document.createElement('div');
    el.className   = 'floater';
    el.textContent = text;
    el.style.left  = `${x}px`;
    el.style.top   = `${y}px`;
    el.style.color = color;
    board.appendChild(el);
    el.addEventListener('animationend', () => el.remove());
  }

  // ── Monster pool ──────────────────────────────────────────────
  const monsters   = [];
  let   _lastCount = 0;
  let   _lastAreaIndex = player.areaIndex;

  // ── Active chest on board (only one at a time) ────────────────
  let _activeChest = null;

  function applyMonsterVisuals(entry) {
    const { m, wrap, hpOuter, nameLabel, img } = entry;
    img.src             = m.sprite;
    img.style.width     = `${m.size}px`;
    img.style.height    = `${m.size}px`;
    wrap.style.width    = `${m.size}px`;
    hpOuter.style.width = `${m.size}px`;
    nameLabel.className = `monster-name${
      m.type === 'uber' ? ' uber-name' : m.type === 'boss' ? ' boss-name' : ''
    }`;
  }

  function makeMonsterEl(m) {
    const wrap = document.createElement('div');
    wrap.className = 'monster-wrap';

    const hpOuter = document.createElement('div');
    hpOuter.className = 'hp-bar-outer';
    const hpInner = document.createElement('div');
    hpInner.className = 'hp-bar-inner';
    hpOuter.appendChild(hpInner);

    const nameLabel = document.createElement('div');
    const img = document.createElement('img');
    img.className = 'monster-sprite';
    img.draggable = false;

    wrap.appendChild(nameLabel);
    wrap.appendChild(hpOuter);
    wrap.appendChild(img);
    board.appendChild(wrap);

    const entry = { m, wrap, hpOuter, hpInner, nameLabel, img };
    applyMonsterVisuals(entry);

    function handleAttack() {
      const needed       = monsterCount(player.level) + getMadnessMonsterBonus();
      const liveMonsters = monsters.slice(0, needed).map(e => e.m).filter(mm => mm.alive);

      // SD rune: if player has a pending SD and clicks a boss/uber, instakill
      if ((player.pendingSDRunes || 0) > 0 && m.type !== 'regular' && m.alive) {
        player.pendingSDRunes -= 1;
        _spawnSpellHit(m.x + m.size / 2, m.y + m.size / 2, 'sprites/effects/sudden_death.gif', 1200);
        spawnFloater(m.x + m.size / 2, m.y - 4, '☠ SUDDEN DEATH!', '#ff2244');
        logEvent(`☠ Sudden Death — <b>${m.name}</b> instantly destroyed!`, '#ff2244');
        const sdReward = applySuddenDeath(m);
        if (sdReward?.chest) _spawnChest(sdReward.chest, m.x + m.size / 2, m.y);
        if (sdReward) {
          spawnFloater(m.x + m.size / 2, m.y - 18, `+${sdReward.exp} exp`, 'var(--exp-color)');
          spawnFloater(m.x + m.size / 2, m.y - 32, `+${sdReward.gold} gp`, 'var(--gold-color)');
          if (sdReward.essence) spawnFloater(m.x + m.size / 2, m.y - 46, `+1 ${sdReward.essence}`, '#c8c8c8');
          if (sdReward.essence) logEvent(`💎 <b>${sdReward.essence}</b> essence dropped from <b>${m.name}</b>!`, '#c0d8ff');
          if (sdReward.core === 'bossCore') logEvent(`🔮 Boss Core dropped from <b>${m.name}</b>!`, '#cc88ff');
          if (sdReward.core === 'uberCore') logEvent(`💜 Uber Core dropped from <b>${m.name}</b>!`, '#ff88ff');
          if (sdReward.hellToken) spawnFloater(m.x + m.size / 2, m.y - 60, '+1 🪙 Hell Token', '#f0b028');
          if (sdReward.hellToken) logEvent(`🪙 Hell Token dropped from <b>${m.name}</b>!`, '#f0b028');
          if (sdReward.forgeMaterial) {
            const _sdMatData = { ironOre: { label: 'Iron Ore', sprite: 'sprites/loot/iron_ore.gif' }, soulOrb: { label: 'Soul Orb', sprite: 'sprites/loot/soul_orb.gif' }, magicSulphur: { label: 'Magic Sulphur', sprite: 'sprites/loot/magic_sulphur.gif' } };
            const md = _sdMatData[sdReward.forgeMaterial];
            if (md) { spawnFloater(m.x + m.size / 2, m.y - 74, `+1 ${md.label}`, '#a0c4ff'); logEvent(`<img src="${md.sprite}" class="log-mat-icon"> <b>${md.label}</b> dropped from <b>${m.name}</b>!`, '#a0c4ff'); }
          }
        }
        return;
      }

      const result = tryAttack(m, liveMonsters);
      if (!result) return;

      const _matData = {
        ironOre:      { label: 'Iron Ore',      sprite: 'sprites/loot/iron_ore.gif' },
        soulOrb:      { label: 'Soul Orb',       sprite: 'sprites/loot/soul_orb.gif' },
        magicSulphur: { label: 'Magic Sulphur',  sprite: 'sprites/loot/magic_sulphur.gif' },
      };
      const isBossUber = m.type === 'boss' || m.type === 'uber';

      // Primary hit
      spawnFloater(m.x + m.size / 2, m.y - 4,  `-${result.dmg}`,             'var(--dmg-color)');
      if (result.reward) {
        spawnFloater(m.x + m.size / 2, m.y - 18, `+${result.reward.exp} exp`, 'var(--exp-color)');
        spawnFloater(m.x + m.size / 2, m.y - 32, `+${result.reward.gold} gp`, 'var(--gold-color)');
        if (result.reward.essence) spawnFloater(m.x + m.size / 2, m.y - 46, `+1 ${result.reward.essence}`, '#c8c8c8');
        if (result.reward.essence && isBossUber) logEvent(`💎 <b>${result.reward.essence}</b> essence dropped from <b>${m.name}</b>!`, '#c0d8ff');
        if (result.reward.core === 'bossCore')  spawnFloater(m.x + m.size / 2, m.y - 60, '+1 🔮 Core',      '#cc88ff');
        if (result.reward.core === 'bossCore')  logEvent(`🔮 Boss Core dropped from <b>${m.name}</b>!`, '#cc88ff');
        if (result.reward.core === 'uberCore')  spawnFloater(m.x + m.size / 2, m.y - 60, '+1 💜 Uber Core',  '#ff88ff');
        if (result.reward.core === 'uberCore')  logEvent(`💜 Uber Core dropped from <b>${m.name}</b>!`, '#ff88ff');
      }
      if (result.hellToken)        spawnFloater(m.x + m.size / 2, m.y - 74, '+1 🪙 Hell Token', '#f0b028');
      if (result.hellToken)        logEvent(`🪙 Hell Token dropped from <b>${m.name}</b>!`, '#f0b028');
      if (result.reward?.forgeMaterial) {
        const md = _matData[result.reward.forgeMaterial];
        if (md) {
          spawnFloater(m.x + m.size / 2, m.y - 88, `+1 ${md.label}`, '#a0c4ff');
          logEvent(`<img src="${md.sprite}" class="log-mat-icon"> <b>${md.label}</b> dropped from <b>${m.name}</b>!`, '#a0c4ff');
        }
      }
      if (result.deadlyPrecision)  spawnFloater(m.x + m.size / 2, m.y - 88, '⚡ DEADLY PRECISION!', '#ffcc00');
      if (result.deadlyPrecision)  logEvent('⚡ Deadly Precision activated!', '#ffcc00');
      if (result.reward?.chest)    _spawnChest(result.reward.chest, m.x + m.size / 2, m.y);

      // Extras (Front Sweep / Groundshaker)
      let groundshakerKills = 0;
      result.extras?.forEach(({ monster: em, dmg: ed, reward: er, hellToken: eHT, groundshake }) => {
        const isEmBossUber = em.type === 'boss' || em.type === 'uber';
        spawnFloater(em.x + em.size / 2, em.y - 4, `-${ed}`, '#ffaa44');
        if (er) {
          spawnFloater(em.x + em.size / 2, em.y - 18, `+${er.exp} exp`, 'var(--exp-color)');
          spawnFloater(em.x + em.size / 2, em.y - 32, `+${er.gold} gp`, 'var(--gold-color)');
          if (er.essence) spawnFloater(em.x + em.size / 2, em.y - 46, `+1 ${er.essence}`, '#c8c8c8');
          if (er.essence && isEmBossUber) logEvent(`💎 <b>${er.essence}</b> essence dropped from <b>${em.name}</b>!`, '#c0d8ff');
          if (er.core === 'bossCore') spawnFloater(em.x + em.size / 2, em.y - 60, '+1 🔮 Core', '#cc88ff');
          if (er.core === 'bossCore') logEvent(`🔮 Boss Core dropped from <b>${em.name}</b>!`, '#cc88ff');
          if (er.core === 'uberCore') spawnFloater(em.x + em.size / 2, em.y - 60, '+1 💜 Uber Core', '#ff88ff');
          if (er.core === 'uberCore') logEvent(`💜 Uber Core dropped from <b>${em.name}</b>!`, '#ff88ff');
          if (er.chest) _spawnChest(er.chest, em.x + em.size / 2, em.y);
          if (groundshake) groundshakerKills++;
        } else if (groundshake) {
          groundshakerKills++;
        }
        if (eHT) spawnFloater(em.x + em.size / 2, em.y - 74, '+1 🪙 Hell Token', '#f0b028');
        if (eHT) logEvent(`🪙 Hell Token dropped from <b>${em.name}</b>!`, '#f0b028');
        if (er?.forgeMaterial) {
          const md = _matData[er.forgeMaterial];
          if (md) {
            spawnFloater(em.x + em.size / 2, em.y - 88, `+1 ${md.label}`, '#a0c4ff');
            logEvent(`<img src="${md.sprite}" class="log-mat-icon"> <b>${md.label}</b> dropped from <b>${em.name}</b>!`, '#a0c4ff');
          }
        }
      });
      if (groundshakerKills > 0) {
        logEvent(`🌋 Groundshaker hit <b>${groundshakerKills}</b> monster${groundshakerKills > 1 ? 's' : ''}!`, '#e8a030');
      }
    }
    img.addEventListener('click',  handleAttack);
    wrap.addEventListener('click', e => { if (e.target !== img) handleAttack(); });

    return entry;
  }

  // ── Chest helpers ─────────────────────────────────────────────
  const CHEST_TYPE_LABELS = {
    small: 'Small Chest', treasure: 'Treasure Chest',
    exaltation: 'Exaltation Chest', magnificent: 'Magnificent Trunk',
  };
  const CHEST_TYPE_COLORS = {
    small: '#c8901a', treasure: '#ffd700',
    exaltation: '#cc44ff', magnificent: '#ff4444',
  };

  function _spawnChest(chestType, cx, cy) {
    // Only one chest on screen at a time
    if (_activeChest !== null) return;

    const chest = new Chest(chestType, cx, cy);
    const el    = chest.buildEl();
    board.appendChild(el);
    _activeChest = chest;

    const label = CHEST_TYPE_LABELS[chestType] || chestType;
    const color = CHEST_TYPE_COLORS[chestType]  || '#fff';
    spawnFloater(cx, cy - 20, `📦 ${label}!`, color);
    logEvent(`📦 <b style="color:${color}">${label}</b> appeared!`, color);

    // Clicking decrements chest HP; at 0 the loot goes to the loot panel (or applies directly)
    el.addEventListener('click', e => {
      e.stopPropagation();
      if (!chest.alive) return;
      chest.click();
      chest.updateEl();
      if (!chest.alive) {
        const item = rollChestLoot(chestType);
        chest.removeEl();
        _activeChest = null;
        // Items that go to loot panel (consumable runes, gems, pouches)
        const DIRECT_APPLY = ['ess_green5','ess_blue5','ess_red5','ess_yel3','hell_token'];
        if (DIRECT_APPLY.includes(item.id)) {
          applyChestLoot(item.id);
          logEvent(`🎁 <b style="color:${color}">${label}</b> → ${item.label} <i>(applied)</i>`, '#aaffcc');
        } else {
          _addLootItem(item);
          logEvent(`🎁 <b style="color:${color}">${label}</b> → ${item.label} added to loot`, '#ffd700');
        }
        spawnFloater(cx, cy, `🎁 ${item.label}`, color);
      }
    });
  }

  function syncMonsterPool() {
    const needed = monsterCount(player.level) + getMadnessMonsterBonus();
    while (monsters.length < needed) {
      monsters.push(makeMonsterEl(new Monster()));
    }
    monsters.forEach((entry, i) => {
      entry.wrap.style.display = i < needed ? 'block' : 'none';
    });
  }

  function syncMonsters() {
    const needed = monsterCount(player.level) + getMadnessMonsterBonus();

    // Area change — force-respawn all monsters as regular type
    if (player.areaIndex !== _lastAreaIndex) {
      _lastAreaIndex = player.areaIndex;
      _lastCount     = 0;
      monsters.forEach(entry => { entry.m.spawn('regular'); applyMonsterVisuals(entry); });
    }

    if (needed !== _lastCount) {
      _lastCount = needed;
      syncMonsterPool();
    }
    let bossAlive = monsters.some((e, idx) => idx < needed && e.m.alive && e.m.type !== 'regular');
    monsters.forEach((entry, i) => {
      const { m, wrap, hpOuter, hpInner, nameLabel, img } = entry;
      if (i >= needed) return;
      const respawned = m.checkRespawn(bossAlive);
      if (respawned && m.type !== 'regular') {
        bossAlive = true;
        // Update wrap position and show briefly so the SD animation lands on a visible monster
        wrap.style.left    = `${m.x}px`;
        wrap.style.top     = `${m.y}px`;
        wrap.style.display = 'block';
        // Skill 12 — Sudden Death: passive proc on boss spawn
        if (suddenDeathEnabled() && Math.random() < suddenDeathChance()) {
          m.takeDamage(m.hp);  // instant kill
          _spawnSpellHit(m.x + m.size / 2, m.y + m.size / 2, 'sprites/effects/sudden_death.gif', 1200);
          spawnFloater(m.x + m.size / 2, m.y - 4, '☠ SUDDEN DEATH', '#ff0044');
          logEvent(`☠ Passive Sudden Death — <b>${m.name}</b> killed on spawn!`, '#ff0044');
          if (!m.alive) {
            const r = processKillReward(m);
            spawnFloater(m.x + m.size / 2, m.y - 18, `+${r.exp} exp`,  'var(--exp-color)');
            spawnFloater(m.x + m.size / 2, m.y - 32, `+${r.gold} gp`,  'var(--gold-color)');
            if (r.essence) spawnFloater(m.x + m.size / 2, m.y - 46, `+1 ${r.essence}`, '#c8c8c8');
            if (r.chest)   _spawnChest(r.chest, m.x + m.size / 2, m.y);
            if (r.hellToken) logEvent(`🪙 Hell Token dropped from <b>${m.name}</b>!`, '#f0b028');
            if (r.core === 'bossCore') logEvent(`🔮 <b>Boss Core</b> dropped from <b>${m.name}</b>!`, '#cc88ff');
            if (r.core === 'uberCore') logEvent(`💜 <b>Uber Core</b> dropped from <b>${m.name}</b>!`, '#ff88ff');
            if (r.essence) logEvent(`💎 <b>${r.essence}</b> essence dropped from <b>${m.name}</b>!`, '#c0d8ff');
            if (r.forgeMaterial) {
              const _sdMatNames = { ironOre: '⛏️ Iron Ore', soulOrb: '🫧 Soul Orb', magicSulphur: '⚗️ Magic Sulphur' };
              logEvent(`${_sdMatNames[r.forgeMaterial] ?? r.forgeMaterial} dropped from <b>${m.name}</b>!`, '#a0c4ff');
            }
          }
        } else {
          const bossLabel = m.type === 'uber' ? '⚡ UBER BOSS' : '💀 BOSS';
          const bossColor = m.type === 'uber' ? '#ff88ff' : '#ff9944';
          const sdNote    = suddenDeathEnabled()
            ? ` <span style="color:#660022;font-size:0.85em">(SD: ${(suddenDeathChance() * 100).toFixed(1)}% — missed)</span>`
            : '';
          logEvent(`${bossLabel} <b>${m.name}</b> appeared!${sdNote}`, bossColor);
        }
      }
      if (!m.alive) { wrap.style.display = 'none'; return; }
      if (respawned) applyMonsterVisuals(entry);

      wrap.style.display = 'block';
      wrap.style.left    = `${m.x}px`;
      wrap.style.top     = `${m.y}px`;

      const frac = m.hp / m.maxHp;
      hpInner.style.width           = `${frac * 100}%`;
      hpInner.style.backgroundColor = frac > 0.5 ? '#44dd44' : frac > 0.25 ? '#ffaa00' : '#ff2222';
      nameLabel.textContent         = `${m.name} (${m.hp}/${m.maxHp})`;
    });
  }

  // ── Spell visual helpers ─────────────────────────────────────
  function spawnFireballDiamond(cx, cy) {
    const RADIUS  = 5;
    const FB_TILE = 64; // display size of each fireball sprite
    const imgs    = [];
    for (let dx = -RADIUS; dx <= RADIUS; dx++) {
      const maxDy = RADIUS - Math.abs(dx);
      for (let dy = -maxDy; dy <= maxDy; dy++) {
        const x = Math.round(cx + dx * TILE_SIZE - FB_TILE / 2);
        const y = Math.round(cy + dy * TILE_SIZE - FB_TILE / 2);
        if (x < -FB_TILE || x > BOARD_W || y < -FB_TILE || y > BOARD_H) continue;
        const img      = document.createElement('img');
        img.className  = 'fireball-tile';
        img.src        = 'sprites/effects/fireball_animation.gif';
        img.style.left = `${x}px`;
        img.style.top  = `${y}px`;
        // Stagger slightly based on distance from center for wave effect
        img.style.animationDelay = `${(Math.abs(dx) + Math.abs(dy)) * 18}ms`;
        board.appendChild(img);
        imgs.push(img);
      }
    }
    setTimeout(() => imgs.forEach(img => img.remove()), 1100);
  }

  function spawnHellsCoreOverlay() {
    const FB_TILE = 64;
    const imgs    = [];
    for (let x = -FB_TILE; x < BOARD_W + FB_TILE; x += TILE_SIZE) {
      for (let y = -FB_TILE; y < BOARD_H + FB_TILE; y += TILE_SIZE) {
        const img      = document.createElement('img');
        img.className  = 'fireball-tile hellscore-tile';
        img.src        = 'sprites/effects/fireball_animation.gif';
        img.style.left = `${x}px`;
        img.style.top  = `${y}px`;
        img.style.animationDelay = `${Math.floor(Math.random() * 150)}ms`;
        board.appendChild(img);
        imgs.push(img);
      }
    }
    setTimeout(() => imgs.forEach(img => img.remove()), 1200);
  }

  function spawnMissileProjectile(target) {
    const startX = BOARD_W / 2 - 4;
    const startY = BOARD_H / 2 - 4;
    const endX   = target.x + target.size / 2 - 4;
    const endY   = target.y + target.size / 2 - 4;

    const el       = document.createElement('div');
    el.className   = 'missile-projectile';
    el.style.left  = `${startX}px`;
    el.style.top   = `${startY}px`;
    board.appendChild(el);

    // Force reflow then transition to target
    el.getBoundingClientRect();
    el.style.left = `${endX}px`;
    el.style.top  = `${endY}px`;

    setTimeout(() => {
      el.remove();
      const exp      = document.createElement('div');
      exp.className  = 'missile-explosion';
      exp.style.left = `${endX + 4}px`;
      exp.style.top  = `${endY + 4}px`;
      board.appendChild(exp);
      setTimeout(() => exp.remove(), 400);
    }, 300);
  }

  function spawnExplosionOverlay() {
    const el     = document.createElement('div');
    el.className = 'ultimate-explosion-overlay';
    board.appendChild(el);
    setTimeout(() => el.remove(), 700);
  }

  function _spawnSpellHit(cx, cy, gifPath, durationMs = 900) {
    const el = document.createElement('img');
    el.src   = `${gifPath}?r=${Date.now()}`;
    el.style.cssText = [
      'position:absolute',
      'pointer-events:none',
      'width:64px',
      'height:64px',
      `left:${cx - 32}px`,
      `top:${cy - 32}px`,
      'z-index:60',
    ].join(';');
    board.appendChild(el);
    setTimeout(() => el.remove(), durationMs);
  }

  function flashMonster(m, cssClass, duration = 500) {
    const entry = monsters.find(e => e.m === m);
    if (!entry) return;
    entry.img.classList.remove(cssClass);
    void entry.img.offsetWidth; // restart animation
    entry.img.classList.add(cssClass);
    setTimeout(() => entry.img.classList.remove(cssClass), duration);
  }

  // ── Spell tick dispatcher ────────────────────────────────────
  function tickSpells() {
    const needed = monsterCount(player.level) + getMadnessMonsterBonus();
    const alive  = monsters.slice(0, needed).filter(e => e.m.alive).map(e => e.m);
    if (alive.length === 0) return;

    // ─ Archer ─
    const now       = Date.now();

    // Priority 1: auto-attack active chest (AFK-friendly chest breaking)
    if (sk.archerEnabled() && _activeChest?.alive && now - getArcherLastAttack() >= sk.archerCooldown()) {
      consumeArcherAttack(now);
      _activeChest.click();
      _activeChest.updateEl();
      spawnFloater(_activeChest.x + 24, _activeChest.y, '🎯', '#ffaa44');
      if (!_activeChest.alive) {
        const chestType = _activeChest.type;
        const chx = _activeChest.x + 24, chy = _activeChest.y;
        _activeChest.removeEl();
        _activeChest = null;
        const item  = rollChestLoot(chestType);
        const label = CHEST_TYPE_LABELS[chestType] || chestType;
        const color = CHEST_TYPE_COLORS[chestType]  || '#fff';
        const DIRECT_APPLY = ['ess_green5','ess_blue5','ess_red5','ess_yel3','hell_token'];
        if (DIRECT_APPLY.includes(item.id)) {
          applyChestLoot(item.id);
          logEvent(`🎁 <b style="color:${color}">${label}</b> auto-opened → ${item.label} <i>(applied)</i>`, '#aaffcc');
        } else {
          _addLootItem(item);
          logEvent(`🎁 <b style="color:${color}">${label}</b> auto-opened → ${item.label} added to loot`, '#ffd700');
        }
        spawnFloater(chx, chy, `🎁 ${item.label}`, color);
      }
    }

    const archerHits = tickArcher(now, alive);
    if (archerHits) {
      archerHits.forEach(({ m, dmg, reward, hellToken }) => {
        flashMonster(m, 'auto-hit-flash', 180);
        spawnFloater(m.x + m.size / 2, m.y - 4,  `-${dmg}`,              '#ffaa44');
        if (reward) {
          if (reward.chest) _spawnChest(reward.chest, m.x + m.size / 2, m.y);
          spawnFloater(m.x + m.size / 2, m.y - 18, `+${reward.exp} exp`, 'var(--exp-color)');
          spawnFloater(m.x + m.size / 2, m.y - 32, `+${reward.gold} gp`, 'var(--gold-color)');
          if (reward.essence) spawnFloater(m.x + m.size / 2, m.y - 46, `+1 ${reward.essence}`, '#c8c8c8');
          if (reward.core === 'bossCore') spawnFloater(m.x + m.size / 2, m.y - 60, '+1 🔮 Core', '#cc88ff');
          if (reward.core === 'uberCore') spawnFloater(m.x + m.size / 2, m.y - 60, '+1 💜 Uber Core', '#ff88ff');
        }
        if (hellToken) spawnFloater(m.x + m.size / 2, m.y - 74, '+1 🪙 Hell Token', '#f0b028');
        if (hellToken) logEvent(`🪙 Hell Token dropped from <b>${m.name}</b>!`, '#f0b028');
        if (reward?.forgeMaterial) {
          const _matNames = { ironOre: '⛏️ Iron Ore', soulOrb: '🫧 Soul Orb', magicSulphur: '⚗️ Magic Sulphur' };
          spawnFloater(m.x + m.size / 2, m.y - 88, `+1 ${_matNames[reward.forgeMaterial] ?? reward.forgeMaterial}`, '#a0c4ff');
          logEvent(`${_matNames[reward.forgeMaterial] ?? reward.forgeMaterial} dropped from <b>${m.name}</b>!`, '#a0c4ff');
        }
        if (reward?.core === 'bossCore') logEvent(`🔮 <b>Boss Core</b> dropped from <b>${m.name}</b>!`, '#cc88ff');
        if (reward?.core === 'uberCore') logEvent(`💜 <b>Uber Core</b> dropped from <b>${m.name}</b>!`, '#ff88ff');
        const _archerIsBoss = reward && (m.type === 'boss' || m.type === 'uber');
        if (_archerIsBoss && reward?.essence) logEvent(`💎 <b>${reward.essence}</b> essence dropped from <b>${m.name}</b>!`, '#c0d8ff');
      });
    }

    // ─ Fireball ─
    const fb = spells.tickFireball(alive);
    if (fb) {
      spawnFireballDiamond(fb.cx, fb.cy);
      if (fb.hellsCoreProc) {
        spawnHellsCoreOverlay();
        const _hcCount = fb.pending.filter(h => h.hellsCore).length;
        logEvent(`🔥 GFB triggered <b style="color:#aa00ff">Hell\'s Core</b> — ×${_hcCount} monster${_hcCount !== 1 ? 's' : ''} in range!`, '#aa00ff');
      }
      // Delay damage until the animation is clearly playing (~900 ms into a ~1100 ms loop)
      const _fbPending = fb.pending;
      setTimeout(() => {
        const hits = spells.applyFireballPending(_fbPending);
        hits.forEach(({ m, dmg, reward, hellsCore }) => {
          const color    = hellsCore ? '#aa00ff' : '#ff6600';
          const _fbIsBoss = reward && (m.type === 'boss' || m.type === 'uber');
          const _fbMats   = { ironOre: '⛏️ Iron Ore', soulOrb: '🫧 Soul Orb', magicSulphur: '⚗️ Magic Sulphur' };
          spawnFloater(m.x + m.size / 2, m.y - 4,  `-${dmg}`,               color);
          if (reward) {
            spawnFloater(m.x + m.size / 2, m.y - 18, `+${reward.exp} exp`,  'var(--exp-color)');
            spawnFloater(m.x + m.size / 2, m.y - 32, `+${reward.gold} gp`,  'var(--gold-color)');
            if (reward.essence)             spawnFloater(m.x + m.size / 2, m.y - 46, `+1 ${reward.essence}`, '#c8c8c8');
            if (reward.essence && _fbIsBoss) logEvent(`💎 <b>${reward.essence}</b> essence dropped from <b>${m.name}</b>!`, '#c0d8ff');
            if (reward.core === 'bossCore') { spawnFloater(m.x + m.size / 2, m.y - 60, '+1 🔮 Core', '#cc88ff'); logEvent(`🔮 <b>Boss Core</b> dropped from <b>${m.name}</b>!`, '#cc88ff'); }
            if (reward.core === 'uberCore') { spawnFloater(m.x + m.size / 2, m.y - 60, '+1 💜 Uber Core', '#ff88ff'); logEvent(`💜 <b>Uber Core</b> dropped from <b>${m.name}</b>!`, '#ff88ff'); }
            if (reward.forgeMaterial) {
              const _mat = _fbMats[reward.forgeMaterial];
              spawnFloater(m.x + m.size / 2, m.y - 88, `+1 ${_mat ?? reward.forgeMaterial}`, '#a0c4ff');
              logEvent(`${_mat ?? reward.forgeMaterial} dropped from <b>${m.name}</b>!`, '#a0c4ff');
            }
          }
          if (reward?.hellToken) spawnFloater(m.x + m.size / 2, m.y - 74, '+1 🪙 Hell Token', '#f0b028');
          if (reward?.hellToken) logEvent(`🪙 Hell Token dropped from <b>${m.name}</b>!`, '#f0b028');
        });
      }, 900);
    }

    // ─ Heavy Magic Missile (S7) ─
    const hmmHits = spells.tickMissile(alive);
    if (hmmHits) {
      hmmHits.forEach(({ m, dmg, reward }) => {
        spawnMissileProjectile(m);
        if (reward) {
          spawnFloater(m.x + m.size / 2, m.y - 4,  '💥 HMM!',            '#88ccff');
          spawnFloater(m.x + m.size / 2, m.y - 18, `+${reward.exp} exp`, 'var(--exp-color)');
          spawnFloater(m.x + m.size / 2, m.y - 32, `+${reward.gold} gp`, 'var(--gold-color)');
          if (reward.essence) spawnFloater(m.x + m.size / 2, m.y - 46, `+1 ${reward.essence}`, '#c8c8c8');
          if (reward.core === 'bossCore') spawnFloater(m.x + m.size / 2, m.y - 60, '+1 🔮 Core', '#cc88ff');
          if (reward.core === 'uberCore') spawnFloater(m.x + m.size / 2, m.y - 60, '+1 💜 Uber Core', '#ff88ff');
        }
      });
      if (hmmHits.length > 0) logEvent(`💥 Heavy Magic Missile killed <b>${hmmHits.length}</b> monster${hmmHits.length > 1 ? 's' : ''}!`, '#88ccff');
    }
  }

  // Initial pool
  syncMonsterPool();
  _lastCount = monsterCount(player.level) + getMadnessMonsterBonus();

  let _achCheckTick = 0;

  // ── Game loop ────────────────────────────────────────────
  let _lastBloodRageTick = 0;

  function gameLoop() {
    try {
      syncMonsters();
      // Blood Rage (S11): trigger every 60s if skill is active
      if (sk.bloodRageEnabled()) {
        const now = Date.now();
        if (now - _lastBloodRageTick >= 60000) {
          _lastBloodRageTick = now;
          player.bloodRageUntil = now + 5000;
          logEvent(`🩸 <b>Blood Rage!</b> +${Math.round(sk.bloodRageDmgBonus() * 100)}% damage for 5s`, '#ff4466');
        }
      }
      tickSpells();
      refreshHud();
      refreshNavCol();
      refreshRewardBtn();
      refreshTravel();
      refreshShopGold();
      refreshBackpack();
      refreshRateOverlay();
      // Check achievements every ~2 seconds (120 frames)
      if (++_achCheckTick >= 120) {
        _achCheckTick = 0;
        const newAch = checkAchievements();
        if (newAch.length > 0) {
          newAch.forEach(a => logEvent(`🏅 Achievement unlocked: <b>${a.name}</b> — ${a.benefitShort}`, '#ffdd44'));
          refreshAchievements();
        }
      }
    } catch (err) {
      console.error('[gameLoop] error:', err);
    }
    requestAnimationFrame(gameLoop);
  }

  // When the player returns to the tab, reload so the server can compute
  // the exact offline progress for the time the tab was hidden.
  // Guests skip this — they have no server state and a reload would wipe progress.
  if (!isGuest) {
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) location.reload();
    });
    startAutoSave();
  }
  gameLoop();

  // Wire stopPropagation AFTER all panels have been appended to the DOM
  wirePanelClickGuards();

  // ── Dev/test helpers (only in non-production builds) ──────────────
  // Usage: __debug.gold(5000) etc. in the browser console.
  if (window.location.hostname !== 'rotworm-killer.up.railway.app') {
    window.__debug = {
      gold:   (n) => { player.gold += n; },
      exp:    (n) => { for (let i = 0; i < n; i++) gainExp(1); },
      level:  (n) => { for (let i = 0; i < n; i++) gainExp(player.expToNext - player.exp); },
      clicks: (n) => { player.totalClicks += n; },
      killAll: ()  => { monsters.forEach(e => e.m.alive && e.m.takeDamage(e.m.hp)); },
      status: ()   => console.log(`Level ${player.level} | EXP ${player.exp}/${player.expToNext} | Gold ${player.gold} | Clicks ${player.totalClicks}`),
    };
    console.log('%c[debug] __debug helpers available', 'color:#44ff88');
    console.log('  __debug.gold(n)    — add n gold');
    console.log('  __debug.exp(n)     — add n raw exp');
    console.log('  __debug.level(n)   — gain n levels');
    console.log('  __debug.clicks(n)  — add n to click counter');
    console.log('  __debug.killAll()  — kill all monsters on screen');
    console.log('  __debug.status()   — print current player state');
  }
}

init();

