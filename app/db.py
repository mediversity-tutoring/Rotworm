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
        return {'type': 'float', 'value': str(v)}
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
    resp.raise_for_status()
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
    """Create tables if they do not already exist."""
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
            last_saved       INTEGER NOT NULL DEFAULT 0,
            FOREIGN KEY (user_id) REFERENCES users(id)
        )
    """)

    # Safe migrations — add columns that may not exist on existing DBs
    for col_sql in [
        "ALTER TABLE player_state ADD COLUMN area_index     INTEGER NOT NULL DEFAULT 0",
        "ALTER TABLE player_state ADD COLUMN max_area_index INTEGER NOT NULL DEFAULT 0",
        "ALTER TABLE player_state ADD COLUMN skill_levels   TEXT    NOT NULL DEFAULT '{}'",
        "ALTER TABLE player_state ADD COLUMN essences       TEXT    NOT NULL DEFAULT '{}'",
        "ALTER TABLE player_state ADD COLUMN boss_cores     INTEGER NOT NULL DEFAULT 0",
        "ALTER TABLE player_state ADD COLUMN uber_cores     INTEGER NOT NULL DEFAULT 0",
        "ALTER TABLE player_state ADD COLUMN total_kills    INTEGER NOT NULL DEFAULT 0",
        "ALTER TABLE player_state ADD COLUMN total_gold     INTEGER NOT NULL DEFAULT 0",
        "ALTER TABLE player_state ADD COLUMN potions        TEXT    NOT NULL DEFAULT '{}'",
        "ALTER TABLE player_state ADD COLUMN total_clicks   INTEGER NOT NULL DEFAULT 0",
    ]:
        try:
            execute(col_sql)
        except Exception:
            pass  # column already exists
