import textwrap

content = open(r'c:\Rotworm Killer 3.0\app\routes\game.py', encoding='utf-8').read()
changes = []

# ── 9. Update INSERT query ─────────────────────────────────────────

OLD_INSERT  = '                 total_boss_kills, total_uber_kills, loot_inventory, achievements)\n'
OLD_VALUES  = '            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)\n'
OLD_BOT1    = '                loot_inventory    = excluded.loot_inventory,\n                achievements      = excluded.achievements\n'
OLD_PARAMS  = '             total_boss_kills, total_uber_kills, loot_inventory_json, achievements_json],'

NEW_INSERT  = '                 total_boss_kills, total_uber_kills, loot_inventory, achievements,\n                 forge_flat_level, forge_pct_level, forge_econ_level,\n                 iron_ore, soul_orb, magic_sulphur)\n'
NEW_VALUES  = '            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)\n'
NEW_BOT1    = '                loot_inventory    = excluded.loot_inventory,\n                achievements      = excluded.achievements,\n                forge_flat_level  = excluded.forge_flat_level,\n                forge_pct_level   = excluded.forge_pct_level,\n                forge_econ_level  = excluded.forge_econ_level,\n                iron_ore          = excluded.iron_ore,\n                soul_orb          = excluded.soul_orb,\n                magic_sulphur     = excluded.magic_sulphur\n'
NEW_PARAMS  = '             total_boss_kills, total_uber_kills, loot_inventory_json, achievements_json,\n             forge_flat_level, forge_pct_level, forge_econ_level,\n             iron_ore, soul_orb, magic_sulphur],'

for old, new, name in [
    (OLD_INSERT, NEW_INSERT, 'INSERT-cols'),
    (OLD_VALUES, NEW_VALUES, 'VALUES-?'),
    (OLD_BOT1,   NEW_BOT1,   'ON-CONFLICT-tail'),
    (OLD_PARAMS, NEW_PARAMS, 'params-list'),
]:
    if old in content:
        content = content.replace(old, new, 1)
        changes.append(f'9-{name} OK')
    else:
        changes.append(f'9-{name} NOT FOUND')

# ── 10. save() return -- forge fields ──────────────────────────
OLD_RET = "            'achievements':    json.loads(achievements_json),\n        },\n    })\n\n\n@game_bp.route('/api/reset', methods=['POST'])"
NEW_RET = "            'achievements':    json.loads(achievements_json),\n            'forgeFlatLevel':  forge_flat_level,\n            'forgePctLevel':   forge_pct_level,\n            'forgeEconLevel':  forge_econ_level,\n            'ironOre':         iron_ore,\n            'soulOrb':         soul_orb,\n            'magicSulphur':    magic_sulphur,\n        },\n    })\n\n\n@game_bp.route('/api/reset', methods=['POST'])"

if OLD_RET in content: content = content.replace(OLD_RET, NEW_RET, 1); changes.append('10-ret OK')
else: changes.append('10-ret NOT FOUND')

print('Changes:', changes)
open(r'c:\Rotworm Killer 3.0\app\routes\game.py', 'w', encoding='utf-8').write(content)
