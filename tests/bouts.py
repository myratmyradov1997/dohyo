"""Просмотр боёв турнира учеником: счёт в списке, кружки и запись сходятся. python3 tests/bouts.py"""
import json, pathlib, re, shutil, signal, socket, subprocess, time, urllib.request
from playwright.sync_api import sync_playwright
port, base = 8098, "http://127.0.0.1:8098"; shutil.rmtree("tmp/bouts-data", ignore_errors=True); pathlib.Path("tmp/shots").mkdir(parents=True, exist_ok=True)
log = open("tmp/bouts.log", "w"); srv = subprocess.Popen(["build/dohyo", "serve", str(port), "tmp/bouts-data"], stdout=log, stderr=log); errors = []
for _ in range(100):
    time.sleep(.1)
    with socket.socket() as c:
        if c.connect_ex(("127.0.0.1", port)) == 0: break
pin = re.search(r"Код учителя (\d+)", open("tmp/bouts.log").read())[1]
codes = re.findall(r'code: r#"(.*?)"#', pathlib.Path("src/bots.blood").read_text("utf-8"), re.S)
def call(path, body=None, **head):
    q = urllib.request.Request(base + path, None if body is None else json.dumps(body).encode(), {k.replace("_", "-"): v for k, v in head.items()}); return json.loads(urllib.request.urlopen(q).read())
try:
    tokens = []
    for i, n in enumerate(["Аня", "Боря", "Вика", "Глеб"]):
        t = call("/api/join", {"name": n, "group": "7А"})["token"]; tokens.append(t); call("/api/submit", {"code": codes[i * 2 + 1], "gear": i % 3, "robot": f"Робот {n}"}, X_Token=t)
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"]); page = b.new_page(viewport={"width": 1366, "height": 768}); page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(base); page.evaluate("t => store.set('token', t)", tokens[0]); page.goto(base + "/#cup"); page.reload(); page.wait_for_selector("#cup h2")
        call("/api/cup/start", {"group": "", "bots": True}, X_Pin=pin)
        while call("/api/cup")["stage"] == "circle": time.sleep(.2)
        for _ in range(3): c = call("/api/cup/next", {}, X_Pin=pin)
        n = len(c["rows"]); checked = 0
        for i in range(n):
            bouts = call(f"/api/bouts/{i}"); assert len(bouts) == n - 1; assert [sum(x["taken"] for x in bouts), sum(x["given"] for x in bouts)] == [c["rows"][i]["taken"], c["rows"][i]["given"]]
            for x in bouts:
                s = call(f"/api/bouts/{i}/{x['foe']}"); w = s["winners"]; assert {s["a"], s["b"]} == {i, x["foe"]} and w.count(1 if s["a"] == i else 2) == x["taken"], (i, x, s); checked += 1
        page.wait_for_selector(".mine .link"); page.wait_for_selector(".duel .link"); page.click(".mine .link"); page.wait_for_selector(".bouts .dot"); page.wait_for_timeout(900); page.screenshot(path="tmp/shots/b-robot.png"); assert page.evaluate("(d => d.scrollWidth <= d.clientWidth)(document.querySelector(\"#secret\"))"), "окно шире экрана"
        for k in range(2):
            page.locator(".bouts .names button").nth(k).click(); page.wait_for_timeout(500); mine = page.locator(".bouts .names button em").nth(k).inner_text().split(":"); shown = page.inner_text(".bouts .tally").replace("\n", "").split(":"); assert sorted(mine) == sorted(shown), (mine, shown)
        page.click(".bouts .dot:nth-of-type(3)"); page.wait_for_timeout(300); page.click(".secret > .go"); page.locator(".duel .link").last.click(); page.wait_for_selector(".bouts .dot"); page.wait_for_timeout(700); page.screenshot(path="tmp/shots/b-duel.png"); page.click(".secret > .go")
        # начался другой турнир: старый просмотр закрывается сам, запрос со старым номером отклоняется
        page.click(".mine .link"); page.wait_for_selector(".bouts .dot"); old = str(c["id"]); call("/api/cup/stop", {}, X_Pin=pin); call("/api/cup/start", {"bots": True}, X_Pin=pin); page.wait_for_selector(".bouts", state="detached", timeout=6000)
        while call("/api/cup")["stage"] == "circle": time.sleep(.2)
        try: call("/api/bouts/0/1/0", X_Cup=old); raise SystemExit("старый просмотр пустило")
        except urllib.error.HTTPError as e: assert e.code == 410
        for _ in range(2): call("/api/cup/next", {}, X_Pin=pin)
        page.wait_for_selector(".duel .link")
        page.screenshot(path="tmp/shots/b-cup.png"); top = page.locator(".table h2").bounding_box(); assert not page.is_visible("#palette") and 50 < top["y"] < 160, top
        page.click("#tabs button:nth-child(2)"); assert page.is_visible("#palette"); b.close()
finally: srv.send_signal(signal.SIGINT); srv.wait(6)
print("сверено боёв:", checked, "| ошибки страницы:", errors or "нет"); raise SystemExit(bool(errors))
