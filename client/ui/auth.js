import { apiRegister, apiLogin, apiForgotPassword, apiResetPassword } from '../systems/auth.js';

/**
 * Renders and injects the login/register modal.
 * Returns a Promise that resolves with the logged-in username or null for guest.
 */
export function buildAuthModal() {
  const el = document.createElement('div');
  el.id = 'auth-modal';
  el.innerHTML = `
    <div class="auth-box">
      <div class="auth-game-title">ROTWORM KILLER</div>
      <div class="auth-subtitle">3.0</div>
      <div id="auth-main-view">
        <div class="auth-tabs">
          <button class="auth-tab active" data-tab="login">Login</button>
          <button class="auth-tab" data-tab="register">Register</button>
        </div>
        <div id="auth-error" class="auth-error"></div>
        <div class="auth-form">
          <input id="auth-username" type="text"     placeholder="Username" maxlength="20"
                 autocomplete="username" spellcheck="false" />
          <input id="auth-password" type="password" placeholder="Password" maxlength="128"
                 autocomplete="current-password" />
          <input id="auth-email" type="email" placeholder="Email (optional — for account recovery)"
                 maxlength="254" autocomplete="email" style="display:none" />
          <div id="auth-ladder-wrap" style="display:none">
            <div class="auth-ladder-row">
              <label class="auth-ladder-label">
                <input type="radio" name="auth-ladder" value="1" checked />
                <span><b>Ladder</b> — compete on the Highscores board</span>
              </label>
              <label class="auth-ladder-label">
                <input type="radio" name="auth-ladder" value="0" />
                <span><b>Non-Ladder</b> — play privately, not shown on Highscores</span>
              </label>
            </div>
          </div>
          <div id="auth-requirements" class="auth-requirements" style="display:none">
            Username: 3–20 chars, letters / numbers / underscore<br>
            Password: 6–128 chars
          </div>
          <button id="auth-submit">Login</button>
          <button id="auth-forgot-link" class="auth-guest-btn">Forgot password?</button>
          <button id="auth-guest" class="auth-guest-btn">Play as Guest</button>
        </div>
      </div>
      <div id="auth-forgot-view" style="display:none">
        <div class="auth-form">
          <p class="auth-requirements" style="display:block;margin-bottom:8px">Enter your account email to receive a reset link.</p>
          <input id="auth-reset-email" type="email" placeholder="Your account email" maxlength="254" autocomplete="email" />
          <div id="auth-forgot-msg" class="auth-error"></div>
          <button id="auth-forgot-submit">Send Reset Link</button>
          <button id="auth-forgot-back" class="auth-guest-btn">← Back to Login</button>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(el);

  // ── Main view refs
  const usernameEl      = el.querySelector('#auth-username');
  const passwordEl      = el.querySelector('#auth-password');
  const emailEl         = el.querySelector('#auth-email');
  const ladderWrap      = el.querySelector('#auth-ladder-wrap');
  const requirementsEl  = el.querySelector('#auth-requirements');
  const submitBtn       = el.querySelector('#auth-submit');
  const forgotLinkBtn   = el.querySelector('#auth-forgot-link');
  const guestBtn        = el.querySelector('#auth-guest');
  const errorEl         = el.querySelector('#auth-error');
  const tabs            = el.querySelectorAll('.auth-tab');
  const mainView        = el.querySelector('#auth-main-view');
  // ── Forgot-password view refs
  const forgotView      = el.querySelector('#auth-forgot-view');
  const resetEmailEl    = el.querySelector('#auth-reset-email');
  const forgotMsgEl     = el.querySelector('#auth-forgot-msg');
  const forgotSubmitBtn = el.querySelector('#auth-forgot-submit');
  const forgotBackBtn   = el.querySelector('#auth-forgot-back');

  let mode = 'login';

  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      mode = tab.dataset.tab;
      tabs.forEach(t => t.classList.toggle('active', t.dataset.tab === mode));
      submitBtn.textContent        = mode === 'login' ? 'Login' : 'Register';
      emailEl.style.display        = mode === 'register' ? '' : 'none';
      ladderWrap.style.display     = mode === 'register' ? '' : 'none';
      requirementsEl.style.display = mode === 'register' ? '' : 'none';
      forgotLinkBtn.style.display  = mode === 'login'    ? '' : 'none';
      errorEl.textContent          = '';
    });
  });

  forgotLinkBtn.addEventListener('click', () => {
    mainView.style.display   = 'none';
    forgotView.style.display = '';
    resetEmailEl.focus();
  });

  forgotBackBtn.addEventListener('click', () => {
    forgotView.style.display = 'none';
    mainView.style.display   = '';
    forgotMsgEl.textContent  = '';
    forgotMsgEl.style.color  = '';
  });

  resetEmailEl.addEventListener('keydown', e => { if (e.key === 'Enter') forgotSubmitBtn.click(); });

  forgotSubmitBtn.addEventListener('click', async () => {
    const email = resetEmailEl.value.trim();
    forgotMsgEl.textContent = '';
    if (!email) {
      forgotMsgEl.style.color = '#ff4444';
      forgotMsgEl.textContent = 'Please enter your email.';
      return;
    }
    forgotSubmitBtn.disabled    = true;
    forgotSubmitBtn.textContent = '...';
    await apiForgotPassword(email).catch(() => {});
    forgotSubmitBtn.disabled    = false;
    forgotSubmitBtn.textContent = 'Send Reset Link';
    forgotMsgEl.style.color     = '#88ff88';
    forgotMsgEl.textContent     = '✔ If that address is registered, a reset link is on its way!';
    resetEmailEl.value          = '';
  });

  usernameEl.addEventListener('input', () => {
    if (mode === 'login' && usernameEl.value.includes('@')) {
      errorEl.style.color     = '#ffaa44';
      errorEl.textContent     = 'Use your username to log in, not your email — check your welcome email.';
    } else if (errorEl.style.color === 'rgb(255, 170, 68)') {
      errorEl.style.color = '';
      errorEl.textContent = '';
    }
  });

  [usernameEl, passwordEl, emailEl].forEach(inp => {
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') submitBtn.click(); });
  });

  return new Promise(resolve => {
    guestBtn.addEventListener('click', () => {
      el.remove();
      resolve(null);
    });

    submitBtn.addEventListener('click', async () => {
      const username = usernameEl.value.trim();
      const password = passwordEl.value;
      const email    = emailEl.value.trim();
      const ladder   = parseInt(el.querySelector('input[name="auth-ladder"]:checked')?.value ?? '1');
      errorEl.textContent = '';

      if (!username || !password) {
        errorEl.textContent = 'Please fill in all fields.';
        return;
      }

      submitBtn.disabled    = true;
      submitBtn.textContent = '...';

      const fn  = mode === 'login' ? apiLogin : apiRegister;
      const res = mode === 'login'
        ? await fn(username, password).catch(() => ({ error: 'Network error' }))
        : await fn(username, password, email, ladder).catch(() => ({ error: 'Network error' }));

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

/**
 * Register-only overlay used by guests who want to save their current progress.
 * Returns a Promise that resolves with true on successful registration, false if cancelled.
 */
export function buildRegisterModal() {
  const el = document.createElement('div');
  el.id = 'auth-modal';
  el.innerHTML = `
    <div class="auth-box">
      <div class="auth-game-title">SAVE PROGRESS</div>
      <div class="auth-subtitle">Create an account to save your session</div>
      <div id="auth-error" class="auth-error"></div>
      <div class="auth-form">
        <input id="auth-username" type="text"     placeholder="Username" maxlength="20"
               autocomplete="username" spellcheck="false" />
        <input id="auth-password" type="password" placeholder="Password" maxlength="128"
               autocomplete="new-password" />
        <input id="auth-email" type="email" placeholder="Email (optional — for account recovery)"
               maxlength="254" autocomplete="email" />
        <div class="auth-requirements">
          Username: 3–20 chars, letters / numbers / underscore<br>
          Password: 6–128 chars
        </div>
        <button id="auth-submit">Create Account &amp; Save</button>
        <button id="auth-guest" class="auth-guest-btn">Cancel</button>
      </div>
    </div>
  `;
  document.body.appendChild(el);

  const usernameEl = el.querySelector('#auth-username');
  const passwordEl = el.querySelector('#auth-password');
  const emailEl    = el.querySelector('#auth-email');
  const submitBtn  = el.querySelector('#auth-submit');
  const cancelBtn  = el.querySelector('#auth-guest');
  const errorEl    = el.querySelector('#auth-error');

  [usernameEl, passwordEl, emailEl].forEach(inp => {
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') submitBtn.click(); });
  });

  return new Promise(resolve => {
    cancelBtn.addEventListener('click', () => {
      el.remove();
      resolve(false);
    });

    submitBtn.addEventListener('click', async () => {
      const username = usernameEl.value.trim();
      const password = passwordEl.value;
      const email    = emailEl.value.trim();
      errorEl.textContent = '';

      if (!username || !password) {
        errorEl.textContent = 'Please fill in all fields.';
        return;
      }

      submitBtn.disabled = true;
      submitBtn.textContent = '...';

      const res = await apiRegister(username, password, email).catch(() => ({ error: 'Network error' }));

      submitBtn.disabled = false;
      submitBtn.textContent = 'Create Account & Save';

      if (res.error) {
        errorEl.textContent = res.error;
        return;
      }

      el.remove();
      resolve(true);
    });
  });
}

/**
 * Password-reset modal — shown when the user lands on /?reset=TOKEN.
 * Returns a Promise that resolves with the newly-logged-in username, or null if cancelled.
 */
export function buildResetModal(token) {
  const el = document.createElement('div');
  el.id = 'auth-modal';
  el.innerHTML = `
    <div class="auth-box">
      <div class="auth-game-title">RESET PASSWORD</div>
      <div class="auth-subtitle">Choose a new password for your account</div>
      <div id="auth-error" class="auth-error"></div>
      <div class="auth-form">
        <input id="auth-password" type="password" placeholder="New password" maxlength="128"
               autocomplete="new-password" />
        <div class="auth-requirements" style="display:block">
          Password: 6–128 chars
        </div>
        <button id="auth-submit">Set New Password</button>
        <button id="auth-guest" class="auth-guest-btn">Cancel</button>
      </div>
    </div>
  `;
  document.body.appendChild(el);

  const passwordEl = el.querySelector('#auth-password');
  const submitBtn  = el.querySelector('#auth-submit');
  const cancelBtn  = el.querySelector('#auth-guest');
  const errorEl    = el.querySelector('#auth-error');

  passwordEl.addEventListener('keydown', e => { if (e.key === 'Enter') submitBtn.click(); });
  passwordEl.focus();

  return new Promise(resolve => {
    cancelBtn.addEventListener('click', () => {
      el.remove();
      resolve(null);
    });

    submitBtn.addEventListener('click', async () => {
      const password = passwordEl.value;
      errorEl.textContent = '';

      if (!password) {
        errorEl.textContent = 'Please enter a new password.';
        return;
      }

      submitBtn.disabled    = true;
      submitBtn.textContent = '...';

      const res = await apiResetPassword(token, password).catch(() => ({ error: 'Network error' }));

      submitBtn.disabled    = false;
      submitBtn.textContent = 'Set New Password';

      if (res.error) {
        errorEl.textContent = res.error;
        return;
      }

      el.remove();
      resolve(res.username);
    });
  });
}
