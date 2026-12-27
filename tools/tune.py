#!/usr/bin/env python3
"""Подбор чисел для соперников 5–8: каждый должен проигрывать программам своего уровня и бить более простые.
   python3 tools/tune.py Сторож [сколько проб]. Шаблоны и цели ниже; победитель печатается готовым кодом."""
import pathlib, random, sys, json
sys.path.insert(0, str(pathlib.Path(__file__).parent)); from panel import series, root
from concurrent.futures import ThreadPoolExecutor
P = root / "tests/pupils"
PANEL = ["ram70", "ram", "ram_fast_turn", "ram_line", "three_slow", "three_mid", "three_fast", "three_sharp", "memory", "three_quick:0", "three_power:2"]
def f(n): a, _, g = n.partition(":"); return f"{P / a}.py" + (f":{g}" if g else "")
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
FOX = """# Лис: если упёрлись лбами, отскочить и зайти сбоку
side = 1
stuck = 0

def dodge():
    back(100)
    wait({d1})
    motors(100 * side, -100 * side)
    wait({d2})
    forward(100)
    wait({d3})
    motors(-100 * side, 100 * side)
    wait({d4})

while True:
    front = distance()
    if (line_left() or line_right()) and front > {near}:
        back(100)
        wait({b})
        right({t})
        wait({w})
        stuck = 0
    elif front < 80:
        forward(100)
        if touch() and speed() < 8:
            stuck += 1
        else:
            stuck = 0
        if stuck > {n} and not line_back():
            dodge()
            stuck = 0
    elif distance_left() < 80:
        side = -1
        left({A})
    elif distance_right() < 80:
        side = 1
        right({A})
    else:
        motors({S} * side, -{S} * side)
    wait(0.01)
"""
G = lambda *a: list(a)
common = dict(near=G(10, 15, 20, 30), b=G(.1, .15, .2), t=G(60, 80, 100), w=G(.1, .15, .2, .25), see=G(60, 80))
JOBS = {
 "Сторож": (SEEK, 1, dict(common, name=["Сторож"], note=["сначала линия, потом атака"], F=G(70, 75, 80, 85, 90, 95, 100), A=G(25, 30, 35, 40, 45, 50, 60), S=G(25, 30, 35, 40, 45, 50, 60)), [5, 25, 5, 25, 55, 85, 98, 95, 95, 60, 70]),
 "Молния": (SEEK, 0, dict(common, name=["Молния"], note=["быстрая передача, поэтому поворачивает осторожно"], F=G(90, 95, 100), A=G(25, 30, 35, 40, 45, 50, 60), S=G(25, 30, 35, 40, 45, 50, 60)), [0, 10, 0, 10, 30, 65, 90, 85, 85, 50, 45]),
 "Лис": (FOX, 1, dict(common, d1=G(.08, .12, .16), d2=G(.08, .12, .16), d3=G(.12, .18, .25), d4=G(.1, .15, .2, .25), n=G(5, 10, 15, 25, 40), A=G(40, 50, 60, 70, 80), S=G(40, 50, 60, 70, 80)), [0, 10, 0, 10, 20, 45, 80, 65, 65, 30, 40]),
 "Тяжеловес": (SEEK, 2, dict(common, name=["Тяжеловес"], note=["силовая передача: в лоб не сдвинуть"], F=G(75, 80, 85, 90, 95, 100), A=G(60, 70, 80, 90, 100), S=G(60, 70, 80, 90, 100)), [0, 10, 0, 10, 15, 35, 65, 60, 65, 60, 30]),
}
def main(name, tries, seed=1):
    text, gear, space, goal = JOBS[name]; rnd = random.Random(seed); d = root / "tmp/tune"; d.mkdir(parents=True, exist_ok=True); best = None; seen = set()
    for i in range(tries):
        if best is None or i < tries * 0.45: c = {k: rnd.choice(v) for k, v in space.items()}
        else:
            c = dict(best[1])
            for k in rnd.sample(sorted(space), rnd.choice([1, 1, 2, 3])): c[k] = rnd.choice(space[k])
        key = json.dumps(c, sort_keys=True)
        if key in seen: continue
        seen.add(key); file = d / f"{name}{i}.py"; file.write_text(text.format(**c))
        with ThreadPoolExecutor(6) as ex: got = [w for w, _ in ex.map(lambda p: series(f(p), f"{file}:{gear}", 16), PANEL)]
        bad = sum((g - w) ** 2 for g, w in zip(got, goal)) ** .5; file.unlink()
        if best is None or bad < best[0]: best = (bad, c, got); print(i, round(bad), got, flush=True)
    print("ЦЕЛЬ", goal); print(json.dumps(best[1], ensure_ascii=False)); print(text.format(**best[1]))
if __name__ == "__main__": main(sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 80)
