"""Урок под нагрузкой: 30 учеников без пауз запускают бои, часть запросов — мусор, параллельно идёт турнир.
python3 tests/load.py [учеников] [секунд]"""
import http.client, json, random, re, shutil, signal, subprocess, sys, threading, time
people, secs, port, data = int(sys.argv[1]) if len(sys.argv) > 1 else 30, float(sys.argv[2]) if len(sys.argv) > 2 else 15, 8095, "tmp/load-data"
__import__("os").makedirs("tmp", exist_ok=True); shutil.rmtree(data, ignore_errors=True)
log = open("tmp/load.log", "w"); server = subprocess.Popen(["build/dohyo", "serve", str(port), data], stdout=log, stderr=log); time.sleep(1)
codes = re.findall(r'code: r#"(.*?)"#', open("src/bots.blood").read(), re.S)
heavy = "while True:\n    x = 0\n    for i in range(300):\n        x += i * i % 7\n    forward(x % 100)\n"
times, fails, junk, stop = [], [], [0], time.time() + secs
def ask(c, method, path, body=None, head={}):
    t = time.time(); c.request(method, path, body, head); r = c.getresponse(); d = r.read(); return r.status, d, time.time() - t
def student(i):
    rnd = random.Random(i); c = http.client.HTTPConnection("127.0.0.1", port, timeout=30)
    s, d, _ = ask(c, "POST", "/api/join", json.dumps({"name": f"Ученик {i}", "group": "7А"}).encode()); me = json.loads(d); H = {"X-Token": me["token"]}
    code = rnd.choice(codes[4:]); ask(c, "POST", "/api/submit", json.dumps({"code": code, "gear": rnd.randrange(3), "robot": f"Робот {i}"}).encode(), H)
    while time.time() < stop:
        try:
            k = rnd.random()
            if k < .12:
                junk[0] += 1
                body = rnd.choice([b"", b"{", b"\xff\xfe\x00", b"[]", b'{"code":5}', b'{"code":"' + b"x" * 60000 + b'"}', b'{"code":"stop()","gear":99999999999999999999}', b'{"code":"stop()","gear":-1,"foe":"bot:99"}', b'{"code":"stop()","foe":"player:x"}', b'{"code":"stop()","foe":"\xd0"}', b'{"code":"stop()","foe":"bot:0","round":18446744073709551615}'])
                s, d, t = ask(c, "POST", rnd.choice(["/api/fight", "/api/mission/0", "/api/mission/99", "/api/mission/-1", "/api/replay", "/api/join", "/api/check", "/api/submit", "/api/cup/start", "/api/nothing"]), body, H)
                if s >= 500: fails.append((s, d[:80]))
                continue
            if k < .3: s, d, t = ask(c, "POST", "/api/check", json.dumps({"code": code}).encode(), H)
            elif k < .55: s, d, t = ask(c, "POST", f"/api/mission/{rnd.randrange(10)}", json.dumps({"code": rnd.choice([code, heavy])}).encode(), H)
            else: s, d, t = ask(c, "POST", "/api/fight", json.dumps({"code": rnd.choice([code, code, heavy]), "gear": rnd.randrange(3), "foe": rnd.choice(["bot:0", f"player:{rnd.randrange(1, people + 1)}"])}).encode(), H)
            times.append(t)
            if s not in (200, 404): fails.append((s, d[:80]))
        except Exception as e:
            fails.append(repr(e)[:90]); c.close(); c = http.client.HTTPConnection("127.0.0.1", port, timeout=30)
            if server.poll() is not None: return
th = [threading.Thread(target=student, args=(i,)) for i in range(people)]; [t.start() for t in th]
time.sleep(2); pin = re.search(r"#(\d+)", open("tmp/load.log").read()).group(1); c = http.client.HTTPConnection("127.0.0.1", port, timeout=30); P = {"X-Pin": pin}
print("старт турнира:", ask(c, "POST", "/api/cup/start", b'{"group":"","bots":true}', P)[0]); begin = time.time()
while server.poll() is None:
    cup = json.loads(ask(c, "GET", "/api/cup", None, P)[1])
    if cup["stage"] != "circle": break
    time.sleep(.2)
print(f"круг из {cup['total']} боёв: {time.time() - begin:.1f} с")
[t.join() for t in th]
alive = server.poll() is None
if alive: server.send_signal(signal.SIGINT); server.wait(10)
times.sort(); q = lambda p: f"{times[int(len(times) * p)] * 1000:.0f} мс"
print(f"сервер {'жив' if alive else 'УПАЛ, код ' + str(server.returncode)}; ответов {len(times)}, мусора {junk[0]}, ошибок {len(fails)}; середина {q(.5)}, 95% {q(.95)}, худший {times[-1] * 1000:.0f} мс")
print(fails[:5]); print(open("tmp/load.log").read()[-600:] if not alive else "")
