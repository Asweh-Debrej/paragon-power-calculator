"""Standalone handoff consistency check; not an in-game or app test."""
from pathlib import Path
import csv, json, itertools, bisect
from fractions import Fraction
from math import ceil

ROOT = Path(__file__).resolve().parents[1]
def load(name):
    return json.loads((ROOT / name).read_text(encoding='utf-8'))

p = load('data/degree-profile.json')
th = p['powerDegreeRequirements']
assert len(th) == 100 and th[0] == 0 and th[-1] == 200000
assert all(type(v) is int for v in th) and all(a < b for a,b in zip(th,th[1:]))
assert (p['maxPowerFromPops'],p['maxPowerFromMoneySpent'],p['maxPowerFromNonTier5Count'],p['maxPowerFromTier5Count']) == (125000,80000,0,50000)
rows = load('data/prices-medium.json')['towers']
ids = {r['id'] for r in rows}
assert len(rows) == len(ids) == 14
assert all(len(r['upgrade_prices']) == 3 and all(len(a) == 5 for a in r['upgrade_prices']) for r in rows)
values = [n for r in rows for n in [r['base'],r['paragon_upgrade'],*(v for a in r['upgrade_prices'] for v in a)]]
assert len(values) == 238 and all(type(v) is int and v > 0 for v in values)
assets = load('data/asset-manifest.json')['paragons']
assert len(assets) == 14 and {r['id'] for r in assets} == ids
assert len({r['required_local_path'] for r in assets}) == 14
assert {r['id']:r['name'] for r in assets} == {r['id']:r['paragon'] for r in rows}, 'Asset naming mismatch; investigate'

def degree(power):
    assert power >= 0
    return bisect.bisect_right(th, min(power, p['MaxInvestment']))
with (ROOT/'tests/degree-boundaries.csv').open() as f:
    boundaries = list(csv.DictReader(f))
assert len(boundaries) == 200
for r in boundaries:
    assert degree(int(r['power'])) == int(r['expected_degree']), r

def model(x):
    C,D,G,S,I,E,T = (x[k] for k in ('paragonPriceBasis','eligibleDamage','eligibleIncome','eligiblePaidCash','finalSlider','extraTier5','totems'))
    assert C > 0 and all(type(v) is int and v >= 0 for v in (C,D,G,S,I,E,T))
    markup = 1 + Fraction(str(p['paidContributionPenalty']))
    d = min(p['maxPowerFromPops'],(D + p['cashEarnedContributionModifier']*G)//p['popsOverX'])
    c = min(p['maxPowerFromMoneySpent'],int(p['moneySpentOverX']*(S+Fraction(I)/markup)/C))
    e = min(p['maxPowerFromTier5Count'],p['tier5TowersMultByX']*E)
    t = p['totemPower_community']*T
    total = min(p['MaxInvestment'],d+c+e+t)
    return dict(damagePower=d,cashPower=c,extraT5Power=e,totemPower=t,effectivePower=total,degree=degree(total))
models = load('tests/model-cases.json')['cases']
for r in models:
    assert model(r['inputs']) == r['expected'], r['name']

paths = [x for x in itertools.product(range(6),repeat=3) if sum(v>0 for v in x)<=2 and sum(v>2 for v in x)<=1]
assert len(paths)==64 and sum(max(x)<=4 for x in paths)==49 and sum(max(x)==5 for x in paths)==15

# Exhaustively enumerate all allowed tower multisets in the small fixtures;
# use exact inverse for minimum integer slider, then replay forward.
fixture = load('tests/solver-small.json')
common = fixture['common']
row = next(r for r in rows if r['id']==common['family'])
C = row['paragon_upgrade']
def cost(path):
    return row['base']+sum(sum(a[:int(n)]) for a,n in zip(row['upgrade_prices'],path))
assert cost('000')==200 and cost('042')==8430
for case in fixture['cases']:
    results=[]
    for count in range(case['maxNewTowers']+1):
        for mix in itertools.combinations_with_replacement(common['allowedNewPaths'],count):
            S=sum(map(cost,mix))
            room=case.get('budget', C+4*C+ceil(Fraction(21,5)*C))-C-S
            if room<0: continue
            limit=min(room, int(Fraction(21,5)*C))
            def forward(slider):
                return model(dict(paragonPriceBasis=C,eligibleDamage=0,eligibleIncome=0,eligiblePaidCash=S,finalSlider=slider,extraTier5=0,totems=0))['degree']
            if 'target' in case:
                target=case['target']
            else:
                target=forward(limit)
            slider=max(0,ceil((Fraction(th[target-1]*C,p['moneySpentOverX'])-S)*Fraction(21,20)))
            if slider>limit or forward(slider)<target: continue
            result=dict(degree=forward(slider),cashNeededNow=C+S+slider,newTowers=count,slider=slider,paths=list(mix))
            results.append(result)
    key = {'easy':lambda r:(r['newTowers'],r['cashNeededNow'],r['paths']), 'cheapest':lambda r:(r['cashNeededNow'],r['newTowers'],r['paths']), 'highest':lambda r:(-r['degree'],r['cashNeededNow'],r['newTowers'],r['paths'])}[case['preference']]
    best=min(results,key=key) if results else None
    assert best==case['expected'], (case['id'],best,case['expected'])

print(f'PASS: 14 price rows / 238 prices / 14 icon mappings (metadata only); {len(boundaries)} degree cases; {len(models)} arithmetic cases; 216 path combinations (64 legal); {len(fixture["cases"])} bounded solver cases.')
print('No runtime game, production app, source freshness or image-binary validation performed.')
