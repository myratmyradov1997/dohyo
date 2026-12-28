"""Панель команд: щелчки собирают рабочую программу. python3 tests/palette.py"""
import pathlib, shutil, signal, subprocess, time
from playwright.sync_api import sync_playwright
port, data = "8096", "tmp/palette-data"; shutil.rmtree(data, ignore_errors=True)
srv = subprocess.Popen(["build/dohyo", "serve", port, data], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(.7); errors = []
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"]); page = b.new_page(viewport={"width": 1366, "height": 768}); page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(f"http://127.0.0.1:{port}"); page.fill("[name=name]", "Аня"); page.click(".gate-form .go"); page.wait_for_selector("#code textarea")
        ta = page.locator("#code textarea"); ta.fill("")
        for w in ("while", "if", "forward", "else", "right", "wait"): page.click(f'[data-word="{w}"]')
        want = "while True:\n    if distance() < 80:\n        forward(60)\n    else:\n        right(40)\n        wait(0.3)"
        assert ta.input_value() == want, ta.input_value()
        ta.fill("x = "); page.click('[data-word="distance_left"]'); assert ta.input_value() == "x = distance_left()"
        ta.fill("stop()\n"); page.keyboard.press("Home"); page.keyboard.press("ArrowUp"); page.click('[data-word="print"]'); assert ta.input_value().startswith("stop()\nprint("), ta.input_value()
        page.click("#words-open"); assert not page.is_visible("#palette"); page.reload(); page.wait_for_selector("#code textarea"); assert not page.is_visible("#palette"); page.click("#words-open"); assert page.is_visible("#palette")
        # лестница: свои кружки у каждого раунда, цвет совпадает со счётом
        page.click("#tabs button:nth-child(2)"); page.wait_for_selector(".gears canvas"); page.click("#go"); page.wait_for_selector(".rounds .dot")
        red, blue = page.locator(".rounds .east").count(), page.locator(".rounds .west").count(); score = page.inner_text(".tally").split(":")
        assert [red, blue] == [int(x) for x in score] and page.locator(".rounds .dot").count() == 5, (red, blue, score)
        # до третьего соперника стартовая программа доходит, дальше нет
        for n in (2, 3): page.click(f".banzuke .r{n - 1}"); page.click("#go"); page.wait_for_function("!document.querySelector('#go').disabled && document.querySelector('.rounds')")
        assert page.is_disabled(".banzuke .r3"), "стартовая программа прошла третьего"
        b.close()
finally: srv.send_signal(signal.SIGINT); srv.wait(5)
print("панель, кружки и лестница: верно; ошибки страницы:", errors or "нет"); raise SystemExit(bool(errors))
