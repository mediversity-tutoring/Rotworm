"""
Offline Rate Unit Tests
=======================
Validates _compute_offline_rate() produces sane values without a running server.

Run from the project root:
    python scripts/test_offline_rate.py

Prints a table of gold/sec and exp/sec for representative states,
then runs assertions to catch obviously broken values.
"""

import sys
import os

# Allow importing _compute_offline_rate from game.py without Flask/DB context.
# We load the file as a standalone module and stub out the Flask/DB imports first.
import importlib.util
import types

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# Stub Flask Blueprint so game.py can be loaded without Flask installed in this env
class _FakeBP:
    def __init__(self, *a, **kw): pass
    def route(self, *a, **kw):
        return lambda f: f

flask_mod = types.ModuleType('flask')
setattr(flask_mod, 'Blueprint',  _FakeBP)
setattr(flask_mod, 'request',    None)
setattr(flask_mod, 'jsonify',    lambda *a, **kw: None)
setattr(flask_mod, 'session',    {})
sys.modules.setdefault('flask', flask_mod)

# Stub app.db
fake_db = types.ModuleType('app.db')
setattr(fake_db, 'execute',       lambda *a, **kw: None)
setattr(fake_db, 'rows_as_dicts', lambda *a, **kw: [])
setattr(fake_db, 'pipeline',      lambda *a, **kw: [])
app_pkg = types.ModuleType('app')
app_pkg.__path__ = [os.path.join(ROOT, 'app')]
routes_pkg = types.ModuleType('app.routes')
routes_pkg.__path__ = [os.path.join(ROOT, 'app', 'routes')]
sys.modules['app']        = app_pkg
sys.modules['app.db']     = fake_db
sys.modules['app.routes'] = routes_pkg

spec = importlib.util.spec_from_file_location(
    'app.routes.game',
    os.path.join(ROOT, 'app', 'routes', 'game.py'),
)
assert spec is not None and spec.loader is not None, 'Could not locate app/routes/game.py'
game_mod = importlib.util.module_from_spec(spec)
sys.modules['app.routes.game'] = game_mod
spec.loader.exec_module(game_mod)  # type: ignore[union-attr]

_compute_offline_rate = game_mod._compute_offline_rate

# ── Test matrix ───────────────────────────────────────────────────────────────
# Each entry: (label, skill_levels dict, weapon_index, area_index)
CASES = [
    # ── Rookgaard (area 0) ──────────────────────────────────────────────────
    ("Rookie   A1=1 W0  A0",  {'A1': 1},                                          0, 0),
    ("Rookie   A1=5 W0  A0",  {'A1': 5},                                          0, 0),
    ("Beginner A1=5 A2=3 W2 A0", {'A1': 5, 'A2': 3},                             2, 0),

    # ── Rotworm Cave (area 1) ───────────────────────────────────────────────
    ("Lv10 A1=5 W5 A1",       {'A1': 5},                                          5, 1),
    ("Lv10 A1=5 A2=2 W5 A1",  {'A1': 5, 'A2': 2},                                5, 1),

    # ── Cyclopolis (area 2) ─────────────────────────────────────────────────
    ("Lv30 auto only W10 A2", {'A1': 8, 'A2': 5, 'A3': 3},                      10, 2),
    ("Lv30 +fireball  W10 A2",{'A1': 8, 'A2': 5, 'A3': 3, 'C1': 3, 'C2': 2},   10, 2),

    # ── Dragon Lair (area 4) ────────────────────────────────────────────────
    ("Lv70 full auto W16 A4", {'A1': 10,'A2': 8, 'A3': 5, 'A4': 3},             16, 4),
    ("Lv70 +missile  W16 A4", {'A1': 10,'A2': 8, 'A3': 5, 'A4': 3,
                                'C1': 5, 'C2': 5, 'S1': 5, 'S2': 3},            16, 4),

    # ── Plains of Havoc (area 5) ────────────────────────────────────────────
    ("Lv100 all maxed W19 A5",{'A1': 10,'A2': 10,'A3': 10,'A4': 10,
                                'C1': 10,'C2': 10,'S1': 10,'S2': 10,
                                'B1': 5, 'B2': 5},                               19, 5),

    # ── Demona (area 6) ─────────────────────────────────────────────────────
    ("Lv130 godmode W21 A6",  {'A1': 10,'A2': 10,'A3': 10,'A4': 10,
                                'C1': 10,'C2': 10,'S1': 10,'S2': 10,
                                'B1': 10,'B2': 10},                              21, 6),

    # ── The Void (area 10) ──────────────────────────────────────────────────
    ("Lv300 top W29 A10",     {'A1': 10,'A2': 10,'A3': 10,'A4': 10,
                                'C1': 10,'C2': 10,'S1': 10,'S2': 10,
                                'B1': 10,'B2': 10},                              29, 10),

    # ── Edge cases ──────────────────────────────────────────────────────────
    ("No A1 (offline disabled)", {},                                              5, 2),
    ("A1=1 only W29 A10 (overpowered weapon, weak skills)", {'A1': 1},           29, 10),
]

ELAPSED_MIN = 10  # simulate 10 minutes offline

# ── Run ───────────────────────────────────────────────────────────────────────
print(f"\n{'Label':<42} {'gp/s':>10} {'exp/s':>10} {'gold/10m':>12} {'exp/10m':>12}")
print("─" * 90)

results = []
for label, skills, w_idx, a_idx in CASES:
    gps, eps = _compute_offline_rate(skills, w_idx, a_idx)
    g10 = int(gps * ELAPSED_MIN * 60)
    e10 = int(eps * ELAPSED_MIN * 60)
    print(f"{label:<42} {gps:>10.2f} {eps:>10.2f} {g10:>12,} {e10:>12,}")
    results.append((label, skills, w_idx, a_idx, gps, eps))

print()

# ── Assertions ────────────────────────────────────────────────────────────────
PASS = "\033[92m✔\033[0m"
FAIL = "\033[91m✘\033[0m"
failures = 0

def check(cond, msg):
    global failures
    if cond:
        print(f"  {PASS} {msg}")
    else:
        print(f"  {FAIL} {msg}")
        failures += 1

print("Assertions:")

# No skills → zero
no_a1 = next(r for r in results if "No A1" in r[0])
check(no_a1[4] == 0.0 and no_a1[5] == 0.0,
      "No A1 → 0 gold/sec, 0 exp/sec")

# A1=1 must give > 0
rookie = next(r for r in results if "Rookie   A1=1" in r[0])
check(rookie[4] > 0 and rookie[5] > 0,
      "A1=1 rookie gives nonzero gains")

# Higher skills → more gains (compare two Rookie cases)
rook_a1 = next(r for r in results if "Rookie   A1=1" in r[0])
rook_a5 = next(r for r in results if "Rookie   A1=5" in r[0])
check(rook_a5[4] > rook_a1[4],
      "A1=5 gives more gold/sec than A1=1 (same area+weapon)")

# Fireball adds kills
no_fb = next(r for r in results if "Lv30 auto only" in r[0])
with_fb = next(r for r in results if "Lv30 +fireball" in r[0])
check(with_fb[4] > no_fb[4],
      "Adding fireball increases gold/sec")

# Missile adds kills
no_mm = next(r for r in results if "Lv70 full auto" in r[0])
with_mm = next(r for r in results if "Lv70 +missile" in r[0])
check(with_mm[4] > no_mm[4],
      "Adding missile increases gold/sec")

# Godmode > dragon lair
dm = next(r for r in results if "Lv100 all maxed" in r[0])
void = next(r for r in results if "Lv300 top" in r[0])
check(void[4] > dm[4],
      "Void (area 10) gives more gold/sec than Plains (area 5) at max skills")

# Sanity: server can't be sending billions per second
max_gps = max(r[4] for r in results)
check(max_gps < 1_000_000,
      f"Max gp/sec ({max_gps:,.0f}) is below 1M sanity cap")

max_eps = max(r[5] for r in results)
check(max_eps < 5_000_000,
      f"Max exp/sec ({max_eps:,.0f}) is below 5M sanity cap")

print()
if failures == 0:
    print("All assertions passed.\n")
else:
    print(f"{failures} assertion(s) FAILED.\n")
    sys.exit(1)
