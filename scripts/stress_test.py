"""
Rotworm Killer — Full Server Stress Test
==========================================
Simulates N real players concurrently: logging in, loading state at startup,
and saving periodically — exactly what happens when the game goes live.

Phases:
  1. SETUP    — Register/login N test accounts, seed diverse game states,
                round-trip integrity check (save → load → assert values match)
  2. STRESS   — All N sessions concurrent for --duration seconds:
                  · All load simultaneously at t=0 (game startup burst)
                  · Each account saves every ~35s (just over server rate limit)
  3. REPORT   — p50 / p95 / p99 per endpoint, error breakdown, verdict

Usage:
    python scripts/stress_test.py --url https://your-dev.up.railway.app
                                  [--accounts 50] [--duration 90]

Test accounts: rwtest000 … rwtestNNN  (password: Str3ssT3st!)
They persist in the dev DB — safe for dev, never run against prod.
"""

import argparse
import time
import statistics
import sys
import threading
import random
from concurrent.futures import ThreadPoolExecutor, as_completed

import requests  # type: ignore[import-untyped]

# ── CLI ───────────────────────────────────────────────────────────────────────
parser = argparse.ArgumentParser(formatter_class=argparse.RawDescriptionHelpFormatter)
parser.add_argument('--url',      required=True,  help='Dev server base URL')
parser.add_argument('--accounts', type=int, default=50,  help='Number of test accounts')
parser.add_argument('--duration', type=int, default=90,  help='Stress phase seconds')
args = parser.parse_args()

BASE     = args.url.rstrip('/')
N        = args.accounts
DURATION = args.duration
PASSWORD = 'Str3ssT3st!'

# ── Shared stats ──────────────────────────────────────────────────────────────
_lock    = threading.Lock()
_records = []  # (endpoint, latency_ms, status_code)

def record(endpoint, ms, code):
    with _lock:
        _records.append((endpoint, ms, code))

# ── Helpers ───────────────────────────────────────────────────────────────────
OK    = '\033[92m✔\033[0m'
FAIL  = '\033[91m✘\033[0m'
WARN  = '\033[93m⚠\033[0m'
_failures = 0

def check(cond, msg):
    global _failures
    icon = OK if cond else FAIL
    print(f'  {icon} {msg}')
    if not cond:
        _failures += 1
    return cond

def username(i):
    return f'rwtest{i:03d}'  # "rwtest000" … "rwtest999" — all 9 chars, within 3–20 limit

def make_state(i):
    """Return a diverse, anti-cheat-safe save payload for account index i."""
    p      = i / max(N - 1, 1)           # 0.0 → 1.0 across the account range
    level  = max(1, int(1 + p * 199))    # 1 → 200  (stay within sane range)
    area   = min(10, int(p * 11))        # 0 → 10
    weapon = min(29, int(p * 30))        # 0 → 29
    gold   = int(p * 10_000_000)         # 0 → 10M
    exp    = 0                           # always 0 — avoids exp formula complexity

    # Build skills: A1 unlocked from ~20% progress; others unlock later
    sp = int(p * 10)
    skills = {}
    if sp >= 2:
        skills['A1'] = min(sp, 10)
    if sp >= 4:
        skills['A2'] = max(1, sp - 2)
    if sp >= 5:
        skills['A3'] = max(1, sp - 3)
    if sp >= 6:
        skills['C1'] = max(1, sp - 4)
    if sp >= 7:
        skills['B1'] = max(1, sp - 4)
        skills['B2'] = max(1, sp - 4)
    if sp >= 8:
        skills['S1'] = max(1, sp - 6)
    if sp >= 9:
        skills['C2'] = max(1, sp - 5)
        skills['S2'] = max(1, sp - 7)
    if sp >= 10:
        skills['A4'] = max(1, sp - 5)

    return {
        'level':           level,
        'exp':             exp,
        'gold':            gold,
        'weaponIndex':     weapon,
        'unlockedWeapons': list(range(weapon + 1)),
        'areaIndex':       area,
        'maxAreaIndex':    area,
        'skillLevels':     skills,
        'momentumMult':    0,
    }

def api_post(sess, path, json_body):
    t0 = time.perf_counter()
    try:
        r   = sess.post(f'{BASE}{path}', json=json_body, timeout=15)
        ms  = (time.perf_counter() - t0) * 1000
        record(path, ms, r.status_code)
        return r
    except Exception as e:
        ms = (time.perf_counter() - t0) * 1000
        record(path, ms, 0)
        return None

def api_get(sess, path):
    t0 = time.perf_counter()
    try:
        r   = sess.get(f'{BASE}{path}', timeout=15)
        ms  = (time.perf_counter() - t0) * 1000
        record(path, ms, r.status_code)
        return r
    except Exception as e:
        ms = (time.perf_counter() - t0) * 1000
        record(path, ms, 0)
        return None

# ─────────────────────────────────────────────────────────────────────────────
# PHASE 1: SETUP
# ─────────────────────────────────────────────────────────────────────────────
print(f'\n{"─"*60}')
print(f'  PHASE 1 — Setup ({N} accounts)')
print(f'{"─"*60}')

sessions = {}      # index → requests.Session (logged in)
setup_ok = 0
setup_fail = 0

def setup_account(i):
    s = requests.Session()
    u = username(i)

    # Register (ignore 409 = already exists)
    r = s.post(f'{BASE}/api/register', json={'username': u, 'password': PASSWORD}, timeout=10)
    if r.status_code == 409:
        # Already exists — log in
        r = s.post(f'{BASE}/api/login',    json={'username': u, 'password': PASSWORD}, timeout=10)

    if r.status_code != 200 or not r.json().get('ok'):
        return i, None, f'auth failed ({r.status_code})'

    # Save the seeded state
    state = make_state(i)
    r_save = s.post(f'{BASE}/api/save', json=state, timeout=10)
    if r_save is None or r_save.status_code != 200:
        return i, None, f'seed save failed'

    return i, s, None

with ThreadPoolExecutor(max_workers=20) as pool:
    futures = {pool.submit(setup_account, i): i for i in range(N)}
    for f in as_completed(futures):
        i, sess, err = f.result()
        if sess:
            sessions[i] = sess
            setup_ok += 1
        else:
            setup_fail += 1
            print(f'  {WARN} Account {username(i)}: {err}')

print(f'\n  Accounts ready: {setup_ok}/{N}  (failed: {setup_fail})')
if setup_ok == 0:
    print('  No accounts available. Aborting.')
    sys.exit(1)

# ── Round-trip integrity check (done before stress to avoid rate-limit collision)
print(f'\n  Round-trip integrity check ({min(setup_ok, 5)} accounts sampled) ...')
integrity_failures = 0
sample = list(sessions.items())[:5]

for i, s in sample:
    state = make_state(i)
    # Save a known gold value
    r_save = s.post(f'{BASE}/api/save', json=state, timeout=10)
    if r_save is None or r_save.status_code != 200:
        print(f'    {FAIL} [{username(i)}] save failed')
        integrity_failures += 1
        continue

    # Immediately load
    r_load = s.get(f'{BASE}/api/load', timeout=10)
    if r_load is None or r_load.status_code != 200:
        print(f'    {FAIL} [{username(i)}] load failed')
        integrity_failures += 1
        continue

    d = r_load.json()

    # The save may have been skipped (rate limit). In that case, skip integrity check.
    skipped = r_save.json().get('skipped', False)
    if skipped:
        print(f'    {WARN} [{username(i)}] save skipped by rate limit — integrity check not possible')
        continue

    ok = (
        d.get('level')  == state['level']       and
        d.get('gold')   == state['gold']         and
        d.get('weaponIndex') == state['weaponIndex']
    )
    if ok:
        print(f'    {OK} [{username(i)}] gold={state["gold"]:,}  level={state["level"]}  '
              f'weapon={state["weaponIndex"]}  — preserved ✓')
    else:
        print(f'    {FAIL} [{username(i)}] mismatch: '
              f'expected gold={state["gold"]} got {d.get("gold")}; '
              f'expected level={state["level"]} got {d.get("level")}')
        integrity_failures += 1

if integrity_failures > 0:
    print(f'\n  {integrity_failures} integrity failure(s). The DB may not be persisting correctly.')
else:
    print(f'  {OK} All integrity checks passed.')


# ─────────────────────────────────────────────────────────────────────────────
# PHASE 2: STRESS
# ─────────────────────────────────────────────────────────────────────────────
print(f'\n{"─"*60}')
print(f'  PHASE 2 — Stress ({setup_ok} concurrent sessions, {DURATION}s)')
print(f'  Pattern: all sessions load simultaneously at t=0,')
print(f'           then each saves every ~35s until time is up.')
print(f'{"─"*60}')

_start_event = threading.Barrier(setup_ok)  # all sessions release at once

def run_session(i, sess):
    """Simulate one player session for the full stress duration."""
    try:
        _start_event.wait(timeout=30)  # sync all sessions for peak burst
    except threading.BrokenBarrierError:
        return

    deadline   = time.time() + DURATION
    # Jitter: players log in at different times, so their save cycles are
    # naturally spread. ±15s offset mirrors real-world desynchronisation.
    last_save  = time.time() - random.uniform(0, 15)
    save_every = 35  # seconds between saves

    # t=0: every player loads on startup (peak burst test)
    api_get(sess, '/api/load')

    while time.time() < deadline:
        now = time.time()
        if now - last_save >= save_every:
            state = make_state(i)
            api_post(sess, '/api/save', state)
            last_save = now
        time.sleep(0.5)  # poll interval

with ThreadPoolExecutor(max_workers=setup_ok) as pool:
    futures = [pool.submit(run_session, i, s) for i, s in sessions.items()]

    # Progress ticker
    t_start = time.time()
    while any(not f.done() for f in futures):
        elapsed = time.time() - t_start
        done    = sum(1 for f in futures if f.done())
        active  = setup_ok - done
        with _lock:
            total_reqs = len(_records)
        print(f'  t={elapsed:>4.0f}s  active={active:<3}  total_requests={total_reqs:<6}', end='\r')
        time.sleep(2)
    print()

# ─────────────────────────────────────────────────────────────────────────────
# PHASE 3: REPORT
# ─────────────────────────────────────────────────────────────────────────────
print(f'\n{"─"*60}')
print(f'  PHASE 3 — Results')
print(f'{"─"*60}')

# Final load-all check
print(f'\n  Final load check (all {setup_ok} accounts) ...')
load_errors = 0

def final_load(i, s):
    r = s.get(f'{BASE}/api/load', timeout=10)
    if r is None or r.status_code != 200:
        return False
    d = r.json()
    return 'level' in d and 'gold' in d and 'skillLevels' in d

with ThreadPoolExecutor(max_workers=setup_ok) as pool:
    results = list(pool.map(lambda pair: final_load(*pair), sessions.items()))
load_errors = sum(1 for ok in results if not ok)
check(load_errors == 0, f'All accounts loadable after stress ({load_errors} failures)')

# Per-endpoint stats
endpoints = sorted(set(ep for ep, _, _ in _records))
print(f'\n  {"Endpoint":<22} {"Reqs":>6} {"Err":>5} {"Err%":>6}'
      f'  {"p50":>8}  {"p95":>8}  {"p99":>8}  {"max":>8}')
print('  ' + '─' * 80)

all_ok = True
for ep in endpoints:
    rows    = [(ms, code) for e, ms, code in _records if e == ep]
    total   = len(rows)
    errors  = sum(1 for _, code in rows if code != 200)
    lats    = sorted(ms for ms, _ in rows)
    p50     = statistics.median(lats)
    p95     = lats[int(len(lats) * 0.95)]
    p99     = lats[int(len(lats) * 0.99)]
    maxlat  = max(lats)
    err_pct = errors / total * 100 if total else 0

    flag = ''
    if err_pct > 5:   flag = f' {FAIL} high errors'
    elif p95 > 2000:  flag = f' {WARN} p95 slow'

    print(f'  {ep:<22} {total:>6} {errors:>5} {err_pct:>5.1f}%'
          f'  {p50:>7.0f}ms  {p95:>7.0f}ms  {p99:>7.0f}ms  {maxlat:>7.0f}ms{flag}')

    if err_pct > 5 or p95 > 2000:
        all_ok = False

# Assertions summary
print()
total_reqs  = len(_records)
total_err   = sum(1 for _, _, code in _records if code != 200)
overall_err = total_err / total_reqs * 100 if total_reqs else 0

check(integrity_failures == 0, 'Data integrity: save→load round trip preserves values')
check(overall_err <= 5.0,      f'Overall error rate ≤5% (got {overall_err:.1f}%)')
check(all_ok,                  'All endpoints within p95<2s and error rate<5%')

saves       = [(ms, code) for ep, ms, code in _records if ep == '/api/save']
loads       = [(ms, code) for ep, ms, code in _records if ep == '/api/load']
if saves:
    save_p95 = sorted(ms for ms, _ in saves)[int(len(saves) * 0.95)]
    check(save_p95 < 3000, f'/api/save p95 < 3s (got {save_p95:.0f}ms) — DB write acceptable')
if loads:
    load_p95 = sorted(ms for ms, _ in loads)[int(len(loads) * 0.95)]
    check(load_p95 < 2000, f'/api/load p95 < 2s (got {load_p95:.0f}ms) — DB read acceptable')

print(f'\n  Total requests: {total_reqs}  |  Total errors: {total_err}  |  Duration: {DURATION}s')
print(f'  Simulated throughput: {total_reqs / DURATION:.1f} req/s\n')

if _failures == 0:
    print(f'  {OK} All checks passed — server and DB handled the load.\n')
else:
    print(f'  {FAIL} {_failures} check(s) FAILED — review the table above.\n')
    sys.exit(1)
