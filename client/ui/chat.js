/**
 * Rotworm Killer 3.0 — Chat Panel
 * Lightweight polling chat: fetches new messages every 5s while open.
 */

const POLL_INTERVAL = 5_000;
const MAX_DISPLAY   = 50;

let _open       = false;
let _lastTs     = 0;       // timestamp of newest received message
let _pollTimer  = null;
let _messages   = [];      // {ts, username, text}

export function toggleChat(force) {
  _open = (force !== undefined) ? !!force : !_open;
  const panel = document.getElementById('chat-panel');
  if (!panel) return _open;
  panel.classList.toggle('open', _open);
  if (_open) {
    _startPolling();
    _focusInput();
  } else {
    _stopPolling();
  }
  return _open;
}

export function buildChatPanel() {
  const panel = document.createElement('div');
  panel.id = 'chat-panel';
  panel.innerHTML = `
    <div class="chat-header">
      <span class="chat-title">Chat</span>
      <button class="chat-close-btn" id="chat-close">✕</button>
    </div>
    <div class="chat-messages" id="chat-messages"></div>
    <form class="chat-input-row" id="chat-form" autocomplete="off">
      <input type="text" id="chat-input" class="chat-input"
             placeholder="Type a message…" maxlength="200" />
      <button type="submit" class="chat-send-btn">Send</button>
    </form>
  `;
  document.body.appendChild(panel);

  document.getElementById('chat-close').addEventListener('click', () => {
    toggleChat(false);
    document.getElementById('nav-chat')?.classList.remove('active');
  });

  document.getElementById('chat-form').addEventListener('submit', _onSubmit);
}

// ── Polling ─────────────────────────────────────────────────────────

function _startPolling() {
  _fetchMessages();                          // immediate first fetch
  if (!_pollTimer) {
    _pollTimer = setInterval(_fetchMessages, POLL_INTERVAL);
  }
}

function _stopPolling() {
  if (_pollTimer) { clearInterval(_pollTimer); _pollTimer = null; }
}

async function _fetchMessages() {
  try {
    const res  = await fetch(`/api/chat?after=${_lastTs}`);
    const data = await res.json();
    if (!data.messages || data.messages.length === 0) return;
    for (const m of data.messages) {
      if (m.ts > _lastTs) _lastTs = m.ts;
      _messages.push(m);
    }
    // Trim oldest
    if (_messages.length > MAX_DISPLAY) {
      _messages = _messages.slice(-MAX_DISPLAY);
    }
    _renderMessages();
  } catch (_) { /* network hiccup — retry next poll */ }
}

// ── Send ────────────────────────────────────────────────────────────

async function _onSubmit(e) {
  e.preventDefault();
  const input = document.getElementById('chat-input');
  const text  = input.value.trim();
  if (!text) return;
  input.value = '';

  try {
    const res = await fetch('/api/chat', {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({ text }),
    });
    if (res.ok) _fetchMessages(); // show own message immediately
  } catch (_) { /* ignore */ }
}

// ── Render ──────────────────────────────────────────────────────────

function _renderMessages() {
  const el = document.getElementById('chat-messages');
  if (!el) return;
  const wasAtBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 8;

  el.innerHTML = _messages.map(m => {
    const time = new Date(m.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    return `<div class="chat-msg">
      <span class="chat-time">${time}</span>
      <span class="chat-user">${_esc(m.username)}</span>
      <span class="chat-text">${_esc(m.text)}</span>
    </div>`;
  }).join('');

  // Auto-scroll only if user was already at the bottom
  if (wasAtBottom) el.scrollTop = el.scrollHeight;
}

function _focusInput() {
  setTimeout(() => document.getElementById('chat-input')?.focus(), 50);
}

function _esc(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
