"""
Offline Progression Load & Integration Test
============================================
Two tests in one script:

1. INTEGRATION — Hits /api/load for a real logged-in session, checks that
   offlineGold / offlineExp / offlineSeconds are present and sane.
   Requires: a running server URL and a valid account.

2. LOAD — Fires N concurrent /api/load requests (using the same session cookie)
   and reports p50 / p95 / p99 latency + error rate.

Usage:
    python scripts/test_load.py --url https://your-railway-dev-url.up.railway.app
                                --user testuser --pass testpass
                                [--concurrency 50] [--requests 200]

The script will:
  a) Log in and obtain a session cookie
  b) Run the integration check (1 request, validates response shape)
  c) Run the load test (--requests total, --concurrency at a time)
  d) Print a summary table and exit 1 if any assertion fails or error rate > 5%
"""

import argparse
import time
import statistics
import sys
from concurrent.futures import ThreadPoolExecutor, as_completed

import requests as req  # type: ignore[import-untyped]

# ── CLI ───────────────────────────────────────────────────────────────────────
parser = argparse.ArgumentParser()
parser.add_argument('--url',         required=True,  help='Base URL of the server')
parser.add_argument('--user',        required=True,  help='Username')
parser.add_argument('--pass',        dest='password', required=True, help='Password')
parser.add_argument('--concurrency', type=int, default=50,  help='Concurrent workers')
parser.add_argument('--requests',    type=int, default=200, help='Total /api/load requests')
args = parser.parse_args()

BASE    = args.url.rstrip('/')
N       = args.requests
WORKERS = args.concurrency

PASS_ICON = "✔"
FAIL_ICON = "✘"
failures = 0

def check(cond, msg):
    global failures
    icon = PASS_ICON if cond else FAIL_ICON
    print(f"  {icon} {msg}")
    if not cond:
        failures += 1

# ── Step 1: Login ─────────────────────────────────────────────────────────────
print(f"\nLogging in as '{args.user}' on {BASE} ...")
session = req.Session()
resp = session.post(f'{BASE}/api/login', json={'username': args.user, 'password': args.password})
if resp.status_code != 200 or not resp.json().get('ok'):
    print(f"Login failed: {resp.status_code} {resp.text}")
    sys.exit(1)
print("  Logged in OK")

# ── Step 2: Integration check ─────────────────────────────────────────────────
print("\nIntegration check (/api/load):")
t0 = time.time()
r  = session.get(f'{BASE}/api/load')
elapsed_ms = (time.time() - t0) * 1000
data = r.json()

check(r.status_code == 200,           f"HTTP 200 (got {r.status_code})")
check('level'           in data,      "Response has 'level'")
check('gold'            in data,      "Response has 'gold'")
check('exp'             in data,      "Response has 'exp'")
check('skillLevels'     in data,      "Response has 'skillLevels'")
check('offlineGold'     in data,      "Response has 'offlineGold'")
check('offlineExp'      in data,      "Response has 'offlineExp'")
check('offlineSeconds'  in data,      "Response has 'offlineSeconds'")
check(isinstance(data.get('offlineGold'), int),   "offlineGold is int")
check(isinstance(data.get('offlineExp'),  int),   "offlineExp is int")
check(data.get('offlineSeconds', -1) >= 0,        "offlineSeconds >= 0")
check(data.get('level', 0) >= 1,                  f"Level >= 1 (got {data.get('level')})")
check(elapsed_ms < 2000,                          f"Response time < 2000ms (got {elapsed_ms:.0f}ms)")

print(f"\n  Offline gains: {data.get('offlineGold'):,} gp  |  {data.get('offlineExp'):,} exp  |  {data.get('offlineSeconds')}s offline")

if failures > 0:
    print(f"\nIntegration check had {failures} failure(s). Aborting load test.")
    sys.exit(1)

# ── Step 3: Load test ─────────────────────────────────────────────────────────
print(f"\nLoad test: {N} requests, {WORKERS} concurrent workers ...")

# Share the session cookie but create separate session objects per thread
# to avoid urllib3 connection pool contention
cookie_jar = session.cookies.get_dict()

def one_request(_):
    s = req.Session()
    s.cookies.update(cookie_jar)
    t = time.time()
    try:
        r = s.get(f'{BASE}/api/load', timeout=10)
        return (time.time() - t) * 1000, r.status_code
    except Exception as e:
        return (time.time() - t) * 1000, 0  # 0 = connection error

latencies = []
errors    = 0

with ThreadPoolExecutor(max_workers=WORKERS) as pool:
    futures = [pool.submit(one_request, i) for i in range(N)]
    done    = 0
    for f in as_completed(futures):
        ms, code = f.result()
        latencies.append(ms)
        if code != 200:
            errors += 1
        done += 1
        if done % 50 == 0 or done == N:
            print(f"  {done}/{N} done ...", end='\r')

print()

latencies.sort()
p50  = statistics.median(latencies)
p95  = latencies[int(len(latencies) * 0.95)]
p99  = latencies[int(len(latencies) * 0.99)]
mean = statistics.mean(latencies)
err_rate = errors / N * 100

print(f"""
Load test results ({N} requests, {WORKERS} workers):
  Mean    : {mean:>8.1f} ms
  p50     : {p50:>8.1f} ms
  p95     : {p95:>8.1f} ms
  p99     : {p99:>8.1f} ms
  Errors  : {errors} / {N}  ({err_rate:.1f}%)
""")

print("Load test assertions:")
check(err_rate <= 5.0,  f"Error rate <= 5% (got {err_rate:.1f}%)")
check(p50      < 500,   f"p50 < 500ms (got {p50:.0f}ms)")
check(p95      < 2000,  f"p95 < 2000ms (got {p95:.0f}ms)")

print()
if failures == 0:
    print("All checks passed.\n")
else:
    print(f"{failures} check(s) FAILED.\n")
    sys.exit(1)
