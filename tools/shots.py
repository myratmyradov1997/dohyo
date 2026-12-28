"""Прогон страниц в браузере со снимками: python3 tools/shots.py [порт]. Сервер поднимает сам, папка временная."""
import json, shutil, signal, subprocess, sys, time, pathlib, re, urllib.request
from playwright.sync_api import sync_playwright
port = sys.argv[1] if len(sys.argv) > 1 else "8093"
base, data, out = f"http://127.0.0.1:{port}", "tmp/shots-data", pathlib.Path("tmp/shots")
out.mkdir(parents=True, exist_ok=True); shutil.rmtree(data, ignore_errors=True)
log = open("tmp/shots.log", "w")
server = subprocess.Popen(["build/dohyo", "serve", port, data], stdout=log, stderr=log)
time.sleep(1)
errors = []
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"])
        page = b.new_page(viewport={"width": 1366, "height": 768})
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        shot = lambda name, pg=page: pg.screenshot(path=out / f"{name}.png")
        page.goto(base); page.wait_for_timeout(1500); shot("01-gate")
        page.fill("[name=name]", "Аня К."); page.fill("[name=group]", "7А"); page.click(".gate-form .go")
        page.wait_for_selector("#code textarea"); page.wait_for_timeout(300); shot("02-mission")
        page.click("#go"); page.wait_for_timeout(2500); shot("03-mission-fail")
        ta = page.locator("#code textarea")
        ta.fill("forward(50)\nwait(0.85)\nstop()\nprint('приехал', timer())\n"); page.click("#go"); page.wait_for_timeout(3000); shot("04-mission-pass")
        page.click("#shout .go"); page.wait_for_timeout(300)
        ta.fill("while heading() < 160\n    right(15)\n"); page.wait_for_timeout(1100); shot("05-error")
        page.click("#tabs button:nth-child(2)"); page.wait_for_timeout(300)
        code = json.loads(subprocess.run(["python3", "-c", "import re,json;s=open('src/bots.blood').read();print(json.dumps(re.findall(r'code: r#\"(.*?)\"#',s,re.S)))"], capture_output=True, text=True).stdout)
        ta.fill(code[8]); page.click("#go"); page.wait_for_timeout(1000); shot("06-ladder")
        page.click(".rounds button:nth-child(5)"); page.wait_for_timeout(6000); shot("07-ladder-end")
        page.click("#tabs button:nth-child(3)"); page.wait_for_timeout(400); page.fill(".send input", "Торнадо"); page.click(".send .go"); page.wait_for_timeout(500); shot("08-arena")
        page.click("#words-open"); page.wait_for_timeout(300); shot("09-words"); page.keyboard.press("Escape")
        page.click("#tabs button:nth-child(4)"); page.wait_for_timeout(500); shot("10-cup")
        phone = b.new_page(viewport={"width": 390, "height": 844}); phone.goto(base); phone.wait_for_timeout(600)
        phone.fill("[name=name]", "Тимофей"); phone.click(".gate-form .go"); phone.wait_for_timeout(700); phone.screenshot(path=out / "11-phone.png", full_page=True)
        b.close()
finally:
    server.send_signal(signal.SIGINT); server.wait(5)
print("ошибки страницы:", errors or "нет")
