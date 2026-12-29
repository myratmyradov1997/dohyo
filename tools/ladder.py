#!/usr/bin/env python3
"""Кто на какой ступени застревает. Лестница играет одни и те же пять раундов, их расстановку задаёт число LADDER_SEEDS в src/bots.blood.
   python3 tools/ladder.py          раунды из пяти у каждой программы на нынешних числах (нужно три)
   python3 tools/ladder.py seeds    подобрать числа: программа своего уровня выигрывает, более простая проигрывает"""
import os, pathlib, re, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
root = pathlib.Path(__file__).resolve().parent.parent
N = 48
#            задумано: 1 — проходит, 0 — застревает, . — всё равно; ступени 1–10
PLAN = {
    "start":         "11000.....", "ram70":         "11000.....", "ram_fast_turn": "111.0.....", "ram":        "11110..0..",
    "ram_line":      "11110..0..", "three_slow":    "11110..0..", "three_mid":     "111110..00", "three_fast": "111110..00",
    "three_sharp":   "111110..00", "memory":        "111110..00", "three_mid:0":   "1111.0.100", "three_power:2": "11111100.0",
    "ram40":         "11110..0..", "arc":           "1111.11100", "arc:0":      "1111...110", "arc_memory": "1111.1110.",
    "champion:0":    "1111111111",
}
def path(n): a, _, g = n.partition(":"); return f"{root}/tests/pupils/{a}.py" + (f":{g}" if g else "")
def rounds(job): return [x.count("1") for x in subprocess.run([root / "build/dohyo", "seeds", job[0], job[1], str(N)], capture_output=True, text=True).stdout.split()]
def main(pick):
    global N
    text = (root / "src/bots.blood").read_text(); seeds = [int(x) for x in re.search(r"LADDER_SEEDS: \[u64; 10\] = \[(.*?)\]", text)[1].split(",")]
    if not pick: N = max(seeds)
    names = list(PLAN); higher = [(f"#{j + 1}", f"#{i + 1}") for i in range(9) for j in range(i + 1, 10)]
    jobs = [(path(n), f"#{i + 1}") for n in names for i in range(10)] + higher
    with ThreadPoolExecutor(int(os.environ.get("JOBS", 1))) as ex: got = dict(zip(jobs, ex.map(rounds, jobs)))
    if pick:
        for i in range(10):
            def miss(k):
                bad = sum(abs((got[path(n), f"#{i + 1}"][k] >= 3) - int(p[i])) + .1 * (got[path(n), f"#{i + 1}"][k] in (2, 3)) for n, p in PLAN.items() if p[i] != ".")
                # каждого, кроме чемпиона, должен бить кто-то старше
                return bad + (5 if i < 9 and not any(got[f"#{j + 1}", f"#{i + 1}"][k] >= 3 for j in range(i + 1, 10)) else 0)
            seeds[i] = min(range(N), key=miss) + 1; print(i + 1, "число", seeds[i], "отклонение", round(miss(seeds[i] - 1), 1))
        (root / "src/bots.blood").write_text(re.sub(r"(LADDER_SEEDS: \[u64; 10\] = \[).*?\]", lambda m: m[1] + ", ".join(map(str, seeds)) + "]", text))
    print(" " * 14 + "".join(f"{i + 1:>4}" for i in range(10)) + "   дошёл")
    for n in names:
        row = [got[path(n), f"#{i + 1}"][seeds[i] - 1] for i in range(10)]; stop = next((i for i, x in enumerate(row) if x < 3), 10)
        print(f"{n:<14}" + "".join(f"{x:>4}" for x in row) + f"   {stop} из 10")
main(sys.argv[1:] == ["seeds"])
