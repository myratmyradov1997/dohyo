// Большой экран: адрес для входа, живая таблица круга, бои плей-офф один за другим и пьедестал.
"use strict";

let pin = location.hash.slice(1) || store.get("pin", ""), meta, cup = null, busy = false, seen = "";
if (location.hash) { store.set("pin", pin); history.replaceState(null, "", location.pathname); }
const secret = () => ({ "X-Pin": pin }), wall = $("#wall"), sleep = ms => new Promise(r => setTimeout(r, ms));
let advance = null, view = null;
function freshView(canvas) { view?.dispose(); return view = new View(canvas, meta); }

document.addEventListener("keydown", e => {
  if (e.key === " " && advance) { e.preventDefault(); advance(); }
  if (e.key === "f" || e.key === "а") document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
});

function button(text, go) {
  advance = () => { advance = null; go(); };
  return h("button", { class: "go", onclick: () => advance?.() }, text, h("small", {}, "пробел"));
}

async function poll() {
  if (busy) return;
  try {
    cup = await api("/api/cup", undefined, secret());
    if (cup.stage === "idle") return lobby();
    const key = cup.stage + cup.version;
    if (key === seen) return;
    seen = key;
    if (cup.stage === "circle") wall.replaceChildren(h("div", { class: "circle" }, h("progress", { max: cup.total, value: cup.done }), fitted()));
    if (cup.stage === "playoff") cup.duels.length ? present(cup.duels.length - 1) : wall.replaceChildren(h("div", { class: "circle" }, fitted(), h("div", { class: "foot" }, button("Начать плей-офф", next))));
    if (cup.stage === "over") finale();
  } catch (e) { if (!wall.firstChild) wall.replaceChildren(h("p", { class: "lost" }, e.message)); }
}

// Таблица для последней парты: если роботов больше двенадцати, две колонки, и строки всегда занимают всю высоту.
function fitted(height = 78, columns = cup.rows.length > 12 ? 2 : 1) {
  const n = cup.order.length, per = Math.ceil(n / columns), live = cup.stage === "circle";
  const hot = new Set(live ? cup.last.flatMap(([a, b]) => [a, b]) : []), through = n >= 8 ? 8 : n >= 4 ? 4 : 2;
  const line = (i, place) => {
    const r = cup.rows[i];
    return h("li", { class: [hot.has(i) && "hot", place < through && "through"].filter(Boolean).join(" ") }, h("i", {}, String(place + 1)), h("b", {}, r.robot), h("span", {}, r.name), h("em", {}, `${r.taken}:${r.given}`), h("strong", {}, String(r.points)));
  };
  return h("section", { class: "board" },
    h("h2", {}, live ? "Каждый с каждым" : "Итоги круга", h("small", {}, live ? `бой ${cup.done} из ${cup.total}. ` : "", "Победа 2 очка, ничья 1. В плей-офф проходят жёлтые.")),
    h("ol", { style: `font-size:min(1.5em, ${(height / per / 1.95).toFixed(3)}vh); grid-template-rows: repeat(${per}, 1fr); grid-template-columns: repeat(${columns}, minmax(0, 1fr))` }, cup.order.map(line)));
}

// ---- ожидание: адрес, QR-код и роботы, которые уже на арене ----

async function lobby() {
  if (!$(".lobby")) {
    seen = "";
    const { addresses } = await api("/api/class", undefined, secret()).catch(() => ({ addresses: [location.origin] }));
    const canvas = h("canvas"), url = addresses[0];
    wall.replaceChildren(h("div", { class: "lobby" },
      h("div", {}, h("h1", {}, "Дохё"), h("p", {}, "Открой в браузере"), h("p", { class: "url" }, url.replace("http://", "")), qrCanvas(url), h("ul", { id: "ready" })),
      canvas));
    const ring = freshView(canvas), show = new Show(ring);
    ring.rays = [true, true]; ring.skins = [7, 9]; ring.names = [7, 9].map(i => meta.bots[i].name);
    const tape = await api("/api/demo");
    show.onend = () => setTimeout(() => canvas.isConnected && show.load(tape), 1500);
    show.load(tape);
  }
  const ready = await api("/api/arena"), list = $("#ready");
  if (list && list.childElementCount !== ready.length) list.replaceChildren(...ready.map(r => h("li", {}, r.robot)));
}

// ---- плей-офф ----

async function next() {
  try {
    cup = await api("/api/cup/next", {}, secret());
    seen = cup.stage + cup.version;
    cup.stage === "over" ? finale() : await present(cup.duels.length - 1);
  } catch (e) { busy = false; seen = ""; wall.append(h("p", { class: "lost" }, e.message)); }
}

async function present(i) {
  busy = true; advance = null;
  try { await perform(i); } catch (e) { seen = ""; } // сервер перезапускали: опрос покажет бой заново, когда круг пересчитан
  busy = false;
}

async function perform(i) {
  const d = cup.duels[i], A = cup.rows[d.a], B = cup.rows[d.b];
  const corner = (r, side) => h("div", { class: "corner " + side }, h("b", {}, r.robot), h("span", {}, r.name), h("small", {}, `${KINDS[r.gear].name.toLowerCase()}, ${cup.order.indexOf(side === "east" ? d.a : d.b) + 1}-е место в круге`), h("strong", {}, "0"));
  const canvas = h("canvas"), call = h("div", { class: "call" }), foot = h("div", { class: "foot" }), rounds = h("div", { class: "rounds" }, d.rounds.map((_, k) => dot(null, k)));
  wall.replaceChildren(h("div", { class: "bout" }, h("div", { class: "head" }, h("h1", {}, d.title), rounds), corner(A, "east"), h("div", { class: "pit" }, canvas, call), corner(B, "west"), foot));
  const ring = freshView(canvas), show = new Show(ring), bot = r => r.id >= 100000 ? r.id - 100000 : null;
  ring.names = [A.robot, B.robot]; ring.gears = [A.gear, B.gear]; ring.skins = [bot(A), bot(B)]; ring.scene = [-0.24, 0, 0, 0.24, 0, Math.PI]; ring.foe = "robot"; ring.rays = [true, true];
  show.load(null);
  let skip = false;
  foot.replaceChildren(h("button", { class: "quiet", onclick: () => { skip = true; show.playing ? show.seek(1e9) : 0; } }, "Сразу к результату"));
  call.replaceChildren(h("b", {}, "Приготовиться"));
  await sleep(2200);
  for (let k = 0; k < d.rounds.length; k++) {
    if (!canvas.isConnected) return;
    if (!skip) {
      const tape = await api(`/api/cup/${i}/${k}`);
      call.replaceChildren(h("i", {}, `Раунд ${k + 1}`));
      show.speed = tape.time > 15 ? 2 : 1;
      await new Promise(done => { show.onend = done; show.load(tape); });
    }
    const w = d.rounds[k].winner;
    rounds.children[k].replaceWith(dot(w, k));
    const score = w && $(w === 1 ? ".corner.east strong" : ".corner.west strong", wall);
    if (score) score.textContent = String(+score.textContent + 1);
    if (!skip) { call.replaceChildren(h("b", { class: SIDES[w] }, w ? `Раунд за роботом «${(w === 1 ? A : B).robot}»` : "Ничья"), ...(d.rounds[k].reason === "points" ? [h("i", {}, "решение судьи")] : d.rounds[k].reason === "alone" ? [h("i", {}, "соперник выехал сам")] : [])); await sleep(1300); }
  }
  const W = cup.rows[d.winner];
  call.replaceChildren(h("b", { class: "champion" }, `${W.robot} побеждает ${Math.max(d.won_a, d.won_b)}:${Math.min(d.won_a, d.won_b)}`), ...(d.by_place ? [h("i", {}, "Поровну: проходит тот, кто выше в таблице")] : []));
  $(d.winner === d.a ? ".east" : ".west", wall)?.classList.add("winner");
  foot.replaceChildren(button(i + 1 < cup.planned ? "Следующий бой" : "Награждение", next));
}

function finale() {
  advance = null;
  wall.replaceChildren(h("div", { class: "finale" }, h("h1", {}, "Победители"), cupPodium(cup), fitted(68, 1)));
}

(async () => {
  meta = await api("/api/meta");
  try { await api("/api/class", undefined, secret()); } catch { wall.replaceChildren(h("p", { class: "lost" }, "Открой экран кнопкой со ", h("a", { href: "/teacher" }, "страницы учителя"), ".")); return; }
  await poll(); setInterval(poll, 500);
})();
