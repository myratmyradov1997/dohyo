"""Снимки 3D: python3 tools/look3d.py имя 'show=gallery' [имя 'параметры' …]. Рисует видеокарта, процессор почти не занят."""
import os, pathlib, sys, http.server, threading, functools
from playwright.sync_api import sync_playwright
root = pathlib.Path(__file__).resolve().parent.parent
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(root)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
out = root / "tmp/look"; out.mkdir(parents=True, exist_ok=True)
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"])
    page = b.new_page(viewport={"width": 1366, "height": int(os.environ.get("H", 768))}, device_scale_factor=1)
    page.on("pageerror", lambda e: print("ОШИБКА", e)); page.on("console", lambda m: print(m.type, m.text) if m.type in ("error", "warning") else None)
    for name, query in zip(sys.argv[1::2], sys.argv[2::2]):
        page.goto(f"http://127.0.0.1:{srv.server_port}/tools/look3d.html?{query}"); page.wait_for_timeout(700); page.screenshot(path=out / f"{name}.png")
    b.close()
