from flask import Blueprint, request, jsonify, session
import time
import json
import math
from app.db import execute, pipeline, rows_as_dicts

game_bp = Blueprint('game', __name__)

# In-memory rate limiter (per-process): user_id -> last save unix timestamp
_last_save: dict[int, int] = {}
SAVE_RATE_LIMIT          = 20  # minimum seconds between normal auto-saves
SAVE_RATE_LIMIT_PRIORITY =  5  # minimum seconds between manual/purchase saves

# Banned/deleted user IDs — saves rejected instantly without hitting the DB
_banned_ids: set[int] = set()

# In-memory cheat log: recent entries for fast access; also persisted to DB
_cheat_log: list[dict] = []
_CHEAT_LOG_MAX = 200  # keep last N violations in-memory

def ban_user(user_id: int):
    """Add a user_id to the in-memory ban list (call after deleting from DB)."""
    _banned_ids.add(user_id)
    _last_save.pop(user_id, None)

def get_cheat_log():
    """Return permanent cheat log from DB (most recent first, last 500 entries)."""
    try:
        result = execute(
            'SELECT user_id, username, violation, gold, level, ts '
            'FROM cheat_log ORDER BY ts DESC LIMIT 500',
            []
        )
        return rows_as_dicts(result)
    except Exception:
        return list(_cheat_log)  # fallback to in-memory if table not yet created


def _log_violation(user_id, username, violation, gold, level, now):
    """Append a cheat violation to both memory list and the DB."""
    entry = {
        'user_id':   user_id,
        'username':  username,
        'violation': violation,
        'gold':      gold,
        'level':     level,
        'ts':        now,
    }
    _cheat_log.append(entry)
    if len(_cheat_log) > _CHEAT_LOG_MAX:
        _cheat_log.pop(0)
    try:
        execute(
            'INSERT INTO cheat_log (user_id, username, violation, gold, level, ts) VALUES (?,?,?,?,?,?)',
            [user_id, username, violation, int(gold), int(level), int(now)]
        )
    except Exception as e:
        print(f'[cheat_log] DB insert failed: {e}', flush=True)


# ── Anti-cheat: game constants (mirrors client config.js) ───────
_ATTACK_COOLDOWN_S = 0.3
_RAT_EXP           = 5
_RAT_GOLD_MAX      = 3
_TOLERANCE         = 5.0   # generous margin to avoid false positives

_MAX_EXP_PER_SEC  = 1_500_000  # end-game cap
_MAX_GOLD_PER_SEC =    50_000  # end-game cap

# Skill system v2 — 18-skill directed graph with SP economy
_NEW_SKILLS = {str(i) for i in range(1, 19)}

# Reverse predecessor lists (node 0 = root, always reachable)
# Updated for new skill tree: three straight chains (Summoning 1-6, Spells 7-12, Economy 13-18)
_REVERSE_GRAPH = {
    1:[0],   2:[1],   3:[2],   4:[3],   5:[4],   6:[5],
    7:[0],   8:[7],   9:[8],   10:[9],  11:[10],  12:[11],
    13:[0],  14:[13], 15:[14], 16:[15], 17:[16],  18:[17],
}

# Old skill rows — kept only for one-time migration gold refund
_OLD_SKILL_ROWS = {
    'A1':0,'A2':1,'A3':2,'A4':3,
    'K1':4,'K2':5,'K3':6,'K4':7,'K5':8,'K6':9,'K7':10,'K8':11,
    'K9':12,'K10':13,'K11':14,'K12':15,
    'C1':0,'C2':1,'C3':2,'C4':3,
    'S1':4,'S2':5,'S3':6,'S4':7,'S8':4,
    'S9':8,'S10':9,'S11':10,'S12':11,
    'B1':0,'B2':1,'B3':2,'B4':3,
}

def _sp_earned(level: int) -> int:
    """Total SP earned from leveling alone (max 175 at level 300)."""
    l = level
    return (min(l, 100)
            + max(0, min(l, 200) - 100) // 2
            + max(0, min(l, 300) - 200) // 4)

def _sp_gold_cost(n: int) -> int:
    """Gold cost to spend the nth SP point (n = total points already spent)."""
    return round(500 * (1.045 ** n))

def _graph_reachable(skill_levels: dict, sid: str) -> bool:
    """Return True if skill sid can receive a point (has a satisfied predecessor)."""
    for src in (_REVERSE_GRAPH.get(int(sid)) or []):
        if src == 0:
            return True
        if int(skill_levels.get(str(src), 0)) >= 1:
            return True
    return False

def _can_unallocate(skill_levels: dict, sid: str) -> bool:
    """Return True if removing one point from sid won't orphan any allocated skill."""
    n = int(sid)
    if int(skill_levels.get(sid, 0)) > 1:
        return True  # skill stays allocated, no orphaning possible
    for y_str, y_lv in skill_levels.items():
        if int(y_lv) <= 0 or y_str == sid:
            continue
        y = int(y_str) if y_str.isdigit() else None
        if y is None:
            continue
        preds = _REVERSE_GRAPH.get(y) or []
        still_ok = any(
            src == 0 or (src != n and int(skill_levels.get(str(src), 0)) >= 1)
            for src in preds
        )
        if not still_ok:
            return False
    return True

def _old_skill_refund(skill_levels: dict) -> int:
    """Compute total gold to refund when migrating v1 skill keys to v2."""
    total = 0
    for k, v in skill_levels.items():
        if not any(c.isalpha() for c in str(k)):
            continue
        row = _OLD_SKILL_ROWS.get(str(k))
        if row is None or int(v) <= 0:
            continue
        base = (row + 1) * 100
        total += sum(int(base * 1.5 ** i) for i in range(min(int(v), 10)))
    return total

MAX_OFFLINE_S = 8 * 60 * 60  # 8 hours cap

# Potion duration mirrors POTION_DURATION_MS in potions.js (5 minutes)
# Clock tolerance gives 90 s of leeway for network/clock skew.
_POTION_DURATION_MS     = 5 * 60 * 1000   # 300 000 ms
_POTION_CLOCK_TOLERANCE =      90_000      # 90 000 ms

# Server click/auto-attack model misses several high-skill interactions:
# K9 instakill (1 click → 10× boss), K11 purge (free mass kills on boss die),
# K3 AoE, double-damage buff (S11/S12).  GAIN_TOLERANCE gives a generous
# multiplier above the server-computed estimate: client-reported gold/exp
# is accepted if it falls within this band, so legitimate gains are written
# to DB correctly and survive page reloads.
# Set to 20: at high levels (300+) the stacking multipliers from K9/K3/K11/S11/S12
# can push the real rate 10-15× above the server estimate, making 8× too tight.
GAIN_TOLERANCE = 20

_WEAPONS = [
    {'level': 1,   'cost': 0,           'minDmg': 3,   'maxDmg': 7   },
    {'level': 2,   'cost': 50,          'minDmg': 6,   'maxDmg': 10  },
    {'level': 4,   'cost': 100,         'minDmg': 7,   'maxDmg': 16  },
    {'level': 5,   'cost': 200,         'minDmg': 12,  'maxDmg': 17  },
    {'level': 7,   'cost': 300,         'minDmg': 11,  'maxDmg': 25  },
    {'level': 10,  'cost': 500,         'minDmg': 14,  'maxDmg': 28  },
    {'level': 12,  'cost': 1000,        'minDmg': 15,  'maxDmg': 34  },
    {'level': 14,  'cost': 2500,        'minDmg': 18,  'maxDmg': 37  },
    {'level': 17,  'cost': 5000,        'minDmg': 25,  'maxDmg': 37  },
    {'level': 20,  'cost': 10000,       'minDmg': 28,  'maxDmg': 40  },
    {'level': 25,  'cost': 17500,       'minDmg': 36,  'maxDmg': 75  },
    {'level': 30,  'cost': 30000,       'minDmg': 62,  'maxDmg': 92  },
    {'level': 35,  'cost': 50000,       'minDmg': 60,  'maxDmg': 137 },
    {'level': 40,  'cost': 100000,      'minDmg': 78,  'maxDmg': 162 },
    {'level': 50,  'cost': 250000,      'minDmg': 85,  'maxDmg': 198 },
    {'level': 60,  'cost': 750000,      'minDmg': 125, 'maxDmg': 200 },
    {'level': 70,  'cost': 1500000,     'minDmg': 120, 'maxDmg': 248 },
    {'level': 80,  'cost': 2500000,     'minDmg': 120, 'maxDmg': 290 },
    {'level': 90,  'cost': 5000000,     'minDmg': 135, 'maxDmg': 317 },
    {'level': 100, 'cost': 10000000,    'minDmg': 200, 'maxDmg': 294 },
    {'level': 120, 'cost': 20000000,    'minDmg': 160, 'maxDmg': 376 },
    {'level': 130, 'cost': 35000000,    'minDmg': 230, 'maxDmg': 348 },
    {'level': 150, 'cost': 60000000,    'minDmg': 260, 'maxDmg': 360 },
    {'level': 175, 'cost': 100000000,   'minDmg': 300, 'maxDmg': 546 },
    {'level': 200, 'cost': 150000000,   'minDmg': 430, 'maxDmg': 642 },
    {'level': 220, 'cost': 250000000,   'minDmg': 420, 'maxDmg': 878 },
    {'level': 240, 'cost': 400000000,   'minDmg': 380, 'maxDmg': 1142},
    {'level': 250, 'cost': 600000000,   'minDmg': 380, 'maxDmg': 1368},
    {'level': 275, 'cost': 1000000000,  'minDmg': 350, 'maxDmg': 1624},
    {'level': 300, 'cost': 2500000000,  'minDmg': 900, 'maxDmg': 1300},
]

_AREAS = [
    # 0  Rookgaard
    {'minLevel': 1,   'cost': 0,           'maxHp': 15,     'exp': 10,    'goldMin': 3,    'goldMax': 7    },
    # 1  Troll Hills
    {'minLevel': 8,   'cost': 100,         'maxHp': 45,     'exp': 30,    'goldMin': 8,    'goldMax': 18   },
    # 2  Rotworm Cave
    {'minLevel': 20,  'cost': 2500,        'maxHp': 60,     'exp': 40,    'goldMin': 13,   'goldMax': 29   },
    # 3  Cyclopolis
    {'minLevel': 30,  'cost': 5000,        'maxHp': 260,    'exp': 180,   'goldMin': 47,   'goldMax': 109  },
    # 4  Dwarf Mines
    {'minLevel': 40,  'cost': 20000,       'maxHp': 350,    'exp': 240,   'goldMin': 60,   'goldMax': 140  },
    # 5  Hell Gate
    {'minLevel': 50,  'cost': 50000,       'maxHp': 400,    'exp': 260,   'goldMin': 72,   'goldMax': 168  },
    # 6  Calassa
    {'minLevel': 60,  'cost': 75000,       'maxHp': 750,    'exp': 495,   'goldMin': 108,  'goldMax': 252  },
    # 7  Dragon Lair
    {'minLevel': 70,  'cost': 100000,      'maxHp': 1000,   'exp': 660,   'goldMin': 144,  'goldMax': 336  },
    # 8  Plains of Havoc
    {'minLevel': 90,  'cost': 200000,      'maxHp': 1300,   'exp': 860,   'goldMin': 180,  'goldMax': 420  },
    # 9  Tiquanda
    {'minLevel': 110, 'cost': 300000,      'maxHp': 1600,   'exp': 1050,  'goldMin': 225,  'goldMax': 525  },
    # 10 Okolnir
    {'minLevel': 135, 'cost': 400000,      'maxHp': 2500,   'exp': 1650,  'goldMin': 315,  'goldMax': 735  },
    # 11 Seacrest Grounds
    {'minLevel': 160, 'cost': 500000,      'maxHp': 3000,   'exp': 1980,  'goldMin': 405,  'goldMax': 945  },
    # 12 Demona
    {'minLevel': 195, 'cost': 750000,      'maxHp': 4000,   'exp': 2640,  'goldMin': 540,  'goldMax': 1260 },
    # 13 Goroma
    {'minLevel': 230, 'cost': 1000000,     'maxHp': 8000,   'exp': 5280,  'goldMin': 900,  'goldMax': 2100 },
    # 14 Formogar Mines
    {'minLevel': 270, 'cost': 10000000,    'maxHp': 12000,  'exp': 7920,  'goldMin': 1440, 'goldMax': 3360 },
    # 15 Roshamuul
    {'minLevel': 310, 'cost': 50000000,    'maxHp': 18000,  'exp': 11880, 'goldMin': 2160, 'goldMax': 5040 },
    # 16 The Void
    {'minLevel': 350, 'cost': 100000000,   'maxHp': 30000,  'exp': 19800, 'goldMin': 3600, 'goldMax': 8400 },
    # 17 Other Dimension — Hell Key craft gate planned as future feature
    {'minLevel': 400, 'cost': 1000000000,  'maxHp': 100000, 'exp': 66000, 'goldMin': 9000, 'goldMax': 21000},
]


def _total_exp_for(x):
    """Tibia cubic total EXP required to reach level x."""
    return (50 * (x*x*x - 6*x*x + 17*x - 12)) // 3


def _exp_for_level(lvl):
    return _total_exp_for(lvl + 1) - _total_exp_for(lvl)


def _total_exp_at(level, exp):
    """Cumulative EXP earned to reach `level` with `exp` toward the next."""
    return _total_exp_for(level) + exp


def _compute_click_gains(skill_levels: dict, weapon_index: int, area_index: int,
                         effective_clicks: int, momentum_mult: float = 0.0,
                         wealth_bonus: float = 0.0, wisdom_bonus: float = 0.0):
    """
    Returns (gold, exp, kills_float) from manual click attacks.
    v3: click damage has no skill multiplier (fixed 800ms cooldown, no click-dmg skills).
    S13 Gold Gain (+2%/lv) and S14 EXP Gain (+2%/lv) still apply.
    """
    if effective_clicks <= 0:
        return 0, 0, 0.0

    def lv(id_):
        return int(skill_levels.get(id_, 0))

    w    = _WEAPONS[min(weapon_index, len(_WEAPONS) - 1)]
    area = _AREAS[min(area_index,    len(_AREAS)   - 1)]

    avg_dmg = (w['minDmg'] + w['maxDmg']) / 2.0
    kills_per_click = avg_dmg / area['maxHp']

    # S13 Gold Gain: +2%/lv; S14 EXP Gain: +2%/lv
    gold_mult = 1.0 + 0.02 * lv('13') + wealth_bonus
    exp_mult  = 1.0 + 0.02 * lv('14') + wisdom_bonus

    avg_gold    = (area['goldMin'] + area['goldMax']) / 2.0
    total_kills = kills_per_click * effective_clicks
    return (int(total_kills * avg_gold    * gold_mult),
            int(total_kills * area['exp'] * exp_mult),
            total_kills)


_FORGE_LEVEL_COSTS = [
    {'bossCores':  1, 'uberCores': 0, 'gold':            25_000},   # -> lv 1
    {'bossCores':  2, 'uberCores': 0, 'gold':            50_000},   # -> lv 2
    {'bossCores':  3, 'uberCores': 0, 'gold':           100_000},   # -> lv 3
    {'bossCores':  4, 'uberCores': 0, 'gold':           150_000},   # -> lv 4
    {'bossCores':  5, 'uberCores': 0, 'gold':           250_000},   # -> lv 5
    {'bossCores':  6, 'uberCores': 1, 'gold':           500_000},   # -> lv 6
    {'bossCores':  7, 'uberCores': 3, 'gold':         1_000_000},   # -> lv 7
    {'bossCores':  8, 'uberCores': 4, 'gold':        10_000_000},   # -> lv 8
    {'bossCores':  9, 'uberCores': 5, 'gold':       100_000_000},   # -> lv 9
    {'bossCores': 10, 'uberCores': 6, 'gold':     1_000_000_000},   # -> lv 10
]
_FORGE_FLAT_MAT_COSTS  = [10, 20, 50, 100, 200, 500, 1000, 5000, 10000, 50000]
# Mirrors client/data/forge.js FORGE_FLAT_DATA — flat damage added to avg_dmg.
# Index = forge_flat_level - 1.
_FORGE_FLAT_BONUSES    = [1, 3, 5, 10, 15, 25, 30, 40, 50, 100]
_FORGE_PCT_MAT_COSTS   = [10, 20, 50, 100, 200, 500, 1000, 5000, 10000, 50000]
_FORGE_ECON_MAT_COSTS  = [10, 20, 50, 100, 200, 500, 1000, 5000, 10000, 50000]

# Mirrors client/data/forge.js FORGE_ECON_DATA — used for server-side offline rate.
# Index = forge_econ_level - 1.  Fields: gold, exp, boss, ess, pot bonuses (fractions).
_FORGE_ECON_BONUSES = [
    {'gold': 0.02, 'exp': 0.005, 'boss': 0.005, 'ess': 0.010},  # lv 1
    {'gold': 0.03, 'exp': 0.010, 'boss': 0.005, 'ess': 0.015},  # lv 2
    {'gold': 0.04, 'exp': 0.015, 'boss': 0.010, 'ess': 0.020},  # lv 3
    {'gold': 0.05, 'exp': 0.020, 'boss': 0.010, 'ess': 0.025},  # lv 4
    {'gold': 0.06, 'exp': 0.025, 'boss': 0.015, 'ess': 0.030},  # lv 5
    {'gold': 0.07, 'exp': 0.030, 'boss': 0.015, 'ess': 0.035},  # lv 6
    {'gold': 0.08, 'exp': 0.035, 'boss': 0.020, 'ess': 0.040},  # lv 7
    {'gold': 0.09, 'exp': 0.040, 'boss': 0.020, 'ess': 0.045},  # lv 8
    {'gold': 0.10, 'exp': 0.045, 'boss': 0.025, 'ess': 0.050},  # lv 9
    {'gold': 0.11, 'exp': 0.050, 'boss': 0.030, 'ess': 0.060},  # lv 10
]

# Offline essence simulation — per-tier drop chance and per-color probability
# Mirrors client/data/loot.js ESSENCE_TIERS (18 areas, index 0-17)
_OFFLINE_ESSENCE_TIERS = [
    (0.010, (0.90, 0.08, 0.02, 0.00)),  # tier 0
    (0.016, (0.88, 0.08, 0.03, 0.01)),  # tier 1
    (0.023, (0.85, 0.09, 0.04, 0.02)),  # tier 2
    (0.029, (0.82, 0.10, 0.05, 0.03)),  # tier 3
    (0.036, (0.78, 0.11, 0.07, 0.04)),  # tier 4
    (0.042, (0.74, 0.12, 0.09, 0.05)),  # tier 5
    (0.049, (0.70, 0.13, 0.11, 0.06)),  # tier 6
    (0.055, (0.65, 0.15, 0.13, 0.07)),  # tier 7
    (0.062, (0.60, 0.17, 0.14, 0.09)),  # tier 8
    (0.068, (0.55, 0.18, 0.15, 0.12)),  # tier 9
    (0.075, (0.50, 0.20, 0.15, 0.15)),  # tier 10
    (0.081, (0.45, 0.22, 0.16, 0.17)),  # tier 11
    (0.088, (0.40, 0.24, 0.17, 0.19)),  # tier 12
    (0.094, (0.35, 0.26, 0.18, 0.21)),  # tier 13
    (0.101, (0.30, 0.28, 0.19, 0.23)),  # tier 14
    (0.107, (0.25, 0.30, 0.20, 0.25)),  # tier 15
    (0.114, (0.20, 0.32, 0.21, 0.27)),  # tier 16
    (0.120, (0.15, 0.34, 0.21, 0.30)),  # tier 17
]


def _compute_offline_rate(skill_levels: dict, weapon_index: int, area_index: int,
                          swiftness_cdr: float = 0.0, madness_active: bool = False,
                          wealth_bonus: float = 0.0, wisdom_bonus: float = 0.0,
                          forge_econ_level: int = 0, forge_flat_level: int = 0):
    """
    Returns (gold_per_sec, exp_per_sec, kills_per_sec) from passive sources while offline.
    v3 skill tree: Archer is ALWAYS active (no skill gate).
      S1 Sharpshooter: CDR (base 1200ms, -100ms/lv, min 200ms)
      S2 Power Bolt:   Archer damage (+10%/lv of avg_dmg)
      S7 Heavy Magic Missile: kills 3 regulars per fire (10s - 0.5s/lv, min 5s)
      S8 Great Fireball: requires S8>0, (27.5+2.5*lv)% HP per hit, ~3 targets
      S9 Fireball CDR: -0.5s/lv to fireball cooldown
      S13 Gold Gain:   +2%/lv gold multiplier
      S14 EXP Gain:    +2%/lv exp multiplier
      Forge Econ level: gold/exp bonuses from forge_econ_level
    """
    def lv(skill_id):
        return int(skill_levels.get(skill_id, 0))

    area   = _AREAS[min(area_index, len(_AREAS) - 1)]
    weapon = _WEAPONS[min(weapon_index, len(_WEAPONS) - 1)]
    avg_dmg = (weapon['minDmg'] + weapon['maxDmg']) / 2.0
    avg_dmg += _FORGE_FLAT_BONUSES[forge_flat_level - 1] if 1 <= forge_flat_level <= 10 else 0

    # Archer — always active; S1=CDR, S2=damage bonus
    archer_cd_s = max(0.2, (1200 - 100 * lv('1')) * (1.0 - swiftness_cdr) / 1000.0)
    archer_dmg  = avg_dmg * (1.0 + 0.1 * lv('2'))
    archer_kills_per_s = (archer_dmg / area['maxHp']) / archer_cd_s

    # S7 Heavy Magic Missile: kills 3 non-boss regulars per fire
    hmm_kills_per_s = 0.0
    if lv('7') > 0:
        hmm_cd_s = max(5.0, (10000 - 500 * lv('7')) * (1.0 - swiftness_cdr) / 1000.0)
        hmm_kills_per_s = 3.0 / hmm_cd_s

    # S8 Great Fireball: (27.5 + 2.5*lv('8'))% of monster HP per blast (~3 targets)
    fb_kills_per_s = 0.0
    if lv('8') > 0:
        fb_cd_s    = max(5.0, (10000 - 500 * lv('9')) * (1.0 - swiftness_cdr) / 1000.0)
        fb_dmg_pct = (27.5 + 2.5 * lv('8')) / 100.0
        fb_kills_per_s = (fb_dmg_pct * 3.0) / fb_cd_s

    total_kills_per_s = archer_kills_per_s + hmm_kills_per_s + fb_kills_per_s

    # S13 Gold Gain: +2%/lv; S14 EXP Gain: +2%/lv
    # Forge econ level: additional gold/exp bonus from the economy forge slot
    _fecon = _FORGE_ECON_BONUSES[forge_econ_level - 1] if 1 <= forge_econ_level <= 10 else None
    gold_mult = 1.0 + 0.02 * lv('13') + wealth_bonus + (_fecon['gold'] if _fecon else 0.0)
    exp_mult  = 1.0 + 0.02 * lv('14') + wisdom_bonus + (_fecon['exp']  if _fecon else 0.0)
    avg_gold  = (area['goldMin'] + area['goldMax']) / 2.0

    return total_kills_per_s * avg_gold * gold_mult, total_kills_per_s * area['exp'] * exp_mult, total_kills_per_s



@game_bp.route('/api/save', methods=['POST'])
def save():
    if 'user_id' not in session:
        return jsonify({'error': 'Not authenticated'}), 401

    user_id = session['user_id']
    now     = int(time.time())

    if user_id in _banned_ids:
        session.clear()
        return jsonify({'error': 'Not authenticated'}), 401

    data = request.get_json(force=True) or {}
    priority   = bool(data.get('priority', False))
    is_beacon  = bool(data.get('beacon',   False))  # tab-close / visibility save
    if is_beacon:
        rate_limit = 1   # beacon = last-chance save; only block double-fires within 1s
    elif priority:
        rate_limit = SAVE_RATE_LIMIT_PRIORITY
    else:
        rate_limit = SAVE_RATE_LIMIT

    if now - _last_save.get(user_id, 0) < rate_limit:
        return jsonify({'ok': True, 'skipped': True})

    # ── Parse the (untrusted) client payload ──────────────────────────
    try:
        total_clicks_claimed = max(0, int(data.get('totalClicks', 0)))
        area_index_claimed   = max(0, int(data.get('areaIndex',   0)))
        weapon_index_claimed = max(0, int(data.get('weaponIndex', 0)))
        actions = data.get('actions', [])
        if not isinstance(actions, list):
            actions = []
        # Limit action list to prevent abuse
        actions = actions[:100]
    except (ValueError, TypeError):
        return jsonify({'error': 'Invalid payload'}), 400

    potions_obj   = data.get('potions', {})
    potions_json  = json.dumps(potions_obj)
    essences_raw  = data.get('essences', {})
    essences_json = json.dumps(essences_raw if isinstance(essences_raw, dict) else {})
    boss_cores    = max(0, int(data.get('bossCores', 0)))
    uber_cores    = max(0, int(data.get('uberCores', 0)))
    settings_obj  = data.get('settings', {})
    settings_json = json.dumps(settings_obj if isinstance(settings_obj, dict) else {})

    # Parse potion bonuses for server-side computation
    wealth_bonus   = 0.0
    wisdom_bonus   = 0.0
    swiftness_cdr  = 0.0
    madness_active = False
    if isinstance(potions_obj, list):
        now_ms = int(time.time() * 1000)
        for p in potions_obj:
            if not isinstance(p, dict):
                continue
            exp_at = int(p.get('expiresAt', 0) or 0)
            # Reject expired potions AND potions with a suspiciously far future
            # expiry (prevents expiresAt spoofing for permanent bonuses).
            max_valid = now_ms + _POTION_DURATION_MS + _POTION_CLOCK_TOLERANCE
            if exp_at <= now_ms or exp_at > max_valid:
                continue
            t = str(p.get('type', '')).lower()  # .lower() is Python — was accidentally .toLowerCase() (JS)
            if t.startswith('wealth'):
                if t.endswith('large'):
                    wealth_bonus = max(wealth_bonus, 0.5)
                elif t.endswith('medium'):
                    wealth_bonus = max(wealth_bonus, 0.35)
                else:
                    wealth_bonus = max(wealth_bonus, 0.25)
            elif t.startswith('wisdom'):
                if t.endswith('large'):
                    wisdom_bonus = max(wisdom_bonus, 0.5)
                elif t.endswith('medium'):
                    wisdom_bonus = max(wisdom_bonus, 0.35)
                else:
                    wisdom_bonus = max(wisdom_bonus, 0.25)
            elif t.startswith('swiftness'):
                if t.endswith('large'):
                    swiftness_cdr = max(swiftness_cdr, 0.10)
                elif t.endswith('medium'):
                    swiftness_cdr = max(swiftness_cdr, 0.07)
                else:
                    swiftness_cdr = max(swiftness_cdr, 0.05)
            elif t == 'madness':
                madness_active = True

    # ── Load previous authoritative state from DB ─────────────────────
    try:
        prev_result = execute(
            'SELECT level, exp, gold, unlocked_weapons, last_saved, '
            'area_index, max_area_index, weapon_index, '
            'total_kills, total_gold, total_clicks, skill_levels, momentum_mult, '
            'essences, boss_cores, uber_cores, '
            'hell_tokens, hell_key_unlocked, hell_forge_sp, respec_sp, '
            'total_boss_kills, total_uber_kills, loot_inventory, potions_crafted, '
            'forge_flat_level, forge_pct_level, forge_econ_level, '
            'iron_ore, soul_orb, magic_sulphur '
            'FROM player_state WHERE user_id = ?',
            [user_id],
        )
    except RuntimeError as e:
        if 'FOREIGN KEY' in str(e):
            session.clear()
            return jsonify({'error': 'Not authenticated'}), 401
        raise

    prev_rows = rows_as_dicts(prev_result)
    prev_row  = prev_rows[0] if prev_rows else None

    if prev_row:
        level          = int(prev_row['level'])
        exp            = int(prev_row['exp'])
        gold           = int(prev_row['gold'])
        unlocked_set   = set(json.loads(prev_row.get('unlocked_weapons') or '[0]'))
        weapon_index   = int(prev_row.get('weapon_index',   0) or 0)
        area_index     = int(prev_row.get('area_index',     0) or 0)
        max_area_index = int(prev_row.get('max_area_index', 0) or 0)
        skill_levels   = json.loads(prev_row.get('skill_levels') or '{}')
        momentum_mult  = float(prev_row.get('momentum_mult') or 0)
        total_kills    = int(prev_row.get('total_kills',  0) or 0)
        total_gold_db  = int(prev_row.get('total_gold',   0) or 0)
        total_clicks_db= int(prev_row.get('total_clicks', 0) or 0)
        last_saved     = int(prev_row.get('last_saved') or now)
        db_essences    = json.loads(prev_row.get('essences') or '{}')
        db_boss_cores  = int(prev_row.get('boss_cores', 0) or 0)
        db_uber_cores  = int(prev_row.get('uber_cores', 0) or 0)
        db_hell_tokens   = int(prev_row.get('hell_tokens', 0) or 0)
        db_hell_keys     = int(prev_row.get('hell_key_unlocked', 0) or 0)  # column stores key count
        db_hell_forge_sp = int(prev_row.get('hell_forge_sp', 0) or 0)
        db_respec_sp         = int(prev_row.get('respec_sp', 0) or 0)
        db_forge_flat_level  = int(prev_row.get('forge_flat_level', 0) or 0)
        db_forge_pct_level   = int(prev_row.get('forge_pct_level',  0) or 0)
        db_forge_econ_level  = int(prev_row.get('forge_econ_level', 0) or 0)
        db_iron_ore          = int(prev_row.get('iron_ore',         0) or 0)
        db_soul_orb          = int(prev_row.get('soul_orb',         0) or 0)
        db_magic_sulphur     = int(prev_row.get('magic_sulphur',    0) or 0)
        db_total_boss_kills  = int(prev_row.get('total_boss_kills', 0) or 0)
        db_total_uber_kills  = int(prev_row.get('total_uber_kills', 0) or 0)
        db_loot_inventory    = prev_row.get('loot_inventory') or '[]'
        db_potions_crafted   = int(prev_row.get('potions_crafted', 0) or 0)
    else:
        # New player — first ever save (load endpoint normally creates the row,
        # but handle gracefully in case save fires first)
        level = 1; exp = 0; gold = 0
        unlocked_set = {0}; weapon_index = 0; area_index = 0; max_area_index = 0
        skill_levels = {}; momentum_mult = 0.0
        total_kills = 0; total_gold_db = 0; total_clicks_db = 0
        last_saved = now
        db_essences = {}; db_boss_cores = 0; db_uber_cores = 0
        db_hell_tokens = 0; db_hell_keys = 0; db_hell_forge_sp = 0; db_respec_sp = 0
        db_forge_flat_level = 0; db_forge_pct_level = 0; db_forge_econ_level = 0
        db_iron_ore = 0; db_soul_orb = 0; db_magic_sulphur = 0
        db_total_boss_kills = 0; db_total_uber_kills = 0; db_loot_inventory = '[]'
        db_potions_crafted = 0

    # Capture pre-gain state for client-claim validation later
    prev_gold_for_tolerance    = gold
    prev_total_exp_for_tolerance = _total_exp_for(level) + exp

    # ── Compute time elapsed and click delta ──────────────────────────
    elapsed = min(MAX_OFFLINE_S, max(1, now - last_saved))

    # Cap clicks at the human-achievable maximum (10 clicks/sec with max K5)
    clicks_delta     = max(0, total_clicks_claimed - total_clicks_db)
    effective_clicks = min(clicks_delta, int(elapsed * 10))

    # ── Passive suspicion logging (never blocks the save) ────────────
    # Flag if the client claimed more than 3× the human-possible click rate.
    # The excess is silently discarded above; this is just for visibility.
    _SUSPICIOUS_CLICK_FACTOR = 3
    if clicks_delta > int(elapsed * 10) * _SUSPICIOUS_CLICK_FACTOR:
        username = session.get('username', f'uid:{user_id}')
        note = (f'Suspicious click rate: claimed {clicks_delta} clicks '
                f'in {elapsed}s (cap {int(elapsed * 10)})')
        print(f'[SUSPICIOUS] user_id={user_id} ({username}): {note}', flush=True)
        _log_violation(user_id, username, note, gold, level, now)

    # ── Time-based gains (auto-attack + spells) ───────────────────────
    gold_per_s, exp_per_s, _kps = _compute_offline_rate(
        skill_levels, weapon_index, area_index,
        swiftness_cdr=swiftness_cdr, madness_active=madness_active,
        wealth_bonus=wealth_bonus, wisdom_bonus=wisdom_bonus,
        forge_econ_level=db_forge_econ_level,
        forge_flat_level=db_forge_flat_level,
    )
    time_gold = int(gold_per_s * elapsed)
    time_exp  = int(exp_per_s  * elapsed)

    # Estimate kills from time-based gains (for totalKills leaderboard)
    area_now = _AREAS[min(area_index, len(_AREAS) - 1)]
    b2_now   = int(skill_levels.get('B2', 0))
    exp_per_kill_now = max(1, area_now['exp'] * (1 + 0.05 * b2_now))
    time_kills = (exp_per_s / exp_per_kill_now) * elapsed

    # ── Offline boss/uber kill simulation ────────────────────────────
    # Archer is always active; estimate how many bosses it kills while offline.
    # Fireball/HMM only hit regulars, so archer is the sole offline boss-damage source.
    offline_boss_kills = 0
    offline_uber_kills = 0
    if elapsed > 0:
        _weapon_now = _WEAPONS[min(weapon_index, len(_WEAPONS) - 1)]
        _area_now   = _AREAS[min(area_index,    len(_AREAS)   - 1)]
        _avg_dmg    = (_weapon_now['minDmg'] + _weapon_now['maxDmg']) / 2.0
        _avg_dmg   += _FORGE_FLAT_BONUSES[db_forge_flat_level - 1] if 1 <= db_forge_flat_level <= 10 else 0
        # S1 Sharpshooter: base 1200ms, -100ms/lv, min 200ms
        _arc_cd_s   = max(0.2, (1200 - 100 * int(skill_levels.get('1', 0))) * (1.0 - swiftness_cdr) / 1000.0)
        # S2 Power Bolt: base 100% of avg_dmg, +10%/lv
        _arc_dmg    = _avg_dmg * (1.0 + 0.1 * int(skill_levels.get('2', 0)))
        _arc_dps    = _arc_dmg / _arc_cd_s   # archer damage per second
        _boss_hp    = _area_now['maxHp'] * 10
        _uber_hp    = _area_now['maxHp'] * 20
        _BOSS_RESPAWN_S = 5.0   # conservative respawn gap between boss kills
        # S17 Boss Spawn: +0.5%/lv bonus reduces respawn wait time
        _s17_bonus      = 0.005 * int(skill_levels.get('17', 0))
        _fecon_boss     = (_FORGE_ECON_BONUSES[db_forge_econ_level - 1]['boss']
                          if 1 <= db_forge_econ_level <= 10 else 0.0)
        _respawn_mult   = max(0.1, 1.0 - min(0.9, _s17_bonus + _fecon_boss))
        _boss_kill_time = _boss_hp / max(0.001, _arc_dps)
        _boss_cycle     = _boss_kill_time + _BOSS_RESPAWN_S * _respawn_mult
        offline_boss_kills = max(0, int(elapsed / _boss_cycle))
        _uber_kill_time = _uber_hp / max(0.001, _arc_dps)
        _uber_cycle     = _uber_kill_time + _BOSS_RESPAWN_S * 2 * _respawn_mult
        offline_uber_kills = max(0, int(elapsed / _uber_cycle // 3))  # ubers ~3× rarer

    # Award offline forge materials from boss/uber kills
    # (rates match client-side drop logic; use expected-value math for consistency)
    _BOSS_MAT_CHANCE = 0.03
    _UBER_MAT_CHANCE = 0.05
    _BOSS_CORE_CHANCE = 0.04
    _UBER_CORE_CHANCE = 0.02
    # S15 Material Drop: +1.5%/lv; Forge econ ess bonus also applies
    _s15_mat_mult = 1.0 + 0.015 * int(skill_levels.get('15', 0))
    _fecon_ess    = (_FORGE_ECON_BONUSES[db_forge_econ_level - 1]['ess']
                    if 1 <= db_forge_econ_level <= 10 else 0.0)
    _mat_mult     = _s15_mat_mult + _fecon_ess
    if offline_boss_kills > 0:
        _mat = int(offline_boss_kills * _BOSS_MAT_CHANCE * _mat_mult)
        db_iron_ore      += _mat // 3 + (1 if _mat % 3 >= 1 else 0)
        db_soul_orb      += _mat // 3 + (1 if _mat % 3 >= 2 else 0)
        db_magic_sulphur += _mat // 3
        db_boss_cores    += int(offline_boss_kills * _BOSS_CORE_CHANCE)
    if offline_uber_kills > 0:
        _umat = int(offline_uber_kills * _UBER_MAT_CHANCE * _mat_mult)
        db_iron_ore      += _umat // 3 + (1 if _umat % 3 >= 1 else 0)
        db_soul_orb      += _umat // 3 + (1 if _umat % 3 >= 2 else 0)
        db_magic_sulphur += _umat // 3
        db_boss_cores    += int(offline_uber_kills * _BOSS_CORE_CHANCE)
        db_uber_cores    += int(offline_uber_kills * _UBER_CORE_CHANCE)

    # Award offline hell tokens (skill 18 must be active)
    _lv18 = int(skill_levels.get('18', 0))
    if _lv18 > 0 and (offline_boss_kills + offline_uber_kills) > 0:
        _boss_ht_chance = min(0.50, _lv18 * 0.02)
        _uber_ht_chance = min(0.70, _lv18 * 0.03)
        db_hell_tokens += int(offline_boss_kills * _boss_ht_chance
                              + offline_uber_kills * _uber_ht_chance)

    # ── Click-based gains (manual attacks) ───────────────────────────
    click_gold, click_exp, click_kills = _compute_click_gains(
        skill_levels, weapon_index, area_index, effective_clicks, momentum_mult,
        wealth_bonus=wealth_bonus, wisdom_bonus=wisdom_bonus)

    # ── Apply all gains ───────────────────────────────────────────────
    gold          += time_gold + click_gold
    exp           += time_exp  + click_exp
    total_gold_db += time_gold + click_gold
    total_kills   += int(time_kills + click_kills)
    new_total_clicks = total_clicks_db + effective_clicks

    # momentum_mult is deprecated in v2 (auto-attack removed)
    momentum_mult = 0.0

    # ── Validate essence & core claims server-side ────────────────────
    # Increases are capped at what's earnable from this save's kills.
    # Decreases (crafting) are accepted unconditionally.
    kills_this_save = int(time_kills + click_kills)
    # Accept client-reported boss/uber kill counts (stats only; not used for balance).
    # Accept if monotonically increasing; cap delta at a generous fraction of kills_this_save.
    _claimed_boss = max(0, int(data.get('totalBossKills', 0)))
    _claimed_uber = max(0, int(data.get('totalUberKills', 0)))
    if _claimed_boss > db_total_boss_kills:
        total_boss_kills = db_total_boss_kills + min(_claimed_boss - db_total_boss_kills,
                                                     max(5, int(kills_this_save * 0.4)))
    if _claimed_uber > db_total_uber_kills:
        total_uber_kills = db_total_uber_kills + min(_claimed_uber - db_total_uber_kills,
                                                     max(2, int(kills_this_save * 0.1)))
    # Generous upper bounds: real peak with max B3 (×1.5) on uber (×6) at top tier (12%)
    # works out to ≈1.08 essences per kill.  2.5× gives plenty of headroom.
    _MAX_ESSENCE_PER_KILL = 2.5
    _MAX_BOSS_CORE_RATIO  = 0.15
    _MAX_UBER_CORE_RATIO  = 0.08

    validated_essences: dict = {}
    if isinstance(essences_raw, dict):
        for etype in ('green', 'blue', 'yellow', 'red'):
            db_val  = int(db_essences.get(etype, 0) or 0)
            claimed = max(0, int(essences_raw.get(etype, 0) or 0))
            if claimed <= db_val:
                validated_essences[etype] = claimed          # spend/no-change — trust
            else:
                delta     = claimed - db_val
                max_delta = int(kills_this_save * _MAX_ESSENCE_PER_KILL) + 1
                validated_essences[etype] = db_val + min(delta, max_delta)

    # Pre-pass: total material/core spending queued as forgeSlot actions.
    # The client (forge.js _spend()) deducts these optimistically before calling
    # saveNow, so the payload already has the post-forge counts.  We add the
    # expected costs BACK before the validation below so the action processor
    # later sees the correct pre-forge balance and doesn't double-deduct.
    _pending_ore_cost     = 0
    _pending_orb_cost     = 0
    _pending_sulphur_cost = 0
    _pending_boss_cost    = 0
    _pending_uber_cost    = 0
    _ffl = db_forge_flat_level
    _fpl = db_forge_pct_level
    _fel = db_forge_econ_level
    for _a in actions:
        if not isinstance(_a, dict) or _a.get('type') != 'forgeSlot':
            continue
        _slot   = str(_a.get('slot', ''))
        _new_lv = int(_a.get('level', 0))
        if _slot == 'flat':
            _cur = _ffl; _mat_costs = _FORGE_FLAT_MAT_COSTS
        elif _slot == 'pct':
            _cur = _fpl; _mat_costs = _FORGE_PCT_MAT_COSTS
        elif _slot == 'econ':
            _cur = _fel; _mat_costs = _FORGE_ECON_MAT_COSTS
        else:
            continue
        if _new_lv != _cur + 1 or _cur >= 10:
            continue
        _mat = _mat_costs[_cur]
        _c   = _FORGE_LEVEL_COSTS[_cur]
        if _slot == 'flat':
            _pending_ore_cost    += _mat; _ffl += 1
        elif _slot == 'pct':
            _pending_orb_cost    += _mat; _fpl += 1
        else:
            _pending_sulphur_cost += _mat; _fel += 1
        _pending_boss_cost += _c['bossCores']
        _pending_uber_cost += max(0, _c['uberCores'])
    # Also pre-pass for hell token spending (forgeHellKey / buyHellForgeSp)
    _pending_hell_token_cost = 0
    _hfsp_count = db_hell_forge_sp
    for _a in actions:
        if not isinstance(_a, dict): continue
        if _a.get('type') == 'forgeHellKey':
            _pending_hell_token_cost += 3
        elif _a.get('type') == 'buyHellForgeSp':
            if _hfsp_count < 5:
                _pending_hell_token_cost += _hfsp_count + 1
                _hfsp_count += 1
    # Restore the optimistic client deductions so validation sees pre-forge state.
    boss_cores += _pending_boss_cost
    uber_cores += _pending_uber_cost

    # Forge material validation — only drop from boss/uber kills at low calibrated rate
    _MAX_MAT_RATIO = 0.05  # real 5% progression rate
    iron_ore_claimed      = max(0, int(data.get('ironOre',      0))) + _pending_ore_cost
    soul_orb_claimed      = max(0, int(data.get('soulOrb',      0))) + _pending_orb_cost
    magic_sulphur_claimed = max(0, int(data.get('magicSulphur', 0))) + _pending_sulphur_cost
    if iron_ore_claimed > db_iron_ore:
        iron_ore = db_iron_ore + min(iron_ore_claimed - db_iron_ore, max(1, int(kills_this_save * _MAX_MAT_RATIO)))
    else:
        iron_ore = iron_ore_claimed
    if soul_orb_claimed > db_soul_orb:
        soul_orb = db_soul_orb + min(soul_orb_claimed - db_soul_orb, max(1, int(kills_this_save * _MAX_MAT_RATIO)))
    else:
        soul_orb = soul_orb_claimed
    if magic_sulphur_claimed > db_magic_sulphur:
        magic_sulphur = db_magic_sulphur + min(magic_sulphur_claimed - db_magic_sulphur, max(1, int(kills_this_save * _MAX_MAT_RATIO)))
    else:
        magic_sulphur = magic_sulphur_claimed

    # Forge levels — start from DB; can only advance via forgeSlot actions
    forge_flat_level = db_forge_flat_level
    forge_pct_level  = db_forge_pct_level
    forge_econ_level = db_forge_econ_level

    validated_boss_cores = boss_cores
    if boss_cores > db_boss_cores:
        max_delta = int(kills_this_save * _MAX_BOSS_CORE_RATIO) + 1
        validated_boss_cores = db_boss_cores + min(boss_cores - db_boss_cores, max_delta)

    validated_uber_cores = uber_cores
    if uber_cores > db_uber_cores:
        max_delta = int(kills_this_save * _MAX_UBER_CORE_RATIO) + 1
        validated_uber_cores = db_uber_cores + min(uber_cores - db_uber_cores, max_delta)

    essences_json = json.dumps(validated_essences)
    boss_cores    = validated_boss_cores
    uber_cores    = validated_uber_cores

    # Hell tokens: earned from boss/uber kills via skill 18
    # Restore tokens the client already deducted via forgeHellKey/buyHellForgeSp actions
    hell_tokens_claimed = max(0, int(data.get('hellTokens', 0))) + _pending_hell_token_cost
    _MAX_HELL_TOKEN_RATIO = 0.10
    if hell_tokens_claimed > db_hell_tokens:
        max_ht_delta = int(kills_this_save * _MAX_HELL_TOKEN_RATIO) + 1
        hell_tokens = db_hell_tokens + min(hell_tokens_claimed - db_hell_tokens, max_ht_delta)
    else:
        hell_tokens = hell_tokens_claimed
    hell_keys     = db_hell_keys
    hell_forge_sp = db_hell_forge_sp
    respec_sp         = db_respec_sp
    total_boss_kills  = db_total_boss_kills
    total_uber_kills  = db_total_uber_kills

    # ── Process queued actions in order ──────────────────────────────
    purchase_cost = 0   # track total gold spent so tolerance bound can exclude it
    for raw_action in actions:
        if not isinstance(raw_action, dict):
            continue
        atype = str(raw_action.get('type', ''))

        if atype == 'buyWeapon':
            try:
                idx = int(raw_action['index'])
            except (KeyError, ValueError, TypeError):
                continue
            if 0 <= idx < len(_WEAPONS) and idx not in unlocked_set:
                w = _WEAPONS[idx]
                if level >= w['level'] and gold >= w['cost']:
                    gold -= w['cost']
                    purchase_cost += w['cost']
                    unlocked_set.add(idx)

        elif atype == 'buyArea':
            try:
                idx = int(raw_action['index'])
            except (KeyError, ValueError, TypeError):
                continue
            if idx == max_area_index + 1 and 0 <= idx < len(_AREAS):
                area_info = _AREAS[idx]
                # Other Dimension (index 17) requires the Hell Key
                if idx == 17 and hell_keys < 1:
                    continue
                if level >= area_info['minLevel'] and gold >= area_info['cost']:
                    gold -= area_info['cost']
                    purchase_cost += area_info['cost']
                    max_area_index = idx
                    area_index     = idx

        elif atype == 'upgradeSkill':
            try:
                sid = str(raw_action['id'])
            except (KeyError, ValueError, TypeError):
                continue
            if sid not in _NEW_SKILLS:
                continue
            if not _graph_reachable(skill_levels, sid):
                continue
            cur_lvl = int(skill_levels.get(sid, 0))
            if cur_lvl >= 10:
                continue
            total_sp_spent = sum(
                int(v) for k, v in skill_levels.items() if k in _NEW_SKILLS
            )
            sp_avail = _sp_earned(level) + hell_forge_sp + respec_sp - total_sp_spent
            if sp_avail <= 0:
                continue
            if respec_sp > 0:
                respec_sp -= 1
            else:
                cost = _sp_gold_cost(total_sp_spent)
                if gold < cost:
                    continue
                gold -= cost
                purchase_cost += cost
            skill_levels[sid] = cur_lvl + 1

        elif atype == 'unallocateSkill':
            try:
                sid = str(raw_action['id'])
            except (KeyError, ValueError, TypeError):
                continue
            if sid not in _NEW_SKILLS:
                continue
            cur_lvl = int(skill_levels.get(sid, 0))
            if cur_lvl <= 0:
                continue
            if not _can_unallocate(skill_levels, sid):
                continue
            if level <= 30:    fee = level * 20
            elif level <= 80:  fee = level * 25
            elif level <= 150: fee = level * 50
            elif level <= 250: fee = level * 75
            else:              fee = level * 100
            if gold < fee:
                continue
            gold -= fee
            purchase_cost += fee
            new_lv = cur_lvl - 1
            if new_lv <= 0:
                skill_levels.pop(sid, None)
            else:
                skill_levels[sid] = new_lv
            respec_sp += 1

        elif atype == 'forgeHellKey':
            if level < 100:
                continue  # level 100 required
            if hell_tokens < 3:
                continue
            hell_tokens -= 3
            hell_keys += 1

        elif atype == 'buyHellForgeSp':
            if hell_forge_sp >= 5:
                continue  # maxed
            token_cost = hell_forge_sp + 1  # costs 1,2,3,4,5 tokens for SP 1-5
            if hell_tokens < token_cost:
                continue
            total_sp_spent = sum(
                int(v) for k, v in skill_levels.items() if k in _NEW_SKILLS
            )
            gold_cost = _sp_gold_cost(total_sp_spent + hell_forge_sp)
            if gold < gold_cost:
                continue
            hell_tokens -= token_cost
            gold -= gold_cost
            purchase_cost += gold_cost
            hell_forge_sp += 1

        elif atype == 'forgeSlot':
            slot  = str(raw_action.get('slot', ''))
            new_lv = int(raw_action.get('level', 0))
            if slot == 'flat':
                cur = forge_flat_level
                mat_costs = _FORGE_FLAT_MAT_COSTS
            elif slot == 'pct':
                cur = forge_pct_level
                mat_costs = _FORGE_PCT_MAT_COSTS
            elif slot == 'econ':
                cur = forge_econ_level
                mat_costs = _FORGE_ECON_MAT_COSTS
            else:
                continue
            if new_lv != cur + 1 or cur >= 10:
                continue
            c = _FORGE_LEVEL_COSTS[cur]
            mat_cost = mat_costs[cur]
            # Validate costs
            if slot == 'flat'  and iron_ore      < mat_cost: continue
            if slot == 'pct'   and soul_orb      < mat_cost: continue
            if slot == 'econ'  and magic_sulphur < mat_cost: continue
            if boss_cores < c['bossCores']: continue
            if c['uberCores'] > 0 and uber_cores < c['uberCores']: continue
            if gold < c['gold']: continue
            # Apply
            if slot == 'flat':
                iron_ore      -= mat_cost
                forge_flat_level = new_lv
            elif slot == 'pct':
                soul_orb      -= mat_cost
                forge_pct_level  = new_lv
            else:
                magic_sulphur -= mat_cost
                forge_econ_level = new_lv
            boss_cores -= c['bossCores']
            uber_cores -= max(0, c['uberCores'])
            gold       -= c['gold']


    # ── Accept client's claimed weapon/area index (validate against state) ──
    if weapon_index_claimed in unlocked_set:
        weapon_index = weapon_index_claimed
    if 0 <= area_index_claimed <= max_area_index:
        area_index = area_index_claimed

    # ── Accept client-reported gold / exp if within tolerance ────────────
    # The server model omits K9 instakill, K11 purge, K3 AoE, and the
    # double-damage buff — so it can underestimate by 3–7× for skilled
    # builds.  We accept the client's higher value if it doesn't exceed
    # GAIN_TOLERANCE × the server's computed net gain, writing it to the
    # DB so page reloads don't wipe legitimate session progress.
    _server_gold_gain = max(0, time_gold + click_gold)
    _server_exp_gain  = max(0, time_exp  + click_exp)

    _claimed_gold      = max(0, int(data.get('gold', gold)))
    _claimed_level     = max(1, int(data.get('level', level)))
    _claimed_exp       = max(0, int(data.get('exp', exp)))
    _claimed_exp_total = _total_exp_for(_claimed_level) + _claimed_exp

    _gold_ceiling      = prev_gold_for_tolerance + int(_server_gold_gain * GAIN_TOLERANCE) - purchase_cost
    _exp_total_ceiling = prev_total_exp_for_tolerance + int(_server_exp_gain * GAIN_TOLERANCE)

    # Loot items (exp gems, gold pouches) give instant gains client-side.
    # Server caps these to the theoretical maximum achievable via stack limits × item values:
    #   Gold: gold_pouch(100L×5) + lg_gold(500L×5) + ult_gold(1000L×5) + ult_gold_pouch(1000L×5) = 13000×level
    #   Exp : exp_gem(0.15×5) + lg_exp(0.30×5) + ult_exp(0.75×5) + ult_exp_gem(0.75×5) = 9.75× one level's XP
    # This closes the exploit where a client could send inflated lootGoldGained/lootExpGained
    # values to bypass the GAIN_TOLERANCE ceiling.
    _max_loot_gold = 13_000 * level
    _max_loot_exp  = int(10.0 * _exp_for_level(level))
    loot_gold_gained = max(0, min(int(data.get('lootGoldGained', 0)), _max_loot_gold))
    loot_exp_gained  = max(0, min(int(data.get('lootExpGained',  0)), _max_loot_exp))
    _raw_loot_gold = max(0, int(data.get('lootGoldGained', 0)))
    _raw_loot_exp  = max(0, int(data.get('lootExpGained',  0)))
    if _raw_loot_gold > _max_loot_gold or _raw_loot_exp > _max_loot_exp:
        _uname = session.get('username', f'uid:{user_id}')
        _note = (f'Loot gain overflow: goldClaim={_raw_loot_gold} (cap {_max_loot_gold}), '
                 f'expClaim={_raw_loot_exp} (cap {_max_loot_exp})')
        print(f'[CHEAT] {_uname}: {_note}', flush=True)
        _log_violation(user_id, _uname, _note, gold, level, now)
    _gold_ceiling      += loot_gold_gained
    _exp_total_ceiling += loot_exp_gained

    _server_exp_total  = _total_exp_for(level) + exp

    # Gold: use whichever is larger (server or client) within the ceiling
    if gold <= _claimed_gold <= _gold_ceiling:
        gold = _claimed_gold
    elif _claimed_gold > _gold_ceiling:
        _uname = session.get('username', f'uid:{user_id}')
        print(
            f'[tolerance] gold claim refused for {_uname}: '
            f'claimed {_claimed_gold} ceiling {_gold_ceiling} '
            f'(prev {prev_gold_for_tolerance} + server_gain {_server_gold_gain}×{GAIN_TOLERANCE} - purchase {purchase_cost})',
            flush=True,
        )

    # Exp: use client value if above server estimate but below ceiling
    if _server_exp_total <= _claimed_exp_total <= _exp_total_ceiling:
        remaining = _claimed_exp_total
        level = 1
        while remaining >= _exp_for_level(level):
            remaining -= _exp_for_level(level)
            level += 1
        exp = remaining

    # ── Normalise level-ups ───────────────────────────────────────────
    while exp >= _exp_for_level(level):
        exp   -= _exp_for_level(level)
        level += 1
    gold = max(0, gold)

    # ── Accept loot inventory from client (trust, cap at 200 items total) ─
    loot_inventory_raw = data.get('lootInventory', [])
    if isinstance(loot_inventory_raw, list):
        # Clamp individual counts to 1-99
        validated_loot = []
        total_slots = 0
        for slot in loot_inventory_raw:
            if not isinstance(slot, dict): continue
            if total_slots >= 200: break
            slot_id = str(slot.get('id', ''))[:32]
            slot_count = max(1, min(99, int(slot.get('count', 1))))
            if slot_id:
                validated_loot.append({'id': slot_id, 'label': str(slot.get('label',''))[:64],
                                       'sprite': slot.get('sprite'), 'count': slot_count})
                total_slots += 1
        loot_inventory_json = json.dumps(validated_loot)
    else:
        loot_inventory_json = db_loot_inventory

    # ── Accept potions_crafted from client (monotonically increasing only) ──
    potions_crafted_claimed = max(0, int(data.get('potionsCrafted', 0)))
    potions_crafted = max(db_potions_crafted, potions_crafted_claimed)

    # ── Accept achievements from client ──────────────────────────────
    achievements_raw = data.get('achievements', [])
    if isinstance(achievements_raw, list):
        achievements_json = json.dumps([str(a)[:64] for a in achievements_raw[:50]])
    else:
        achievements_json = '[]'

    # ── Write authoritative state to DB ──────────────────────────────
    unlocked_list     = sorted(unlocked_set)
    unlocked_json     = json.dumps(unlocked_list)
    skill_levels_json = json.dumps(skill_levels)

    try:
        execute(
            """
            INSERT INTO player_state
                (user_id, level, exp, gold, weapon_index, unlocked_weapons,
                 area_index, max_area_index, skill_levels, essences, settings,
                 boss_cores, uber_cores, total_kills, total_gold, total_clicks,
                 potions, momentum_mult, last_saved,
                 hell_tokens, hell_key_unlocked, hell_forge_sp, respec_sp,
                 total_boss_kills, total_uber_kills, loot_inventory, achievements,
                 forge_flat_level, forge_pct_level, forge_econ_level,
                 iron_ore, soul_orb, magic_sulphur, potions_crafted)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(user_id) DO UPDATE SET
                level            = excluded.level,
                exp              = excluded.exp,
                gold             = excluded.gold,
                weapon_index     = excluded.weapon_index,
                unlocked_weapons = excluded.unlocked_weapons,
                area_index       = excluded.area_index,
                max_area_index   = excluded.max_area_index,
                skill_levels     = excluded.skill_levels,
                essences         = excluded.essences,
                settings         = excluded.settings,
                boss_cores       = excluded.boss_cores,
                uber_cores       = excluded.uber_cores,
                total_kills      = excluded.total_kills,
                total_gold       = excluded.total_gold,
                total_clicks     = excluded.total_clicks,
                potions          = excluded.potions,
                momentum_mult    = excluded.momentum_mult,
                last_saved       = excluded.last_saved,
                hell_tokens      = excluded.hell_tokens,
                hell_key_unlocked= excluded.hell_key_unlocked,
                hell_forge_sp    = excluded.hell_forge_sp,
                respec_sp        = excluded.respec_sp,
                total_boss_kills  = excluded.total_boss_kills,
                total_uber_kills  = excluded.total_uber_kills,
                loot_inventory    = excluded.loot_inventory,
                achievements      = excluded.achievements,
                forge_flat_level  = excluded.forge_flat_level,
                forge_pct_level   = excluded.forge_pct_level,
                forge_econ_level  = excluded.forge_econ_level,
                iron_ore          = excluded.iron_ore,
                soul_orb          = excluded.soul_orb,
                magic_sulphur     = excluded.magic_sulphur,
                potions_crafted   = excluded.potions_crafted
            """,
            [user_id, level, exp, gold, weapon_index, unlocked_json,
             area_index, max_area_index, skill_levels_json, essences_json, settings_json,
             boss_cores, uber_cores, total_kills, total_gold_db, new_total_clicks,
             potions_json, momentum_mult, now,
             hell_tokens, hell_keys, hell_forge_sp, respec_sp,
             total_boss_kills, total_uber_kills, loot_inventory_json, achievements_json,
             forge_flat_level, forge_pct_level, forge_econ_level,
             iron_ore, soul_orb, magic_sulphur, potions_crafted],
        )
    except RuntimeError as e:
        err_str  = str(e)
        username = session.get('username', f'uid:{user_id}')
        print(f'[save] player={username} FAILED: {err_str}', flush=True)
        if 'FOREIGN KEY' in err_str:
            session.clear()
            return jsonify({'error': 'Not authenticated'}), 401
        return jsonify({'error': 'Save temporarily unavailable — please try again'}), 503

    _last_save[user_id] = now

    # ── Return authoritative state so client can snap to it ──────────
    return jsonify({
        'ok': True,
        'state': {
            'level':           level,
            'exp':             exp,
            'gold':            gold,
            'weaponIndex':     weapon_index,
            'unlockedWeapons': unlocked_list,
            'areaIndex':       area_index,
            'maxAreaIndex':    max_area_index,
            'skillLevels':     skill_levels,
            'momentumMult':    momentum_mult,
            'settings':        settings_obj if isinstance(settings_obj, dict) else {},
            'essences':        validated_essences,
            'bossCores':       boss_cores,
            'uberCores':       uber_cores,
            'totalKills':      total_kills,
            'totalGold':       total_gold_db,
            'totalClicks':     new_total_clicks,
            'hellTokens':      hell_tokens,
            'hellKeys':    hell_keys,
            'hellForgeSp': hell_forge_sp,
            'respecSp':        respec_sp,
            'totalBossKills':  total_boss_kills,
            'totalUberKills':  total_uber_kills,
            'lootInventory':   json.loads(loot_inventory_json),
            'achievements':    json.loads(achievements_json),
            'forgeFlatLevel':  forge_flat_level,
            'forgePctLevel':   forge_pct_level,
            'forgeEconLevel':  forge_econ_level,
            'ironOre':         iron_ore,
            'soulOrb':         soul_orb,
            'magicSulphur':    magic_sulphur,
            'potionsCrafted':  potions_crafted,
        },
    })


# Deprecated old API route; new hell forge uses action queue through /api/save
# @game_bp.route('/api/forge-hell-key', methods=['POST'])
# def forge_hell_key(): ... (removed)


@game_bp.route('/api/reset', methods=['POST'])
def reset():
    if 'user_id' not in session:
        return jsonify({'error': 'Not authenticated'}), 401
    user_id = session['user_id']
    execute(
        """UPDATE player_state SET level=1, exp=0, gold=0,
           weapon_index=0, unlocked_weapons='[0]',
           area_index=0, max_area_index=0, skill_levels='{}', essences='{}',
           boss_cores=0, uber_cores=0, total_kills=0, total_gold=0, total_clicks=0,
           potions='{}', momentum_mult=0,
           last_saved=?
           WHERE user_id=?""",
        [int(time.time()), user_id],
    )
    return jsonify({'ok': True})


@game_bp.route('/api/scoreboard')
def scoreboard():
    """Return top-50 ladder players sorted by level, total_gold, total_kills, or total_clicks."""
    allowed = {'level', 'total_gold', 'total_kills', 'total_clicks'}
    sort_by = request.args.get('sort', 'level')
    if sort_by not in allowed:
        sort_by = 'level'

    result = execute(
        f"""
        SELECT u.username, ps.level, ps.total_gold, ps.total_kills, ps.total_clicks
        FROM player_state ps
        JOIN users u ON u.id = ps.user_id
        WHERE COALESCE(u.ladder, 1) = 1
        ORDER BY ps.{sort_by} DESC
        LIMIT 50
        """
    )
    rows = rows_as_dicts(result)
    return jsonify({'rows': [
        {
            'username':     r['username'],
            'level':        int(r.get('level',        0) or 0),
            'total_gold':   int(r.get('total_gold',   0) or 0),
            'total_kills':  int(r.get('total_kills',  0) or 0),
            'total_clicks': int(r.get('total_clicks', 0) or 0),
        }
        for r in rows
    ]})


@game_bp.route('/api/announcements')
def get_announcements():
    """Return all announcements newest-first, plus the user's last-seen ID."""
    result = execute("SELECT id, created_at, title, body FROM announcements ORDER BY id DESC")
    rows   = rows_as_dicts(result)

    last_seen = 0
    if 'user_id' in session:
        ps = execute(
            "SELECT last_seen_announcement FROM player_state WHERE user_id = ?",
            [session['user_id']],
        )
        ps_rows = rows_as_dicts(ps)
        if ps_rows:
            last_seen = int(ps_rows[0].get('last_seen_announcement') or 0)

    return jsonify({
        'lastSeen': last_seen,
        'items': [
            {
                'id':        int(r['id']),
                'createdAt': int(r['created_at']),
                'title':     r['title'],
                'body':      r['body'],
            }
            for r in rows
        ],
    })


@game_bp.route('/api/announcements/seen', methods=['POST'])
def mark_announcements_seen():
    """Mark the newest announcement as seen for this user."""
    if 'user_id' not in session:
        return jsonify({'ok': True})  # not logged in — ignore silently
    data      = request.get_json(force=True) or {}
    newest_id = int(data.get('id', 0))
    execute(
        "UPDATE player_state SET last_seen_announcement = ? WHERE user_id = ?",
        [newest_id, session['user_id']],
    )
    return jsonify({'ok': True})


@game_bp.route('/api/load')
def load():
    if 'user_id' not in session:
        return jsonify({'error': 'Not authenticated'}), 401

    result = execute(
        'SELECT * FROM player_state WHERE user_id = ?',
        [session['user_id']]
    )
    rows = rows_as_dicts(result)
    if not rows:
        return jsonify({
            'level': 1, 'exp': 0, 'gold': 0,
            'weaponIndex': 0, 'unlockedWeapons': [0],
            'areaIndex': 0, 'maxAreaIndex': 0,
            'skillLevels': {}, 'essences': {}, 'momentumMult': 0,
            'offlineGold': 0, 'offlineExp': 0, 'offlineSeconds': 0,
        })

    row          = rows[0]
    now          = int(time.time())
    last_saved   = int(row.get('last_saved') or now)
    elapsed_s    = min(MAX_OFFLINE_S, max(0, now - last_saved))
    skill_levels = json.loads(row.get('skill_levels') or '{}')
    w_index      = int(row.get('weapon_index', 0) or 0)
    area_index   = int(row.get('area_index',   0) or 0)

    # Migration: if skill_levels has old v1 letter keys, refund gold and reset
    skill_tree_version = int(row.get('skill_tree_version', 0) or 0)
    needs_old_keys = any(any(c.isalpha() for c in str(k)) for k in skill_levels)
    migration_refund = 0
    if needs_old_keys:
        migration_refund = _old_skill_refund(skill_levels)

    if skill_tree_version < 2 or needs_old_keys:
        # New tree launch: reset old skill allocations and grant them as respec points.
        points_refund = sum(
            int(v) for v in skill_levels.values()
            if isinstance(v, (int, str)) and str(v).isdigit()
        )
        # Preserve existing respec_sp and add refunded points.
        new_respec_sp = int(row.get('respec_sp', 0) or 0) + points_refund
        skill_levels = {}
        execute(
            'UPDATE player_state SET skill_levels=?, respec_sp=?, skill_tree_version=? WHERE user_id=?',
            [json.dumps(skill_levels), new_respec_sp, 2, session['user_id']]
        )
        row['respec_sp'] = new_respec_sp
        row['skill_tree_version'] = 2

    # Compute offline gains server-side using the server's trusted clock
    offline_gold     = 0
    offline_exp      = 0
    offline_essences = {}
    if elapsed_s > 10:
        gps, eps, kps = _compute_offline_rate(skill_levels, w_index, area_index,
            forge_econ_level=int(row.get('forge_econ_level', 0) or 0),
            forge_flat_level=int(row.get('forge_flat_level', 0) or 0))
        offline_gold  = int(gps * elapsed_s)
        offline_exp   = int(eps * elapsed_s)
        offline_kills = kps * elapsed_s
        if offline_kills > 0 and area_index < len(_OFFLINE_ESSENCE_TIERS):
            tier = _OFFLINE_ESSENCE_TIERS[area_index]
            expected_ess = offline_kills * tier[0]
            offline_essences = {}
            for key, prob in zip(('green', 'blue', 'yellow', 'red'), tier[1]):
                val = int(expected_ess * prob)
                if val > 0:
                    offline_essences[key] = val

    # ── Offline boss/uber kill simulation (mirrors save() logic) ─────
    offline_boss_cores    = 0
    offline_uber_cores    = 0
    offline_iron_ore      = 0
    offline_soul_orb      = 0
    offline_magic_sulphur = 0
    offline_hell_tokens   = 0
    if elapsed_s > 10:
        # Archer is always active — no skill gate needed
        _weapon_now = _WEAPONS[min(w_index, len(_WEAPONS) - 1)]
        _area_now   = _AREAS[min(area_index, len(_AREAS) - 1)]
        _avg_dmg    = (_weapon_now['minDmg'] + _weapon_now['maxDmg']) / 2.0
        _ld_ffl     = int(row.get('forge_flat_level', 0) or 0)
        _avg_dmg   += _FORGE_FLAT_BONUSES[_ld_ffl - 1] if 1 <= _ld_ffl <= 10 else 0
        # S1 Sharpshooter: base 1200ms, -100ms/lv, min 200ms
        _arc_cd_s   = max(0.2, (1200 - 100 * int(skill_levels.get('1', 0))) / 1000.0)
        # S2 Power Bolt: base 100% of avg_dmg, +10%/lv
        _arc_dmg    = _avg_dmg * (1.0 + 0.1 * int(skill_levels.get('2', 0)))
        _arc_dps    = _arc_dmg / _arc_cd_s
        _boss_hp    = _area_now['maxHp'] * 10
        _uber_hp    = _area_now['maxHp'] * 20
        # S17 Boss Spawn bonus + forge econ boss bonus reduce effective respawn
        _ld_s17_bonus   = 0.005 * int(skill_levels.get('17', 0))
        _ld_econ_lv     = int(row.get('forge_econ_level', 0) or 0)
        _ld_fecon_boss  = (_FORGE_ECON_BONUSES[_ld_econ_lv - 1]['boss']
                          if 1 <= _ld_econ_lv <= 10 else 0.0)
        _ld_respawn_mult = max(0.1, 1.0 - min(0.9, _ld_s17_bonus + _ld_fecon_boss))
        _boss_cycle = _boss_hp / max(0.001, _arc_dps) + 5.0 * _ld_respawn_mult
        _uber_cycle = _uber_hp / max(0.001, _arc_dps) + 10.0 * _ld_respawn_mult
        offline_boss_kills_ld = max(0, int(elapsed_s / _boss_cycle))
        offline_uber_kills_ld = max(0, int(elapsed_s / _uber_cycle // 3))
        _BOSS_MAT_CHANCE  = 0.03
        _UBER_MAT_CHANCE  = 0.05
        _BOSS_CORE_CHANCE = 0.04
        _UBER_CORE_CHANCE = 0.02
        # S15 Material Drop + forge econ ess bonus
        _ld_s15_mult  = 1.0 + 0.015 * int(skill_levels.get('15', 0))
        _ld_fecon_ess = (_FORGE_ECON_BONUSES[_ld_econ_lv - 1]['ess']
                        if 1 <= _ld_econ_lv <= 10 else 0.0)
        _ld_mat_mult  = _ld_s15_mult + _ld_fecon_ess
        if offline_boss_kills_ld > 0:
            _mat = int(offline_boss_kills_ld * _BOSS_MAT_CHANCE * _ld_mat_mult)
            offline_iron_ore      += _mat // 3 + (1 if _mat % 3 >= 1 else 0)
            offline_soul_orb      += _mat // 3 + (1 if _mat % 3 >= 2 else 0)
            offline_magic_sulphur += _mat // 3
            offline_boss_cores    += int(offline_boss_kills_ld * _BOSS_CORE_CHANCE)
        if offline_uber_kills_ld > 0:
            _umat = int(offline_uber_kills_ld * _UBER_MAT_CHANCE * _ld_mat_mult)
            offline_iron_ore      += _umat // 3 + (1 if _umat % 3 >= 1 else 0)
            offline_soul_orb      += _umat // 3 + (1 if _umat % 3 >= 2 else 0)
            offline_magic_sulphur += _umat // 3
            offline_boss_cores    += int(offline_uber_kills_ld * _BOSS_CORE_CHANCE)
            offline_uber_cores    += int(offline_uber_kills_ld * _UBER_CORE_CHANCE)
        _lv18 = int(skill_levels.get('18', 0))
        if _lv18 > 0 and (offline_boss_kills_ld + offline_uber_kills_ld) > 0:
            _boss_ht = min(0.50, _lv18 * 0.02)
            _uber_ht = min(0.70, _lv18 * 0.03)
            offline_hell_tokens += int(offline_boss_kills_ld * _boss_ht
                                       + offline_uber_kills_ld * _uber_ht)

    # Apply offline gains directly to the DB now so the next save()
    # sees the updated prev_state and doesn't re-validate them as fresh gains.
    has_boss_loot = (offline_boss_cores + offline_uber_cores + offline_iron_ore
                     + offline_soul_orb + offline_magic_sulphur + offline_hell_tokens) > 0
    if offline_gold > 0 or offline_exp > 0 or needs_old_keys or offline_essences or has_boss_loot:
        new_gold = int(row['gold']) + offline_gold + migration_refund
        sk_json  = json.dumps(skill_levels)
        # Compute new level+exp after offline exp
        new_level = int(row['level'])
        new_exp   = int(row['exp']) + offline_exp
        while new_exp >= _exp_for_level(new_level):
            new_exp   -= _exp_for_level(new_level)
            new_level += 1
        # Apply offline essence deltas
        db_ess = json.loads(row.get('essences') or '{}')
        for k, v in offline_essences.items():
            db_ess[k] = int(db_ess.get(k, 0) or 0) + v
        new_ess_json  = json.dumps(db_ess)
        new_boss_cores = int(row.get('boss_cores',    0) or 0) + offline_boss_cores
        new_uber_cores = int(row.get('uber_cores',    0) or 0) + offline_uber_cores
        new_iron_ore   = int(row.get('iron_ore',      0) or 0) + offline_iron_ore
        new_soul_orb   = int(row.get('soul_orb',      0) or 0) + offline_soul_orb
        new_mag_sulph  = int(row.get('magic_sulphur', 0) or 0) + offline_magic_sulphur
        new_hell_tok   = int(row.get('hell_tokens',   0) or 0) + offline_hell_tokens
        execute(
            'UPDATE player_state SET gold=?, level=?, exp=?, skill_levels=?, essences=?,'
            ' boss_cores=?, uber_cores=?, iron_ore=?, soul_orb=?, magic_sulphur=?,'
            ' hell_tokens=?, last_saved=? WHERE user_id=?',
            [new_gold, new_level, new_exp, sk_json, new_ess_json,
             new_boss_cores, new_uber_cores, new_iron_ore, new_soul_orb, new_mag_sulph,
             new_hell_tok, now, session['user_id']],
        )
    else:
        # No gains (no auto-attack or very short gap) — still reset last_saved so
        # the next load() starts the offline clock from now rather than from a
        # potentially stale timestamp.
        execute(
            'UPDATE player_state SET last_saved=? WHERE user_id=?',
            [now, session['user_id']],
        )
    # Reset last_save rate-limiter so the immediate post-load save goes through
    _last_save.pop(session['user_id'], None)

    return jsonify({
        'level':           int(row['level']),
        'exp':             int(row['exp']),
        'gold':            int(row['gold']),
        'weaponIndex':     w_index,
        'unlockedWeapons': json.loads(row['unlocked_weapons']),
        'areaIndex':       area_index,
        'maxAreaIndex':    int(row.get('max_area_index', 0) or 0),
        'skillLevels':     skill_levels,
        'momentumMult':    float(row.get('momentum_mult') or 0),
        'settings':        json.loads(row.get('settings') or '{}'),
        'essences':        json.loads(row.get('essences') or '{}'),
        'bossCores':       int(row.get('boss_cores',  0) or 0),
        'uberCores':       int(row.get('uber_cores',  0) or 0),
        'totalKills':      int(row.get('total_kills',  0) or 0),
        'totalGold':       int(row.get('total_gold',   0) or 0),
        'totalClicks':     int(row.get('total_clicks', 0) or 0),
        'potions':         json.loads(row.get('potions') or '{}'),
        'hellTokens':      int(row.get('hell_tokens', 0) or 0),
        'hellKeys': int(row.get('hell_key_unlocked', 0) or 0),
        'hellForgeSp':     int(row.get('hell_forge_sp', 0) or 0),
        'respecSp':        int(row.get('respec_sp', 0) or 0),
        'totalBossKills':  int(row.get('total_boss_kills', 0) or 0),
        'totalUberKills':  int(row.get('total_uber_kills', 0) or 0),
        'lootInventory':   json.loads(row.get('loot_inventory') or '[]'),
        'achievements':    json.loads(row.get('achievements') or '[]'),
        'ladder':          session.get('ladder', 1),
        'offlineGold':        offline_gold,
        'offlineExp':         offline_exp,
        'offlineSeconds':     elapsed_s,
        'offlineEssences':    offline_essences,
        'offlineBossCores':   offline_boss_cores,
        'offlineUberCores':   offline_uber_cores,
        'offlineIronOre':     offline_iron_ore,
        'offlineSoulOrb':     offline_soul_orb,
        'offlineMagicSulphur':offline_magic_sulphur,
        'offlineHellTokens':  offline_hell_tokens,
        'forgeFlatLevel':  int(row.get('forge_flat_level', 0) or 0),
        'forgePctLevel':   int(row.get('forge_pct_level',  0) or 0),
        'forgeEconLevel':  int(row.get('forge_econ_level', 0) or 0),
        'ironOre':         int(row.get('iron_ore',         0) or 0),
        'soulOrb':         int(row.get('soul_orb',         0) or 0),
        'magicSulphur':    int(row.get('magic_sulphur',    0) or 0),
        'potionsCrafted':  int(row.get('potions_crafted',  0) or 0),
        'hourlyClaimedAt': int(row.get('hourly_claimed_at', 0) or 0),
        'dailyClaimedAt':  int(row.get('daily_claimed_at',  0) or 0),
    })


# ── Hourly / Daily reward claim ───────────────────────────────────────────────

import random as _random

_REWARD_TABLE = [
    ('gold_pouch',    25),
    ('exp_gem',       25),
    ('ess_pack',      15),
    ('forge_pack',    15),
    ('alchemist_bag',  5),
    ('atk_boost',      5),
    ('rune_pack',      5),
    ('cdr_boost',      2),
    ('exp_boost',      2),
    ('loot_boost',     1),
]
_REWARD_TOTAL = sum(w for _, w in _REWARD_TABLE)

# Daily reward table — bigger/longer versions of each item
_DAILY_REWARD_TABLE = [
    ('ultimate_gold_pouch', 25),   # gold = 1000 × level
    ('ultimate_exp_gem',    25),   # exp = 75% of level's XP
    ('big_ess_pack',        15),   # +10g +7b +5y +3r
    ('big_forge_pack',      15),   # +5 of each forge mat
    ('big_alchemist_bag',    5),   # large potions × 1 each
    ('atk_boost_long',       5),   # +15% ATK, 60 min
    ('big_rune_pack',        5),   # 20×LMM 10×HMM 5×SD
    ('cdr_boost_long',       2),   # -15% CDR, 60 min
    ('exp_boost_long',       2),   # ×2 EXP, 60 min
    ('loot_boost_long',      1),   # ×2 loot, 60 min
]
_DAILY_REWARD_TOTAL = sum(w for _, w in _DAILY_REWARD_TABLE)

def _roll_reward(table=None, total=None) -> str:
    if table is None:
        table, total = _REWARD_TABLE, _REWARD_TOTAL
    if total is None:
        total = sum(weight for _, weight in table)
    r = _random.random() * float(total)
    for name, weight in table:
        r -= weight
        if r <= 0:
            return name
    return table[-1][0]

# Per-user in-memory lock to prevent simultaneous claim requests
_claim_locks: set[int] = set()

@game_bp.route('/api/claim-reward', methods=['POST'])
def claim_reward():
    if 'user_id' not in session:
        return jsonify({'error': 'Not authenticated'}), 401

    user_id = session['user_id']
    data = request.get_json(force=True) or {}
    reward_type = data.get('type')

    if reward_type not in ('hourly', 'daily'):
        return jsonify({'error': 'Invalid reward type'}), 400

    # Prevent duplicate simultaneous requests
    if user_id in _claim_locks:
        return jsonify({'error': 'Request in progress'}), 429
    _claim_locks.add(user_id)

    try:
        result = execute(
            'SELECT level, hourly_claimed_at, daily_claimed_at FROM player_state WHERE user_id = ?',
            [user_id],
        )
        rows = rows_as_dicts(result)
        if not rows:
            return jsonify({'error': 'Player not found'}), 404

        row   = rows[0]
        level = int(row.get('level', 1) or 1)

        if level < 8:
            return jsonify({'error': 'Requires level 8'}), 403

        now = int(time.time())
        if reward_type == 'hourly':
            last_claimed = int(row.get('hourly_claimed_at', 0) or 0)
            cooldown     = 10        # TESTING: 10 seconds (production: 3600)
            col          = 'hourly_claimed_at'
            reward_table, reward_total = _REWARD_TABLE, _REWARD_TOTAL
        else:
            last_claimed = int(row.get('daily_claimed_at', 0) or 0)
            cooldown     = 60        # TESTING: 1 minute (production: 86400)
            col          = 'daily_claimed_at'
            reward_table, reward_total = _DAILY_REWARD_TABLE, _DAILY_REWARD_TOTAL

        if now - last_claimed < cooldown:
            return jsonify({'error': 'Not yet available', 'nextAt': last_claimed + cooldown}), 429

        reward = _roll_reward(reward_table, reward_total)
        execute(
            f'UPDATE player_state SET {col} = ? WHERE user_id = ?',
            [now, user_id],
        )

        return jsonify({'reward': reward, 'nextAt': now + cooldown})

    finally:
        _claim_locks.discard(user_id)

