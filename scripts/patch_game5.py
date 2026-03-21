content = open(r'c:\Rotworm Killer 3.0\app\routes\game.py', encoding='utf-8').read()
changes = []

# ── 11. load() - use kps + add offline essence simulation ─────────────────────────────────
OLD_LOAD_OFFLINE = '''    offline_gold = 0
    offline_exp  = 0
    if elapsed_s > 10:
        gps, eps   = _compute_offline_rate(skill_levels, w_index, area_index)
        offline_gold = int(gps * elapsed_s)
        offline_exp  = int(eps * elapsed_s)'''

NEW_LOAD_OFFLINE = '''    offline_gold     = 0
    offline_exp      = 0
    offline_essences = {}
    if elapsed_s > 10:
        gps, eps, kps = _compute_offline_rate(skill_levels, w_index, area_index)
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
                    offline_essences[key] = val'''

if OLD_LOAD_OFFLINE in content:
    content = content.replace(OLD_LOAD_OFFLINE, NEW_LOAD_OFFLINE, 1)
    changes.append('11-load-offline OK')
else:
    changes.append('11-load-offline NOT FOUND')

# ── 12. load() - update DB write to include essence delta ─────────────────────────────────
OLD_LOAD_DB = """    if offline_gold > 0 or offline_exp > 0 or needs_migration:
        new_gold = int(row['gold']) + offline_gold + migration_refund
        sk_json  = json.dumps(skill_levels)
        # Compute new level+exp after offline exp
        new_level = int(row['level'])
        new_exp   = int(row['exp']) + offline_exp
        while new_exp >= _exp_for_level(new_level):
            new_exp   -= _exp_for_level(new_level)
            new_level += 1
        execute(
            'UPDATE player_state SET gold=?, level=?, exp=?, skill_levels=?, last_saved=? WHERE user_id=?',
            [new_gold, new_level, new_exp, sk_json, now, session['user_id']],
        )"""

NEW_LOAD_DB = """    if offline_gold > 0 or offline_exp > 0 or needs_migration or offline_essences:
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
        new_ess_json = json.dumps(db_ess)
        execute(
            'UPDATE player_state SET gold=?, level=?, exp=?, skill_levels=?, essences=?, last_saved=? WHERE user_id=?',
            [new_gold, new_level, new_exp, sk_json, new_ess_json, now, session['user_id']],
        )"""

if OLD_LOAD_DB in content:
    content = content.replace(OLD_LOAD_DB, NEW_LOAD_DB, 1)
    changes.append('12-load-db-write OK')
else:
    changes.append('12-load-db-write NOT FOUND')

# ── 13. load() return — add forge fields + offlineEssences ────────────────────────────────
OLD_LOAD_RET = """        'offlineGold':     offline_gold,
        'offlineExp':      offline_exp,
        'offlineSeconds':  elapsed_s,
    })"""

NEW_LOAD_RET = """        'offlineGold':     offline_gold,
        'offlineExp':      offline_exp,
        'offlineSeconds':  elapsed_s,
        'offlineEssences': offline_essences,
        'forgeFlatLevel':  int(row.get('forge_flat_level', 0) or 0),
        'forgePctLevel':   int(row.get('forge_pct_level',  0) or 0),
        'forgeEconLevel':  int(row.get('forge_econ_level', 0) or 0),
        'ironOre':         int(row.get('iron_ore',         0) or 0),
        'soulOrb':         int(row.get('soul_orb',         0) or 0),
        'magicSulphur':    int(row.get('magic_sulphur',    0) or 0),
    })"""

if OLD_LOAD_RET in content:
    content = content.replace(OLD_LOAD_RET, NEW_LOAD_RET, 1)
    changes.append('13-load-return OK')
else:
    changes.append('13-load-return NOT FOUND')

print('Changes:', changes)
open(r'c:\Rotworm Killer 3.0\app\routes\game.py', 'w', encoding='utf-8').write(content)
