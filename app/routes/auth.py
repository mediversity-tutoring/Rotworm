from flask import Blueprint, request, jsonify, session
from werkzeug.security import generate_password_hash, check_password_hash
import time

from app.db import execute, rows_as_dicts

auth_bp = Blueprint('auth', __name__)


@auth_bp.route('/api/register', methods=['POST'])
def register():
    data     = request.get_json(force=True) or {}
    username = (data.get('username') or '').strip()
    password = data.get('password') or ''

    if not username or not password:
        return jsonify({'error': 'Username and password required'}), 400
    if len(username) < 3 or len(username) > 20:
        return jsonify({'error': 'Username must be 3–20 characters'}), 400
    if len(password) < 6:
        return jsonify({'error': 'Password must be at least 6 characters'}), 400
    if len(password) > 128:
        return jsonify({'error': 'Password must be at most 128 characters'}), 400

    pw_hash = generate_password_hash(password)
    try:
        result  = execute(
            'INSERT INTO users (username, password, created_at) VALUES (?, ?, ?)',
            [username, pw_hash, int(time.time())],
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
    return jsonify({'ok': True, 'username': username})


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

    session.permanent   = True
    session['user_id']  = int(rows[0]['id'])
    session['username'] = username
    return jsonify({'ok': True, 'username': username})


@auth_bp.route('/api/logout', methods=['POST'])
def logout():
    session.clear()
    return jsonify({'ok': True})


@auth_bp.route('/api/me')
def me():
    if 'user_id' not in session:
        return jsonify({'loggedIn': False})
    return jsonify({'loggedIn': True, 'username': session['username']})
