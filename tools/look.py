"""Печатает ход раунда из `dohyo replay`: python3 tools/look.py '#6' '#10' [seed] [раунд] [шаг]"""
import json, subprocess, sys, math
a = sys.argv[1:]; step = int(a[4]) if len(a) > 4 else 10
r = json.loads(subprocess.run(["build/dohyo", "replay"] + a[:4], capture_output=True).stdout)
print({k: v for k, v in r.items() if k in ("winner", "reason", "time", "cuts", "error", "foeError", "done")})
for f in range(0, r["frames"], step):
    out = f"{f*0.03:5.1f} "
    for k in "ab":
        x, y, h, l, rr, d, dl, dr, bits, line = r[k][f*10:f*10+10]
        out += f"| ({x/100:6.1f},{y/100:6.1f}) r={math.hypot(x,y)/100:5.1f} {math.degrees(h/1000)%360:4.0f}° м {l:4},{rr:4} д {d:3} {dl:3} {dr:3} {'Л' if bits&1 else '-'}{'П' if bits&2 else '-'}{'З' if bits&4 else '-'}{'К' if bits&8 else '-'} стр {line:2} "
    print(out)
