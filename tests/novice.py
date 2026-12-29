"""Новичок: программы, собранные по тексту, подсказке и примеру, решают миссии. python3 tests/novice.py"""
import pathlib, shutil, signal, socket, subprocess, time
from playwright.sync_api import sync_playwright
port = 8101; shutil.rmtree("tmp/novice-data", ignore_errors=True); pathlib.Path("tmp/shots").mkdir(parents=True, exist_ok=True)
srv = subprocess.Popen(["build/dohyo", "serve", str(port), "tmp/novice-data"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
for _ in range(100):
    time.sleep(.1)
    with socket.socket() as c:
        if c.connect_ex(("127.0.0.1", port)) == 0: break
esc = "def escape():\n    back(100)\n    wait(0.2)\n    right(70)\n    wait(0.3)\n\nwhile True:\n"
line = "    if line_left() or line_right():\n"
P = {
 0: "forward(50)\nwait(0.8)\nstop()\n", 1: "while heading() < 170:\n    right(15)\nstop()\n",
 2: "while True:\n    forward(60)\n" + line + "        back(80)\n        wait(0.3)\n        right(60)\n        wait(0.4)\n",
 3: "while not (line_left() or line_right()):\n    forward(100)\nback(100)\nwait(0.3)\nstop()\n",
 4: "while True:\n" + line + "        back(80)\n        wait(0.3)\n    elif distance() < 80:\n        forward(80)\n    else:\n        right(40)\n",
 5: "count = 0\nwhile count < 3:\n    forward(60)\n" + line + "        count += 1\n        back(80)\n        wait(0.4)\nstop()\n",
 6: "for i in range(4):\n    forward(50)\n    wait(1)\n    stop()\n    wait(0.2)\n    while heading() < 90 * (i + 1) - 5:\n        right(15)\n    stop()\n",
 7: "data = []\nright(40)\nwhile heading() < 360:\n    data.append(distance())\n    wait(0.01)\nstop()\nprint(min(data))\n",
 8: esc + line + "        escape()\n    elif distance() < 80:\n        forward(100)\n    else:\n        right(40)\n",
 9: "while True:\n    if distance() < 80:\n        forward(100)\n    elif distance_left() < 80:\n        left(50)\n    elif distance_right() < 80:\n        right(50)\n    else:\n        right(50)\n",
}
errors, bad = [], []
try:
    with sync_playwright() as p:
        br = p.chromium.launch(); page = br.new_page(viewport={"width": 1024, "height": 768}); page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(f"http://127.0.0.1:{port}"); page.fill("[name=name]", "Аня"); page.click(".gate-form .go"); page.wait_for_selector("#code textarea")
        meta = page.evaluate("state.meta.missions"); run = lambda n, code: page.evaluate("([n, code]) => api('/api/mission/' + n, { code }, headers())", [n, code])
        # судья объясняет именно ту ошибку, которая случилась
        for n, code, word in ((3, "forward(30)\nwait(0.1)\nstop()\n", "не доехал до куба"), (7, "data = []\nright(40)\nwhile heading() < 360:\n    data.append(distance())\n    wait(0.01)\nstop()\nprint(data)\n", "весь список"),
                              (8, meta[8]["starter"], "функции в программе нет"), (8, "def escape():\n    stop()\n\n" + meta[8]["starter"], "никто не вызывает")):
            r = run(n, code); assert not r["passed"] and word in r["say"], (n + 1, r["say"])
        page.reload(); page.wait_for_selector("#code textarea")
        for n, code in P.items():
            page.evaluate(f"open('missions', {n + 1})")
            r = run(n, meta[n]["starter"]); assert not r["passed"], f"заготовка миссии {n + 1} уже решает её"
            if meta[n]["more"]:
                page.locator("#code textarea").fill("stop()\n"); page.click("#go"); page.wait_for_selector(".more", timeout=8000); page.click(".more"); page.wait_for_selector("#secret pre")
                assert "\n" in page.inner_text("#secret pre"); page.screenshot(path=f"tmp/shots/novice-{n + 1}.png"); page.click("#secret .go")
            r = run(n, code)
            if not r["passed"]: bad.append((n + 1, r["say"]))
        br.close()
finally: srv.send_signal(signal.SIGINT); srv.wait(6)
print("не решены по подсказкам:", bad or "нет", "| ошибки страницы:", errors or "нет"); raise SystemExit(bool(bad or errors))
