#!/usr/bin/env python3
"""Складывает файлы из web/ в src/assets.blood: сервер — один файл, страницы внутри него."""
import pathlib
root = pathlib.Path(__file__).resolve().parent.parent
kinds = {".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml"}
out = ["/// Собрано tools/pack.py из папки web/. Руками не править.", "namespace dohyo.web", "",
       "pub struct Page { path: str, kind: str, text: str }", ""]
files = sorted(p for p in (root / "web").iterdir() if p.suffix in kinds)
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
