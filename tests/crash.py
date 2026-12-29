"""Ищет программы, которые роняют процесс: портит настоящие программы и смотрит на код выхода.
python3 tests/crash.py [сколько] [зерно]"""
import glob, os, random, re, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
n, seed = int(sys.argv[1]) if len(sys.argv) > 1 else 2000, int(sys.argv[2]) if len(sys.argv) > 2 else 1
rnd = random.Random(seed)
base = [open(f).read() for f in glob.glob("tests/py/*.py")]
base += re.findall(r'code: r#"(.*?)"#', open("src/bots.blood").read(), re.S)
base += [s.encode().decode("unicode_escape").encode("latin1").decode() for s in re.findall(r'solution: "(.*?)" \}', open("src/missions.blood").read())]
tokens = sorted({t for s in base for t in re.findall(r"\w+|[^\w\s]+|\n +", s)})
extra = ["(-9223372036854775807 - 1)", "-(-9223372036854775807 - 1)", "abs(-9223372036854775807 - 1)", "9223372036854775807", "-9223372036854775808", "99999999999999999999", "1e308", "-1e308", "1e-320", "0", "-1", "0.0", "''", "'я'", "'😀'", "[]", "{}", "()", "None", "True",
  "1 // 0", "1 % 0", "2 ** 64", "2 ** -1", "0 ** -1", "(-8) ** 0.5", "'a' * 10**9", "[0] * 10**9", "range(10**18)", "range(0, 10, 0)", "x[-100]", "x[1:-1:2]", "x[::-1]", "'%s' % 5", "f'{1:99999d}'",
  "f'{1.5:.400f}'", "chr(-1)", "chr(55296)", "chr(1114112)", "ord('')", "int('9' * 40)", "int('')", "float('nan')", "float('inf')", "int(float('inf'))", "round(1e300)", "round(2.5, 400)", "round(5, -30)",
  "wait(-1)", "wait(1e300)", "wait(float('nan'))", "motors(float('nan'), 1e300)", "forward(10**30)", "random.randint(5, 1)", "random.randint(-9223372036854775808, 9223372036854775807)", "random.choice([])",
  "math.sqrt(-1)", "math.log(0)", "math.sin(1e308)", "math.factorial(500)", "sum([1e308, 1e308])", "abs(-9223372036854775808)", "-(-9223372036854775808)", "min([])", "max()", "sorted([1, 'a'])",
  "[1] < ['a']", "'я'[0:1]", "'привет'[1:3]", "'привет'.find('в')", "'а,б'.split('')", "'abc'.replace('', '-')", "'ß'.upper()", "a = a", "def f(): return f()\n", "while True: pass\n", "x = []\nx.append(x)\nprint(x)\n",
  "d = {}\nd['a'] = d\nprint(d)\n", "print(*[1])", "lambda: 0", "global x", "return 5", "break", "import os", "\t", "\r", "\x00", "\ufeff", "«", "“", "#", "'''", '"', "\\", "(" * 300, "[" * 300, "-" * 300, "not " * 300, "1+" * 2000 + "1"]
def mutate(s):
    for _ in range(rnd.choice([1, 1, 2, 3, 5, 9])):
        k = rnd.random(); i = rnd.randrange(len(s) + 1)
        if k < .3: s = s[:i] + rnd.choice(extra) + s[i:]
        elif k < .5:
            m = list(re.finditer(r"-?\d+(?:\.\d+)?|\w+", s))
            if m: x = rnd.choice(m); s = s[:x.start()] + rnd.choice(extra + tokens) + s[x.end():]
        elif k < .65: s = s[:i] + s[i + rnd.randrange(1, 12):]
        elif k < .8: s = s[:i] + rnd.choice(tokens) + s[i:]
        elif k < .9: l = s.split("\n"); a = rnd.randrange(len(l)); l.insert(rnd.randrange(len(l) + 1), l[a]); s = "\n".join(l)
        else: l = s.split("\n"); a = rnd.randrange(len(l)); l[a] = " " * rnd.randrange(9) + rnd.choice(extra); s = "\n".join(l)
    return s
jobs = [(mutate(rnd.choice(base)) if i >= len(extra) * 2 else ("x = [1, 2, 3]\na = 5\nprint(" + extra[i // 2] + ")\n" if i % 2 else extra[i // 2]), i) for i in range(n)]
def run(job):
    text, i = job
    with tempfile.NamedTemporaryFile("w", suffix=".py", delete=False, encoding="utf8", errors="surrogatepass", newline="") as f: f.write(text)
    try:
        cmd = ["build/dohyo", "py", f.name] if i % 3 else ["build/dohyo", "duel", f.name, "#6", "1"]
        r = subprocess.run(cmd, capture_output=True, timeout=30)
        bad = r.returncode not in (0, 2)
        return bad and (r.returncode, r.stderr.decode(errors="replace")[-400:], text, cmd[1])
    except subprocess.TimeoutExpired: return ("завис", "", text, cmd[1])
    finally: os.unlink(f.name)
seen = {}
with ThreadPoolExecutor(int(os.environ.get("JOBS", 1))) as ex:
    for b in ex.map(run, jobs):
        if b: seen.setdefault(re.sub(r"\d{4,}", "N", b[1])[:160], []).append(b)
print(f"программ: {n}, падений: {sum(map(len, seen.values()))}, разных: {len(seen)}")
for i, (k, v) in enumerate(sorted(seen.items(), key=lambda t: -len(t[1]))[:8]):
    s = min(v, key=lambda b: len(b[2])); print("=" * 60, len(v), "раз, код", s[0], s[3]); print(s[1]); print("--- программа:"); print(s[2][:500])
