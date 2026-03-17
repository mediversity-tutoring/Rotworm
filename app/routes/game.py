from flask import Blueprint, request, jsonify, session
import time
import json

from app.db import execute, rows_as_dicts

game_bp = Blueprint('game', __name__)

# In-memory rate limiter (per-process): user_id -> last save unix timestamp
_last_save: dict[int, int] = {}
SAVE_RATE_LIMIT = 30  # minimum seconds between saves


@game_bp.route('/api/save', methods=['POST'])
def save():
    if 'user_id' not in session:
        return jsonify({'error': 'Not authenticated'}), 401

    user_id = session['user_id']
    now     = int(time.time())

    if now - _last_save.get(user_id, 0) < SAVE_RATE_LIMIT:
        return jsonify({'ok': True, 'skipped': True})

    data = request.get_json(force=True) or {}
    try:
        level    = max(1,  int(data['level']))
        exp      = max(0,  int(data['exp']))
        gold     = max(0,  int(data['gold']))
        w_index  = max(0,  int(data['weaponIndex']))
        unlocked = json.dumps([int(x) for x in data['unlockedWeapons']])
    except (KeyError, ValueError, TypeError):
        return jsonify({'error': 'Invalid payload'}), 400

    execute(
        """
        INSERT INTO player_state
            (user_id, level, exp, gold, weapon_index, unlocked_weapons, last_saved)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(user_id) DO UPDATE SET
            level            = excluded.level,
            exp              = excluded.exp,
            gold             = excluded.gold,
            weapon_index     = excluded.weapon_index,
            unlocked_weapons = excluded.unlocked_weapons,
            last_saved       = excluded.last_saved
        """,
        [user_id, level, exp, gold, w_index, unlocked, now],
    )
    _last_save[user_id] = now
    return jsonify({'ok': True})


@game_bp.route('/api/reset', methods=['POST'])
def reset():
    if 'user_id' not in session:
        return jsonify({'error': 'Not authenticated'}), 401
    user_id = session['user_id']
    execute(
        """UPDATE player_state SET level=1, exp=0, gold=0,
           weapon_index=0, unlocked_weapons='[0]', last_saved=?
           WHERE user_id=?""",
        [int(time.time()), user_id],
    )
    return jsonify({'ok': True})


@game_bp.route('/api/load')
def load():
    if 'user_id' not in session:
        return jsonify({'error': 'Not authenticated'}), 401

    result = execute(
        'SELECT * FROM player_state WHERE user_id = ?', [session['user_id']]
    )
    rows = rows_as_dicts(result)
    if not rows:
        return jsonify({
            'level': 1, 'exp': 0, 'gold': 0,
            'weaponIndex': 0, 'unlockedWeapons': [0],
        })

    row = rows[0]
    return jsonify({
        'level':           int(row['level']),
        'exp':             int(row['exp']),
        'gold':            int(row['gold']),
        'weaponIndex':     int(row['weapon_index']),
        'unlockedWeapons': json.loads(row['unlocked_weapons']),
    })
