import { getSerializable } from './player.js';
import { apiSave }         from './auth.js';

const SAVE_INTERVAL = 60_000; // 60 seconds

export function startAutoSave() {
  setInterval(saveNow, SAVE_INTERVAL);
}

export async function saveNow() {
  try {
    await apiSave(getSerializable());
  } catch (err) {
    console.warn('[Save] Failed:', err);
  }
}
