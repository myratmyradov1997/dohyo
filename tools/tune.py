#!/usr/bin/env python3
"""Подбор чисел для соперников лестницы: каждый должен проигрывать программам своего уровня и бить более простые.
   python3 tools/tune.py Сторож [сколько проб]. Идея соперника — в шаблоне, цели — доли серий, которые должен выиграть ученик."""
import json, os, pathlib, random, sys
sys.path.insert(0, str(pathlib.Path(__file__).parent)); from panel import series, root
from concurrent.futures import ThreadPoolExecutor
P = root / "tests/pupils"
PANEL = ["ram70", "ram", "ram_line", "three_slow", "three_mid", "three_sharp", "memory", "three_mid:0", "three_power:2"]
def f(n): a, _, g = n.partition(":"); return f"{P / a}.py" + (f":{g}" if g else "")
BLIND = """# Торопыга: носится от линии до линии вслепую
while True:
    if line_left() or line_right():
        back({B})
        wait({b})
        right({t})
        wait({w})
    else:
        forward({F})
"""
BULL = """# Бычок: атакует всё, что видит, но не следит за линией
while True:
    if distance() < {see}:
        forward({F})
    else:
        right({S})
"""
SEEK = """# {name}: {note}
side = 1

while True:
    front = distance()
    if (line_left() or line_right()) and front > {near}:
        back(100)
        wait({b})
        right({t})
        wait({w})
    elif front < {see}:
        forward({F})
    elif distance_left() < {see}:
        side = -1
        left({A})
    elif distance_right() < {see}:
        side = 1
        right({A})
    else:
        motors({S} * side, -{S} * side)
"""
FOX = """# Лис: не идёт лоб в лоб, а заходит дугой и бьёт под углом
side = 1

while True:
    front = distance()
    if (line_left() or line_right()) and front > {near}:
        back(100)
        wait({b})
        right({t})
        wait({w})
    elif front < {close} or touch():
        forward(100)
    elif front < {see}:
        if side == 1:
            motors(100, {K})
        else:
            motors({K}, 100)
    elif distance_left() < {see}:
        side = -1
        left({A})
    elif distance_right() < {see}:
        side = 1
        right({A})
    else:
        motors({S} * side, -{S} * side)
"""
THUNDER = """# Гром: ёкодзуна. Числа подобраны в тысячах тренировочных боёв
side = 1        # с какой стороны соперник: -1 слева, 1 справа
seen = -9       # когда видел его последний раз

def turn(power):
    motors(power * side, -power * side)

while True:
    front = distance()
    l = distance_left()
    r = distance_right()
    now = timer()

    if l < r:
        side = -1
    elif r < l:
        side = 1
    if min(front, l, r) < 90:
        seen = now

    if (line_left() or line_right()) and front > {near}:
        back(100)
        wait({b})
        turn({t})
        wait({w})
    elif line_back() and front > {far}:
        forward(100)
    elif front < {see}:
        if touch() or l == r:
            forward(100)
        elif l < r:
            motors({K}, 100)
        else:
            motors(100, {K})
    elif min(l, r) < {see}:
        turn({A})
    elif now - seen < {m}:
        turn({S})
    else:
        turn({Z})
"""
T = [25, 30, 35, 40, 45, 50, 55, 60, 65, 70]
common = dict(near=[10, 15, 20, 30], b=[.08, .12, .16, .2], t=[60, 80, 100], w=[.06, .1, .15, .2], see=[60, 80])
seek = lambda name, note, **k: dict(common, name=[name], note=[note], **{**dict(F=[80, 90, 100], A=T, S=T), **k})
#          шаблон, передача, числа, цели:                                       таран70 таран +линия медл средн резк память быстр силовая
JOBS = {
 "Торопыга": (BLIND, 1, dict(B=[60, 80, 100], b=[.1, .15, .2, .25], t=[50, 60, 70, 80, 100], w=[.1, .15, .2, .25, .3, .35], F=[55, 65, 75, 85, 100]), [30, 85, 95, 95, 100, 100, 100, 100, 100]),
 "Бычок": (BULL, 1, dict(see=[40, 60, 80], F=[70, 80, 90, 100], S=T), [0, 40, 60, 75, 95, 90, 90, 90, 90]),
 "Сторож": (SEEK, 1, seek("Сторож", "сначала линия, потом атака"), [0, 5, 10, 30, 75, 70, 75, 70, 70]),
 "Молния": (SEEK, 0, seek("Молния", "быстрая передача, поэтому поворачивает осторожно"), [0, 0, 5, 10, 40, 35, 35, 45, 80]),
 "Лис": (FOX, 1, dict(common, close=[8, 12, 16, 20, 25, 30], K=[55, 65, 75, 82, 88, 94], A=T, S=T), [0, 0, 5, 10, 30, 30, 30, 60, 30]),
 "Тяжеловес": (SEEK, 2, seek("Тяжеловес", "силовая передача, в лоб его не сдвинуть", A=[60, 70, 80, 90, 100], S=[60, 70, 80, 90, 100]), [0, 0, 5, 10, 45, 40, 40, 15, 30]),
 "Глазастый": (SEEK, 1, seek("Глазастый", "знает, с какой стороны соперник"), [0] * 4 + [20] * 5),
 "Гром": (THUNDER, 1, dict(common, far=[60, 80, 95], K=[60, 70, 76, 82, 88, 94], A=T, S=T, Z=T, m=[.3, .6, 1, 2]), [0] * 9),
}
def tune(name, tries, seed=1, gear=None, n=5):
    text, g, space, goal = JOBS[name]; g = g if gear is None else gear; rnd = random.Random(seed); d = root / "tmp/tune"; d.mkdir(parents=True, exist_ok=True); seen, top = set(), []
    def trial(c):
        file = d / f"{name}{abs(hash(json.dumps(c, sort_keys=True)))}.py"; file.write_text(text.format(**c))
        got = [series(f(p), f"{file}:{g}", n)[0] for p in PANEL]; file.unlink()
        return sum((a - w) ** 2 for a, w in zip(got, goal)) ** .5, c, got
    while len(seen) < tries:
        batch = []
        for _ in range(200):
            if len(batch) == 10: break
            if len(seen) < tries * .4 or not top: c = {k: rnd.choice(v) for k, v in space.items()}
            else:
                c = dict(rnd.choice(top[:4])[1])
                for k in rnd.sample(sorted(space), rnd.choice([1, 1, 2, 3])): c[k] = rnd.choice(space[k])
            key = json.dumps(c, sort_keys=True)
            if key not in seen: seen.add(key); batch.append(c)
        if not batch: break
        with ThreadPoolExecutor(5) as ex: top = sorted(top + list(ex.map(trial, batch)), key=lambda x: x[0])[:8]
    print(f"== {name}, передача {g}\nцель  {goal}")
    for bad, c, got in top[:3]: print(f"{bad:5.0f} {got} {json.dumps({k: v for k, v in c.items() if k not in ('name', 'note')})}")
    (d / f"{name}.py").write_text(text.format(**top[0][1])); (d / f"{name}.json").write_text(json.dumps([g, top[0][1]], ensure_ascii=False))
if __name__ == "__main__":
    for name in sys.argv[1].split(","): tune(name, int(sys.argv[2]) if len(sys.argv) > 2 else 80, int(os.environ.get("SEED", 1)))
