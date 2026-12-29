"""Каждая функция, метод и оператор с крайними значениями: процесс не должен упасть ни разу."""
import itertools, os, re, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
vals = ["M", "X", "0", "-1", "1", "7", "63", "64", "2.5", "-0.0", "1e308", "-1e308", "N", "I", "-I", "True", "None", "''", "'я'", "'привет, мир'", "'-9223372036854775808'", "'nan'", "[]", "[M, X]", "[N, 1]", "[[1], 'a']", "(1, 2)", "{}", "{'a': M}", "range(5)", "range(3, -9, -2)", "f"]
head = "import random, math\nM = -9223372036854775807 - 1\nX = 9223372036854775807\nI = 1e308 * 10\nN = I - I\ndef f(a=1, b=2):\n    return a\n"
src = open("src/natives.blood").read()
natives = re.findall(r'NativeInfo \{ name: "(\w+)", id: \.\w+, lo: (\d+), hi: (\d+), home: "(\w*)"', src)
methods = re.findall(r'\("(\w+)", \.\w+, (\d+), (\d+)\)', src)
ex = []
for n, lo, hi, home in natives:
    name = f"{home}.{n}" if home in ("random", "math") else n
    for k in range(int(lo), min(int(hi), 3) + 1):
        pool = vals if k < 3 else vals[:9] + ["N", "'я'"]
        ex += [f"{name}({', '.join(a)})" for a in itertools.product(pool, repeat=k)]
subjects = ["'привет, мир'", "''", "[3, 1, 2]", "[]", "[M, X, N]", "{'a': 1, 2: 'b'}", "{}", "(1, 2)", "5"]
for n, lo, hi in methods:
    for k in range(int(lo), min(int(hi), 2) + 1):
        ex += [f"{s}.{n}({', '.join(a)})" for s in subjects for a in itertools.product(vals, repeat=k)]
for op in "+ - * / // % ** & | ^ << >> < <= == != in and".split(): ex += [f"{a} {op} {b}" for a in vals for b in vals]
for op in ["-", "~", "not ", "+"]: ex += [f"{op}{a}" for a in vals]
for s in ["'привет'", "[1, 2, 3]", "(1, 2)", "range(9)", "''", "{'a': 1}"]:
    ex += [f"{s}[{a}]" for a in vals] + [f"{s}[{a}:{b}]" for a in vals for b in vals] + [f"{s}[{a}:{b}:{c}]" for a in ["", "M", "X", "1", "-2"] for b in ["", "M", "X", "1", "-2"] for c in ["M", "X", "-1", "2", "0"]]
for spec in [".2f", "5", ">8", "<8", "^8", "05", ".0f", ".20f", "d", ".3", "999999", ",", "%", "e", "+", "x", "é>5"]: ex += [f"f'{{{v if chr(39) not in v else 'M'}:{spec}}}'" for v in vals]
ex += [f"[i for i in {v}]" for v in vals] + [f"{v}({w})" for v in vals for w in ["", "1"]]
# по 40 выражений на процесс; упавшую пачку разбираем по одному
def run(batch):
    # ошибка останавливает программу, поэтому каждое выражение — отдельный запуск внутри одного процесса
    with tempfile.NamedTemporaryFile("w", suffix=".py", delete=False) as t: t.write("\n\x01\n".join(head + f"r = {e}\nprint(r)\nx = [r, r]\nprint(x == [r], x)\n" for e in batch))
    r = subprocess.run(["build/dohyo", "pymany", t.name], capture_output=True, timeout=60); os.unlink(t.name)
    return r.returncode, r.stderr.decode(errors="replace")
def check(batch):
    code, err = run(batch)
    if code == 0: return []
    if len(batch) == 1: return [(batch[0], code, err[:160])]
    m = len(batch) // 2
    return check(batch[:m]) + check(batch[m:])
with ThreadPoolExecutor(int(os.environ.get("JOBS", 1))) as pool: bad = sum(pool.map(check, [ex[i:i + 200] for i in range(0, len(ex), 200)]), [])
print(f"выражений: {len(ex)}, падений: {len(bad)}")
seen = {}
for e, code, err in bad: seen.setdefault(re.sub(r"\s+", " ", err)[:130], []).append(e)
for k, v in seen.items(): print(len(v), "|", k, "|", v[:3])
