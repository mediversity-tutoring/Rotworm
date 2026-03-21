import re

content = open(r'c:\Rotworm Killer 3.0\app\routes\game.py', encoding='utf-8').read()
changes = []

# ── 1. _compute_offline_rate: update docstring ─────────────────────────────
old = "    Returns (gold_per_sec, exp_per_sec) from passive sources while offline."
new = "    Returns (gold_per_sec, exp_per_sec, kills_per_sec) from passive sources while offline."
if old in content: content = content.replace(old, new, 1); changes.append('1-docstring OK')
else: changes.append('1-docstring NOT FOUND')

# ── 2. _compute_offline_rate: add kps to return ─────────────────────────────
old = "    return total_kills_per_s * avg_gold * gold_mult, total_kills_per_s * area['exp'] * exp_mult\n"
new = "    return total_kills_per_s * avg_gold * gold_mult, total_kills_per_s * area['exp'] * exp_mult, total_kills_per_s\n"
if old in content: content = content.replace(old, new, 1); changes.append('2-return OK')
else: changes.append('2-return NOT FOUND')

# ── 3. save() caller – unpack kps ───────────────────────────────────────────
old = """    gold_per_s, exp_per_s = _compute_offline_rate(
        skill_levels, weapon_index, area_index,
        swiftness_cdr=swiftness_cdr, madness_active=madness_active,
        wealth_bonus=wealth_bonus, wisdom_bonus=wisdom_bonus,
    )"""
new = """    gold_per_s, exp_per_s, _kps = _compute_offline_rate(
        skill_levels, weapon_index, area_index,
        swiftness_cdr=swiftness_cdr, madness_active=madness_active,
        wealth_bonus=wealth_bonus, wisdom_bonus=wisdom_bonus,
    )"""
if old in content: content = content.replace(old, new, 1); changes.append('3-save-caller OK')
else: changes.append('3-save-caller NOT FOUND')

# ── 4. save() – load forge fields from prev_row (after db_hell_tokens/respec) ─
old = """        db_essences = {}; db_boss_cores = 0; db_uber_cores = 0
        db_hell_tokens = 0; db_hell_key_unlocked = False; db_hell_forge_sp = 0; db_respec_sp = 0"""
new = """        db_essences = {}; db_boss_cores = 0; db_uber_cores = 0
        db_hell_tokens = 0; db_hell_key_unlocked = False; db_hell_forge_sp = 0; db_respec_sp = 0
        db_forge_flat_level = 0; db_forge_pct_level = 0; db_forge_econ_level = 0
        db_iron_ore = 0; db_soul_orb = 0; db_magic_sulphur = 0"""
if old in content: content = content.replace(old, new, 1); changes.append('4-db-forge-defaults OK')
else: changes.append('4-db-forge-defaults NOT FOUND')

print('Changes:', changes)
open(r'c:\Rotworm Killer 3.0\app\routes\game.py', 'w', encoding='utf-8').write(content)
