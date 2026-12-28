// Браузерная версия против серверной: одинаковые ли бои и миссии. node tests/home.mjs
import fs from "fs"; import { execFileSync } from "child_process"; import { createRequire } from "module";
fs.mkdirSync("tmp", { recursive: true }); fs.copyFileSync("web/home.js", "tmp/home.cjs");
const { Home } = createRequire(import.meta.url)("../tmp/home.cjs");
const box = {}, store = { get: (k, d) => box[k] ?? d, set: (k, v) => { box[k] = v; } };
const home = new Home(await WebAssembly.compile(fs.readFileSync("build/dohyo.wasm")), store);
const ask = async (p, b, t) => { const r = await home.ask(p, b, t); if (r.status !== 200) throw new Error(p + ": " + r.text); return JSON.parse(r.text); };
const meta = await ask("/api/meta"), me = await ask("/api/join", { name: "Аня", group: "7А" }), T = me.token;
const src = fs.readFileSync("src/bots.blood", "utf8"), codes = [...src.matchAll(/code: r#"([^]*?)"#/g)].map(m => m[1]), seeds = src.match(/LADDER_SEEDS: \[u64; 10\] = \[(.*?)\]/)[1].split(",").map(Number);
const sol = [...fs.readFileSync("src/missions.blood", "utf8").matchAll(/solution: "(.*?)" \}/g)].map(m => JSON.parse('"' + m[1] + '"'));
let time = 0, worst = 0, ok = 0, same = 0, all = 0;
const timed = async f => { const t = performance.now(), r = await f(); const d = performance.now() - t; time += d; worst = Math.max(worst, d); return r; };
for (let i = 0; i < 10; i++) if ((await timed(() => ask("/api/mission/" + i, { code: sol[i] }, T))).passed) ok++;
console.log(`миссии решены: ${ok} из ${meta.missions.length}`);
let won = 0;
for (let i = 0; i < 9; i++) {
  // этого соперника должен победить хоть кто-то из старших: начинаем с чемпиона
  let who = 9, gear, r;
  for (; who > i; who--) { gear = meta.bots[who].gear; r = await timed(() => ask("/api/fight", { code: codes[who], gear, foe: "bot:" + i }, T)); if (r.won) break; }
  if (r.won) won++; else break;
  for (let k = 0; k < 5; k++) {
    const tape = (await home.ask("/api/replay", { code: codes[who], gear, foe: "bot:" + i, round: k }, T)).text;
    const native = execFileSync("build/dohyo", ["replay", "#" + (who + 1), "#" + (i + 1), String(seeds[i]), String(k)], { maxBuffer: 1e8 }).toString();
    all++; if (tape === native) same++;
  }
}
console.log(`лестница: побед ${won} из 9; записи боёв совпали с серверными: ${same} из ${all}`);
console.log(`серия или миссия в среднем ${(time / (10 + won)).toFixed(0)} мс, худшая ${worst.toFixed(0)} мс; состояние ${box.home.length} знаков`);
// ошибка в коде, мусор и повторный вход
console.log(JSON.parse((await home.ask("/api/mission/0", { code: "while True\n  x" }, T)).text).error, (await home.ask("/api/me", undefined, "нет")).status, (await ask("/api/me", undefined, T)).rank);
process.exit(ok === 10 && same === all && all === 45 ? 0 : 1);
