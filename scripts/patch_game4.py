content = open(r'c:\Rotworm Killer 3.0\app\routes\game.py', encoding='utf-8').read()
changes = []

# ── 9. Update INSERT/UPDATE query to include forge fields ────────────────────────────────────
old = """            INSERT INTO player_state
                (user_id, level, exp, gold, weapon_index, unlocked_weapons,
                 area_index, max_area_index, skill_levels, essences, settings,
                 boss_cores, uber_cores, total_kills, total_gold, total_clicks,
                 potions, momentum_mult, last_saved,
                 hell_tokens, hell_key_unlocked, hell_forge_sp, respec_sp,
                 total_boss_kills, total_uber_kills, loot_inventory, achievements)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
                achievements      = excluded.achievements
            """,
            [user_id, level, exp, gold, weapon_index, unlocked_json,
             area_index, max_area_index, skill_levels_json, essences_json, settings_json,
             boss_cores, uber_cores, total_kills, total_gold_db, new_total_clicks,
             potions_json, momentum_mult, now,
             hell_tokens, int(hell_key_unlocked), hell_forge_sp, respec_sp,
             total_boss_kills, total_uber_kills, loot_inventory_json, achievements_json],"""

new = """            INSERT INTO player_state
                (user_id, level, exp, gold, weapon_index, unlocked_weapons,
                 area_index, max_area_index, skill_levels, essences, settings,
                 boss_cores, uber_cores, total_kills, total_gold, total_clicks,
                 potions, momentum_mult, last_saved,
                 hell_tokens, hell_key_unlocked, hell_forge_sp, respec_sp,
                 total_boss_kills, total_uber_kills, loot_inventory, achievements,
                 forge_flat_level, forge_pct_level, forge_econ_level,
                 iron_ore, soul_orb, magic_sulphur)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
                magic_sulphur     = excluded.magic_sulphur
            """,
            [user_id, level, exp, gold, weapon_index, unlocked_json,
             area_index, max_area_index, skill_levels_json, essences_json, settings_json,
             boss_cores, uber_cores, total_kills, total_gold_db, new_total_clicks,
             potions_json, momentum_mult, now,
             hell_tokens, int(hell_key_unlocked), hell_forge_sp, respec_sp,
             total_boss_kills, total_uber_kills, loot_inventory_json, achievements_json,
             forge_flat_level, forge_pct_level, forge_econ_level,
             iron_ore, soul_orb, magic_sulphur],"""

if old in content: content = content.replace(old, new, 1); changes.append('9-INSERT OK')
else: changes.append('9-INSERT NOT FOUND')

# ── 10. Update save() return to include forge fields ────────────────────────────────────────
old = """            'lootInventory':   json.loads(loot_inventory_json),
            'achievements':    json.loads(achievements_json),
        },
    })


@game_bp.route('/api/reset', methods=['POST'])"""
new = """            'lootInventory':   json.loads(loot_inventory_json),
            'achievements':    json.loads(achievements_json),
            'forgeFlatLevel':  forge_flat_level,
            'forgePctLevel':   forge_pct_level,
            'forgeEconLevel':  forge_econ_level,
            'ironOre':         iron_ore,
            'soulOrb':         soul_orb,
            'magicSulphur':    magic_sulphur,
        },
    })


@game_bp.route('/api/reset', methods=['POST'])"""
if old in content: content = content.replace(old, new, 1); changes.append('10-save-return OK')
else: changes.append('10-save-return NOT FOUND')

print('Changes:', changes)
open(r'c:\Rotworm Killer 3.0\app\routes\game.py', 'w', encoding='utf-8').write(content)
