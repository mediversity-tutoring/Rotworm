content = open(r'c:\Rotworm Killer 3.0\app\routes\game.py', encoding='utf-8').read()
changes = []

# Forge slot level cost data (must match client/data/forge.js)
_FORGE_LEVEL_COSTS_STR = """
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
_FORGE_PCT_MAT_COSTS   = [10, 20, 50, 100, 200, 500, 1000, 5000, 10000, 50000]
_FORGE_ECON_MAT_COSTS  = [10, 20, 50, 100, 200, 500, 1000, 5000, 10000, 50000]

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

"""

# ── 7. Add forge/essence constants before _compute_offline_rate ─────────────────────────────
old = "\ndef _compute_offline_rate(skill_levels: dict, weapon_index: int, area_index: int,"
new = _FORGE_LEVEL_COSTS_STR + "\ndef _compute_offline_rate(skill_levels: dict, weapon_index: int, area_index: int,"
if old in content: content = content.replace(old, new, 1); changes.append('7-constants OK')
else: changes.append('7-constants NOT FOUND')

# ── 8. forgeSlot action handler — add after buyHellForgeSp block ────────────────────────────
FORGE_SLOT_HANDLER = """
        elif atype == 'forgeSlot':
            slot  = str(a.get('slot', ''))
            new_lv = int(a.get('level', 0))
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

"""

old = "\n    # ── Accept client's claimed weapon/area index (validate against state) ──\n"
new = FORGE_SLOT_HANDLER + "\n    # ── Accept client's claimed weapon/area index (validate against state) ──\n"
if old in content: content = content.replace(old, new, 1); changes.append('8-forgeSlot OK')
else: changes.append('8-forgeSlot NOT FOUND')

print('Changes:', changes)
open(r'c:\Rotworm Killer 3.0\app\routes\game.py', 'w', encoding='utf-8').write(content)
