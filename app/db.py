"""
Turso (libSQL) — lightweight synchronous HTTP client.
Uses the v2/pipeline HTTP API; no third-party libsql driver needed.
"""
import os
import time as _time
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
    """
    Send a pipeline request and return the parsed JSON.
    Retries up to 3 times on transient Turso 'stream expired' errors,
    resetting the HTTP session each time to get a fresh connection.
    """
    url, token = _cfg()
    global _HTTP
    last_err = RuntimeError('Turso: max retries exceeded')
    for attempt in range(1, 4):
        try:
            resp = _HTTP.post(
                url,
                json=body,
                headers={
                    'Authorization': f'Bearer {token}',
                    'Content-Type': 'application/json',
                },
                timeout=10,
            )
        except _req.RequestException as exc:
            print(f'[turso] connection error attempt={attempt}: {exc}', flush=True)
            _HTTP = _req.Session()
            last_err = RuntimeError(f'Turso connection failed: {exc}')
            if attempt < 3:
                _time.sleep(0.5)
            continue

        if not resp.ok:
            raise RuntimeError(f'Turso HTTP {resp.status_code}: {resp.text[:500]}')

        data = resp.json()
        # Detect transient 'stream expired' — reset session and retry immediately
        stream_expired = any(
            r.get('type') == 'error'
            and 'stream expired' in (r.get('error') or {}).get('message', '').lower()
            for r in data.get('results', [])
        )
        if stream_expired:
            print(f'[turso] stream expired attempt={attempt}, retrying with fresh session...', flush=True)
            _HTTP = _req.Session()
            last_err = RuntimeError('Turso stream expired; max retries exceeded')
            continue

        return data

    raise last_err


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

    # Add email column to users (optional, added post-launch)
    try:
        execute("ALTER TABLE users ADD COLUMN email TEXT")
        print('[init_db] Added email column to users', flush=True)
    except Exception as e:
        print(f'[init_db] email column already exists: {e}', flush=True)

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

    # Add settings column to persist UI display preferences (show/hide toggles)
    try:
        execute("ALTER TABLE player_state ADD COLUMN settings TEXT NOT NULL DEFAULT '{}'")
        print('[init_db] Added settings column', flush=True)
    except Exception as e:
        print(f'[init_db] settings column already exists: {e}', flush=True)

    # ── v2 skill system: Hell Forge fields ─────────────────────────────
    for col, defval in [
        ("hell_tokens",        "INTEGER NOT NULL DEFAULT 0"),
        ("hell_key_unlocked",  "INTEGER NOT NULL DEFAULT 0"),
        ("hell_forge_sp",      "INTEGER NOT NULL DEFAULT 0"),
        ("respec_sp",          "INTEGER NOT NULL DEFAULT 0"),
        ("total_boss_kills",   "INTEGER NOT NULL DEFAULT 0"),
        ("total_uber_kills",   "INTEGER NOT NULL DEFAULT 0"),
        ("loot_inventory",     "TEXT NOT NULL DEFAULT '[]'"),
    ]:
        try:
            execute(f"ALTER TABLE player_state ADD COLUMN {col} {defval}")
            print(f'[init_db] Added {col} column', flush=True)
        except Exception as e:
            print(f'[init_db] {col} already exists: {e}', flush=True)

    # Ladder flag (1 = ladder, 0 = non-ladder). Default 1 for all existing accounts.
    # Note: no NOT NULL constraint — libsql/Turso rejects NOT NULL on ALTER TABLE ADD COLUMN.
    try:
        execute("ALTER TABLE users ADD COLUMN ladder INTEGER DEFAULT 1")
        print('[init_db] Added ladder column to users', flush=True)
    except Exception as e:
        print(f'[init_db] ladder column already exists: {e}', flush=True)

    # Persist unlocked achievements (list of achievement IDs)
    try:
        execute("ALTER TABLE player_state ADD COLUMN achievements TEXT DEFAULT '[]'")
        print('[init_db] Added achievements column', flush=True)
    except Exception as e:
        print(f'[init_db] achievements column already exists: {e}', flush=True)

    # ── Forge system (v3) + potion tracking ──────────────────────────
    for col, defval in [
        ('forge_flat_level', 'INTEGER DEFAULT 0'),
        ('forge_pct_level',  'INTEGER DEFAULT 0'),
        ('forge_econ_level', 'INTEGER DEFAULT 0'),
        ('iron_ore',         'INTEGER DEFAULT 0'),
        ('soul_orb',         'INTEGER DEFAULT 0'),
        ('magic_sulphur',    'INTEGER DEFAULT 0'),
        ('potions_crafted',  'INTEGER DEFAULT 0'),
        ('skill_tree_version','INTEGER DEFAULT 0'),
    ]:
        try:
            execute(f'ALTER TABLE player_state ADD COLUMN {col} {defval}')
            print(f'[init_db] Added {col} column', flush=True)
        except Exception as e:
            print(f'[init_db] {col} already exists: {e}', flush=True)

    # ── Hourly/daily reward cooldown timestamps ───────────────────
    for col, defval in [
        ('hourly_claimed_at', 'INTEGER DEFAULT 0'),
        ('daily_claimed_at',  'INTEGER DEFAULT 0'),
    ]:
        try:
            execute(f'ALTER TABLE player_state ADD COLUMN {col} {defval}')
            print(f'[init_db] Added {col} column', flush=True)
        except Exception as e:
            print(f'[init_db] {col} already exists: {e}', flush=True)

    execute("""
        CREATE TABLE IF NOT EXISTS announcements (
            id         INTEGER PRIMARY KEY AUTOINCREMENT,
            created_at INTEGER NOT NULL,
            title      TEXT    NOT NULL,
            body       TEXT    NOT NULL
        )
    """)

    # Seed a big launch announcement if not already present
    try:
        init_ts = int(_time.time())
        execute(
            "INSERT OR IGNORE INTO announcements (id, created_at, title, body) VALUES (?, ?, ?, ?)",
            [
                9999,
                init_ts,
                'Rotworm Killer v3.1 is live!',
                'Large update has just been pushed.\n\n'
                '1) Entirely new skill tree:\n'
                '   a) Summons (upgrade your Minotaur Archer)\n'
                '   b) Spells (blast opponents with powerful magic)\n'
                '   c) Economy (boost your gains)\n'
                '2) Improved crafting + Hell Keys and permanent forge upgrades\n'
                '3) Achievements (challenge yourself and grow permanently)\n'
                '4) Loot chests drop from monsters\n'
                '5) Daily & hourly rewards available now\n\n'
                'If you spot any bug or issue with the new features - let me know!\n'
                'Donate: https://buymeacoffee.com/ripp1337',
            ],
        )
    except Exception as e:
        print(f'[init_db] Could not seed announcement: {e}', flush=True)

    execute("""
        CREATE TABLE IF NOT EXISTS reset_tokens (
            token      TEXT    PRIMARY KEY,
            user_id    INTEGER NOT NULL,
            expires_at INTEGER NOT NULL,
            FOREIGN KEY (user_id) REFERENCES users(id)
        )
    """)

    # Seed initial announcements (idempotent — explicit IDs with INSERT OR IGNORE)
    now_ts = int(_time.time())
    try:
        execute(
            "INSERT OR IGNORE INTO announcements (id, created_at, title, body) VALUES (?, ?, ?, ?)",
            [
                1,
                now_ts,
                "Welcome to the Rotworm Killer 3.0 TEST SERVER!",
                (
                    "⚠️ This is a test server. Cheating is not only allowed — it's welcome! "
                    "Use the DEV panel to give yourself EXP, Gold, and Materials freely. "
                    "Stress-testing, exploiting, and breaking things is encouraged.\n\n"
                    "⚠️ The database may be wiped at any time without warning. "
                    "Do NOT get attached to your progress.\n\n"
                    "Thanks for testing — your feedback is invaluable! 🐛"
                ),
            ],
        )
    except Exception as e:
        print(f'[init_db] Announcement #1 already exists or insert failed: {e}', flush=True)
    try:
        execute(
            "INSERT OR IGNORE INTO announcements (id, created_at, title, body) VALUES (?, ?, ?, ?)",
            [
                2,
                now_ts,
                "Welcome to Rotworm Killer 3.0! ⚔",
                (
                    "Hello adventurer! Welcome to Rotworm Killer 3.0 — a completely rebuilt "
                    "idle browser RPG inspired by the classic Tibia.\n\n"
                    "This is still early in development and some unexpected bugs or issues may "
                    "occasionally appear. That said, this version is a huge improvement over "
                    "what came before — much more stable, more resilient, and with a lot more "
                    "content.\n\n"
                    "📌 What's available right now:\n"
                    "• Auto-attack, click combat, Fireball, Magic Missile & Sudden Death\n"
                    "• 11 explorable areas, 30 weapons\n"
                    "• Three deep skill trees covering physical DPS, spells, and economy\n"
                    "• Crafting, potions, boss & uber-boss fights\n"
                    "• Offline income (earn gold & EXP while away)\n"
                    "• Global scoreboard\n\n"
                    "🐛 Found a bug or have feedback? Reach out:\n"
                    "• Discord: discord.gg/HEGea8rZ\n"
                    "• Reddit: u/ripp1337\n"
                    "• Email: ripp1337@gmail.com\n\n"
                    "☕ Enjoying the game? Support development:\n"
                    "buymeacoffee.com/ripp1337\n\n"
                    "Thanks for playing — more updates coming soon!"
                ),
            ],
        )
    except Exception as e:
        print(f'[init_db] Announcement #2 already exists or insert failed: {e}', flush=True)

    # Permanent cheat / violation log (survives restarts)
    execute("""
        CREATE TABLE IF NOT EXISTS cheat_log (
            id         INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id    INTEGER NOT NULL,
            username   TEXT    NOT NULL,
            violation  TEXT    NOT NULL,
            gold       INTEGER NOT NULL DEFAULT 0,
            level      INTEGER NOT NULL DEFAULT 1,
            ts         INTEGER NOT NULL
        )
    """)
    execute("CREATE INDEX IF NOT EXISTS idx_cl_ts ON cheat_log(ts DESC)")

    # Indexes for scoreboard queries
    execute("CREATE INDEX IF NOT EXISTS idx_ps_level ON player_state(level DESC)")
    execute("CREATE INDEX IF NOT EXISTS idx_ps_gold  ON player_state(total_gold DESC)")
    execute("CREATE INDEX IF NOT EXISTS idx_ps_kills ON player_state(total_kills DESC)")
    execute("CREATE INDEX IF NOT EXISTS idx_ps_clicks ON player_state(total_clicks DESC)")
