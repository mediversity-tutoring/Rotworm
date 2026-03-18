/**
 * Rotworm Killer 3.0 — Announcements popup
 *
 * Fetches /api/announcements after login.
 * If any announcement has an ID greater than the user's last-seen ID,
 * shows a modal with all unread announcements (newest on top).
 * Once dismissed, marks the newest ID as seen via /api/announcements/seen.
 */

export async function checkAnnouncements() {
  let data;
  try {
    const res = await fetch('/api/announcements');
    if (!res.ok) return;
    data = await res.json();
  } catch (_) { return; }

  const { lastSeen, items } = data;
  if (!items || items.length === 0) return;

  const newestId = items[0].id;
  if (newestId <= lastSeen) return;          // player already read everything

  const unread = items.filter(a => a.id > lastSeen);
  _showModal(unread, newestId);
}

/**
 * Show ALL announcements regardless of what was already seen.
 * Called when the player presses the News button in the nav.
 */
export async function showAllAnnouncements() {
  let data;
  try {
    const res = await fetch('/api/announcements');
    if (!res.ok) return;
    data = await res.json();
  } catch (_) { return; }

  const { items } = data;
  if (!items || items.length === 0) return;
  _showModal(items, items[0].id);
}

function _fmt(ts) {
  return new Date(ts * 1000).toLocaleDateString('en-GB', {
    day: '2-digit', month: 'short', year: 'numeric',
  });
}

function _escHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function _bodyToHtml(text) {
  // Convert \n to <br> and wrap bullet lines nicely
  return _escHtml(text).replace(/\n/g, '<br>');
}

function _showModal(items, newestId) {
  // Prevent duplicate modals
  document.getElementById('announce-modal')?.remove();

  const modal = document.createElement('div');
  modal.id    = 'announce-modal';

  const itemsHtml = items.map(a => `
    <div class="ann-item">
      <div class="ann-date">${_fmt(a.createdAt)}</div>
      <div class="ann-title">${_escHtml(a.title)}</div>
      <div class="ann-body">${_bodyToHtml(a.body)}</div>
    </div>
  `).join('<div class="ann-divider"></div>');

  modal.innerHTML = `
    <div class="ann-box">
      <div class="ann-header">
        <span class="ann-header-title">📢 News &amp; Announcements</span>
      </div>
      <div class="ann-scroll">${itemsHtml}</div>
      <div class="ann-footer">
        <button class="ann-close-btn" id="ann-close">Got it — close</button>
      </div>
    </div>
  `;

  document.body.appendChild(modal);

  document.getElementById('ann-close').addEventListener('click', () => {
    modal.remove();
    fetch('/api/announcements/seen', {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({ id: newestId }),
    }).catch(() => {});
  });
}
