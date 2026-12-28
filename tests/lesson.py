#!/usr/bin/env python3
"""Генеральная репетиция урока: ученики в настоящих браузерах по сетевому адресу ноутбука, учитель и проектор.
   python3 tests/lesson.py [сколько браузеров]   снимки: tmp/shots/80-*.png
Идёт по плану занятия: вход, миссии с ошибками, арена, один ученик обновил страницу, другой перешёл на чужой компьютер
по коду, сервер посреди урока перезапустился, турнир до пьедестала и грамот."""
import json, pathlib, random, re, shutil, signal, subprocess, sys, time
from playwright.sync_api import sync_playwright
root = pathlib.Path(__file__).resolve().parent.parent
shots = root / "tmp/shots"; shots.mkdir(parents=True, exist_ok=True)
data = root / "tmp/lesson-data"; shutil.rmtree(data, ignore_errors=True)
N, PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 12, 8091
sol = [json.loads(f'"{m}"') for m in re.findall(r'solution: "(.*?)" \}', (root / "src/missions.blood").read_text("utf-8"))]
bots = re.findall(r'code: r#"(.*?)"#', (root / "src/bots.blood").read_text("utf-8"), re.S)
names = ["Аня", "Боря", "Вика", "Глеб", "Даша", "Егор", "Женя", "Зоя", "Илья", "Катя", "Лёва", "Маша", "Никита", "Оля", "Паша", "Рита", "Саша", "Таня"]
rnd, err, bad = random.Random(3), [], []
def check(what, ok):
    print(("да  " if ok else "НЕТ ") + what); ok or bad.append(what)
def server():
    log = open(root / "tmp/lesson-server.log", "w")
    p = subprocess.Popen([str(root / "build/dohyo"), "serve", str(PORT), str(data)], stdout=log, stderr=log)
    for _ in range(50):
        time.sleep(.1); text = (root / "tmp/lesson-server.log").read_text("utf-8")
        if "Код учителя" in text: return p, text
    raise SystemExit("сервер не запустился")
srv, text = server()
url = re.search(r"Ученикам:\s+(http://\S+)", text).group(1); pin = re.search(r"#(\d+)", text).group(1)
def run(pg, code):
    pg.locator("#code textarea").fill(code)
    with pg.expect_response(lambda r: "/api/mission/" in r.url, timeout=9000): pg.click("#go")
    pg.wait_for_timeout(120)
try:
    with sync_playwright() as p:
        br = p.chromium.launch(args=["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"]); pupils = []
        def page(w=1366, h=768):
            pg = br.new_context(viewport={"width": w, "height": h}).new_page(); pg.on("pageerror", lambda e: err.append(str(e))); return pg
        start = time.time()
        for n in range(N):
            pg = page(); pg.goto(url); pg.fill("[name=name]", names[n]); pg.fill("[name=group]", "7А"); pg.click(".gate-form .go"); pg.wait_for_selector("#code textarea"); pupils.append(pg)
        check(f"{N} учеников вошли по адресу {re.sub(r'[0-9]+', '*', url)} за {time.time() - start:.0f} с", True)
        for m in range(4):
            for pg in pupils:
                pg.click(f".steps li:nth-child({m + 1}) button")
                if rnd.random() < .5: run(pg, sol[m].replace("(", " ", 1))
                run(pg, sol[m])
        done = [pg.evaluate("state.me.missions.slice(0, 4).join('')") for pg in pupils]
        check("все прошли миссии 1–4", done == ["2222"] * N)
        t = page(); t.goto(f"{url}/teacher#{pin}"); t.wait_for_selector("table"); t.wait_for_timeout(2500); t.screenshot(path=str(shots / "80-teacher.png"))
        check("учитель видит всех", t.locator("tbody tr").count() == N)
        # перезапуск посреди урока: крышку закрыли, программу случайно остановили
        time.sleep(2.5); srv.send_signal(signal.SIGINT); srv.wait(6)
        pupils[0].locator("#code textarea").fill("stop()\n"); pupils[0].click("#go"); pupils[0].wait_for_timeout(700); print("    без сервера ученик видит:", pupils[0].inner_text("#say").strip()[:140])
        srv, text = server(); check("после перезапуска тот же код учителя", re.search(r"#(\d+)", text).group(1) == pin)
        run(pupils[0], sol[3]); check("ученик продолжил без входа, успехи целы", pupils[0].evaluate("state.me.missions.slice(0, 4).join('')") == "2222")
        # другой компьютер: вход по имени и коду
        code = re.search(r"\d{4}", pupils[1].inner_text("#who")).group(0); other = page(); other.goto(url); other.fill("[name=name]", names[1]); other.fill("[name=group]", "7А"); other.click(".gate-form .go"); other.wait_for_timeout(500)
        inputs = other.locator(".gate-form input:visible"); print("    полей на входе:", inputs.count(), "| просьба:", other.inner_text(".gate-form .say").strip()[:120])
        inputs.last.fill(code); other.click(".gate-form .go"); other.wait_for_timeout(900)
        check("вход с другого компьютера по коду", other.evaluate("state.me && state.me.missions.slice(0, 4).join('')") == "2222")
        for i, pg in enumerate(pupils):
            pg.click("#tabs button:nth-child(3)"); pg.wait_for_timeout(120); pg.locator("#code textarea").fill(bots[i % 8 + 1]); pg.fill(".send input", f"Робот {names[i]}"); pg.click(".send .go"); pg.wait_for_timeout(150)
        screen = page(1920, 1080); screen.goto(f"{url}/screen#{pin}"); screen.wait_for_timeout(1500); screen.screenshot(path=str(shots / "81-lobby.png"))
        t.bring_to_front(); t.wait_for_timeout(2200); start = time.time(); t.click("text=Начать турнир"); steps = 0; crashed = False
        while time.time() - start < 240:
            stage = screen.evaluate("fetch('/api/cup').then(r => r.json()).then(c => c.stage).catch(e => 'обрыв ' + e)")
            if stage.startswith("обрыв"): print("   ", stage, "| сервер жив:", srv.poll() is None, "| код", srv.poll()); bad.append("обрыв связи"); time.sleep(1); continue
            if stage == "over": break
            if stage == "playoff" and not crashed and screen.evaluate("cup.duels.length") == 2 and screen.evaluate("busy"):
                # сервер упал посреди боя на проекторе и поднялся: показ должен продолжиться сам
                crashed = True; time.sleep(2.5); srv.send_signal(signal.SIGINT); srv.wait(6); screen.wait_for_timeout(1500); srv, text = server(); continue
            if stage == "playoff":
                # два боя целиком, остальные кнопкой «Сразу к результату»
                if screen.evaluate("cup.duels.length") > 2 and screen.locator(".foot .quiet").count(): screen.evaluate("document.querySelector('.foot .quiet')?.click()")
                screen.keyboard.press("Space"); steps += 1
            screen.wait_for_timeout(400)
        check(f"турнир доигран: {time.time() - start:.0f} с, нажатий пробела {steps}, перезапуск во время боя: {crashed}", stage == "over" and crashed)
        screen.wait_for_timeout(1500); screen.screenshot(path=str(shots / "82-podium.png"))
        pupils[2].click("#tabs button:nth-child(4)"); pupils[2].wait_for_timeout(1200); pupils[2].screenshot(path=str(shots / "83-pupil-cup.png"))
        # окно сервера закрыли сразу после финала: итоги и грамоты возвращаются сами
        first = screen.evaluate("fetch('/api/cup').then(r => r.json()).then(c => c.podium.map(i => c.rows[i].robot).join())"); time.sleep(2.5); srv.send_signal(signal.SIGINT); srv.wait(6); srv, text = server(); again = ""
        for _ in range(60):
            time.sleep(.5); again = t.evaluate("fetch('/api/cup').then(r => r.json()).then(c => c.stage === 'over' ? c.podium.map(i => c.rows[i].robot).join() : '').catch(() => '')")
            if again: break
        check("после перезапуска те же призёры", first == again)
        a = page(); a.goto(f"{url}/awards#{pin}"); a.wait_for_timeout(700); check("три грамоты", a.locator(".sheet").count() == 3)
        r = page(); r.goto(f"{url}/report#{pin}"); r.wait_for_selector("table"); check("отчёт знает о миссиях 1–4", [int(x.locator("td").nth(2).inner_text()) for x in r.locator("section").first.locator("tbody tr").all()] == [N] * 4)
        br.close()
finally:
    srv.poll() is None and (srv.send_signal(signal.SIGINT), srv.wait(6))
print("ошибки страниц:", err or "нет"); print("итог:", "всё сошлось" if not bad and not err else bad); sys.exit(bool(bad or err))
