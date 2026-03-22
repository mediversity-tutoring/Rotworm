import { getSerializable, loadState, clearSaveState, player } from './player.js';
import { serializePotions } from './potions.js';
import { apiSave }          from './auth.js';

const SAVE_INTERVAL = 60_000; // 60 seconds
const MAX_RETRIES   = 2;

let _nextSaveAt = 0;

export function getNextSaveAt() { return _nextSaveAt; }

export function startAutoSave() {
  _nextSaveAt = Date.now() + SAVE_INTERVAL;
  setInterval(() => {
    saveNow();
    _nextSaveAt = Date.now() + SAVE_INTERVAL;
  }, SAVE_INTERVAL);

  // Shared beacon helper — fetch gets cancelled when tab hides, sendBeacon doesn't.
  // Marked as beacon=true so the server bypasses the rate limiter (last-chance save).
  function _beacon() {
    try {
      const state = getSerializable();
      state.potions = serializePotions();
      state.beacon  = true;  // tells server to skip rate-limit for this save
      navigator.sendBeacon('/api/save', new Blob(
        [JSON.stringify(state)], { type: 'application/json' }
      ));
    } catch (_) { /* best-effort */ }
  }

  // Save when the tab becomes hidden (switch tab, minimise, lock screen)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) _beacon();
  });

  // Save when the player closes or navigates away
  window.addEventListener('beforeunload', _beacon);
}

export async function saveNow(priority = false) {
  const state = getSerializable();
  state.potions = serializePotions();
  if (priority) state.priority = true;
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      const res = await apiSave(state);
      if (res && res.skipped) return 'skipped';
      if (res && res.error) return 'error';  // server returned explicit error (e.g. 401/503)
      if (res && res.ok && res.state) {
        // Anti-rollback guard: never let the server reduce the player's level or gold.
        // Exception: if the server is correcting the level UPWARD (admin restore / bug fix),
        // always apply it — but protect any gold the client legitimately earned beyond the
        // server's snapshot by keeping whichever gold value is higher.
        const levelRollback = res.state.level < player.level;
        const goldRollback  = res.state.gold  < player.gold;
        const levelCorrectUp = res.state.level > player.level;

        if (levelCorrectUp) {
          // Server is restoring to a higher level — apply unconditionally, preserve gold.
          const preservedGold = player.gold;
          loadState(res.state);
          if (player.gold < preservedGold) player.gold = preservedGold;
          clearSaveState();
        } else if (levelRollback || goldRollback) {
          console.warn(
            `[Save] Refusing rollback — server level ${res.state.level} gold ${res.state.gold} ` +
            `vs client level ${player.level} gold ${player.gold}`
          );
          clearSaveState();
        } else {
          loadState(res.state);
          clearSaveState();
        }
      }
      return;
    } catch (err) {
      if (attempt < MAX_RETRIES) {
        await new Promise(r => setTimeout(r, 1000 * (attempt + 1)));
      } else {
        console.warn('[Save] Failed after retries:', err);
        return 'error';
      }
    }
  }
}
