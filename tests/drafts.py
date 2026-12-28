"""Черновики на двух компьютерах: ничего не теряется, новое не затирается старым. python3 tests/drafts.py"""
import re, shutil, signal, socket, subprocess, time
from playwright.sync_api import sync_playwright
port, base = 8101, "http://127.0.0.1:8101"; shutil.rmtree("tmp/drafts-data", ignore_errors=True); errors = []
srv = subprocess.Popen(["build/dohyo", "serve", str(port), "tmp/drafts-data"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
for _ in range(100):
    time.sleep(.1)
    with socket.socket() as c:
        if c.connect_ex(("127.0.0.1", port)) == 0: break
try:
    with sync_playwright() as p:
        b = p.chromium.launch(); ctx = [b.new_context(viewport={"width": 1366, "height": 768}) for _ in range(2)]; one, two = [c.new_page() for c in ctx]
        for pg in (one, two): pg.on("pageerror", lambda e: errors.append(str(e)))
        code = lambda pg: pg.locator("#code textarea").input_value()
        def write(pg, text): pg.locator("#code textarea").fill(text); pg.wait_for_timeout(1000)
        def back(pg): pg.reload(); pg.wait_for_selector("#code textarea"); pg.wait_for_timeout(200)
        one.goto(base); one.fill("[name=name]", "Аня"); one.click(".gate-form .go"); one.wait_for_selector("#code textarea"); pas = re.search(r"\d{4}", one.inner_text("#who"))[0]
        write(one, "forward(11)\n")  # не запускал, только набрал
        two.goto(base); two.fill("[name=name]", "Аня"); two.click(".gate-form .go"); two.wait_for_selector(".pass:visible"); two.fill("[name=pass]", pas); two.click(".gate-form .go"); two.wait_for_selector("#code textarea")
        assert code(two) == "forward(11)\n", code(two)
        write(two, "forward(22)\n"); back(one); assert code(one) == "forward(22)\n", "на первом компьютере старое: " + code(one)
        # без связи: набранное остаётся в браузере и побеждает, если на сервере ничего не менялось
        ctx[0].set_offline(True); write(one, "forward(33)\n"); ctx[0].set_offline(False); back(one); assert code(one) == "forward(33)\n", code(one); write(one, "forward(33)\nstop()\n")
        # оба меняли: берётся серверное, местный черновик лежит в версиях
        back(two); ctx[1].set_offline(True); write(two, "back(44)\n"); ctx[1].set_offline(False); write(one, "forward(55)\n"); back(two); assert code(two) == "forward(55)\n", code(two)
        two.click("#past"); assert "back(44)" in two.inner_text(".version"), two.inner_text(".secret")
        # набрал в миссии и сразу ушёл в лестницу: робот цел
        two.keyboard.press("Escape"); slots = lambda: two.evaluate("api('/api/me', undefined, headers()).then(m => Object.fromEntries(m.slots.map(s => [s.key, s.code])))")
        two.click("#tabs button:nth-child(2)"); write(two, "forward(77)\n"); two.click("#tabs button:nth-child(1)"); two.wait_for_timeout(100); two.locator("#code textarea").fill("left(12)\n"); two.click("#tabs button:nth-child(4)"); two.wait_for_timeout(1200)
        got = slots(); assert got["robot"] == "forward(77)\n" and got["m0"] == "left(12)\n", got
        # медленная сеть: старый черновик не обгоняет новый запуск
        def slow(r): time.sleep(.9); r.continue_()
        two.click("#tabs button:nth-child(1)"); two.route("**/api/check", slow); two.locator("#code textarea").fill("left(1)\n"); two.wait_for_timeout(650); two.locator("#code textarea").fill("left(2)\n"); two.click("#go"); two.wait_for_function("state.run", timeout=9000); two.wait_for_timeout(1500); assert slots()["m0"] == "left(2)\n", slots(); two.unroute("**/api/check")
        # ушёл, пока сервер считал: в новом задании нет чужого заезда
        two.route("**/api/mission/0", slow); two.click("#go"); two.click(".steps li:nth-child(2) button"); two.wait_for_timeout(1800); assert two.evaluate("state.run === null && state.task === 1 && !show.tape"), "чужой заезд"
        # учитель начал с чистой папки: новый ученик с тем же номером не видит чужого
        srv.send_signal(signal.SIGINT); srv.wait(6); shutil.rmtree("tmp/drafts-data"); srv = subprocess.Popen(["build/dohyo", "serve", str(port), "tmp/drafts-data"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
        one.reload(); one.fill("[name=name]", "Боря"); one.click(".gate-form .go"); one.wait_for_selector("#code textarea"); assert "55" not in code(one), "чужая программа: " + code(one); b.close()
finally: srv.send_signal(signal.SIGINT); srv.wait(6)
print("черновики: верно; ошибки страницы:", errors or "нет"); raise SystemExit(bool(errors))
