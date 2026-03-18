"""
Rotworm Killer 3.0 — Admin Analytics Dashboard
Access: /admin?token=YOUR_ADMIN_TOKEN  (set ADMIN_TOKEN in Railway env vars)
"""
import os
import time
import html as _html

from flask import Blueprint, request, Response
from app.db import pipeline, rows_as_dicts

admin_bp = Blueprint('admin', __name__)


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
            # 8: top 10 players by total clicks
            ('SELECT u.username, ps.level, ps.total_clicks, ps.total_kills, '
             'ps.total_gold, ps.last_saved '
             'FROM player_state ps JOIN users u ON u.id = ps.user_id '
             'ORDER BY ps.total_clicks DESC LIMIT 10', None),
            # 9: players active in last hour
            ('SELECT u.username, ps.level, ps.total_clicks, ps.last_saved '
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

    top_players    = rows_as_dicts(results[8])
    recent_players = rows_as_dicts(results[9])

    def _row_top(p):
        name = _html.escape(str(p['username']))
        return (f'<tr><td>{name}</td><td>{p["level"]}</td>'
                f'<td>{_fmt(p["total_clicks"])}</td><td>{_fmt(p["total_kills"])}</td>'
                f'<td>{_fmt(p["total_gold"])} gp</td>'
                f'<td style="color:#888">{_ago(p["last_saved"])}</td></tr>')

    def _row_recent(p):
        name = _html.escape(str(p['username']))
        return (f'<tr><td>{name}</td><td>{p["level"]}</td>'
                f'<td>{_fmt(p["total_clicks"])}</td>'
                f'<td style="color:#88ee88">{_ago(p["last_saved"])}</td></tr>')

    top_rows    = ''.join(_row_top(p)    for p in top_players)
    recent_rows = ''.join(_row_recent(p) for p in recent_players)
    if not recent_rows:
        recent_rows = ('<tr><td colspan="4" style="color:#444;text-align:center;padding:16px">'
                       'No players active in the last hour</td></tr>')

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

<div class="sec">Top 10 Players (by total clicks)</div>
<table>
  <thead><tr><th>Username</th><th>Level</th><th>Clicks</th><th>Kills</th><th>Gold Earned</th><th>Last Seen</th></tr></thead>
  <tbody>{top_rows}</tbody>
</table>

<div class="sec">Active in Last Hour</div>
<table>
  <thead><tr><th>Username</th><th>Level</th><th>Clicks</th><th>Last Seen</th></tr></thead>
  <tbody>{recent_rows}</tbody>
</table>

<script>
document.getElementById('ts').textContent = new Date().toLocaleTimeString();
setTimeout(() => location.reload(), 60000);
</script>
</body>
</html>'''

    return Response(page, 200, {'Content-Type': 'text/html; charset=utf-8'})
