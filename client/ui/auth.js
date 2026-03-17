import { apiRegister, apiLogin } from '../systems/auth.js';

/**
 * Renders and injects the login/register modal.
 * Returns a Promise that resolves with the logged-in username.
 */
export function buildAuthModal() {
  const el = document.createElement('div');
  el.id = 'auth-modal';
  el.innerHTML = `
    <div class="auth-box">
      <div class="auth-game-title">ROTWORM KILLER</div>
      <div class="auth-subtitle">3.0</div>
      <div class="auth-tabs">
        <button class="auth-tab active" data-tab="login">Login</button>
        <button class="auth-tab" data-tab="register">Register</button>
      </div>
      <div id="auth-error" class="auth-error"></div>
      <div class="auth-form">
        <input id="auth-username" type="text"     placeholder="Username" maxlength="20"
               autocomplete="username" spellcheck="false" />
        <input id="auth-password" type="password" placeholder="Password" maxlength="64"
               autocomplete="current-password" />
        <button id="auth-submit">Login</button>
      </div>
    </div>
  `;
  document.body.appendChild(el);

  const usernameEl = el.querySelector('#auth-username');
  const passwordEl = el.querySelector('#auth-password');
  const submitBtn  = el.querySelector('#auth-submit');
  const errorEl    = el.querySelector('#auth-error');
  const tabs       = el.querySelectorAll('.auth-tab');
  let   mode       = 'login';

  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      mode = tab.dataset.tab;
      tabs.forEach(t => t.classList.toggle('active', t.dataset.tab === mode));
      submitBtn.textContent = mode === 'login' ? 'Login' : 'Register';
      errorEl.textContent   = '';
    });
  });

  [usernameEl, passwordEl].forEach(inp => {
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') submitBtn.click(); });
  });

  return new Promise(resolve => {
    submitBtn.addEventListener('click', async () => {
      const username = usernameEl.value.trim();
      const password = passwordEl.value;
      errorEl.textContent = '';

      if (!username || !password) {
        errorEl.textContent = 'Please fill in all fields.';
        return;
      }

      submitBtn.disabled = true;
      submitBtn.textContent = '...';

      const fn  = mode === 'login' ? apiLogin : apiRegister;
      const res = await fn(username, password).catch(() => ({ error: 'Network error' }));

      submitBtn.disabled    = false;
      submitBtn.textContent = mode === 'login' ? 'Login' : 'Register';

      if (res.error) {
        errorEl.textContent = res.error;
        return;
      }

      el.remove();
      resolve(res.username);
    });
  });
}
