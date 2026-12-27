// Испорченные решения через все миссии: ни одного сбоя, и у каждой неудачи есть внятное объяснение.
// node tests/verdicts.mjs [сколько] [зерно]
import fs from "fs"; import { createRequire } from "module";
fs.mkdirSync("tmp", { recursive: true }); fs.copyFileSync("web/home.js", "tmp/home.cjs");
const { Home } = createRequire(import.meta.url)("../tmp/home.cjs"), box = {};
const home = new Home(await WebAssembly.compile(fs.readFileSync("build/dohyo.wasm")), { get: (k, d) => box[k] ?? d, set: (k, v) => { box[k] = v; } });
const token = JSON.parse((await home.ask("/api/join", { name: "Аня" })).text).token;
const sol = [...fs.readFileSync("src/missions.blood", "utf8").matchAll(/(?:solution|starter): "(.*?)"(?: \}|,)/g)].map(m => JSON.parse('"' + m[1] + '"'));
let s = Number(process.argv[3] || 1); const rnd = n => (s = (s * 48271) % 2147483647) % n;
const words = ["forward", "back", "left", "right", "motors", "stop", "wait"], total = Number(process.argv[2] || 2000), seen = new Map(); let crashes = 0, blank = 0;
for (let i = 0; i < total; i++) {
  let code = sol[rnd(sol.length)];
  for (let k = rnd(4); k >= 0; k--) {
    const way = rnd(5), lines = code.split("\n"), at = rnd(lines.length);
    if (way === 0) code = code.replace(/\d+(\.\d+)?/g, n => rnd(3) ? n : String([0, 1, 15, 100, -100, 1e9, 0.01, 7][rnd(8)]));
    if (way === 1) { lines.splice(at, 1); code = lines.join("\n"); }
    if (way === 2) { lines.splice(at, 0, lines[rnd(lines.length)]); code = lines.join("\n"); }
    if (way === 3) code = code.replace(/\b(forward|back|left|right|stop)\b/, () => words[rnd(6)]);
    if (way === 4) code = code.replace(/[<>]/, c => c === "<" ? ">" : "<");
  }
  const m = rnd(10);
  try {
    const r = JSON.parse((await home.ask(`/api/mission/${m}`, { code }, token)).text);
    if (r.error || r.passed) continue;
    if (!r.say || /NaN|inf|undefined|-1000/.test(r.say)) { blank++; console.log(m + 1, JSON.stringify(code), r.say); }
    const key = `${m + 1}. ` + r.say.replace(/-?\d+(,\d+)?/g, "N"); seen.set(key, (seen.get(key) || 0) + 1);
  } catch (e) { crashes++; console.log("СБОЙ", m + 1, JSON.stringify(code), String(e).slice(0, 120)); }
}
console.log(`программ ${total}, сбоев ${crashes}, пустых или испорченных объяснений ${blank}, разных объяснений ${seen.size}`);
if (process.argv[4]) for (const [k, n] of [...seen].sort((a, b) => parseInt(a[0]) - parseInt(b[0]) || b[1] - a[1])) console.log(String(n).padStart(5), k);
process.exit(crashes || blank ? 1 : 0);
