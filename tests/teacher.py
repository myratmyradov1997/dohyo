"""Учитель на уроке: пауза у всех, заезд ученика с подсветкой строки, подсказка в лестнице. python3 tests/teacher.py"""
import json, pathlib, re, shutil, signal, socket, subprocess, time, urllib.request
from playwright.sync_api import sync_playwright
port, base = 8100, "http://127.0.0.1:8100"; shutil.rmtree("tmp/teacher-data", ignore_errors=True); pathlib.Path("tmp/shots").mkdir(parents=True, exist_ok=True)
log = open("tmp/teacher.log", "w"); srv = subprocess.Popen(["build/dohyo", "serve", str(port), "tmp/teacher-data"], stdout=log, stderr=log); errors = []
for _ in range(100):
    time.sleep(.1)
    with socket.socket() as c:
        if c.connect_ex(("127.0.0.1", port)) == 0: break
pin = re.search(r"Код учителя (\d+)", open("tmp/teacher.log").read())[1]
def call(path, body=None, **head):
    q = urllib.request.Request(base + path, None if body is None else json.dumps(body).encode(), {k.replace("_", "-"): v for k, v in head.items()}); return json.loads(urllib.request.urlopen(q).read())
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"])
        def page(): pg = b.new_context(viewport={"width": 1366, "height": 768}).new_page(); pg.on("pageerror", lambda e: errors.append(str(e))); return pg
        pupil, late, boss = page(), page(), page()
        pupil.goto(base); pupil.fill("[name=name]", "Аня"); pupil.click(".gate-form .go"); pupil.wait_for_selector("#code textarea"); ta = pupil.locator("#code textarea")
        ta.fill("while True:\n    forward(50)\n    if line_left():\n        stop()\n"); pupil.click("#go"); pupil.wait_for_function("state.run")
        pupil.click("#tabs button:nth-child(2)"); pupil.click(".links >> text=Подсказка"); box, out = pupil.locator(".hint").bounding_box(), pupil.locator("#brief").bounding_box(); assert box["y"] + box["height"] <= out["y"] + out["height"] + 1, (box, out); pupil.screenshot(path="tmp/shots/t-hint.png"); pupil.click("#go"); pupil.wait_for_function("state.run"); before = ta.input_value()
        boss.goto(f"{base}/teacher#{pin}"); boss.wait_for_selector("table"); boss.fill("#hold-note", "Разбираем <b>миссию</b> 3"); boss.click(".holdbox button"); boss.wait_for_selector(".holdbox.on")
        pupil.wait_for_selector("#hold[open]", timeout=6000); assert "Разбираем <b>миссию</b> 3" in pupil.inner_text("#hold"); pupil.keyboard.press("Escape"); pupil.keyboard.press("Escape"); pupil.keyboard.type("мусор"); assert pupil.is_visible("#hold") and ta.input_value() == before
        late.goto(base); late.wait_for_selector("#hold[open]", timeout=6000); pupil.screenshot(path="tmp/shots/t-hold.png"); boss.screenshot(path="tmp/shots/t-boss.png")
        boss.click(".holdbox .go"); pupil.wait_for_selector("#hold[open]", state="detached", timeout=6000); assert ta.is_enabled()
        # застрявший виден сверху списка, лишнего в нём нет
        assert boss.locator(".helpbox").count() == 0
        gosha = call("/api/join", {"name": "Гоша"})["token"]
        for _ in range(5): call("/api/mission/0", {"code": "stop()\n"}, X_Token=gosha)
        boss.wait_for_selector(".helpbox li"); text = boss.inner_text(".helpbox"); assert "Гоша" in text and "миссия 1: 5 неудач подряд" in text and "Аня" not in text, text
        got = boss.evaluate("""() => { const was = data.players, mk = (n, idle, streak = 0) => ({ ...was[0], name: n, idle, streak, streak_key: 'm0' });
          const names = rows => { const x = helpList(rows); return x ? [...x.querySelectorAll('li')].map(y => y.textContent) : []; };
          return [names([mk('а', 400), mk('б', 0), mk('в', 0)]), names([mk('а', 400), mk('б', 400), mk('в', 0)]), names([mk('а', 4000, 9), mk('б', 0)])]; }""")
        assert got == [["а 6 мин ничего не меняет"], [], []], got
        boss.click(".helpbox .link"); boss.wait_for_selector("#card[open]"); assert "Гоша" in boss.inner_text("#card h2"); boss.keyboard.press("Escape")
        # заезд ученика
        was = call("/api/class", X_Pin=pin)["players"][0]; boss.click("tbody tr:has-text('Аня') .link"); boss.click("summary:has-text('Миссия 1')"); boss.click("text=Показать заезд"); boss.wait_for_selector(".case .now"); boss.wait_for_timeout(700); boss.screenshot(path="tmp/shots/t-run.png")
        boss.click("summary:has-text('Робот')"); boss.click("text=Показать бой"); boss.wait_for_selector(".case.on .say"); boss.wait_for_timeout(700); assert boss.locator(".case.on").count() == 1; boss.screenshot(path="tmp/shots/t-fight.png")
        now = call("/api/class", X_Pin=pin)["players"][0]; assert was["mission_tries"] == now["mission_tries"] and was["ladder_tries"] == now["ladder_tries"]
        for path, body in (("/api/hold", {"on": True}), (f"/api/class/{was['id']}/run", {"key": "m0"})):
            try: call(path, body); raise SystemExit("без кода учителя пустило: " + path)
            except urllib.error.HTTPError as e: assert e.code == 403
        # сервер выключили во время паузы: через несколько секунд ученик свободен
        call("/api/hold", {"on": True}, X_Pin=pin); pupil.wait_for_selector("#hold[open]", timeout=6000); srv.send_signal(signal.SIGINT); srv.wait(6); pupil.wait_for_selector("#hold[open]", state="detached", timeout=25000); b.close()
finally: srv.poll() is None and (srv.send_signal(signal.SIGINT), srv.wait(6))
print("пауза, заезд ученика, подсказка: верно; ошибки страницы:", errors or "нет"); raise SystemExit(bool(errors))
