"""
Rotworm Killer 3.0 — Admin Analytics Dashboard
Access: /admin?token=YOUR_ADMIN_TOKEN  (set ADMIN_TOKEN in Railway env vars)
"""
import os
import time
import json
import html as _html

from flask import Blueprint, request, Response, jsonify
import math as _math

from app.db import pipeline, execute, rows_as_dicts
from app.routes.game import ban_user, get_cheat_log, _compute_offline_rate

admin_bp = Blueprint('admin', __name__)

# Bumped on each deploy — confirms Railway is running the latest code
_DEPLOY_VERSION = 'DEV-20260321-fix2'

@admin_bp.route('/api/version')
def version():
    return jsonify({'version': _DEPLOY_VERSION})


def _authed():
    token = os.environ.get('ADMIN_TOKEN', '')
    return bool(token) and request.args.get('token') == token


def _ago(ts):
    if not ts or int(ts) == 0:
        return 'never'
    diff = int(time.time()) - int(ts)
    if diff < 60:    return f'{diff}s ago'
    if diff < 3600:  return f'{diff // 60}m ago'
    if diff < 86400: return f'{diff // 3600}h ago'
    return f'{diff // 86400}d ago'


def _fmt(n):
    n = int(n or 0)
    if n >= 1_000_000_000: return f'{n / 1_000_000_000:.1f}B'
    if n >= 1_000_000:     return f'{n / 1_000_000:.1f}M'
    if n >= 1_000:         return f'{n / 1_000:.1f}K'
    return str(n)


@admin_bp.route('/admin')
def admin_dashboard():
    if not _authed():
        return Response('Unauthorized', 401)

    now = int(time.time())
    try:
        results = pipeline([
            # 0: total registered accounts
            ('SELECT COUNT(*) as n FROM users', None),
            # 1: new accounts in last 24h
            ('SELECT COUNT(*) as n FROM users WHERE created_at > ?', [now - 86400]),
            # 2: new accounts in last 7 days
            ('SELECT COUNT(*) as n FROM users WHERE created_at > ?', [now - 604800]),
            # 3: active now (~2 min — auto-save fires every 60s)
            ('SELECT COUNT(*) as n FROM player_state WHERE last_saved > ?', [now - 120]),
            # 4: active last 5 min
            ('SELECT COUNT(*) as n FROM player_state WHERE last_saved > ?', [now - 300]),
            # 5: active last 15 min
            ('SELECT COUNT(*) as n FROM player_state WHERE last_saved > ?', [now - 900]),
            # 6: active last 60 min
            ('SELECT COUNT(*) as n FROM player_state WHERE last_saved > ?', [now - 3600]),
            # 7: aggregate engagement stats
            ('SELECT AVG(total_clicks) as avg_clicks, AVG(total_kills) as avg_kills, '
             'AVG(CAST(level AS REAL)) as avg_level, MAX(level) as max_level, '
             'SUM(total_kills) as sum_kills, SUM(total_clicks) as sum_clicks, '
             'SUM(total_gold) as sum_gold FROM player_state', None),
            # 8: ALL players sorted by level DESC
            ('SELECT u.id, u.username, ps.level, ps.total_clicks, ps.total_kills, '
             'ps.total_gold, ps.last_saved '
             'FROM player_state ps JOIN users u ON u.id = ps.user_id '
             'ORDER BY ps.level DESC, ps.total_clicks DESC', None),
            # 9: players active in last hour
            ('SELECT u.id, u.username, ps.level, ps.total_clicks, ps.last_saved '
             'FROM player_state ps JOIN users u ON u.id = ps.user_id '
             'WHERE ps.last_saved > ? ORDER BY ps.last_saved DESC', [now - 3600]),
        ])
    except Exception as e:
        return Response(f'<pre>DB error: {_html.escape(str(e))}</pre>', 500,
                        {'Content-Type': 'text/html'})

    total_users  = int(rows_as_dicts(results[0])[0]['n'] or 0)
    new_today    = int(rows_as_dicts(results[1])[0]['n'] or 0)
    new_week     = int(rows_as_dicts(results[2])[0]['n'] or 0)
    active_2m    = int(rows_as_dicts(results[3])[0]['n'] or 0)
    active_5m    = int(rows_as_dicts(results[4])[0]['n'] or 0)
    active_15m   = int(rows_as_dicts(results[5])[0]['n'] or 0)
    active_60m   = int(rows_as_dicts(results[6])[0]['n'] or 0)

    agg        = rows_as_dicts(results[7])[0]
    avg_clicks = round(float(agg['avg_clicks'] or 0))
    avg_kills  = round(float(agg['avg_kills']  or 0))
    avg_level  = round(float(agg['avg_level']  or 0), 1)
    max_level  = int(agg['max_level']  or 0)
    sum_kills  = int(agg['sum_kills']  or 0)
    sum_clicks = int(agg['sum_clicks'] or 0)
    sum_gold   = int(agg['sum_gold']   or 0)

    all_players    = rows_as_dicts(results[8])
    recent_players = rows_as_dicts(results[9])

    def _del_btn(uid, uname):
        safe = _html.escape(str(uname))
        return (f'<button class="del-btn" '
                f'onclick="delUser({uid},\'{safe}\')"'
                f'>✕ Remove</button>')

    def _row_all(p):
        name = _html.escape(str(p['username']))
        last = _ago(p["last_saved"])
        style = ' style="color:#88ee88"' if (now - int(p["last_saved"] or 0)) < 3600 else ''
        return (f'<tr data-name="{name.lower()}">'
                f'<td>{name}</td><td>{p["level"]}</td>'
                f'<td>{_fmt(p["total_clicks"])}</td><td>{_fmt(p["total_kills"])}</td>'
                f'<td>{_fmt(p["total_gold"])} gp</td>'
                f'<td{style}>{last}</td>'
                f'<td>{_del_btn(p["id"], p["username"])}</td></tr>')

    def _row_recent(p):
        name = _html.escape(str(p['username']))
        return (f'<tr><td>{name}</td><td>{p["level"]}</td>'
                f'<td>{_fmt(p["total_clicks"])}</td>'
                f'<td style="color:#88ee88">{_ago(p["last_saved"])}</td>'
                f'<td>{_del_btn(p["id"], p["username"])}</td></tr>')

    all_rows    = ''.join(_row_all(p)    for p in all_players)
    recent_rows = ''.join(_row_recent(p) for p in recent_players)
    if not all_rows:
        all_rows = ('<tr><td colspan="7" style="color:#444;text-align:center;padding:16px">'
                    'No players yet</td></tr>')
    if not recent_rows:
        recent_rows = ('<tr><td colspan="5" style="color:#444;text-align:center;padding:16px">'
                       'No players active in the last hour</td></tr>')

    # ── Cheater log (permanent — stored in DB) ──
    cheat_entries = get_cheat_log()  # already sorted most-recent-first by DB query
    # Enrich with user_id->username where we have it, group by user_id
    seen_cheaters: dict[int, dict] = {}
    for e in cheat_entries:
        uid = e['user_id']
        if uid not in seen_cheaters:
            seen_cheaters[uid] = {
                'user_id':   uid,
                'username':  e['username'],
                'level':     e['level'],
                'gold':      e['gold'],
                'violations': [],
            }
        seen_cheaters[uid]['violations'].append(
            f'{e["violation"]} ({_ago(e["ts"])})'
        )

    def _row_cheat(c):
        name = _html.escape(str(c['username']))
        viols = _html.escape(', '.join(c['violations'][:5]))
        return (f'<tr>'
                f'<td style="color:#888">{c["user_id"]}</td>'
                f'<td style="color:#ff6655">{name}</td>'
                f'<td>{c["level"]}</td>'
                f'<td>{_fmt(c["gold"])} gp</td>'
                f'<td style="color:#bb4444;font-size:11px">{viols}</td>'
                f'<td>{_del_btn(c["user_id"], c["username"])}</td>'
                f'</tr>')

    cheat_rows = ''.join(_row_cheat(c) for c in seen_cheaters.values())
    if not cheat_rows:
        cheat_rows = ('<tr><td colspan="6" style="color:#444;text-align:center;padding:16px">'
                      'No violations detected since last restart</td></tr>')

    token_esc = _html.escape(request.args.get('token', ''))

    page = f'''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>RWK Admin</title>
<style>
*{{box-sizing:border-box;margin:0;padding:0}}
body{{background:#080808;color:#ccb88a;font-family:'Courier New',monospace;font-size:13px;padding:24px;max-width:1100px;margin:0 auto}}
h1{{color:#e8d090;font-size:17px;margin-bottom:3px}}
.sub{{color:#444;font-size:11px;margin-bottom:28px}}
.sec{{color:#553300;font-size:10px;text-transform:uppercase;letter-spacing:2px;border-bottom:1px solid #181818;padding-bottom:5px;margin-bottom:12px}}
.grid{{display:grid;gap:10px;margin-bottom:24px}}
.g5{{grid-template-columns:repeat(5,1fr)}}
.g4{{grid-template-columns:repeat(4,1fr)}}
.g3{{grid-template-columns:repeat(3,1fr)}}
.g2{{grid-template-columns:repeat(2,1fr)}}
.card{{background:#0e0e0e;border:1px solid #1c1c1c;padding:14px 16px}}
.lbl{{color:#444;font-size:10px;text-transform:uppercase;letter-spacing:1px;margin-bottom:5px}}
.val{{font-size:26px;font-weight:bold;color:#e8d090}}
.val.green{{color:#55cc55}}
.val.dim{{color:#997744}}
.val.grey{{color:#666}}
table{{width:100%;border-collapse:collapse;background:#0e0e0e;border:1px solid #1c1c1c;margin-bottom:28px}}
th{{background:#0a0a0a;color:#553300;font-size:10px;text-transform:uppercase;letter-spacing:1px;padding:8px 12px;text-align:left;border-bottom:1px solid #1c1c1c}}
td{{padding:7px 12px;border-bottom:1px solid #141414;color:#bbaa77}}
tr:last-child td{{border-bottom:none}}
tr:hover td{{background:#111}}
.del-btn{{background:#1a0000;border:1px solid #550000;color:#cc3333;font-family:'Courier New',monospace;font-size:10px;padding:3px 8px;cursor:pointer}}
.del-btn:hover{{background:#330000;border-color:#882222}}
@media(max-width:700px){{.g5,.g4{{grid-template-columns:repeat(2,1fr)}}}}
</style>
</head>
<body>
<h1>⚔ Rotworm Killer — Admin Dashboard</h1>
<div class="sub">Refreshes every 60 seconds &nbsp;·&nbsp; <span id="ts"></span></div>

<div class="sec">Active Players</div>
<div class="grid g5">
  <div class="card"><div class="lbl">Online Now</div><div class="val green">{active_2m}</div></div>
  <div class="card"><div class="lbl">Last 5 min</div><div class="val">{active_5m}</div></div>
  <div class="card"><div class="lbl">Last 15 min</div><div class="val dim">{active_15m}</div></div>
  <div class="card"><div class="lbl">Last 60 min</div><div class="val dim">{active_60m}</div></div>
  <div class="card"><div class="lbl">Total Accounts</div><div class="val grey">{total_users}</div></div>
</div>

<div class="sec">New Registrations</div>
<div class="grid g2">
  <div class="card"><div class="lbl">Last 24 hours</div><div class="val">{new_today}</div></div>
  <div class="card"><div class="lbl">Last 7 days</div><div class="val dim">{new_week}</div></div>
</div>

<div class="sec">Engagement (per player, all-time averages)</div>
<div class="grid g4">
  <div class="card"><div class="lbl">Avg Clicks</div><div class="val">{_fmt(avg_clicks)}</div></div>
  <div class="card"><div class="lbl">Avg Kills</div><div class="val">{_fmt(avg_kills)}</div></div>
  <div class="card"><div class="lbl">Avg Level</div><div class="val">{avg_level}</div></div>
  <div class="card"><div class="lbl">Highest Level</div><div class="val">{max_level}</div></div>
</div>

<div class="sec">Global Totals</div>
<div class="grid g3">
  <div class="card"><div class="lbl">Total Kills</div><div class="val dim">{_fmt(sum_kills)}</div></div>
  <div class="card"><div class="lbl">Total Clicks</div><div class="val dim">{_fmt(sum_clicks)}</div></div>
  <div class="card"><div class="lbl">Total Gold Earned</div><div class="val dim">{_fmt(sum_gold)}</div></div>
</div>

<div class="sec">All Players ({len(all_players)}) — <small>sorted by level ↓ · green = active last hour</small></div>
<input id="player-search" type="text" placeholder="Search by name..." oninput="filterPlayers(this.value)"
  style="background:#111;border:1px solid #2a2a2a;color:#ccb88a;font-family:'Courier New',monospace;font-size:12px;padding:6px 10px;width:260px;margin-bottom:8px;outline:none">
<table>
  <thead><tr><th>Username</th><th>Level</th><th>Clicks</th><th>Kills</th><th>Gold Earned</th><th>Last Seen</th><th></th></tr></thead>
  <tbody id="all-players-tbody">{all_rows}</tbody>
</table>

<div class="sec">Active in Last Hour</div>
<table>
  <thead><tr><th>Username</th><th>Level</th><th>Clicks</th><th>Last Seen</th><th></th></tr></thead>
  <tbody>{recent_rows}</tbody>
</table>

<div class="sec" style="color:#882222">⚠ Flagged Cheaters (permanent log)</div>
<table>
  <thead><tr><th>ID</th><th>Username</th><th>Level</th><th>Gold</th><th>Violations</th><th></th></tr></thead>
  <tbody>{cheat_rows}</tbody>
</table>

<script>
document.getElementById('ts').textContent = new Date().toLocaleTimeString();
setTimeout(() => location.reload(), 60000);

function filterPlayers(q) {{
  const rows = document.querySelectorAll('#all-players-tbody tr');
  const lq = q.toLowerCase();
  rows.forEach(r => {{
    r.style.display = (!lq || r.dataset.name.includes(lq)) ? '' : 'none';
  }});
}}

async function delUser(uid, uname) {{
  if (!confirm('Delete account "' + uname + '" (id=' + uid + ')? This cannot be undone.')) return;
  const res = await fetch('/admin/delete-user', {{
    method: 'POST',
    headers: {{'Content-Type': 'application/json'}},
    body: JSON.stringify({{token: '{token_esc}', user_id: uid}})
  }});
  const data = await res.json();
  if (data.ok) {{
    alert('Deleted: ' + uname);
    location.reload();
  }} else {{
    alert('Error: ' + (data.error || 'unknown'));
  }}
}}
</script>
</body>
</html>'''

    return Response(page, 200, {'Content-Type': 'text/html; charset=utf-8'})


@admin_bp.route('/admin/caps')
def admin_caps():
    """Per-player computed rate-cap analysis — /admin/caps?token=X"""
    if not _authed():
        return Response('Unauthorized', 401)

    try:
        res = execute(
            'SELECT u.id, u.username, ps.level, ps.gold, '
            'ps.area_index, ps.weapon_index, ps.skill_levels '
            'FROM player_state ps JOIN users u ON u.id = ps.user_id '
            'ORDER BY ps.level DESC',
            []
        )
    except Exception as e:
        return Response(f'<pre>DB error: {_html.escape(str(e))}</pre>', 500,
                        {'Content-Type': 'text/html'})

    players = rows_as_dicts(res)
    _RATE_MULT       = 8
    _CLICK_GOLD_FLOOR = 300
    _CLICK_EXP_FLOOR  = 1_000
    SAVE_WIN = 60  # seconds

    rows_html = []
    for p in players:
        skills  = json.loads(p.get('skill_levels') or '{}')
        wi      = int(p.get('weapon_index') or 0)
        ai      = int(p.get('area_index')   or 0)
        lv      = int(p.get('level')        or 1)
        name    = _html.escape(str(p['username']))

        g_rate, e_rate = _compute_offline_rate(skills, wi, ai)
        cap_g  = max(_CLICK_GOLD_FLOOR, g_rate * _RATE_MULT)
        cap_e  = max(_CLICK_EXP_FLOOR,  e_rate * _RATE_MULT)
        src_g  = 'floor' if g_rate * _RATE_MULT < _CLICK_GOLD_FLOOR else 'computed'
        src_e  = 'floor' if e_rate * _RATE_MULT < _CLICK_EXP_FLOOR  else 'computed'
        c_src  = '#888' if src_g == 'floor' else '#88cc88'

        rows_html.append(
            f'<tr>'
            f'<td>{lv}</td>'
            f'<td>{name}</td>'
            f'<td>area {ai} / wep {wi}</td>'
            f'<td style="color:{c_src}">{cap_g:,.0f}/s <span style="color:#444;font-size:10px">({src_g})</span></td>'
            f'<td>{cap_g*SAVE_WIN:,.0f}</td>'
            f'<td>{cap_e:,.0f}/s</td>'
            f'<td>{cap_e*SAVE_WIN:,.0f}</td>'
            f'<td style="color:#555">{g_rate:,.0f}/s</td>'
            f'</tr>'
        )

    tbody = ''.join(rows_html) or '<tr><td colspan="8" style="color:#444;text-align:center;padding:16px">No players</td></tr>'

    page = f'''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"><title>RWK Cap Analysis</title>
<style>
*{{box-sizing:border-box;margin:0;padding:0}}
body{{background:#080808;color:#ccb88a;font-family:'Courier New',monospace;font-size:12px;padding:24px;max-width:1200px;margin:0 auto}}
h1{{color:#e8d090;font-size:16px;margin-bottom:4px}}
.sub{{color:#555;font-size:10px;margin-bottom:20px}}
table{{width:100%;border-collapse:collapse;background:#0e0e0e;border:1px solid #1c1c1c}}
th{{background:#0a0a0a;color:#553300;font-size:10px;text-transform:uppercase;letter-spacing:1px;padding:8px 10px;text-align:left;border-bottom:1px solid #1c1c1c}}
td{{padding:6px 10px;border-bottom:1px solid #111;color:#bbaa77}}
tr:hover td{{background:#111}}
.note{{color:#555;font-size:10px;margin-top:14px}}
</style>
</head>
<body>
<h1>⚔ Rate Cap Analysis — All Players</h1>
<div class="sub">Multiplier: 8× computed offline rate&nbsp;·&nbsp;Floor: 300 gold/s, 1000 exp/s&nbsp;·&nbsp;"Max/save" = cap × 60s</div>
<table>
<thead><tr>
  <th>Lv</th><th>Username</th><th>Area/Weapon</th>
  <th>Gold cap/s</th><th>Max gold/save</th>
  <th>Exp cap/s</th><th>Max exp/save</th>
  <th>Actual gold/s</th>
</tr></thead>
<tbody>{tbody}</tbody>
</table>
<p class="note">Green cap/s = computed from player build. Grey = floor applied (player is weak/early game).</p>
<p class="note">Total players: {len(players)}</p>
</body>
</html>'''

    return Response(page, 200, {'Content-Type': 'text/html; charset=utf-8'})


@admin_bp.route('/admin/player-lookup')
def player_lookup():
    """GET /admin/player-lookup?token=...&username=...
    Returns the current DB state for a player by username.
    """
    if not _authed():
        return jsonify({'error': 'Unauthorized'}), 401
    username = (request.args.get('username') or '').strip()
    if not username:
        return jsonify({'error': 'username param required'}), 400
    r = execute('SELECT id FROM users WHERE LOWER(username) = LOWER(?)', [username])
    rows = rows_as_dicts(r)
    if not rows:
        return jsonify({'error': 'User not found'}), 404
    uid = int(rows[0]['id'])
    ps = execute(
        'SELECT level, exp, gold, area_index, max_area_index, weapon_index, '
        'total_kills, total_gold, total_clicks, last_saved FROM player_state WHERE user_id = ?',
        [uid]
    )
    ps_rows = rows_as_dicts(ps)
    if not ps_rows:
        return jsonify({'error': 'No player state found'}), 404
    row = ps_rows[0]
    return jsonify({
        'user_id':       uid,
        'username':      username,
        'level':         int(row.get('level') or 1),
        'exp':           int(row.get('exp') or 0),
        'gold':          int(row.get('gold') or 0),
        'area_index':    int(row.get('area_index') or 0),
        'weapon_index':  int(row.get('weapon_index') or 0),
        'total_kills':   int(row.get('total_kills') or 0),
        'total_gold':    int(row.get('total_gold') or 0),
        'last_saved':    _ago(row.get('last_saved')),
    })


@admin_bp.route('/admin/restore-player', methods=['POST'])
def restore_player():
    """
    Manually override a player's level, exp, and gold.
    Used to recover players who suffered rollbacks due to server bugs.
    POST body: {token, username OR user_id, level, exp (optional), gold (optional)}
    """
    data  = request.get_json(force=True) or {}
    token = os.environ.get('ADMIN_TOKEN', '')
    if not token or data.get('token') != token:
        return jsonify({'error': 'Unauthorized'}), 401

    # Accept either username or user_id
    if 'username' in data and 'user_id' not in data:
        uname = str(data['username']).strip()
        r = execute('SELECT id FROM users WHERE LOWER(username) = LOWER(?)', [uname])
        rows = rows_as_dicts(r)
        if not rows:
            return jsonify({'error': f'User "{uname}" not found'}), 404
        user_id = int(rows[0]['id'])
    else:
        try:
            user_id = int(data['user_id'])
        except (KeyError, ValueError, TypeError):
            return jsonify({'error': 'username or user_id is required'}), 400

    try:
        level = int(data['level'])
    except (KeyError, ValueError, TypeError):
        return jsonify({'error': 'level is required'}), 400

    if level < 1 or level > 9999:
        return jsonify({'error': 'level out of range'}), 400

    # Check user exists
    r = execute('SELECT username FROM users WHERE id = ?', [user_id])
    rows = rows_as_dicts(r)
    if not rows:
        return jsonify({'error': 'User not found'}), 404
    username = rows[0]['username']

    # Get current state so we preserve everything not being overridden
    ps = execute('SELECT * FROM player_state WHERE user_id = ?', [user_id])
    ps_rows = rows_as_dicts(ps)
    if not ps_rows:
        return jsonify({'error': 'Player state not found — player may never have logged in'}), 404

    exp  = int(data.get('exp',  0))
    gold = int(data.get('gold', ps_rows[0].get('gold') or 0))

    execute(
        'UPDATE player_state SET level=?, exp=?, gold=?, last_saved=? WHERE user_id=?',
        [level, exp, gold, int(time.time()), user_id],
    )
    print(f'[admin] Restored player id={user_id} username={username} → level={level} exp={exp} gold={gold}', flush=True)
    return jsonify({'ok': True, 'username': username, 'level': level, 'exp': exp, 'gold': gold})


@admin_bp.route('/admin/delete-user', methods=['POST'])
def delete_user():
    data  = request.get_json(force=True) or {}
    token = os.environ.get('ADMIN_TOKEN', '')
    if not token or data.get('token') != token:
        return jsonify({'error': 'Unauthorized'}), 401

    try:
        user_id = int(data['user_id'])
    except (KeyError, ValueError, TypeError):
        return jsonify({'error': 'Invalid user_id'}), 400

    # Fetch username for the log before deleting
    r = execute('SELECT username FROM users WHERE id = ?', [user_id])
    rows = rows_as_dicts(r)
    if not rows:
        return jsonify({'error': 'User not found'}), 404
    username = rows[0]['username']

    execute('DELETE FROM player_state WHERE user_id = ?', [user_id])
    execute('DELETE FROM users WHERE id = ?', [user_id])
    ban_user(user_id)  # immediately block any in-flight saves from this user
    print(f'[admin] Deleted user id={user_id} username={username}', flush=True)

    return jsonify({'ok': True, 'deleted': username})
