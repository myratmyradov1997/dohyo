#!/usr/bin/env python3
"""Кто кого: доля выигранных серий в процентах, строки против столбцов.
   python3 tools/panel.py "робот робот …" "робот робот …" [серий]     робот: файл.py, файл.py:0..2 (передача), #1..#10"""
import os, pathlib, re, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
root = pathlib.Path(__file__).resolve().parent.parent
def series(a, b, n=40):
    out = subprocess.run([os.environ.get("DOHYO_BIN", str(root / "build/dohyo")), "duel", a, b, str(n)], capture_output=True, text=True, cwd=root).stdout
    m = re.search(r"серии (\d+):(\d+) из (\d+)", out)
    return (round(100 * int(m[1]) / int(m[3])), round(100 * int(m[2]) / int(m[3]))) if m else (None, None)
def table(rows, cols, n=40):
    name = lambda s: pathlib.Path(s.split(":")[0]).stem + (":" + s.split(":")[1] if ":" in s else "")
    with ThreadPoolExecutor(int(os.environ.get("JOBS", 1))) as ex: res = list(ex.map(lambda ab: series(*ab, n), [(a, b) for a in rows for b in cols]))
    print(" " * 14 + "".join(f"{name(c)[:8]:>9}" for c in cols))
    for i, a in enumerate(rows): print(f"{name(a):<14}" + "".join(f"{x[0]:>9}" for x in res[i * len(cols):(i + 1) * len(cols)]))
if __name__ == "__main__": table(sys.argv[1].split(), sys.argv[2].split(), int(sys.argv[3]) if len(sys.argv) > 3 else 40)
