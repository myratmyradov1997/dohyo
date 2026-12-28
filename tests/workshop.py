"""Версии программы, шаг по строкам, проверка на всех побеждённых. На сервере и в домашней версии.
   python3 tests/workshop.py [снимки в tmp/shots]"""
import pathlib, re, shutil, signal, socket, subprocess, time
from playwright.sync_api import sync_playwright
port, data = "8097", "tmp/workshop-data"; shutil.rmtree(data, ignore_errors=True); pathlib.Path("tmp/shots").mkdir(parents=True, exist_ok=True)
srv = subprocess.Popen(["build/dohyo", "serve", port, data], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); errors = []
for _ in range(100):
    time.sleep(.1)
    with socket.socket() as c:
        if c.connect_ex(("127.0.0.1", int(port))) == 0: break
champion = re.findall(r'code: r#"(.*?)"#', pathlib.Path("src/bots.blood").read_text("utf-8"), re.S)[9]
home = pathlib.Path("build/home.html").resolve().as_uri()
def walk(b, name, url):
    page = b.new_page(viewport={"width": 1366, "height": 768}); page.on("pageerror", lambda e: errors.append(f"{name}: {e}"))
    page.goto(url); page.fill("[name=name]", "Аня"); page.click(".gate-form .go"); page.wait_for_selector("#code textarea"); ta = page.locator("#code textarea")
    def go(path):
        page.click("#go"); page.wait_for_function("!document.querySelector('#go').disabled && state.run", timeout=15000)
    # миссия: неудача, удача, возврат к первой версии
    ta.fill("forward(50)\nwait(0.1)\nstop()\n"); go("mission"); ta.fill("forward(50)\nwait(0.85)\nstop()\n"); go("mission")
    page.click("#past"); page.wait_for_selector(".past"); notes = page.locator(".past .names small").all_inner_texts()
    assert notes == ["выполнено", "не выполнено"], notes
    page.click(".past .names button:nth-child(2)"); assert page.locator(".version .old").inner_text().strip() == "− wait(0.1)" and page.locator(".version .new").inner_text().strip() == "+ wait(0.85)"
    page.screenshot(path=f"tmp/shots/w-{name}-past.png"); page.click(".version .go"); assert "wait(0.1)" in ta.input_value()
    # шаг по строкам: каждая остановка на другой строке, назад приводит туда же
    ta.fill("forward(50)\nwait(0.4)\nleft(40)\nwait(0.3)\nstop()\n"); go("mission"); page.evaluate("show.pause(); show.seek(0)")
    line = lambda: page.evaluate("show.tape.at('a', show.frame).line"); seen = [line()]
    for _ in range(3): page.click("#line-next"); seen.append(line())
    back = []
    for _ in range(3): page.click("#line-back"); back.append(line())
    assert all(x != y for x, y in zip(seen, seen[1:])) and back == seen[-2::-1], (seen, back)
    # лестница чемпионом, затем слабой программой: проверка на всех показывает потери, разряд цел
    page.click("#tabs button:nth-child(2)"); ta.fill(champion); page.click(".gears button:nth-child(2)")
    page.wait_for_function("!document.querySelector('.gears button:nth-child(2)').disabled")
    for n in range(4): page.click(f".banzuke .r{n}"); go("fight"); assert page.evaluate("state.run.won"), n
    page.click(".banzuke .r0"); page.click(".links >> text=Проверить на всех"); page.wait_for_selector(".trial"); page.wait_for_function("document.querySelector('.secret .say').matches('.good, .bad')", timeout=20000)
    assert page.locator(".trial .good").count() == 4, page.inner_text(".secret"); page.click(".secret > .go")
    ta.fill("stop()\n"); page.click(".links >> text=Проверить на всех"); page.wait_for_function("document.querySelector('.secret .say').classList.contains('bad')", timeout=20000)
    assert page.locator(".trial .link").count() == 4 and page.evaluate("state.me.rank") == 4; page.screenshot(path=f"tmp/shots/w-{name}-trial.png")
    page.locator(".trial .link").last.click(); page.wait_for_function("state.run && state.run.bot === 3"); page.screenshot(path=f"tmp/shots/w-{name}-ladder.png")
    page.reload(); page.wait_for_selector("#code textarea"); page.click("#past"); assert page.locator(".past .names button").count() >= 2; page.close(); print(name + ": верно", flush=True)
def slow(p):
    # программная отрисовка: 3D должно само стать проще, а бой доиграть
    b = p.chromium.launch(args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]); page = b.new_page(viewport={"width": 1366, "height": 768}, device_scale_factor=2); page.on("pageerror", lambda e: errors.append("слабый: " + str(e)))
    page.goto(f"http://127.0.0.1:{port}"); page.fill("[name=name]", "Боря"); page.click(".gate-form .go"); page.wait_for_selector("#code textarea"); page.click("#tabs button:nth-child(2)")
    # кадр 3D держим по 60 мс, вид сверху не трогаем
    page.evaluate("const was = Show.prototype.paint; Show.prototype.paint = function () { const t = performance.now(); if (this.ring.active) while (performance.now() - t < 60); return was.call(this); }; 0")
    page.click("#go"); page.wait_for_function("state.run"); wide = page.evaluate("document.querySelector('.stage .space').width"); less = wide
    for _ in range(40):
        page.wait_for_timeout(400); less = min(less, page.evaluate("document.querySelector('.stage .space').width"))
        if not page.evaluate("ring.active"): break
        if not page.evaluate("show.playing"): page.evaluate("show.play()")
    assert less < wide * .6 and not page.evaluate("ring.active") and page.evaluate("store.get('view')") is None, (wide, less)
    page.screenshot(path="tmp/shots/w-slow.png"); page.click(".ring-switch"); page.evaluate("show.play()"); page.wait_for_timeout(4000); assert page.evaluate("ring.active"), "выбор ученика отменён"
    print(f"слабый компьютер: 3D с {wide} до {less} точек, затем вид сверху; выбранное вручную 3D остаётся"); b.close()
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"])
        walk(b, "server", f"http://127.0.0.1:{port}"); walk(b, "home", home); b.close(); slow(p)
finally: srv.send_signal(signal.SIGINT); srv.wait(5)
print("ошибки страницы:", errors or "нет"); raise SystemExit(bool(errors))
