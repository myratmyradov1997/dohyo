"""Класс из 24 учеников, страница учителя и турнир на большом экране, со снимками."""
import json, re, shutil, signal, subprocess, sys, time, pathlib, random, urllib.request
from playwright.sync_api import sync_playwright
port = sys.argv[1] if len(sys.argv) > 1 else "8094"
base, data, out = f"http://127.0.0.1:{port}", "tmp/shots-data", pathlib.Path("tmp/shots")
out.mkdir(parents=True, exist_ok=True); shutil.rmtree(data, ignore_errors=True)
log = open("tmp/shots.log", "w")
server = subprocess.Popen(["build/dohyo", "serve", port, data], stdout=log, stderr=log)
time.sleep(1)
def call(path, body=None, **head):
    r = urllib.request.Request(base + path, data=None if body is None else json.dumps(body).encode(), headers={k.replace("_", "-"): v for k, v in head.items()})
    return json.loads(urllib.request.urlopen(r).read())
codes = re.findall(r'code: r#"(.*?)"#', open("src/bots.blood").read(), re.S)
names = "Аня Боря Вика Глеб Даша Егор Женя Захар Ира Кирилл Лена Марк Настя Олег Полина Рома Соня Тимур Ульяна Федя Юля Яна Артём Мила".split()
robots = "Торнадо Кубик Гроза Бульдозер Ракета Танк Искра Молот Комета Утюг Стриж Кит Вихрь Паровоз Пчела Ястреб Лавина Краб Стрела Кактус Зубр Оса Шторм Плюшка".split()
rnd = random.Random(4)
errors = []
try:
    for i, n in enumerate(names):
        me = call("/api/join", {"name": n, "group": "7А" if i % 2 else "7Б"}); t = me["token"]
        for m in range(rnd.randint(1, 10)):
            sol = re.findall(r'solution: "(.*?)" \}', open("src/missions.blood").read())[m].encode().decode("unicode_escape").encode("latin1").decode("utf8")
            for _ in range(rnd.choice([0, 0, 1, 3])): call(f"/api/mission/{m}", {"code": "stop()\n"}, X_Token=t)
            call(f"/api/mission/{m}", {"code": sol}, X_Token=t)
        if i == 5:
            for _ in range(6): call("/api/mission/9", {"code": "stop()\n"}, X_Token=t)
        code = codes[rnd.randint(2, 9)].replace("100", str(rnd.randint(80, 100))); gear = rnd.randint(0, 2)
        for b in range(rnd.randint(0, 5)):
            if not call("/api/fight", {"code": code, "gear": gear, "foe": f"bot:{b}"}, X_Token=t)["won"]: break
        if i != 3: call("/api/submit", {"code": code, "gear": gear, "robot": robots[i]}, X_Token=t)
    pin = re.search(r"#(\d+)", open("tmp/shots.log").read()).group(1)
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"])
        big = b.new_page(viewport={"width": 1920, "height": 1080}); desk = b.new_page(viewport={"width": 1366, "height": 768}); print_ = b.new_page(viewport={"width": 1200, "height": 900})
        for pg in (big, desk, print_):
            pg.on("pageerror", lambda e: errors.append(str(e))); pg.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        shot = lambda pg, name: pg.screenshot(path=out / f"{name}.png")
        desk.goto(f"{base}/teacher#{pin}"); desk.wait_for_timeout(900); shot(desk, "20-teacher")
        desk.click(".class tbody tr:nth-child(6) .link"); desk.wait_for_timeout(300); shot(desk, "21-card"); desk.keyboard.press("Escape")
        big.goto(f"{base}/screen#{pin}"); big.wait_for_timeout(2500); shot(big, "22-lobby")
        desk.click(".cupbox .go"); big.wait_for_timeout(5000); shot(big, "23-circle")
        big.wait_for_selector(".foot .go", timeout=60000); big.wait_for_timeout(300); shot(big, "24-ready")
        big.keyboard.press(" "); big.wait_for_timeout(3900); shot(big, "25-bout")
        for i in range(8):
            if i: big.keyboard.press(" "); big.wait_for_timeout(500)
            big.click(".foot .quiet"); big.wait_for_selector(".foot .go", timeout=60000)
        shot(big, "26-final"); big.keyboard.press(" "); big.wait_for_timeout(700); shot(big, "27-podium")
        print_.goto(f"{base}/awards#{pin}"); print_.wait_for_timeout(600); shot(print_, "28-awards")
        print_.goto(f"{base}/cheatsheet"); print_.wait_for_timeout(500); print_.screenshot(path=out / "29-cheatsheet.png", full_page=True); print_.pdf(path=out / "cheatsheet.pdf", prefer_css_page_size=True)
        b.close()
finally:
    server.send_signal(signal.SIGINT); server.wait(8)
print("ошибки страницы:", errors or "нет")
