"""Сверка интерпретатора с CPython: случайные программы, вывод должен совпасть, ошибки — случиться там же.
Запуск: python3 tests/fuzz_py.py [сколько] [seed]"""
import random, subprocess, sys, os, tempfile, warnings
warnings.filterwarnings("ignore")
N = int(sys.argv[1]) if len(sys.argv) > 1 else 300
R = random.Random(int(sys.argv[2]) if len(sys.argv) > 2 else 1)
BIN = os.path.join(os.path.dirname(__file__), "..", "build", "dohyo")

def num(d): 
    return R.choice([str(R.randint(-20, 20)), str(R.randint(0, 5)), repr(round(R.uniform(-9, 9), R.randint(0, 3))), "a", "b", "c", f"len({lst(d-1)})", f"abs({num(d-1)})" if d > 0 else "3",
        f"({num(d-1)} {R.choice(['+','-','*','/','//','%'])} {num(d-1)})" if d > 0 else "2", f"int({num(d-1)})" if d > 0 else "1", f"round({num(d-1)}, {R.randint(0,3)})" if d > 0 else "4",
        f"max({num(d-1)}, {num(d-1)})" if d > 0 else "0", f"({num(d-1)} if {cond(d-1)} else {num(d-1)})" if d > 0 else "7", f"-{num(d-1)}" if d > 0 else "8", f"{lst(d-1)}[{R.randint(-2,2)}]"])
def lst(d):
    if d <= 0: return R.choice(["x", "y", "[1, 2, 3]", "[]", "[0]"])
    return R.choice(["x", "y", f"[{num(d-1)}, {num(d-1)}]", f"({lst(d-1)} + {lst(d-1)})", f"[q {R.choice('+-*')} {num(0)} for q in {lst(d-1)}]", f"[q for q in {lst(d-1)} if q {R.choice(['<','>','=='])} {num(0)}]",
        f"sorted({lst(d-1)})", f"{lst(d-1)}[{R.randint(-3,3)}:{R.randint(-3,4)}]", f"{lst(d-1)}[::{R.choice([-1,2,-2,1])}]", f"list(range({R.randint(-3,6)}, {R.randint(-3,6)}, {R.choice([1,2,-1])}))", f"list(reversed({lst(d-1)}))"])
def text(d):
    if d <= 0: return R.choice(["s", "'привет'", "'abc'", "''", "'a b'"])
    return R.choice(["s", f"({text(d-1)} + {text(d-1)})", f"str({num(d-1)})", f"{text(d-1)}.upper()", f"{text(d-1)}[{R.randint(-2,2)}:]", f"({text(d-1)} * {R.randint(0,3)})", f"f'{{{num(0)}:.{R.randint(0,3)}f}}|{{{text(0)[:1] == 's' and 's' or 'a'}}}'", f"{text(d-1)}.replace('a', 'бб')", f"'-'.join([str(q) for q in {lst(d-1)}])"])
def cond(d):
    if d <= 0: return R.choice(["True", "False", "a > b", "c", "x", "s"])
    return R.choice([f"{num(d-1)} {R.choice(['<','<=','>','>=','==','!='])} {num(d-1)}", f"{num(0)} < {num(d-1)} <= {num(0)}", f"not {cond(d-1)}", f"({cond(d-1)} and {cond(d-1)})", f"({cond(d-1)} or {cond(d-1)})", f"{num(d-1)} in {lst(d-1)}", f"{lst(d-1)} == {lst(d-1)}"])
def stmt(ind, d, loop):
    p = "    " * ind
    k = R.randint(0, 13 if d > 0 else 7)
    if k == 0: return [p + f"{R.choice('abc')} = {num(2)}"]
    if k == 1: return [p + f"{R.choice('abc')} {R.choice(['+=','-=','*=','//=','%='])} {num(1)}"]
    if k == 2: return [p + f"{R.choice('xy')} = {lst(2)}"]
    if k == 3: return [p + f"print({R.choice([num, lst, text, cond])(2)}, {R.choice([num, lst, text, cond])(2)})"]
    if k == 4: return [p + f"{R.choice('xy')}.append({num(1)})"]
    if k == 5: return [p + f"s = {text(2)}"[:300]]
    if k == 6: return [p + "a, b = b, a"]
    if k == 7: return [p + R.choice([f"x[{R.randint(-2,2)}] = {num(1)}", f"x[{R.randint(-1,1)}] += {num(1)}", "x.sort()", "y.reverse()", "print(x.pop())", "x = x[:6]", "print(f(a, b))", "print(f(c))"])]
    if k in (8, 9):
        out = [p + f"if {cond(2)}:"] + block(ind + 1, d - 1, loop)
        if R.random() < .4: out += [p + f"elif {cond(1)}:"] + block(ind + 1, d - 1, loop)
        if R.random() < .5: out += [p + "else:"] + block(ind + 1, d - 1, loop)
        return out
    if k in (10, 11): return [p + f"for i{ind} in {R.choice([f'range({R.randint(0,5)})', lst(1), 's[:4]'])}:"] + block(ind + 1, d - 1, True) 
    if k == 12: return [p + f"w{ind} = 0", p + f"while w{ind} < {R.randint(1,4)}:", p + f"    w{ind} += 1"] + block(ind + 1, d - 1, True)
    if loop: return [p + f"if {cond(1)}: {R.choice(['break','continue'])}"]
    return [p + "print(a, b, c)"]
def block(ind, d, loop): return [l for _ in range(R.randint(1, 3)) for l in stmt(ind, d, loop)]
PRE = ["a, b, c = 3, 2.5, -4", "x = [3, 1, 2]", "y = [5, 4]", "s = 'мир ab'", "def f(p, q=2):", "    r = p", "    for i in range(3):", "        r = r + q", "        if r > 9: return r", "    return p - q"]
bad = 0; errs = 0
for n in range(N):
    src = "\n".join(PRE + block(0, 3, False) + block(0, 3, False) + ["print(a, b, c, x, y, s)"]) + "\n"
    with tempfile.NamedTemporaryFile("w", suffix=".py", delete=False) as f: f.write(src)
    try: a = subprocess.run([sys.executable, "-W", "ignore", f.name], capture_output=True, text=True, timeout=5)
    except subprocess.TimeoutExpired: os.unlink(f.name); continue
    b = subprocess.run([BIN, "py", f.name], capture_output=True, text=True, timeout=20)
    mine = b.stdout.split("ОШИБКА")[0]; failed = "ОШИБКА" in b.stdout
    big = "большое" in b.stdout or "длинн" in b.stdout or len(a.stdout.splitlines()) >= 199 or any(len(l) > 350 for l in a.stdout.splitlines())
    errs += a.returncode != 0
    if b.returncode != 0 or (not big and (mine.strip("\n") != a.stdout.strip("\n") or failed != (a.returncode != 0))):
        bad += 1
        if bad <= 3:
            print("=" * 30, "код", b.returncode, f.name); al, bl = a.stdout.splitlines(), b.stdout.splitlines()
            for i in range(max(len(al), len(bl))):
                u, v = (al[i] if i < len(al) else "—"), (bl[i] if i < len(bl) else "—")
                if u != v: print("  CPython:", u[:300]); print("  Дохё:   ", v[:300]); break
            print("  stderr:", a.stderr.strip().splitlines()[-1:] , b.stderr[-300:])
            continue
    os.unlink(f.name)
print(f"программ: {N}, расхождений: {bad}, из них с ошибкой в самом Python: {errs}")
