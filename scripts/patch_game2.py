content = open(r'c:\Rotworm Killer 3.0\app\routes\game.py', encoding='utf-8').read()
changes = []

# ── 5. Add forge field reading from prev_row (in the 'else' branch for existing player) ───────
# Insert after db_respec_sp reading, before db_total_boss_kills
old = """        db_respec_sp         = int(prev_row.get('respec_sp', 0) or 0)
        db_total_boss_kills  = int(prev_row.get('total_boss_kills', 0) or 0)"""
new = """        db_respec_sp         = int(prev_row.get('respec_sp', 0) or 0)
        db_forge_flat_level  = int(prev_row.get('forge_flat_level', 0) or 0)
        db_forge_pct_level   = int(prev_row.get('forge_pct_level',  0) or 0)
        db_forge_econ_level  = int(prev_row.get('forge_econ_level', 0) or 0)
        db_iron_ore          = int(prev_row.get('iron_ore',         0) or 0)
        db_soul_orb          = int(prev_row.get('soul_orb',         0) or 0)
        db_magic_sulphur     = int(prev_row.get('magic_sulphur',    0) or 0)
        db_total_boss_kills  = int(prev_row.get('total_boss_kills', 0) or 0)"""
if old in content: content = content.replace(old, new, 1); changes.append('5-forge-read OK')
else: changes.append('5-forge-read NOT FOUND')

# ── 6. Add material validation after uber cores validation ─────────────────────────────────────
old = """    validated_boss_cores = boss_cores
    if boss_cores > db_boss_cores:"""
new = """    # Forge material validation — only drop from boss/uber kills at low rates
    _MAX_MAT_RATIO = 0.05
    iron_ore_claimed      = max(0, int(data.get('ironOre',      0)))
    soul_orb_claimed      = max(0, int(data.get('soulOrb',      0)))
    magic_sulphur_claimed = max(0, int(data.get('magicSulphur', 0)))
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
    if boss_cores > db_boss_cores:"""
if old in content: content = content.replace(old, new, 1); changes.append('6-materials OK')
else: changes.append('6-materials NOT FOUND')

print('Changes:', changes)
open(r'c:\Rotworm Killer 3.0\app\routes\game.py', 'w', encoding='utf-8').write(content)
