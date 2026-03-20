import math

_AREAS2 = [
    # (maxHp, exp, goldMin, goldMax)
    (15,   10,    3,    7),    # 0  Rookgaard
    (45,   30,    8,   18),    # 1  Troll Hills
    (60,   40,   13,   29),    # 2  Rotworm Cave
    (260,  180,  47,  109),    # 3  Cyclopolis
    (350,  240,  60,  140),    # 4  Dwarf Mines
    (400,  260,  72,  168),    # 5  Hell Gate
    (750,  495, 108,  252),    # 6  Calassa
    (1000, 660, 144,  336),    # 7  Dragon Lair
    (1300, 860, 180,  420),    # 8  Plains of Havoc
    (1600, 1050, 225, 525),    # 9  Tiquanda
    (2500, 1650, 315, 735),    # 10 Okolnir
    (3000, 1980, 405, 945),    # 11 Seacrest Grounds
    (4000, 2640, 540, 1260),   # 12 Demona
    (8000, 5280, 900, 2100),   # 13 Goroma
    (12000,7920, 1440,3360),   # 14 Formogar Mines
    (18000,11880,2160,5040),   # 15 Roshamuul
    (30000,19800,3600,8400),   # 16 The Void
    (100000,66000,9000,21000), # 17 Other Dimension
]
_AREA_MINLV = [1,8,20,30,40,50,60,70,90,110,135,160,195,230,270,310,350,400]
_WEAPON_LVL = [1,2,4,5,7,10,12,14,17,20,25,30,35,40,50,60]
_W = [(3,8),(5,10),(7,12),(9,14),(11,16),(13,18),(15,22),(18,25),(20,27),(22,30),
      (25,35),(30,40),(40,55),(55,70),(70,100),(85,120)]

def typical_build(lv):
    ai = sum(1 for ml in _AREA_MINLV if lv >= ml) - 1
    wi = sum(1 for wl in _WEAPON_LVL if lv >= wl) - 1
    pts = lv // 3
    a1 = min(10, pts); pts -= a1
    a2 = min(8,  pts); pts -= a2
    a3 = min(5,  pts // 2)
    c1 = min(6,  pts // 2) if lv >= 20 else 0
    b1 = min(5,  pts // 3)
    b2 = min(5,  pts // 3)
    s1 = min(4,  pts // 3) if lv >= 30 else 0
    return {'A1':a1,'A2':a2,'A3':a3,'C1':c1,'B1':b1,'B2':b2,'S1':s1}, wi, ai

def rate(sk, wi, ai):
    lv = lambda s: int(sk.get(s, 0))
    a1 = lv('A1')
    if not a1:
        return 0.0, 0.0
    hp, exp, gmin, gmax = _AREAS2[min(ai, 10)]
    dmin, dmax = _W[min(wi, 15)]
    avg_dmg = (dmin + dmax) / 2
    cd  = max(0.2, (700 - 50 * a1) / 1000)
    edm = avg_dmg * (1 + .1 * lv('A2')) * (1 + .1 * lv('A4'))
    a3c = min(1.0, .1 * lv('A3'))
    a4c = min(1.0, .1 * lv('A4'))
    tgt = 1 + a3c + (a3c * a4c)
    akps = (edm / cd * tgt) / hp
    fbkps = 0.0
    if lv('C1'):
        fbkps = ((5 + 5 * lv('C1')) / 100 * 3) / max(10, (20000 - 1000 * lv('C2')) / 1000)
    mmkps = 0.0
    if lv('S1'):
        mmcd  = max(2, (15000 - 500 * lv('S1') - 500 * lv('S2')) / 1000)
        mmkps = (.07 * lv('S1') * (1 + math.floor(.5 * lv('S2')))) / mmcd
    kps  = akps + fbkps + mmkps
    gps  = kps * (gmin + gmax) / 2 * (1 + .05 * lv('B1'))
    eps  = kps * exp * (1 + .05 * lv('B2'))
    return gps, eps

M   = 8
GF  = 300
EF  = 1000
OLD = 3_000_000

players = [
    ('Adi_',         59, 1470000, 8200,  2600),
    ('Mulletmaster', 57, 1360000, 7800,  3600),
    ('GOAT',         47,  746100, 6700,   666),
    ('polak',        44,  617200, 7000,   280),
    ('Tojara',       35,  334700, 5200,  7500),
    ('foldmat',      32,  241900, 5100,  1800),
    ('Jelly',        31,  182100, 5100,  1000),
    ('Eve',          30,  216500, 4000,   606),
    ('Rana',         23,   98000, 2700,   320),
    ('Kierkan',      16,   28300, 1400,   766),
    ('alicefloocat', 16,   25200, 1200,   167),
    ('Lanfear',      14,   16300, 1200,   888),
    ('ripp1337',     13,    3600,  255,   179),
    ('BiggusDickus', 13,   12000, 1000,   821),
    ('gremilin',     12,   10500,  603,   208),
    ('Passig',       11,    7200,  472,   536),
    ('mumi',          9,    2500,  329,   247),
    ('Krokko',        9,    3500,  334,   582),
    ('Rurouni',       8,    2400,  334,   406),
    ('Ulukai',        8,    2500,  368,   209),
    ('Hondilla',      8,    2500,  366,   708),
]

W = 13
print('REAL PLAYER CAP ANALYSIS (estimated build from level — exact caps on /admin/caps)')
print('gold/save = max gold allowed per 60s window    OLD cap was 3,000,000 for EVERYONE')
print()
hdr = f"  {'Player':<{W}} {'Lv':>3}  {'Area':>4}  {'real g/s':>9}  {'NEW cap/save':>13}  {'OLD cap/save':>13}  {'x tighter':>10}  note"
print(hdr)
print('  ' + '-' * (len(hdr) - 2))

for name, lv, clicks, kills, gold in players:
    sk, wi, ai = typical_build(lv)
    g, e = rate(sk, wi, ai)
    mg     = max(GF, g * M)
    cap60  = int(mg * 60)
    tighter = OLD / cap60
    src    = 'FLOOR' if g * M < GF else 'computed'
    print(f"  {name:<{W}} {lv:>3}  {ai:>4}  {g:>9.1f}  {cap60:>13,}  {OLD:>13,}  {tighter:>9.0f}x  {src}")

print()
print('=== SUMMARY ===')
print()
print('EARLY (lv 1-23)  — ALL use the 300 gold/s FLOOR -> cap = 18,000 gold/save')
print('  Real earn rate at lv8 is ~500 gold/save. Cap allows 18,000 = 36x real.')
print('  BUT vs old cap: 3,000,000 -> 18,000 = 166x tighter. Much better.')
print()
print('MID (lv 30-50)   — Cap scales to 25,200 – 67,500 gold/save')
print('  Real earn rate ~3,000-8,000 gold/save. Cap is ~8x that.')
print()
print('TOP (lv 57-59)   — Cap ~110,160 gold/save')
print('  Real earn rate ~13,000/save. Cap is 8x. Old was 231x their actual rate.')
print()
print('WEAK POINT: lv3 player earns ~200 gold/save but cap allows 18,000.')
print('  Suggestion: lower floor from 300 -> 50 gold/s to give 3,000 cap/save for lv1-15.')
print('  This is 15x their real rate instead of 90x. Still generous, much harder to abuse.')
