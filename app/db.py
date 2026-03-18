"""
Turso (libSQL) — lightweight synchronous HTTP client.
Uses the v2/pipeline HTTP API; no third-party libsql driver needed.
"""
import os
import requests as _req  # type: ignore[import-untyped]

_BASE_URL   = None
_AUTH_TOKEN = None
_HTTP       = _req.Session()  # persistent session reuses TCP+TLS connections


def _cfg():
    global _BASE_URL, _AUTH_TOKEN
    if _BASE_URL is None:
        raw = os.environ.get('TURSO_URL', '')
        # Convert libsql:// scheme to https:// for the HTTP API
        _BASE_URL   = raw.replace('libsql://', 'https://') + '/v2/pipeline'
        _AUTH_TOKEN = os.environ.get('TURSO_AUTH_TOKEN', '')
    return _BASE_URL, _AUTH_TOKEN


def _wrap(v):
    """Wrap a Python value into a Turso typed argument object."""
    if v is None:
        return {'type': 'null'}
    if isinstance(v, bool):
        return {'type': 'integer', 'value': str(int(v))}
    if isinstance(v, int):
        return {'type': 'integer', 'value': str(v)}
    if isinstance(v, float):
        return {'type': 'float', 'value': v}
    return {'type': 'text', 'value': str(v)}


def _post(body):
    """Send a pipeline request and return the parsed JSON."""
    url, token = _cfg()
    resp = _HTTP.post(
        url,
        json=body,
        headers={
            'Authorization': f'Bearer {token}',
            'Content-Type': 'application/json',
        },
        timeout=10,
    )
    if not resp.ok:
        # Include the response body so we can see Turso's actual error message
        raise RuntimeError(f'Turso HTTP {resp.status_code}: {resp.text[:500]}')
    return resp.json()


def execute(sql, args=None):
    """Execute a single SQL statement. Returns the raw result dict."""
    stmt = {'sql': sql}
    if args:
        stmt['args'] = [_wrap(a) for a in args]
    data = _post({
        'requests': [
            {'type': 'execute', 'stmt': stmt},
            {'type': 'close'},
        ]
    })
    res0 = data['results'][0]
    if res0.get('type') == 'error':
        raise RuntimeError(res0['error']['message'])
    return res0['response']['result']


def pipeline(statements):
    """
    Execute multiple SQL statements in a single HTTP round trip.
    `statements` is a list of (sql, args_or_None) tuples.
    Returns a list of result dicts, one per statement.
    """
    reqs = []
    for sql, args in statements:
        stmt = {'sql': sql}
        if args:
            stmt['args'] = [_wrap(a) for a in args]
        reqs.append({'type': 'execute', 'stmt': stmt})
    reqs.append({'type': 'close'})
    data = _post({'requests': reqs})
    results = []
    for res in data['results'][:-1]:  # skip the 'close' entry
        if res.get('type') == 'error':
            raise RuntimeError(res['error']['message'])
        results.append(res['response']['result'])
    return results


def rows_as_dicts(result):
    """Convert a Turso result into a list of dicts keyed by column name."""
    cols = [c['name'] for c in result['cols']]
    return [
        dict(zip(cols, [cell.get('value') for cell in row]))
        for row in result['rows']
    ]


def init_db():
    """Create tables with full schema. Never drops existing data."""

    execute("""
        CREATE TABLE IF NOT EXISTS users (
            id         INTEGER PRIMARY KEY AUTOINCREMENT,
            username   TEXT    UNIQUE NOT NULL,
            password   TEXT    NOT NULL,
            created_at INTEGER NOT NULL
        )
    """)
    execute("""
        CREATE TABLE IF NOT EXISTS player_state (
            user_id          INTEGER PRIMARY KEY,
            level            INTEGER NOT NULL DEFAULT 1,
            exp              INTEGER NOT NULL DEFAULT 0,
            gold             INTEGER NOT NULL DEFAULT 0,
            weapon_index     INTEGER NOT NULL DEFAULT 0,
            unlocked_weapons TEXT    NOT NULL DEFAULT '[0]',
            area_index       INTEGER NOT NULL DEFAULT 0,
            max_area_index   INTEGER NOT NULL DEFAULT 0,
            skill_levels     TEXT    NOT NULL DEFAULT '{}',
            essences         TEXT    NOT NULL DEFAULT '{}',
            boss_cores       INTEGER NOT NULL DEFAULT 0,
            uber_cores       INTEGER NOT NULL DEFAULT 0,
            total_kills      INTEGER NOT NULL DEFAULT 0,
            total_gold       INTEGER NOT NULL DEFAULT 0,
            total_clicks     INTEGER NOT NULL DEFAULT 0,
            potions          TEXT    NOT NULL DEFAULT '{}',
            momentum_mult    REAL    NOT NULL DEFAULT 0,
            last_saved       INTEGER NOT NULL DEFAULT 0,
            FOREIGN KEY (user_id) REFERENCES users(id)
        )
    """)

    # Add momentum_mult column to existing databases that lack it
    try:
        execute("ALTER TABLE player_state ADD COLUMN momentum_mult REAL NOT NULL DEFAULT 0")
        print('[init_db] Added momentum_mult column', flush=True)
    except Exception as e:
        print(f'[init_db] momentum_mult column already exists or ALTER failed: {e}', flush=True)

    # Add last_seen_announcement column to existing databases that lack it
    try:
        execute("ALTER TABLE player_state ADD COLUMN last_seen_announcement INTEGER NOT NULL DEFAULT 0")
        print('[init_db] Added last_seen_announcement column', flush=True)
    except Exception as e:
        print(f'[init_db] last_seen_announcement already exists: {e}', flush=True)

    execute("""
        CREATE TABLE IF NOT EXISTS announcements (
            id         INTEGER PRIMARY KEY AUTOINCREMENT,
            created_at INTEGER NOT NULL,
            title      TEXT    NOT NULL,
            body       TEXT    NOT NULL
        )
    """)

    # Seed first announcement if none exist
    res = execute("SELECT COUNT(*) as cnt FROM announcements")
    cnt = int(rows_as_dicts(res)[0]['cnt'])
    if cnt == 0:
        import time as _t
        execute(
            "INSERT INTO announcements (created_at, title, body) VALUES (?, ?, ?)",
            [
                int(_t.time()),
                "Welcome to the Rotworm Killer 3.0 TEST SERVER!",
                (
                    "⚠️ This is a test server. Cheating is not only allowed — it's welcome! "
                    "Use the DEV panel (bottom-left corner of the game board) to give yourself "
                    "EXP, Gold, and Materials freely. Stress-testing, exploiting, and breaking "
                    "things intentionally is encouraged.\n\n"
                    "⚠️ The database may be wiped at any time without warning. "
                    "Do NOT get attached to your progress.\n\n"
                    "📌 Current features:\n"
                    "• Auto-attack system with cooldown scaling\n"
                    "• Click-to-attack with AoE, double-strike, splash\n"
                    "• Fireball, Magic Missile, and Sudden Death spells\n"
                    "• 16-skill deep Physical tree + 12-skill Spell tree + 5-skill Economy tree\n"
                    "• 10 explorable areas with travel requirements\n"
                    "• 30 weapons to unlock and equip\n"
                    "• Crafting (potions, materials) via the Backpack panel\n"
                    "• Boss & Uber-boss spawns\n"
                    "• Offline income — earn gold & EXP while away (up to 8 hours)\n"
                    "• Scoreboard + personal session stats\n\n"
                    "Thanks for testing — your feedback is invaluable! 🐛"
                ),
            ],
        )
        print('[init_db] Seeded first announcement', flush=True)

    # Indexes for scoreboard queries
    execute("CREATE INDEX IF NOT EXISTS idx_ps_level ON player_state(level DESC)")
    execute("CREATE INDEX IF NOT EXISTS idx_ps_gold  ON player_state(total_gold DESC)")
    execute("CREATE INDEX IF NOT EXISTS idx_ps_kills ON player_state(total_kills DESC)")
    execute("CREATE INDEX IF NOT EXISTS idx_ps_clicks ON player_state(total_clicks DESC)")
