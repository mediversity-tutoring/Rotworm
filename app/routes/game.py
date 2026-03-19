from flask import Blueprint, request, jsonify, session
import time
import json
import math
from app.db import execute, pipeline, rows_as_dicts

game_bp = Blueprint('game', __name__)

# In-memory rate limiter (per-process): user_id -> last save unix timestamp
_last_save: dict[int, int] = {}
SAVE_RATE_LIMIT = 20  # minimum seconds between saves (beacon/emergency saves need <60s)

# Banned/deleted user IDs — saves rejected instantly without hitting the DB
_banned_ids: set[int] = set()

# In-memory cheat log: list of dicts {user_id, username, violation, gold, level, ts}
_cheat_log: list[dict] = []
_CHEAT_LOG_MAX = 200  # keep last N violations

def ban_user(user_id: int):
    """Add a user_id to the in-memory ban list (call after deleting from DB)."""
    _banned_ids.add(user_id)
    _last_save.pop(user_id, None)

def get_cheat_log():
    return list(_cheat_log)


# ── Anti-cheat: game constants (mirrors client config.js) ───────
_ATTACK_COOLDOWN_S = 0.3
_RAT_EXP           = 5
_RAT_GOLD_MAX      = 3
_TOLERANCE         = 5.0   # generous margin to avoid false positives

_MAX_EXP_PER_SEC  = 1_500_000  # end-game cap
_MAX_GOLD_PER_SEC =    50_000  # end-game cap

# Skill row mapping (mirrors client skills.js) — used to compute upgrade costs
# Cost formula: floor((row+1)*100 * 1.5^n) for level n = 0..9
_SKILL_ROWS = {
    'A1':0,'A2':1,'A3':2,'A4':3,
    'K1':4,'K2':5,'K3':6,'K4':7,'K5':8,'K6':9,'K7':10,'K8':11,
    'K9':12,'K10':13,'K11':14,'K12':15,
    'C1':0,'C2':1,'C3':2,'C4':3,
    'S1':4,'S2':5,'S3':6,'S4':7,'S8':4,
    'S9':8,'S10':9,'S11':10,'S12':11,
    'B1':0,'B2':1,'B3':2,'B4':3,
}

def _skill_upgrade_cost(skill_id, from_lvl, to_lvl):
    """Total gold spent upgrading a skill from from_lvl to to_lvl."""
    row = _SKILL_ROWS.get(skill_id)
    if row is None:
        return 0
    base = (row + 1) * 100
    return sum(int(base * 1.5 ** n) for n in range(from_lvl, min(to_lvl, 10)))

MAX_OFFLINE_S = 8 * 60 * 60  # 8 hours cap

_WEAPONS = [
    {'level': 1,   'cost': 0,          'minDmg': 3,   'maxDmg': 8   },
    {'level': 2,   'cost': 50,         'minDmg': 5,   'maxDmg': 10  },
    {'level': 4,   'cost': 200,        'minDmg': 7,   'maxDmg': 12  },
    {'level': 5,   'cost': 500,        'minDmg': 9,   'maxDmg': 14  },
    {'level': 7,   'cost': 1000,       'minDmg': 11,  'maxDmg': 16  },
    {'level': 10,  'cost': 2500,       'minDmg': 13,  'maxDmg': 18  },
    {'level': 12,  'cost': 5000,       'minDmg': 15,  'maxDmg': 22  },
    {'level': 14,  'cost': 10000,      'minDmg': 18,  'maxDmg': 25  },
    {'level': 17,  'cost': 20000,      'minDmg': 20,  'maxDmg': 27  },
    {'level': 20,  'cost': 50000,      'minDmg': 22,  'maxDmg': 30  },
    {'level': 25,  'cost': 100000,     'minDmg': 25,  'maxDmg': 35  },
    {'level': 30,  'cost': 150000,     'minDmg': 30,  'maxDmg': 40  },
    {'level': 35,  'cost': 200000,     'minDmg': 40,  'maxDmg': 55  },
    {'level': 40,  'cost': 500000,     'minDmg': 55,  'maxDmg': 70  },
    {'level': 50,  'cost': 1000000,    'minDmg': 70,  'maxDmg': 100 },
    {'level': 60,  'cost': 2500000,    'minDmg': 85,  'maxDmg': 120 },
    {'level': 70,  'cost': 5000000,    'minDmg': 100, 'maxDmg': 140 },
    {'level': 80,  'cost': 10000000,   'minDmg': 120, 'maxDmg': 170 },
    {'level': 90,  'cost': 20000000,   'minDmg': 140, 'maxDmg': 200 },
    {'level': 100, 'cost': 35000000,   'minDmg': 160, 'maxDmg': 230 },
    {'level': 120, 'cost': 50000000,   'minDmg': 190, 'maxDmg': 270 },
    {'level': 130, 'cost': 75000000,   'minDmg': 220, 'maxDmg': 310 },
    {'level': 150, 'cost': 100000000,  'minDmg': 260, 'maxDmg': 360 },
    {'level': 175, 'cost': 150000000,  'minDmg': 300, 'maxDmg': 420 },
    {'level': 200, 'cost': 200000000,  'minDmg': 350, 'maxDmg': 500 },
    {'level': 220, 'cost': 300000000,  'minDmg': 420, 'maxDmg': 600 },
    {'level': 240, 'cost': 500000000,  'minDmg': 500, 'maxDmg': 720 },
    {'level': 250, 'cost': 750000000,  'minDmg': 600, 'maxDmg': 850 },
    {'level': 275, 'cost': 1000000000, 'minDmg': 700, 'maxDmg': 1000},
    {'level': 300, 'cost': 2500000000, 'minDmg': 900, 'maxDmg': 1300},
]

_AREAS = [
    {'minLevel': 1,   'cost': 0,          'maxHp': 15,    'exp': 10,    'goldMin': 3,    'goldMax': 7   },
    {'minLevel': 8,   'cost': 100,        'maxHp': 60,    'exp': 40,    'goldMin': 13,   'goldMax': 29  },
    {'minLevel': 30,  'cost': 5000,       'maxHp': 260,   'exp': 180,   'goldMin': 47,   'goldMax': 109 },
    {'minLevel': 50,  'cost': 50000,      'maxHp': 400,   'exp': 260,   'goldMin': 72,   'goldMax': 168 },
    {'minLevel': 70,  'cost': 100000,     'maxHp': 1000,  'exp': 660,   'goldMin': 120,  'goldMax': 280 },
    {'minLevel': 100, 'cost': 200000,     'maxHp': 1300,  'exp': 860,   'goldMin': 156,  'goldMax': 364 },
    {'minLevel': 130, 'cost': 1000000,    'maxHp': 4000,  'exp': 2640,  'goldMin': 360,  'goldMax': 840 },
    {'minLevel': 175, 'cost': 5000000,    'maxHp': 8000,  'exp': 5280,  'goldMin': 720,  'goldMax': 1680},
    {'minLevel': 200, 'cost': 10000000,   'maxHp': 12000, 'exp': 7920,  'goldMin': 720,  'goldMax': 1680},
    {'minLevel': 250, 'cost': 50000000,   'maxHp': 18000, 'exp': 11880, 'goldMin': 1080, 'goldMax': 2520},
    {'minLevel': 300, 'cost': 100000000,  'maxHp': 30000, 'exp': 19800, 'goldMin': 1800, 'goldMax': 4200},
]


def _total_exp_for(x):
    """Tibia cubic total EXP required to reach level x."""
    return (50 * (x*x*x - 6*x*x + 17*x - 12)) // 3


def _exp_for_level(lvl):
    return _total_exp_for(lvl + 1) - _total_exp_for(lvl)


def _total_exp_at(level, exp):
    """Cumulative EXP earned to reach `level` with `exp` toward the next."""
    return _total_exp_for(level) + exp


# Skill prerequisite map (mirrors client data/skills.js SKILLS[id].requires)
_SKILL_REQUIRES = {
    'A1': {},       'A2': {'A1':1},  'A3': {'A2':1},  'A4': {'A3':1},
    'K1': {'A4':1}, 'K2': {'K1':1}, 'K3': {'K2':1},  'K4': {'K3':1},
    'K5': {'K4':1}, 'K6': {'K5':1}, 'K7': {'K6':1},  'K8': {'K7':1},
    'K9': {'K8':1}, 'K10':{'K9':1}, 'K11':{'K10':1}, 'K12':{'K11':1},
    'C1': {},       'C2': {'C1':1}, 'C3': {'C2':1},  'C4': {'C3':1},
    'S1': {'C4':1}, 'S2': {'S1':1}, 'S3': {'S2':1},  'S4': {'S3':1},
    'S8': {'B4':1}, 'S9': {'S4':1}, 'S10':{'S9':1},  'S11':{'S10':1},
    'S12':{'S11':1},
    'B1': {},       'B2': {'B1':1}, 'B3': {'B2':1},  'B4': {'B3':1},
}


def _skill_requirements_met(skill_levels: dict, skill_id: str) -> bool:
    reqs = _SKILL_REQUIRES.get(skill_id)
    if not reqs:
        return True
    return all(int(skill_levels.get(req, 0)) >= min_lvl
               for req, min_lvl in reqs.items())


def _compute_click_gains(skill_levels: dict, weapon_index: int, area_index: int,
                         effective_clicks: int, momentum_mult: float = 0.0):
    """
    Returns (gold, exp, kills_float) from manual click attacks.
    Mirrors client combat.js tryAttack logic in aggregate form.
    """
    if effective_clicks <= 0:
        return 0, 0, 0.0

    def lv(id_):
        return int(skill_levels.get(id_, 0))

    w    = _WEAPONS[min(weapon_index, len(_WEAPONS) - 1)]
    area = _AREAS[min(area_index,    len(_AREAS)   - 1)]

    avg_dmg = (w['minDmg'] + w['maxDmg']) / 2

    # K1: +20% click damage per level
    # K12: momentum multiplier (permanent, accumulated from prior clicks)
    click_dmg  = avg_dmg * (1 + 0.2 * lv('K1')) * (1 + momentum_mult)
    # K2: +1% monster max HP as bonus damage per level
    click_dmg += area['maxHp'] * 0.01 * lv('K2')
    # K4: double-strike expected value (+3% chance per level)
    click_dmg *= (1 + 0.03 * lv('K4'))

    kills_per_click = click_dmg / area['maxHp']

    gold_mult = 1 + 0.05 * lv('B1')
    exp_mult  = 1 + 0.05 * lv('B2')
    avg_gold  = (area['goldMin'] + area['goldMax']) / 2

    total_kills = kills_per_click * effective_clicks
    return (int(total_kills * avg_gold  * gold_mult),
            int(total_kills * area['exp'] * exp_mult),
            total_kills)


def _compute_offline_rate(skill_levels: dict, weapon_index: int, area_index: int):
    """
    Returns (gold_per_sec, exp_per_sec) based on the player's frozen state.
    All from server-authoritative data — no client input trusted here.

    Logic:
      - Auto-attack: avg_dmg * attacks_per_sec * avg_targets / monster_hp = kills/sec
      - Fireball: dmg_pct * casts_per_sec * avg_monsters_hit = effective kills/sec
      - Magic Missile: dmg_pct * casts_per_sec * targets = effective kills/sec
      - Multiply kills/sec by monster gold/exp, apply B1/B2 multipliers
    """
    def lv(skill_id):
        return int(skill_levels.get(skill_id, 0))

    # Auto-attack must be unlocked
    a1 = lv('A1')
    if a1 == 0:
        return 0.0, 0.0

    area   = _AREAS[min(area_index, len(_AREAS) - 1)]
    w_idx  = min(weapon_index, len(_WEAPONS) - 1)
    weapon = _WEAPONS[w_idx]

    avg_dmg      = (weapon['minDmg'] + weapon['maxDmg']) / 2
    auto_cd_s    = max(0.2, (700 - 50 * a1) / 1000)          # seconds
    atk_dmg_mult = (1 + 0.1 * lv('A2')) * (1 + 0.1 * lv('A4'))
    effective_dmg = avg_dmg * atk_dmg_mult

    # Expected targets per auto swing (A3 = chance for 2nd target, A4 = 3rd)
    a3_chance   = min(1.0, 0.1 * lv('A3'))
    a4_chance   = min(1.0, 0.1 * lv('A4'))
    avg_targets = 1 + a3_chance + (a3_chance * a4_chance)

    # Auto kills/sec = (dmg * attacks/s * targets) / hp_per_monster
    auto_kills_per_s = (effective_dmg / auto_cd_s * avg_targets) / area['maxHp']

    # Fireball contribution (C1 unlocks it)
    fb_kills_per_s = 0.0
    if lv('C1') > 0:
        fb_cd_s    = max(10.0, (20000 - 1000 * lv('C2')) / 1000)
        fb_dmg_pct = (5 + 5 * lv('C1')) / 100
        # Assume 3 monsters in range on average (matches client)
        fb_monsters = 3
        fb_kills_per_s = (fb_dmg_pct * fb_monsters) / fb_cd_s

    # Magic Missile contribution (S1 unlocks it)
    mm_kills_per_s = 0.0
    if lv('S1') > 0:
        mm_cd_s    = max(2.0, (15000 - 500 * lv('S1') - 500 * lv('S2')) / 1000)
        mm_dmg_pct = 0.07 * lv('S1')
        mm_targets = 1 + math.floor(0.5 * lv('S2'))
        mm_kills_per_s = (mm_dmg_pct * mm_targets) / mm_cd_s

    total_kills_per_s = auto_kills_per_s + fb_kills_per_s + mm_kills_per_s

    gold_mult   = 1 + 0.05 * lv('B1')
    exp_mult    = 1 + 0.05 * lv('B2')
    avg_gold    = (area['goldMin'] + area['goldMax']) / 2

    gold_per_s = total_kills_per_s * avg_gold * gold_mult
    exp_per_s  = total_kills_per_s * area['exp'] * exp_mult

    return gold_per_s, exp_per_s


def _validate_save(level, exp, gold, w_index, unlocked_list, area_index,
                   max_area_index, total_kills, total_gold, total_clicks,
                   skill_levels, prev_row, now):
    """Returns None if valid, or an error string describing the violation."""
    # ── State consistency ──
    if level < 1 or level > 1000:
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

    # ── Compute player-specific rate caps ──
    # Use their actual build at the time of the PREVIOUS save so they can't
    # inflate their own cap by claiming high skills they just cheated in.
    prev_skills     = json.loads(prev_row.get('skill_levels', '{}'))
    prev_weapon_idx = int(prev_row.get('weapon_index', 0) or 0)
    prev_area_idx   = int(prev_row.get('area_index',   0) or 0)
    computed_gold_s, computed_exp_s = _compute_offline_rate(
        prev_skills, prev_weapon_idx, prev_area_idx)
    # Multiplier covers: manual clicking (K1-K12), potions, spell burst, rounding.
    # Floor covers pure-click players who haven't unlocked A1 yet.
    _RATE_MULT       = 8
    _CLICK_GOLD_FLOOR = 50     # gold/sec — floor for early/skill-less players
    _CLICK_EXP_FLOOR  = 150    # exp/sec  — same
    max_gold_per_s = max(_CLICK_GOLD_FLOOR, computed_gold_s * _RATE_MULT)
    max_exp_per_s  = max(_CLICK_EXP_FLOOR,  computed_exp_s  * _RATE_MULT)

    # EXP rate check
    exp_gained = _total_exp_at(level, exp) - _total_exp_at(prev_level, prev_exp)
    # Allow a small negative delta: level-up timing means exp briefly looks lower
    if exp_gained < -_total_exp_for(max(1, level)):  # tolerance: one full level's worth
        return 'EXP went backwards'
    if exp_gained > elapsed * max_exp_per_s:
        return f'EXP gain rate exceeded ({exp_gained} in {elapsed}s, cap {int(max_exp_per_s)}/s)'

    # Gold rate check (credit gold spent on newly-unlocked weapons + area travel + skills)
    newly_unlocked = set(unlocked_list) - set(prev_unlocked)
    gold_spent = sum(_WEAPONS[i]['cost'] for i in newly_unlocked
                     if 0 <= i < len(_WEAPONS))
    prev_max_area   = int(prev_row.get('max_area_index', 0))
    for ai in range(prev_max_area + 1, max_area_index + 1):
        if 0 <= ai < len(_AREAS):
            gold_spent += _AREAS[ai].get('cost', 0)
    # Credit gold spent on skill upgrades
    for sid, new_lvl in skill_levels.items():
        new_lvl = int(new_lvl)
        old_lvl = int(prev_skills.get(sid, 0))
        if new_lvl > old_lvl:
            gold_spent += _skill_upgrade_cost(sid, old_lvl, new_lvl)
    gold_gained = (gold - prev_gold) + gold_spent
    if gold_gained < -1:
        return 'Gold anomaly'
    if gold_gained > elapsed * max_gold_per_s:
        return f'Gold gain rate exceeded ({int(gold_gained)} in {elapsed}s, cap {int(max_gold_per_s)}/s)'

    # ── Totals must never decrease ──
    prev_kills  = int(prev_row.get('total_kills',  0) or 0)
    prev_tgold  = int(prev_row.get('total_gold',   0) or 0)
    prev_clicks = int(prev_row.get('total_clicks', 0) or 0)
    if total_kills < prev_kills:
        return f'total_kills decreased ({total_kills} < {prev_kills})'
    if total_gold < prev_tgold:
        return f'total_gold decreased ({total_gold} < {prev_tgold})'
    if total_clicks < prev_clicks:
        return f'total_clicks decreased ({total_clicks} < {prev_clicks})'

    return None


@game_bp.route('/api/save', methods=['POST'])
def save():
    if 'user_id' not in session:
        return jsonify({'error': 'Not authenticated'}), 401

    user_id = session['user_id']
    now     = int(time.time())

    if user_id in _banned_ids:
        session.clear()
        return jsonify({'error': 'Not authenticated'}), 401

    if now - _last_save.get(user_id, 0) < SAVE_RATE_LIMIT:
        return jsonify({'ok': True, 'skipped': True})

    data = request.get_json(force=True) or {}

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

    potions_json = json.dumps(data.get('potions', {}))
    essences_raw = data.get('essences', {})
    essences_json = json.dumps(essences_raw if isinstance(essences_raw, dict) else {})
    boss_cores   = max(0, int(data.get('bossCores', 0)))
    uber_cores   = max(0, int(data.get('uberCores', 0)))

    # ── Load previous authoritative state from DB ─────────────────────
    try:
        prev_result = execute(
            'SELECT level, exp, gold, unlocked_weapons, last_saved, '
            'area_index, max_area_index, weapon_index, '
            'total_kills, total_gold, total_clicks, skill_levels, momentum_mult '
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
    else:
        # New player — first ever save (load endpoint normally creates the row,
        # but handle gracefully in case save fires first)
        level = 1; exp = 0; gold = 0
        unlocked_set = {0}; weapon_index = 0; area_index = 0; max_area_index = 0
        skill_levels = {}; momentum_mult = 0.0
        total_kills = 0; total_gold_db = 0; total_clicks_db = 0
        last_saved = now

    # ── Compute time elapsed and click delta ──────────────────────────
    elapsed = min(MAX_OFFLINE_S, max(1, now - last_saved))

    # Cap clicks at the human-achievable maximum (10 clicks/sec with max K5)
    clicks_delta     = max(0, total_clicks_claimed - total_clicks_db)
    effective_clicks = min(clicks_delta, int(elapsed * 10))

    # ── Time-based gains (auto-attack + spells) ───────────────────────
    gold_per_s, exp_per_s = _compute_offline_rate(skill_levels, weapon_index, area_index)
    time_gold = int(gold_per_s * elapsed)
    time_exp  = int(exp_per_s  * elapsed)

    # Estimate kills from time-based gains (for totalKills leaderboard)
    area_now = _AREAS[min(area_index, len(_AREAS) - 1)]
    b2_now   = int(skill_levels.get('B2', 0))
    exp_per_kill_now = max(1, area_now['exp'] * (1 + 0.05 * b2_now))
    time_kills = (exp_per_s / exp_per_kill_now) * elapsed

    # ── Click-based gains (manual attacks) ───────────────────────────
    click_gold, click_exp, click_kills = _compute_click_gains(
        skill_levels, weapon_index, area_index, effective_clicks, momentum_mult)

    # ── Apply all gains ───────────────────────────────────────────────
    gold          += time_gold + click_gold
    exp           += time_exp  + click_exp
    total_gold_db += time_gold + click_gold
    total_kills   += int(time_kills + click_kills)
    new_total_clicks = total_clicks_db + effective_clicks

    # Momentum: K12 permanent damage multiplier
    k12 = int(skill_levels.get('K12', 0))
    momentum_mult += 0.000001 * k12 * effective_clicks

    # ── Process queued actions in order ──────────────────────────────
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
                    unlocked_set.add(idx)

        elif atype == 'buyArea':
            try:
                idx = int(raw_action['index'])
            except (KeyError, ValueError, TypeError):
                continue
            if idx == max_area_index + 1 and 0 <= idx < len(_AREAS):
                area_info = _AREAS[idx]
                if level >= area_info['minLevel'] and gold >= area_info['cost']:
                    gold -= area_info['cost']
                    max_area_index = idx
                    area_index     = idx

        elif atype == 'upgradeSkill':
            try:
                sid = str(raw_action['id'])
            except (KeyError, ValueError, TypeError):
                continue
            if sid in _SKILL_ROWS and _skill_requirements_met(skill_levels, sid):
                cur_lvl = int(skill_levels.get(sid, 0))
                if cur_lvl < 10:
                    cost = _skill_upgrade_cost(sid, cur_lvl, cur_lvl + 1)
                    if gold >= cost:
                        gold -= cost
                        skill_levels[sid] = cur_lvl + 1

    # ── Accept client's claimed weapon/area index (validate against state) ──
    if weapon_index_claimed in unlocked_set:
        weapon_index = weapon_index_claimed
    if 0 <= area_index_claimed <= max_area_index:
        area_index = area_index_claimed

    # ── Normalise level-ups ───────────────────────────────────────────
    while exp >= _exp_for_level(level):
        exp   -= _exp_for_level(level)
        level += 1
    gold = max(0, gold)

    # ── Write authoritative state to DB ──────────────────────────────
    unlocked_list     = sorted(unlocked_set)
    unlocked_json     = json.dumps(unlocked_list)
    skill_levels_json = json.dumps(skill_levels)

    try:
        execute(
            """
            INSERT INTO player_state
                (user_id, level, exp, gold, weapon_index, unlocked_weapons,
                 area_index, max_area_index, skill_levels, essences,
                 boss_cores, uber_cores, total_kills, total_gold, total_clicks,
                 potions, momentum_mult, last_saved)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
                boss_cores       = excluded.boss_cores,
                uber_cores       = excluded.uber_cores,
                total_kills      = excluded.total_kills,
                total_gold       = excluded.total_gold,
                total_clicks     = excluded.total_clicks,
                potions          = excluded.potions,
                momentum_mult    = excluded.momentum_mult,
                last_saved       = excluded.last_saved
            """,
            [user_id, level, exp, gold, weapon_index, unlocked_json,
             area_index, max_area_index, skill_levels_json, essences_json,
             boss_cores, uber_cores, total_kills, total_gold_db, new_total_clicks,
             potions_json, momentum_mult, now],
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
            'essences':        essences_raw if isinstance(essences_raw, dict) else {},
            'bossCores':       boss_cores,
            'uberCores':       uber_cores,
            'totalKills':      total_kills,
            'totalGold':       total_gold_db,
            'totalClicks':     new_total_clicks,
        },
    })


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
    """Return top-50 players sorted by level, total_gold, total_kills, or total_clicks."""
    allowed = {'level', 'total_gold', 'total_kills', 'total_clicks'}
    sort_by = request.args.get('sort', 'level')
    if sort_by not in allowed:
        sort_by = 'level'

    result = execute(
        f"""
        SELECT u.username, ps.level, ps.total_gold, ps.total_kills, ps.total_clicks
        FROM player_state ps
        JOIN users u ON u.id = ps.user_id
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
        'SELECT * FROM player_state WHERE user_id = ?', [session['user_id']]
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

    # Compute offline gains server-side using the server's trusted clock
    offline_gold = 0
    offline_exp  = 0
    if elapsed_s > 10:
        gps, eps   = _compute_offline_rate(skill_levels, w_index, area_index)
        offline_gold = int(gps * elapsed_s)
        offline_exp  = int(eps * elapsed_s)

    # Apply offline gains directly to the DB now so the next save()
    # sees the updated prev_state and doesn't re-validate them as fresh gains.
    if offline_gold > 0 or offline_exp > 0:
        new_gold = int(row['gold']) + offline_gold
        # Compute new level+exp after offline exp
        new_level = int(row['level'])
        new_exp   = int(row['exp']) + offline_exp
        while new_exp >= _exp_for_level(new_level):
            new_exp   -= _exp_for_level(new_level)
            new_level += 1
        execute(
            'UPDATE player_state SET gold=?, level=?, exp=?, last_saved=? WHERE user_id=?',
            [new_gold, new_level, new_exp, now, session['user_id']],
        )
        # Also reset last_save rate-limiter so the immediate post-load save goes through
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
        'essences':        json.loads(row.get('essences') or '{}'),
        'momentumMult':    float(row.get('momentum_mult') or 0),
        'bossCores':       int(row.get('boss_cores',  0) or 0),
        'uberCores':       int(row.get('uber_cores',  0) or 0),
        'totalKills':      int(row.get('total_kills',  0) or 0),
        'totalGold':       int(row.get('total_gold',   0) or 0),
        'totalClicks':     int(row.get('total_clicks', 0) or 0),
        'potions':         json.loads(row.get('potions') or '{}'),
        'offlineGold':     offline_gold,
        'offlineExp':      offline_exp,
        'offlineSeconds':  elapsed_s,
    })

