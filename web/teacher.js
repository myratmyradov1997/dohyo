// Страница учителя: кто где находится, кто застрял, турнир и журнал.
"use strict";

let pin = location.hash.slice(1) || store.get("pin", ""), meta, group = "", data, cup;
if (location.hash) history.replaceState(null, "", location.pathname);
const secret = () => ({ "X-Pin": pin });

function ask(why = "") {
  const input = h("input", { inputMode: "numeric", maxLength: 6, placeholder: "6 цифр", "aria-label": "Код учителя" });
  $("#main").replaceChildren(h("form", { class: "ask", onsubmit: e => { e.preventDefault(); pin = input.value.trim(); load(); } },
    h("h1", {}, "Код учителя"), h("p", {}, "Он напечатан в окне, где запущен сервер."), input, h("button", { class: "go" }, "Открыть"), h("p", { class: "say bad", role: "alert" }, why)));
  input.focus();
}

async function load() {
  try {
    [data, cup] = await Promise.all([api("/api/class", undefined, secret()), api("/api/cup", undefined, secret())]);
    store.set("pin", pin); paint(); return true;
  } catch (e) { if (e.status === 403) ask(pin ? "Код не подошёл." : ""); else if ($("#note")) $("#note").textContent = e.message; else ask(e.message); return false; }
}

const STUCK = 5;
function stuck(p) {
  if (p.streak < STUCK) return null;
  const k = p.streak_key, where = k[0] === "m" ? `миссия ${+k.slice(1) + 1}` : k.startsWith("lbot:") ? meta.bots[+k.slice(5)].name : "";
  return where && `${where}: ${plural(p.streak, "неудача", "неудачи", "неудач")} подряд`;
}

// К кому подойти: сначала те, у кого подряд не получается, потом те, кто давно ничего не менял.
const QUIET = 5 * 60, GONE = 30 * 60;
function helpList(rows) {
  if (cup.stage !== "idle" || data.held) return null;
  const hard = rows.filter(p => stuck(p) && p.idle < GONE).sort((a, b) => b.streak - a.streak);
  const here = rows.filter(p => p.idle < GONE), quiet = here.filter(p => p.idle >= QUIET && !hard.includes(p)).sort((a, b) => b.idle - a.idle);
  // молчит половина класса — значит, все слушают учителя
  const calm = quiet.length * 2 < here.length ? quiet : [];
  if (!hard.length && !calm.length) return null;
  const all = [...hard.map(p => [p, stuck(p)]), ...calm.map(p => [p, `${Math.floor(p.idle / 60)} мин ничего не меняет`])], more = all.length - 6;
  return h("section", { class: "helpbox" }, h("h2", {}, "Нужна помощь"), h("ul", {}, all.slice(0, 6).map(([p, why]) => h("li", {}, h("button", { class: "link", onclick: () => card(p) }, p.name), ` ${why}`)), more > 0 && h("li", {}, `и ещё ${more}`)));
}

function ago(s) { return s < 60 ? "сейчас" : s < 3600 ? `${Math.floor(s / 60)} мин назад` : s < 86400 ? `${Math.floor(s / 3600)} ч назад` : `${Math.floor(s / 86400)} дн. назад`; }

function paint() {
  const groups = [...new Set(data.players.map(p => p.group).filter(Boolean))].sort((a, b) => a.localeCompare(b, "ru", { numeric: true }));
  const rows = data.players.filter(p => !group || p.group === group).sort((a, b) => a.name.localeCompare(b.name, "ru"));
  const sent = rows.filter(p => p.sent).length, on = document.activeElement?.id;
  $("#address").replaceChildren("Ученикам: ", h("b", {}, data.addresses[0].replace("http://", "")));
  if ($("#main").contains(document.activeElement) && document.activeElement.matches("select, input")) return;
  const bots = h("input", { type: "checkbox", id: "bots", checked: store.get("bots", false), onchange: e => store.set("bots", e.target.checked) });
  $("#main").replaceChildren(
    ...(data.trouble ? [h("p", { class: "trouble", role: "alert" }, data.trouble)] : []),
    h("div", { class: "tools" },
      h("div", { class: "chips" }, ["", ...groups].map(g => h("button", { class: g === group ? "on" : "", onclick: () => { group = g; paint(); } }, g || "Все классы"))),
      h("a", { class: "quiet", href: "/report#" + pin, target: "_blank" }, "Отчёт по попыткам"),
      h("p", { id: "note", class: "say bad", "aria-live": "polite" })),
    h("section", { class: "cupbox" }, cupTools(sent, bots)),
    holdTools(),
    helpList(rows) || "",
    rows.length ? h("div", { class: "scroll" }, h("table", { class: "class" },
      h("thead", {}, h("tr", {}, h("th", {}, "Ученик"), h("th", {}, "Код"), meta.missions.map((m, i) => h("th", { class: "n", title: m.title }, String(i + 1))), h("th", {}, "Разряд"), h("th", {}, "Робот на арене"), h("th", {}, "Был"))),
      h("tbody", {}, rows.map(p => {
        const rank = p.ladder.findIndex(x => x !== 2), r = rank < 0 ? 10 : rank, help = stuck(p);
        return h("tr", { class: help ? "stuck" : "" },
          h("td", {}, h("button", { class: "link", onclick: () => card(p) }, p.name), p.group && !group && groups.length > 1 && h("small", {}, p.group), help && h("em", {}, help)),
          h("td", { class: "code" }, p.pass),
          p.missions.map((m, i) => h("td", { class: "n" }, h("i", { class: ["cell", "cell tried", "cell done"][m], title: `${meta.missions[i].title}: ${plural(p.mission_tries[i], "попытка", "попытки", "попыток")}` }, p.mission_tries[i] ? String(p.mission_tries[i]) : ""))),
          h("td", { title: r ? `Побеждено соперников: ${r} из ${meta.bots.length}` : "" }, r ? `${r}. ${meta.bots[r - 1].rank}` : "—"), h("td", {}, p.robot || "—"), h("td", {}, ago(p.idle)));
      }))))
      : h("p", { class: "empty" }, "Пока никто не вошёл. Ученики открывают ", h("b", {}, data.addresses[0]), " в браузере, компьютеры должны быть в одной сети с этим. Если сеть не пускает, раздай ", h("a", { href: "/home", download: "Дохё дома.html" }, "версию для дома"), ": это один файл, он работает без сети, а готовых роботов можно собрать файлами."),
    rows.length > 0 && h("p", { class: "legend" }, "Число в клетке — сколько раз миссию запускали. Зелёная клетка — выполнена, жёлтая — ещё нет."));
  if (on && $("#" + on)) $("#" + on).focus();
}

function cupTools(sent, bots) {
  const live = cup.stage !== "idle";
  const name = { idle: "", circle: `идёт круг, бой ${cup.done} из ${cup.total}`, playoff: `плей-офф, показано боёв ${cup.duels.length} из ${cup.planned}`, over: "завершён" }[cup.stage];
  const winner = cup.stage === "over" && cup.rows[cup.podium[0]];
  return [
    h("h2", {}, "Турнир", h("small", {}, live ? name : `${plural(sent, "робот", "робота", "роботов")} на арене`)),
    winner && h("p", {}, "Победил ", h("b", {}, winner.robot), `, ${winner.name}.`),
    h("div", { class: "row" },
      live ? h("button", { class: "quiet", onclick: () => act("stop", {}) }, cup.stage === "over" ? "Убрать результаты" : "Прервать турнир") : h("button", { class: "go", onclick: () => act("start", { group, bots: bots.checked }) }, group ? `Начать турнир ${group}` : "Начать турнир"),
      !live && h("label", { class: "quiet file" }, "Добавить роботов из файлов", h("input", { type: "file", multiple: true, accept: ".py,.txt", onchange: e => bring([...e.target.files]) })),
      h("a", { class: "quiet", href: "/screen#" + pin, target: "_blank" }, "Открыть экран для проектора"),
      cup.stage === "over" && h("a", { class: "quiet", href: "/awards#" + pin, target: "_blank" }, "Грамоты"),
      !live && h("label", {}, bots, " добавить роботов из лестницы")),
  ];
}

// Пауза у всех сразу: страницы учеников закрыты, пока учитель не отпустит.
let note = "";
function holdTools() {
  const send = async on => { try { await api("/api/hold", { on, note }, secret()); await load(); } catch (e) { $("#note").textContent = e.message; } };
  if (data.held) return h("section", { class: "holdbox on" }, h("b", {}, "Экраны учеников на паузе"), data.note && h("span", {}, data.note), h("button", { class: "go", onclick: () => { note = ""; send(false); } }, "Продолжить работу"));
  return h("form", { class: "holdbox", onsubmit: e => { e.preventDefault(); document.activeElement.blur(); send(true); } },
    h("button", { class: "quiet" }, "Внимание на доску"), h("input", { id: "hold-note", value: note, maxLength: 140, placeholder: "Что написать ученикам, можно оставить пустым", "aria-label": "Сообщение ученикам", oninput: e => { note = e.target.value; } }));
}

async function act(what, body) {
  try { await api("/api/cup/" + what, body, secret()); await load(); } catch (e) { $("#note").textContent = e.message; }
}

// Роботы, которых ученики принесли файлами: из домашней версии или просто программы .py
async function bring(files) {
  const good = [], bad = [];
  for (const f of files) {
    try {
      const { above, ...robot } = readRobot(await f.text(), f.name), r = await api("/api/import", robot, secret());
      r.ok ? good.push(`${r.robot} (${r.name}${r.replaced ? ", прежний робот заменён" : ""})`) : bad.push(`${f.name}, строка ${r.error.line + above}: ${r.error.msg}`);
    } catch (e) { bad.push(`${f.name}: ${e.message}`); }
  }
  await load();
  const d = $("#card");
  d.replaceChildren(h("h2", {}, "Роботы из файлов"), good.length > 0 && h("p", {}, `На арене: ${good.join(", ")}.`) || "", bad.length > 0 && h("div", {}, h("p", {}, "Не добавлены:"), bad.map(t => h("p", { class: "say bad" }, t))) || "", h("div", { class: "row" }, h("button", { class: "go", onclick: () => d.close() }, "Понятно")));
  d.showModal();
}

// Программа ученика в действии: учитель видит то же, что ученик, а в коде подсвечена выполняемая строка.
let watching;
const lines = code => code.replace(/\n$/, "").split("\n").map(t => h("span", {}, t + "\n"));
function stopWatching() { watching?.pause(); watching?.ring.dispose(); watching = null; }
async function watchPupil(p, s, code, place) {
  stopWatching();
  document.querySelectorAll(".case.on").forEach(x => { if (!x.contains(place)) { x.classList.remove("on"); x.lastChild.replaceChildren(); } });
  try {
    const r = await api(`/api/class/${p.id}/run`, { key: s.key }, secret());
    if (r.ok) code.replaceChildren(...lines(r.code)); // пока карточка открыта, ученик мог продолжить
    const rows = [...code.children];
    rows.forEach(x => x.className = "");
    if (!r.ok) { rows[r.error.line - 1]?.classList.add("wrong"); place.replaceChildren(h("p", { class: "say bad" }, `Строка ${r.error.line}: ${r.error.msg}`)); return; }
    stopWatching(); // нажали дважды подряд
    const canvas = h("canvas"), task = s.key === "robot" ? null : +s.key.slice(1), fight = r.foe >= 0;
    const play = h("button", { class: "round", "aria-label": "Играть или пауза", onclick: () => show.toggle() }), seek = h("input", { type: "range", min: 0, max: r.tape.frames - 1, step: 1, value: 0, "aria-label": "Перемотка", oninput: () => { show.pause(); show.seek(+seek.value * show.tape.dt); } });
    const step = (way, name) => h("button", { class: "step" + (way > 0 ? " next" : ""), title: name, "aria-label": name, onclick: () => show.line(way) });
    place.closest(".case").classList.add("on");
    place.replaceChildren(h("div", { class: "arena" }, h("div", { class: "pit" }, canvas), h("div", { class: "reel" }, play, step(-1, "К предыдущей строке"), step(1, "К следующей строке"), seek)), h("p", { class: "say " + (r.passed ? "good" : "bad") }, rich(r.say)));
    const ring = new View(canvas, meta), show = watching = new Show(ring);
    Object.assign(ring, { marks: task == null ? [] : meta.missions[task].marks, foe: fight ? "robot" : task == null ? "robot" : meta.missions[task].foe, names: [p.robot && task == null ? p.robot : p.name, fight ? meta.bots[r.foe].name : ""], gears: [r.gear, fight ? meta.bots[r.foe].gear : 1], skins: [null, fight ? r.foe : null], rays: [true, false] });
    show.onstate = () => play.classList.toggle("on", show.playing);
    show.onframe = f => {
      seek.value = f; const now = show.tape?.at("a", f).line || 0;
      rows.forEach((x, i) => x.classList.toggle("now", i + 1 === now));
      const row = rows[now - 1]; if (row && code.scrollHeight > code.clientHeight) code.scrollTop = row.offsetTop - code.offsetTop - code.clientHeight / 2;
    };
    show.load(r.tape);
  } catch (e) { place.replaceChildren(h("p", { class: "say bad" }, e.message)); }
}
$("#card").addEventListener("close", stopWatching);

async function card(p) {
  const d = $("#card"), slots = await api("/api/class/" + p.id, undefined, secret()).catch(() => []);
  const title = k => k === "robot" ? "Робот для лестницы и арены" : `Миссия ${+k.slice(1) + 1}. ${meta.missions[+k.slice(1)].title}`;
  const remove = h("button", { class: "link danger", onclick: async () => {
    if (!remove.dataset.sure) { remove.dataset.sure = 1; remove.textContent = "Точно удалить вместе с программами?"; return; }
    await api(`/api/class/${p.id}/remove`, {}, secret()).catch(() => {}); d.close(); load();
  } }, "Удалить ученика");
  slots.sort((a, b) => (a.key === "robot") - (b.key === "robot") || a.key.localeCompare(b.key));
  d.replaceChildren(h("h2", {}, p.name, " ", h("small", {}, p.group)), h("p", {}, `Код для входа с другого компьютера: ${p.pass}`),
    ...(slots.length ? slots.map(s => {
      const code = h("pre", {}, lines(s.code)), place = h("div");
      return h("details", { open: s.key === p.streak_key }, h("summary", {}, title(s.key)), h("div", { class: "case" }, code, place), h("button", { class: "quiet", onclick: () => watchPupil(p, s, code, place) }, s.key === "robot" ? "Показать бой" : "Показать заезд"));
    }) : [h("p", {}, "Программ пока нет.")]),
    h("div", { class: "row" }, h("button", { class: "go", onclick: () => d.close() }, "Закрыть"), remove));
  d.showModal();
}

(async () => { meta = await api("/api/meta"); if (pin) await load(); else ask(); setInterval(() => { if (pin && $("table, .empty") && !$("#card").open) load(); }, 2000); })();
