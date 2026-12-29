"""Вторая ступенька подсказки: открывается после двух неудачных боёв, пример помещается и работает. python3 tests/hints.py"""
import json, pathlib, shutil, signal, socket, subprocess, time
from playwright.sync_api import sync_playwright
port = 8104; shutil.rmtree("tmp/hints-data", ignore_errors=True); pathlib.Path("tmp/shots").mkdir(parents=True, exist_ok=True)
srv = subprocess.Popen(["build/dohyo", "serve", str(port), "tmp/hints-data"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
for _ in range(100):
    time.sleep(.1)
    with socket.socket() as c:
        if c.connect_ex(("127.0.0.1", port)) == 0: break
errors = []
try:
    with sync_playwright() as p:
        br = p.chromium.launch(); page = br.new_page(viewport={"width": 1024, "height": 768}); page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(f"http://127.0.0.1:{port}"); page.fill("[name=name]", "Аня"); page.click(".gate-form .go"); page.wait_for_selector("#code textarea")
        def fight(n, code, gear):
            r = page.evaluate("([n, code, gear]) => api('/api/fight', { code, gear, foe: 'bot:' + n }, headers())", [n, code, gear]); return r["won"]
        file = lambda n: pathlib.Path(f"tests/pupils/{n}.py").read_text()
        # каждая ступень проходится тем, чему учат подсказки к этому месту
        steps = [("start", 1), ("start", 1), ("ram40", 1), ("ram40", 1), ("three_mid", 1), ("three_power", 2), ("arc", 1), ("arc", 1), ("arc", 0), ("champion", 0)]
        for n, (name, gear) in enumerate(steps):
            if n >= 2:
                assert not fight(n, "stop()\n", 1); page.reload(); page.wait_for_selector("#code textarea"); page.evaluate(f"open('ladder', {n + 1})"); assert page.locator(".more").count() == 0, "пример открылся рано"
                page.locator("#code textarea").fill("stop()\n"); page.click("#go"); page.wait_for_selector(".more", timeout=8000)
                a, b = page.locator(".more").bounding_box(), page.locator("#brief").bounding_box(); assert a["y"] + a["height"] <= b["y"] + b["height"] + 1, ("ссылка не видна", n, a, b)
                page.click(".more"); page.wait_for_selector("#secret pre"); text = page.inner_text("#secret pre"); assert len(text) > 20 and "\\n" not in text
                if n in (4, 9): page.screenshot(path=f"tmp/shots/hint-{n + 1}.png")
                page.click("#secret .go")
            assert fight(n, file(name), gear), f"соперник {n + 1} не пройден программой {name}"
        page.reload(); page.wait_for_selector("#code textarea"); page.evaluate("open('ladder', 10)"); assert page.locator(".more").count() == 0
        br.close()
finally: srv.send_signal(signal.SIGINT); srv.wait(6)
print("примеры открываются вовремя, лестница пройдена по подсказкам; ошибки страницы:", errors or "нет"); raise SystemExit(bool(errors))
