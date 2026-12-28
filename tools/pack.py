#!/usr/bin/env python3
"""Складывает файлы из web/ в src/assets.blood: сервер — один файл, страницы внутри него.
Если рядом есть build/dohyo.wasm, собирает и домашнюю версию: build/home.html, одну страницу без сервера."""
import base64, pathlib, re
root = pathlib.Path(__file__).resolve().parent.parent
web, wasm, home = root / "web", root / "build" / "dohyo.wasm", root / "build" / "home.html"
kinds = {".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml"}

if wasm.exists():
    page = (web / "index.html").read_text("utf-8")
    icon = base64.b64encode((web / "icon.svg").read_bytes()).decode()
    page = page.replace('href="/icon.svg"', f'href="data:image/svg+xml;base64,{icon}"')
    page = page.replace('<link rel="stylesheet" href="/style.css">', "<style>\n" + (web / "style.css").read_text("utf-8") + "</style>")
    page = page.replace("<title>Дохё</title>", "<title>Дохё дома</title>").replace('<a class="logo" href="/">', '<a class="logo">')
    names = re.findall(r'<script src="/(\w+)\.js"></script>', page)
    scripts = {n: (web / f"{n}.js").read_text("utf-8") for n in names + ["home"]}
    code = base64.b64encode(wasm.read_bytes()).decode()
    start = f'''const WASM = "{code}";
window.HOME = {{ ask: async (...a) => (window.HOME = new Home(await WebAssembly.compile(Uint8Array.from(atob(WASM), c => c.charCodeAt(0))), store)).ask(...a) }};'''
    # home.js и запуск WebAssembly нужны сразу после core.js, остальное в том же порядке, что в index.html
    body = "\n".join(f"<script>\n{t}\n</script>" for t in [scripts["core"], scripts["home"], start] + [scripts[n] for n in names if n != "core"])
    page = re.sub(r'(<script src="/\w+\.js"></script>\s*)+', lambda _: body + "\n", page)
    assert 'src="/' not in page and 'href="/icon' not in page
    home.write_text(page, "utf-8")

out = ["/// Собрано tools/pack.py из папки web/. Руками не править.", "namespace dohyo.web", "",
       "pub struct Page { path: str, kind: str, text: str }", ""]
files = sorted(p for p in web.iterdir() if p.suffix in kinds and p.name != "home.js")
if home.exists(): files.append(home)
out.append(f"pub const PAGES: [Page; {len(files)}] = [")
for f in files:
    text = f.read_text("utf-8")
    marks = "#"
    while '"' + marks in text:
        marks += "#"
    route = "/" if f.name == "index.html" else "/" + (f.stem if f.suffix == ".html" else f.name)
    out.append(f'    Page {{ path: "{route}", kind: "{kinds[f.suffix]}", text: r{marks}"{text}"{marks} }},')
out.append("]\n")
target = root / "src" / "assets.blood"
body = "\n".join(out)
if not target.exists() or target.read_text("utf-8") != body:
    target.write_text(body, "utf-8")
print(f"страниц: {len(files)}, {len(body.encode()) // 1024} КБ")
