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

  // Shared beacon helper — fetch gets cancelled when tab hides, sendBeacon doesn't
  function _beacon() {
    try {
      const state = getSerializable();
      state.potions = serializePotions();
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
      if (res && res.ok && res.state) {
        // Anti-rollback guard: server now writes client-reported values when within
        // tolerance, so this should rarely trigger.  Kept as belt-and-suspenders
        // protection against server bugs or stale DB (e.g. saves during potions).
        const levelRollback = res.state.level < player.level;
        const goldRollback  = res.state.gold  < player.gold;
        if (levelRollback || goldRollback) {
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
      }
    }
  }
}
