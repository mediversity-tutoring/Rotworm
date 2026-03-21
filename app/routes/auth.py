from flask import Blueprint, request, jsonify, session
from werkzeug.security import generate_password_hash, check_password_hash
import re
import time
import os
import secrets
from collections import defaultdict

from app.db import execute, rows_as_dicts

# Resend — only active when RESEND_API_KEY is set in Railway environment
_RESEND_KEY = os.environ.get('RESEND_API_KEY', '')
_MAIL_FROM  = os.environ.get('RESEND_FROM', 'hello@rotworm.xyz')
_GAME_URL   = 'https://rotwormkiller.xyz'


def _resend_send(to_email: str, subject: str, html: str) -> None:
    """Internal helper — send email via Resend. Silently swallowed on failure."""
    if not _RESEND_KEY or not to_email:
        return
    try:
        import resend  # type: ignore[import-untyped]
        resend.api_key = _RESEND_KEY
        resend.Emails.send({
            'from':    _MAIL_FROM,
            'to':      [to_email],
            'subject': subject,
            'html':    html,
        })
    except Exception as exc:
        print(f'[mail] send failed ({subject!r}): {exc}', flush=True)


def _send_welcome_email(to_email: str, username: str) -> None:
    _resend_send(
        to_email,
        'Welcome to Rotworm Killer!',
        (
            f'<p>Hi <strong>{username}</strong>,</p>'
            f'<p>Your account on <strong>Rotworm Killer 3.0</strong> is ready. Good hunting! 🐛</p>'            f'<p>Your login username is: <strong>{username}</strong><br>'
            f'(use this to log in — not your email address)</p>'            f'<p><a href="{_GAME_URL}">Play now</a></p>'
        ),
    )


def _send_reset_email(to_email: str, username: str, token: str) -> None:
    reset_url = f'{_GAME_URL}/?reset={token}'
    _resend_send(
        to_email,
        'Rotworm Killer — Password Reset',
        (
            f'<p>Hi <strong>{username}</strong>,</p>'
            f'<p>A password reset was requested for your account.</p>'
            f'<p><a href="{reset_url}">Click here to set a new password</a> — this link expires in 1 hour.</p>'
            f'<p>If you did not request this, you can safely ignore this email.</p>'
        ),
    )

auth_bp = Blueprint('auth', __name__)

# Registration rate limiter: IP -> list of unix timestamps
_reg_log: dict = defaultdict(list)
_REGISTER_MAX    = 10    # max new accounts per IP per window
_REGISTER_WINDOW = 3600  # 1 hour

# Password-reset rate limiter: IP -> list of unix timestamps
_reset_log: dict = defaultdict(list)
_RESET_MAX    = 5
_RESET_WINDOW = 3600


@auth_bp.route('/api/register', methods=['POST'])
def register():
    data     = request.get_json(force=True) or {}
    username = (data.get('username') or '').strip()
    password = data.get('password') or ''
    email    = (data.get('email') or '').strip().lower()
    ladder   = 0 if str(data.get('ladder', '1')).strip() == '0' else 1  # 1=ladder, 0=non-ladder

    if not username or not password:
        return jsonify({'error': 'Username and password required'}), 400
    if len(username) < 3 or len(username) > 20:
        return jsonify({'error': 'Username must be 3–20 characters'}), 400
    if not re.match(r'^[a-zA-Z0-9_]+$', username):
        return jsonify({'error': 'Username may only contain letters, numbers, and underscores'}), 400
    if len(password) < 6:
        return jsonify({'error': 'Password must be at least 6 characters'}), 400
    if len(password) > 128:
        return jsonify({'error': 'Password must be at most 128 characters'}), 400
    if email and not re.match(r'^[^@\s]+@[^@\s]+\.[^@\s]+$', email):
        return jsonify({'error': 'Invalid email address'}), 400

    # Rate limit: max 10 registrations per IP per hour
    ip     = (request.headers.get('X-Forwarded-For', '') or request.remote_addr or '').split(',')[0].strip()
    now_ts = time.time()
    _reg_log[ip] = [t for t in _reg_log[ip] if now_ts - t < _REGISTER_WINDOW]
    if len(_reg_log[ip]) >= _REGISTER_MAX:
        return jsonify({'error': 'Too many registrations from this address — please try again later.'}), 429
    _reg_log[ip].append(now_ts)

    pw_hash = generate_password_hash(password)
    try:
        result  = execute(
            'INSERT INTO users (username, password, email, ladder, created_at) VALUES (?, ?, ?, ?, ?)',
            [username, pw_hash, email or None, ladder, int(time.time())],
        )
        user_id = int(result['last_insert_rowid'])
        execute(
            'INSERT INTO player_state (user_id, last_saved) VALUES (?, ?)',
            [user_id, int(time.time())],
        )
    except RuntimeError:
        return jsonify({'error': 'Username already taken'}), 409

    session.permanent  = True
    session['user_id'] = user_id
    session['username'] = username
    session['ladder']   = ladder
    _send_welcome_email(email, username)
    return jsonify({'ok': True, 'username': username, 'ladder': ladder})


@auth_bp.route('/api/login', methods=['POST'])
def login():
    data     = request.get_json(force=True) or {}
    username = (data.get('username') or '').strip()
    password = data.get('password') or ''

    result = execute(
        'SELECT id, password FROM users WHERE username = ?', [username]
    )
    rows = rows_as_dicts(result)
    if not rows or not check_password_hash(rows[0]['password'], password):
        return jsonify({'error': 'Invalid username or password'}), 401

    # Fetch ladder flag from users table (column may not exist on older deployments)
    try:
        lr = execute('SELECT COALESCE(ladder, 1) as ladder FROM users WHERE id = ?', [int(rows[0]['id'])])
        ladder_val = int((rows_as_dicts(lr)[0].get('ladder') or 1))
    except Exception:
        ladder_val = 1

    session.permanent   = True
    session['user_id']  = int(rows[0]['id'])
    session['username'] = username
    session['ladder']   = ladder_val
    return jsonify({'ok': True, 'username': username, 'ladder': session['ladder']})


@auth_bp.route('/api/logout', methods=['POST'])
def logout():
    session.clear()
    return jsonify({'ok': True})


@auth_bp.route('/api/me')
def me():
    if 'user_id' not in session:
        return jsonify({'loggedIn': False})
    return jsonify({'loggedIn': True, 'username': session['username'], 'ladder': session.get('ladder', 1)})


@auth_bp.route('/api/forgot-password', methods=['POST'])
def forgot_password():
    data  = request.get_json(force=True) or {}
    email = (data.get('email') or '').strip().lower()

    # Always return ok — never reveal whether an email is registered
    if not email or not re.match(r'^[^@\s]+@[^@\s]+\.[^@\s]+$', email):
        return jsonify({'ok': True})

    ip     = (request.headers.get('X-Forwarded-For', '') or request.remote_addr or '').split(',')[0].strip()
    now_ts = time.time()
    _reset_log[ip] = [t for t in _reset_log[ip] if now_ts - t < _RESET_WINDOW]
    if len(_reset_log[ip]) >= _RESET_MAX:
        return jsonify({'ok': True})  # silently drop
    _reset_log[ip].append(now_ts)

    result = execute(
        "SELECT id, username, email FROM users WHERE LOWER(COALESCE(email, '')) = ?",
        [email],
    )
    rows = rows_as_dicts(result)
    if rows and rows[0].get('email'):
        user  = rows[0]
        token = secrets.token_urlsafe(32)
        execute(
            'INSERT OR REPLACE INTO reset_tokens (token, user_id, expires_at) VALUES (?, ?, ?)',
            [token, int(user['id']), int(time.time()) + 3600],
        )
        _send_reset_email(user['email'], user['username'], token)
    return jsonify({'ok': True})


@auth_bp.route('/api/reset-password', methods=['POST'])
def reset_password():
    data         = request.get_json(force=True) or {}
    token        = (data.get('token') or '').strip()
    new_password = data.get('password') or ''

    if not token or not new_password:
        return jsonify({'error': 'Invalid request'}), 400
    if len(new_password) < 6:
        return jsonify({'error': 'Password must be at least 6 characters'}), 400
    if len(new_password) > 128:
        return jsonify({'error': 'Password must be at most 128 characters'}), 400

    result = execute(
        'SELECT rt.user_id, rt.expires_at, u.username FROM reset_tokens rt '
        'JOIN users u ON rt.user_id = u.id WHERE rt.token = ?',
        [token],
    )
    rows = rows_as_dicts(result)
    if not rows or int(rows[0]['expires_at']) < int(time.time()):
        return jsonify({'error': 'Reset link has expired or is invalid'}), 400

    user_id  = int(rows[0]['user_id'])
    username = rows[0]['username']
    pw_hash  = generate_password_hash(new_password)
    execute('UPDATE users SET password = ? WHERE id = ?', [pw_hash, user_id])
    execute('DELETE FROM reset_tokens WHERE token = ?', [token])

    session.permanent   = True
    session['user_id']  = user_id
    session['username'] = username
    return jsonify({'ok': True, 'username': username})
