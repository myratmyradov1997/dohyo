"""Почему проиграл раунд: объяснение совпадает с тем, что было на записи. python3 tests/why.py"""
import glob, json, math, pathlib, shutil, signal, socket, subprocess, time, urllib.request
port, base = 8105, "http://127.0.0.1:8105"; shutil.rmtree("tmp/why-data", ignore_errors=True); pathlib.Path("tmp").mkdir(exist_ok=True)
srv = subprocess.Popen(["build/dohyo", "serve", str(port), "tmp/why-data"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
for _ in range(100):
    time.sleep(.1)
    with socket.socket() as c:
        if c.connect_ex(("127.0.0.1", port)) == 0: break
def call(path, body=None, **head):
    q = urllib.request.Request(base + path, None if body is None else json.dumps(body).encode(), {k.replace("_", "-"): v for k, v in head.items()}); return json.loads(urllib.request.urlopen(q).read())
seen, bad, texts = {}, [], {}
try:
    t = call("/api/join", {"name": "Аня"})["token"]; codes = {pathlib.Path(f).stem: open(f).read() for f in glob.glob("tests/pupils/*.py")}
    codes |= {"вперёд": "forward(100)\nwait(9)\n", "назад": "back(100)\nwait(9)\n", "стоит": "stop()\n"}
    for n in range(10):
        for name, code in codes.items():
            r = call("/api/fight", {"code": code, "gear": 1, "foe": f"bot:{n}"}, X_Token=t)
            for k, o in enumerate(r["rounds"]):
                tape = call("/api/replay", {"code": code, "gear": 1, "foe": f"bot:{n}", "round": k}, X_Token=t); why = tape["why"]; key = (o["reason"], o["winner"]); seen[key] = seen.get(key, 0) + 1
                if why: w = why.split(" с. ", 1)[-1][:60]; texts[w] = texts.get(w, 0) + 1
                if "подскажут, куда" in why and "distance_left" in code: bad.append(("совет о том, что уже есть", name, why))
                if (tape["reason"], tape["winner"], tape["time"]) != (o["reason"], o["winner"], o["time"]): bad.append(("запись не та", n, name, k))
                touched = max((f * tape["dt"] for f in range(tape["frames"]) if tape["a"][f * 10 + 8] & 8), default=-9)
                if (o["winner"] == 1) != (why == ""): bad.append((n, name, k, o, why))
                if o["reason"] == "alone" and o["time"] - touched < .3: bad.append(("касались, а сказано сам", n, name, k, o, touched))
                if o["reason"] == "out" and o["time"] - touched > .5: bad.append(("не касались, а сказано вытолкнул", n, name, k, o, touched))
                if o["winner"] == 2 and o["reason"] in ("out", "alone") and ("сам выехал" in why) != (o["reason"] == "alone"): bad.append((n, name, k, o, why))
        if call("/api/me", X_Token=t)["rank"] <= n: break
finally: srv.send_signal(signal.SIGINT); srv.wait(6)
print("объяснения:", sorted(texts.items(), key=lambda x: -x[1])[:14])
print("раундов:", sum(seen.values()), dict(sorted(seen.items(), key=str)), "| расхождений:", len(bad), bad[:4]); raise SystemExit(bool(bad))
