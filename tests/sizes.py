"""Все вкладки на разных экранах: ничего не вылезает и не перекрывается. python3 tests/sizes.py   снимки tmp/shots/s-*.png"""
import json, pathlib, re, shutil, signal, socket, subprocess, time, urllib.request
from playwright.sync_api import sync_playwright
port, base = 8099, "http://127.0.0.1:8099"; shutil.rmtree("tmp/sizes-data", ignore_errors=True); pathlib.Path("tmp/shots").mkdir(parents=True, exist_ok=True)
log = open("tmp/sizes.log", "w"); srv = subprocess.Popen(["build/dohyo", "serve", str(port), "tmp/sizes-data"], stdout=log, stderr=log); bad = []
for _ in range(100):
    time.sleep(.1)
    with socket.socket() as c:
        if c.connect_ex(("127.0.0.1", port)) == 0: break
pin = re.search(r"Код учителя (\d+)", open("tmp/sizes.log").read())[1]
codes = re.findall(r'code: r#"(.*?)"#', pathlib.Path("src/bots.blood").read_text("utf-8"), re.S)
def call(path, body=None, **head):
    q = urllib.request.Request(base + path, None if body is None else json.dumps(body).encode(), {k.replace("_", "-"): v for k, v in head.items()}); return json.loads(urllib.request.urlopen(q).read())
# видимые кнопки и поля: целиком на странице, не обрезаны родителем и щелчок попадает именно в них
LOOK = r"""() => { const out = []; if (document.documentElement.scrollWidth > innerWidth + 1) out.push('страница шире экрана: ' + document.documentElement.scrollWidth);
  const top = document.querySelector('dialog[open]') || document;
  for (const e of top.querySelectorAll('button, a, input, textarea, h2')) { if (e.closest('[hidden]') || (top === document && e.closest('dialog'))) continue; let r = e.getBoundingClientRect(); if (!r.width || !r.height) continue; const name = (e.id || e.innerText || e.ariaLabel || e.className || e.tagName).slice(0, 30);
    e.scrollIntoView({ block: 'nearest', inline: 'nearest' }); r = e.getBoundingClientRect(); if (r.left < -1 || r.right > innerWidth + 1) out.push('за краем: ' + name);
    const x = Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2)), y = Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2)), hit = document.elementFromPoint(x, y);
    if (!e.disabled && hit && !e.contains(hit) && !hit.contains(e)) out.push('закрыто: ' + name + ' ← ' + (hit.id || hit.className || hit.tagName)); }
  for (const e of top.querySelectorAll('button, .who, .bar, .gears button > span, .links')) { if (e.closest('[hidden], .banzuke, .names') || !e.offsetWidth) continue; const cut = e.scrollWidth > e.clientWidth + 2 || e.offsetParent && e.closest('.bar') && e.getBoundingClientRect().bottom > e.closest('.bar').getBoundingClientRect().bottom + 1; if (cut) out.push('обрезано: ' + (e.id || e.innerText || e.className).slice(0, 30)); }
  for (const e of top.querySelectorAll('td')) if (/\d{4,} дн/.test(e.innerText)) out.push('странное время: ' + e.innerText);
  return out; }"""
try:
    t = [call("/api/join", {"name": n, "group": "7А"})["token"] for n in ["Александра Константинопольская", "Боря", "Вика"]]
    for i, x in enumerate(t): call("/api/submit", {"code": codes[7 + i], "gear": 1, "robot": ["Непобедимый Терминатор", "Гроза", "Щит"][i]}, X_Token=x)
    for i in range(4): call("/api/fight", {"code": codes[9], "gear": 1, "foe": f"bot:{i}"}, X_Token=t[0])
    call("/api/cup/start", {"group": "", "bots": True}, X_Pin=pin)
    while call("/api/cup")["stage"] == "circle": time.sleep(.2)
    for _ in range(3): call("/api/cup/next", {}, X_Pin=pin)
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"])
        for w, hh in ((1024, 768), (1280, 720), (1280, 1024), (1920, 1080), (820, 1180), (390, 800)):
            page = b.new_page(viewport={"width": w, "height": hh}); page.on("pageerror", lambda e: bad.append(f"{w}: {e}"))
            def look(name): page.wait_for_timeout(350); page.screenshot(path=f"tmp/shots/s-{w}-{name}.png"); bad.extend(f"{w}x{hh} {name}: {x}" for x in page.evaluate(LOOK))
            page.goto(base); page.wait_for_selector("#gate .go"); look("0-вход"); page.evaluate("t => store.set('token', t)", t[0])
            for tab, name in (("missions/2", "1-миссия"), ("ladder/3", "2-лестница"), ("friends", "3-арена"), ("cup", "4-турнир")):
                page.goto(f"{base}/#{tab}"); page.reload(); page.wait_for_selector("#tabs button"); page.wait_for_timeout(300)
                if name[0] == "2": page.click("#go"); page.wait_for_function("state.run"); page.evaluate("show.seek(1e9); show.play()"); page.evaluate("show.pause(); show.seek(1e9); verdict()")
                look(name)
                if name[0] == "2": page.click("#past"); look("5-версии"); page.keyboard.press("Escape"); page.click("#garage-open"); look("6-гараж"); page.keyboard.press("Escape")
                if name[0] == "4": page.locator(".table .link").first.click(); page.wait_for_selector(".bouts .dot"); look("7-бои"); page.keyboard.press("Escape")
            page.goto(f"{base}/teacher#{pin}"); page.wait_for_selector("table"); look("8-учитель"); page.close()
        page = b.new_page(); page.goto(f"{base}/cheatsheet"); page.wait_for_selector("dt"); n = page.pdf(prefer_css_page_size=True).count(b"/Type /Page\n")
        if n != 1: bad.append(f"шпаргалка заняла страниц: {n}")
        b.close()
finally: srv.send_signal(signal.SIGINT); srv.wait(6)
print("\n".join(dict.fromkeys(bad)) or "все экраны: верно"); raise SystemExit(bool(bad))
