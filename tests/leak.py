"""Много раз открыть и закрыть просмотр боёв: основной ринг должен остаться в 3D. python3 tests/leak.py"""
import json, pathlib, re, shutil, signal, socket, subprocess, time, urllib.request
from playwright.sync_api import sync_playwright
port, base = 8102, "http://127.0.0.1:8102"; shutil.rmtree("tmp/leak-data", ignore_errors=True); pathlib.Path("tmp").mkdir(exist_ok=True)
log = open("tmp/leak.log", "w"); srv = subprocess.Popen(["build/dohyo", "serve", str(port), "tmp/leak-data"], stdout=log, stderr=log); errors = []
for _ in range(100):
    time.sleep(.1)
    with socket.socket() as c:
        if c.connect_ex(("127.0.0.1", port)) == 0: break
pin = re.search(r"Код учителя (\d+)", open("tmp/leak.log").read())[1]
def call(path, body=None, **head):
    q = urllib.request.Request(base + path, None if body is None else json.dumps(body).encode(), {k.replace("_", "-"): v for k, v in head.items()}); return json.loads(urllib.request.urlopen(q).read())
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"]); page = b.new_page(viewport={"width": 1366, "height": 768}); page.on("pageerror", lambda e: errors.append(str(e))); page.on("console", lambda m: "context" in m.text.lower() and errors.append(m.text))
        page.goto(base); page.fill("[name=name]", "Аня"); page.click(".gate-form .go"); page.wait_for_selector("#code textarea"); page.click("#go"); page.wait_for_function("state.run")
        call("/api/cup/start", {"bots": True}, X_Pin=pin)
        while call("/api/cup")["stage"] == "circle": time.sleep(.2)
        page.click("#tabs button:nth-child(4)"); page.wait_for_selector(".table .link")
        for i in range(24): page.locator(".table .link").nth(i % 6).click(); page.wait_for_selector(".bouts .dot"); page.wait_for_timeout(60); page.click(".secret > .go")
        page.click("#tabs button:nth-child(1)"); page.wait_for_timeout(400); ok = page.evaluate("ring.active && !ring.space.studio.g.isContextLost() && Ring3D.ok()")
        boss = b.new_page(viewport={"width": 1366, "height": 768}); boss.on("console", lambda m: "context" in m.text.lower() and errors.append("учитель: " + m.text)); boss.goto(f"{base}/teacher#{pin}"); boss.wait_for_selector("tbody .link"); boss.click("tbody .link"); boss.wait_for_selector("#card[open] summary"); boss.is_visible("text=Показать заезд") or boss.click("summary")
        for i in range(20): boss.click("text=Показать заезд"); boss.wait_for_selector(".case .now"); boss.wait_for_timeout(40)
        b.close()
finally: srv.send_signal(signal.SIGINT); srv.wait(6)
print("основной ринг остался в 3D:", ok, "| предупреждения:", len(errors), errors[:1]); raise SystemExit(not ok or bool(errors))
