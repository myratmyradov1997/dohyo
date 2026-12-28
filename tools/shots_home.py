#!/usr/bin/env python3
"""Домашняя версия в настоящем браузере: файл с диска, без сервера и сети. Потом робот из файла попадает к учителю."""
import json, pathlib, re, shutil, signal, subprocess, sys, time, urllib.request
from playwright.sync_api import sync_playwright
root = pathlib.Path(__file__).resolve().parent.parent
out = root / "tmp" / "shots"; out.mkdir(parents=True, exist_ok=True)
data = root / "tmp" / "home-data"; shutil.rmtree(data, ignore_errors=True)
sol = [json.loads(f'"{m}"') for m in re.findall(r'solution: "(.*?)" \}', (root / "src/missions.blood").read_text("utf-8"))]
port, base, err = 8095, "http://127.0.0.1:8095", []
log = open(root / "tmp/home.log", "w")
srv = subprocess.Popen([str(root / "build/dohyo"), "serve", str(port), str(data)], stdout=log)
def watch(pg): pg.on("pageerror", lambda e: err.append(str(e))); pg.on("console", lambda m: err.append(m.text) if m.type == "error" else None)
try:
    time.sleep(2); pin = re.search(r"#(\d+)", (root / "tmp/home.log").read_text()).group(1)
    page = out / "Дохё дома.html"; page.write_bytes(urllib.request.urlopen(base + "/home").read())
    with sync_playwright() as p:
        for kind in sys.argv[1:] or ["chromium"]:
            br = getattr(p, kind).launch(); ctx = br.new_context(viewport={"width": 1366, "height": 768}, accept_downloads=True); kind == "chromium" and ctx.set_offline(True)
            pg = ctx.new_page(); watch(pg); pg.goto(page.as_uri())
            pg.fill("[name=name]", "Аня"); pg.fill("[name=group]", "7А"); pg.click(".gate-form .go"); pg.wait_for_selector("#code textarea")
            print(kind, "вкладки:", pg.locator("#tabs button").all_inner_texts())
            pg.locator("#code textarea").fill(sol[0]); pg.click("#go"); pg.wait_for_timeout(800); pg.evaluate("show.seek(1e9)"); pg.wait_for_timeout(600); pg.screenshot(path=str(out / f"40-home-{kind}.png"))
            print("  после миссии 1:", pg.evaluate("state.me.missions.slice(0, 2)"))
            pg.reload(); pg.wait_for_timeout(900); print("  после перезагрузки:", pg.inner_text("#who"), pg.evaluate("state.me.missions.slice(0, 2)"))
            pg.click("#tabs button:nth-child(2)"); pg.wait_for_timeout(300); pg.locator("#code textarea").fill("while True:\n    forward(80)\n"); pg.click("text=Сохранить робота для турнира"); pg.wait_for_timeout(200); pg.fill("#secret input", "Гроза"); pg.screenshot(path=str(out / f"41-home-save-{kind}.png"))
            with pg.expect_download() as d: pg.click("#secret .go")
            robot = out / d.value.suggested_filename; d.value.save_as(robot); print("  файл:", robot.name, "|", robot.read_text("utf-8").split("\n")[0]); br.close()
        (out / "Петя.py").write_text("forward(100)\n", "utf-8"); (out / "Плохой.py").write_text("while True\n  x\n", "utf-8")
        br = p.chromium.launch(args=["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"]); pg = br.new_page(viewport={"width": 1366, "height": 768}); watch(pg); pg.goto(f"{base}/teacher#{pin}"); pg.wait_for_timeout(900)
        pg.set_input_files(".file input", [str(robot), str(out / "Петя.py"), str(out / "Плохой.py")]); pg.wait_for_timeout(900); print(pg.inner_text("#card")); pg.screenshot(path=str(out / "42-import.png")); br.close()
finally: srv.send_signal(signal.SIGINT); srv.wait(6)
print("ошибки:", err or "нет")
