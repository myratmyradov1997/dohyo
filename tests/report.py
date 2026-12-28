#!/usr/bin/env python3
"""Урок на модели класса: 24 «ученика» с разной силой ошибаются как новички и проходят миссии.
Проверяет, что отчёт учителя совпадает с тем, что происходило. Снимок: tmp/shots/50-report.png"""
import json, pathlib, random, re, shutil, signal, subprocess, time, urllib.request
from playwright.sync_api import sync_playwright
root = pathlib.Path(__file__).resolve().parent.parent
(root / "tmp/shots").mkdir(parents=True, exist_ok=True); data = root / "tmp/report-data"; shutil.rmtree(data, ignore_errors=True)
src = (root / "src/missions.blood").read_text("utf-8")
sol = [json.loads(f'"{m}"') for m in re.findall(r'solution: "(.*?)" \}', src)]
spoil = [lambda c: c.replace(":\n", "\n", 1), lambda c: c.replace("while", "While", 1), lambda c: c.replace("(", " ", 1), lambda c: c.replace("wait", "sleep", 1),
         lambda c: re.sub(r"^    ", "", c, count=1, flags=re.M), lambda c: c.replace("True", "true", 1), lambda c: "stop()\n", lambda c: "forward(100)\nwait(3)\n"]
log = open(root / "tmp/report.log", "w"); B = "http://127.0.0.1:8093"
srv = subprocess.Popen([str(root / "build/dohyo"), "serve", "8093", str(data)], stdout=log)
def call(p, b=None, **h): return json.loads(urllib.request.urlopen(urllib.request.Request(B + p, None if b is None else json.dumps(b).encode(), {k.replace("_", "-"): v for k, v in h.items()})).read())
rnd, want, rungs = random.Random(5), {}, {}
RAM = "while True:\n    if distance() < 80:\n        forward(100)\n    else:\n        right(35)\n"
try:
    time.sleep(1.5); pin = re.search(r"#(\d+)", (root / "tmp/report.log").read_text()).group(1)
    for n in range(24):
        t = call("/api/join", {"name": f"Ученик {n + 1}", "group": "7А" if n < 13 else "7Б"})["token"]
        for m in range(rnd.randint(2, 10)):
            passed, tried = False, 0
            for _ in range(rnd.randint(0, 4)):
                tried += 1; bad = rnd.choice(spoil)(sol[m])
                if call(f"/api/mission/{m}", {"code": bad}, X_Token=t).get("passed"): passed = True; break
            if not passed and rnd.random() < 0.9: tried += 1; passed = call(f"/api/mission/{m}", {"code": sol[m]}, X_Token=t)["passed"]
            if tried: w = want.setdefault(m, [0, 0]); w[0] += 1; w[1] += passed
            if not passed: break
        for i in range(6):
            fights = [call("/api/fight", {"code": c, "gear": 1, "foe": f"bot:{i}"}, X_Token=t)["won"] for c in ["stop()\n"] * rnd.randint(0, 1) + [RAM]]
            w = rungs.setdefault(i, [0, 0]); w[0] += 1; w[1] += any(fights)
            if not any(fights): break
    time.sleep(1); err = []
    with sync_playwright() as p:
        pg = p.chromium.launch().new_page(viewport={"width": 1366, "height": 900}); pg.on("pageerror", lambda e: err.append(str(e)))
        pg.goto(f"{B}/report#{pin}"); pg.wait_for_selector("table"); pg.screenshot(path=str(root / "tmp/shots/50-report.png"), full_page=True)
        got = [[int(r.locator("td").nth(i).inner_text()) for i in (1, 2)] for r in pg.locator("section").first.locator("tbody tr").all()]
        climb = [[int(r.locator("td").nth(i).inner_text()) for i in (1, 2)] for r in pg.locator("section:has(h2:text-is('Лестница')) tbody tr").all()]
        with pg.expect_download() as d: pg.click("text=Скачать без имён")
        clean = pathlib.Path(d.value.path()).read_text("utf-8")
    ok = got == [want[m] for m in sorted(want)] and climb == [rungs[i] for i in sorted(rungs)] and len(climb) == 5; ok or print("лестница", climb, rungs, "отчёт", got, "было", [want[m] for m in sorted(want)]); print("миссии в отчёте совпали:", ok, "| имён в обезличенном файле:", clean.count("Ученик "), "| ошибки страницы:", err or "нет")
finally: srv.send_signal(signal.SIGINT); srv.wait(6)
raise SystemExit(not ok or bool(err))
