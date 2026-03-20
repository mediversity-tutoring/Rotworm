/** All server API calls — thin fetch wrappers. */

export async function apiRegister(username, password, email = '') {
  const res = await fetch('/api/register', {
    method:  'POST',
    headers: { 'Content-Type': 'application/json' },
    body:    JSON.stringify({ username, password, email }),
  });
  return res.json();
}

export async function apiLogin(username, password) {
  const res = await fetch('/api/login', {
    method:  'POST',
    headers: { 'Content-Type': 'application/json' },
    body:    JSON.stringify({ username, password }),
  });
  return res.json();
}

export async function apiLogout() {
  await fetch('/api/logout', { method: 'POST' });
}

export async function apiMe() {
  const res = await fetch('/api/me');
  return res.json();
}

export async function apiLoad() {
  const res = await fetch('/api/load');
  if (!res.ok) return null;
  return res.json();
}

export async function apiSave(state) {
  const res = await fetch('/api/save', {
    method:  'POST',
    headers: { 'Content-Type': 'application/json' },
    body:    JSON.stringify(state),
  });
  return res.json();
}
