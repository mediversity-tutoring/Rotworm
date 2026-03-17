from flask import Blueprint, request, jsonify, session
import time
import json

from app.db import execute, rows_as_dicts

game_bp = Blueprint('game', __name__)

# In-memory rate limiter (per-process): user_id -> last save unix timestamp
_last_save: dict[int, int] = {}
SAVE_RATE_LIMIT = 30  # minimum seconds between saves

# ── Anti-cheat: game constants (mirrors client config.js) ───────
_ATTACK_COOLDOWN_S = 0.3
_RAT_EXP           = 5
_RAT_GOLD_MAX      = 3
_TOLERANCE         = 5.0   # generous margin to avoid false positives

_MAX_EXP_PER_SEC  = 1_500_000  # end-game cap
_MAX_GOLD_PER_SEC =    50_000  # end-game cap

_WEAPONS = [
    {'level': 1,   'cost': 0},
    {'level': 2,   'cost': 50},
    {'level': 4,   'cost': 200},
    {'level': 5,   'cost': 500},
    {'level': 7,   'cost': 1000},
    {'level': 10,  'cost': 2500},
    {'level': 12,  'cost': 5000},
    {'level': 14,  'cost': 10000},
    {'level': 17,  'cost': 20000},
    {'level': 20,  'cost': 50000},
    {'level': 25,  'cost': 100000},
    {'level': 30,  'cost': 150000},
    {'level': 35,  'cost': 200000},
    {'level': 40,  'cost': 500000},
    {'level': 50,  'cost': 1000000},
    {'level': 60,  'cost': 2500000},
    {'level': 70,  'cost': 5000000},
    {'level': 80,  'cost': 10000000},
    {'level': 90,  'cost': 20000000},
    {'level': 100, 'cost': 35000000},
    {'level': 120, 'cost': 50000000},
    {'level': 130, 'cost': 75000000},
    {'level': 150, 'cost': 100000000},
    {'level': 175, 'cost': 150000000},
    {'level': 200, 'cost': 200000000},
    {'level': 220, 'cost': 300000000},
    {'level': 240, 'cost': 500000000},
    {'level': 250, 'cost': 750000000},
    {'level': 275, 'cost': 1000000000},
    {'level': 300, 'cost': 2500000000},
]

_AREAS = [
    {'minLevel': 1,   'cost': 0},          # Rookgaard
    {'minLevel': 8,   'cost': 100},         # Rotworm Cave
    {'minLevel': 30,  'cost': 5000},        # Cyclopolis
    {'minLevel': 50,  'cost': 50000},       # Hell Gate
    {'minLevel': 70,  'cost': 100000},      # Dragon Lair
    {'minLevel': 100, 'cost': 200000},      # Plains of Havoc
    {'minLevel': 130, 'cost': 1000000},     # Demona
    {'minLevel': 175, 'cost': 5000000},     # Goroma
    {'minLevel': 200, 'cost': 10000000},    # Formogar Mines
    {'minLevel': 250, 'cost': 50000000},    # Roshamuul
    {'minLevel': 300, 'cost': 100000000},   # The Void
]


def _exp_for_level(lvl):
    return 50 * lvl * lvl - 150 * lvl + 200


def _total_exp_at(level, exp):
    """Cumulative EXP earned to reach `level` with `exp` toward the next."""
    return sum(_exp_for_level(l) for l in range(1, level)) + exp


def _validate_save(level, exp, gold, w_index, unlocked_list, area_index,
                   max_area_index, prev_row, now):
    """Returns None if valid, or an error string describing the violation."""
    # ── State consistency ──
    if level < 1 or level > 500:
        return 'Invalid level'
    if exp < 0 or exp >= _exp_for_level(level):
        return 'EXP out of range for level'
    if gold < 0:
        return 'Negative gold'
    if 0 not in unlocked_list:
        return 'Missing starter weapon'
    if w_index not in unlocked_list:
        return 'Equipped weapon not unlocked'
    for idx in unlocked_list:
        if idx < 0 or idx >= len(_WEAPONS):
            return f'Invalid weapon index {idx}'
        if _WEAPONS[idx]['level'] > level:
            return f'Weapon {idx} requires level {_WEAPONS[idx]["level"]}'

    # ── Area consistency ──
    if not (0 <= area_index <= max_area_index < len(_AREAS)):
        return 'Invalid area indices'
    if _AREAS[max_area_index]['minLevel'] > level:
        return f'Area {max_area_index} requires level {_AREAS[max_area_index]["minLevel"]}'

    # ── Delta validation (skip on first-ever save) ──
    if prev_row is None:
        return None

    prev_level    = int(prev_row['level'])
    prev_exp      = int(prev_row['exp'])
    prev_gold     = int(prev_row['gold'])
    prev_unlocked = json.loads(prev_row['unlocked_weapons'])
    prev_saved    = int(prev_row['last_saved'])

    elapsed = max(1, now - prev_saved)

    # EXP rate check
    exp_gained = _total_exp_at(level, exp) - _total_exp_at(prev_level, prev_exp)
    if exp_gained < 0:
        return 'EXP went backwards'
    if exp_gained > elapsed * _MAX_EXP_PER_SEC:
        return f'EXP gain rate exceeded ({exp_gained} in {elapsed}s)'

    # Gold rate check (credit gold spent on newly-unlocked weapons + area travel)
    newly_unlocked = set(unlocked_list) - set(prev_unlocked)
    gold_spent = sum(_WEAPONS[i]['cost'] for i in newly_unlocked
                     if 0 <= i < len(_WEAPONS))
    prev_max_area   = int(prev_row.get('max_area_index', 0))
    for ai in range(prev_max_area + 1, max_area_index + 1):
        if 0 <= ai < len(_AREAS):
            gold_spent += _AREAS[ai].get('cost', 0)
    gold_gained = (gold - prev_gold) + gold_spent
    if gold_gained < -1:
        return 'Gold anomaly'
    if gold_gained > elapsed * _MAX_GOLD_PER_SEC:
        return f'Gold gain rate exceeded ({int(gold_gained)} in {elapsed}s)'

    return None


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
        level          = max(1,  int(data['level']))
        exp            = max(0,  int(data['exp']))
        gold           = max(0,  int(data['gold']))
        w_index        = max(0,  int(data['weaponIndex']))
        unlocked_list  = [int(x) for x in data['unlockedWeapons']]
        area_index     = max(0, min(10, int(data.get('areaIndex',    0))))
        max_area_index = max(0, min(10, int(data.get('maxAreaIndex', 0))))
    except (KeyError, ValueError, TypeError):
        return jsonify({'error': 'Invalid payload'}), 400

    # Load previous state for delta validation (1 extra read per save)
    result   = execute(
        'SELECT level, exp, gold, unlocked_weapons, last_saved, max_area_index '
        'FROM player_state WHERE user_id = ?', [user_id],
    )
    rows     = rows_as_dicts(result)
    prev_row = rows[0] if rows else None

    violation = _validate_save(level, exp, gold, w_index, unlocked_list,
                               area_index, max_area_index, prev_row, now)
    if violation:
        print(f'[CHEAT] user_id={user_id}: {violation}', flush=True)

    unlocked = json.dumps(unlocked_list)
    execute(
        """
        INSERT INTO player_state
            (user_id, level, exp, gold, weapon_index, unlocked_weapons,
             area_index, max_area_index, last_saved)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(user_id) DO UPDATE SET
            level            = excluded.level,
            exp              = excluded.exp,
            gold             = excluded.gold,
            weapon_index     = excluded.weapon_index,
            unlocked_weapons = excluded.unlocked_weapons,
            area_index       = excluded.area_index,
            max_area_index   = excluded.max_area_index,
            last_saved       = excluded.last_saved
        """,
        [user_id, level, exp, gold, w_index, unlocked,
         area_index, max_area_index, now],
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
           weapon_index=0, unlocked_weapons='[0]',
           area_index=0, max_area_index=0, last_saved=?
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
            'areaIndex': 0, 'maxAreaIndex': 0,
        })

    row = rows[0]
    return jsonify({
        'level':           int(row['level']),
        'exp':             int(row['exp']),
        'gold':            int(row['gold']),
        'weaponIndex':     int(row['weapon_index']),
        'unlockedWeapons': json.loads(row['unlocked_weapons']),
        'areaIndex':       int(row.get('area_index',     0) or 0),
        'maxAreaIndex':    int(row.get('max_area_index', 0) or 0),
    })
