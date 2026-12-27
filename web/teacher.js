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
      h("button", { class: "quiet", onclick: journal }, "Скачать журнал попыток"),
      h("p", { id: "note", class: "say bad", "aria-live": "polite" })),
    h("section", { class: "cupbox" }, cupTools(sent, bots)),
    rows.length ? h("div", { class: "scroll" }, h("table", { class: "class" },
      h("thead", {}, h("tr", {}, h("th", {}, "Ученик"), h("th", {}, "Код"), meta.missions.map((m, i) => h("th", { class: "n", title: m.title }, String(i + 1))), h("th", {}, "Разряд"), h("th", {}, "Робот на арене"), h("th", {}, "Был"))),
      h("tbody", {}, rows.map(p => {
        const rank = p.ladder.findIndex(x => x !== 2), r = rank < 0 ? 10 : rank, help = stuck(p);
        return h("tr", { class: help ? "stuck" : "" },
          h("td", {}, h("button", { class: "link", onclick: () => card(p) }, p.name), p.group && h("small", {}, p.group), help && h("em", {}, help)),
          h("td", { class: "code" }, p.pass),
          p.missions.map((m, i) => h("td", { class: "n" }, h("i", { class: ["cell", "cell tried", "cell done"][m], title: `${meta.missions[i].title}: ${plural(p.mission_tries[i], "попытка", "попытки", "попыток")}` }, p.mission_tries[i] ? String(p.mission_tries[i]) : ""))),
          h("td", {}, r ? meta.bots[r - 1].rank : "—"), h("td", {}, p.robot || "—"), h("td", {}, ago(p.idle)));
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
    !live && h("label", {}, bots, " добавить роботов из лестницы"),
    h("div", { class: "row" },
      live ? h("button", { class: "quiet", onclick: () => act("stop", {}) }, cup.stage === "over" ? "Убрать результаты" : "Прервать турнир") : h("button", { class: "go", onclick: () => act("start", { group, bots: bots.checked }) }, group ? `Начать турнир ${group}` : "Начать турнир"),
      !live && h("label", { class: "quiet file" }, "Добавить роботов из файлов", h("input", { type: "file", multiple: true, accept: ".py,.txt", onchange: e => bring([...e.target.files]) })),
      h("a", { class: "quiet", href: "/screen#" + pin, target: "_blank" }, "Открыть экран для проектора"),
      cup.stage === "over" && h("a", { class: "quiet", href: "/awards#" + pin, target: "_blank" }, "Грамоты")),
  ];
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

async function card(p) {
  const d = $("#card"), slots = await api("/api/class/" + p.id, undefined, secret()).catch(() => []);
  const title = k => k === "robot" ? "Робот для лестницы и арены" : `Миссия ${+k.slice(1) + 1}. ${meta.missions[+k.slice(1)].title}`;
  const remove = h("button", { class: "link danger", onclick: async () => {
    if (!remove.dataset.sure) { remove.dataset.sure = 1; remove.textContent = "Точно удалить вместе с программами?"; return; }
    await api(`/api/class/${p.id}/remove`, {}, secret()).catch(() => {}); d.close(); load();
  } }, "Удалить ученика");
  slots.sort((a, b) => (a.key === "robot") - (b.key === "robot") || a.key.localeCompare(b.key));
  d.replaceChildren(h("h2", {}, p.name, " ", h("small", {}, p.group)), h("p", {}, `Код для входа с другого компьютера: ${p.pass}`),
    ...(slots.length ? slots.map(s => h("details", { open: s.key === p.streak_key }, h("summary", {}, title(s.key)), h("pre", {}, s.code))) : [h("p", {}, "Программ пока нет.")]),
    h("div", { class: "row" }, h("button", { class: "go", onclick: () => d.close() }, "Закрыть"), remove));
  d.showModal();
}

async function journal() {
  try {
    const r = await fetch("/api/journal", { headers: secret() });
    if (!r.ok) throw new Error((await r.json()).why);
    save(`dohyo-${new Date().toISOString().slice(0, 10)}.csv`, await r.blob(), "text/csv");
  } catch (e) { $("#note").textContent = e.message; }
}

(async () => { meta = await api("/api/meta"); if (pin) await load(); else ask(); setInterval(() => { if (pin && $("table, .empty") && !$("#card").open) load(); }, 2000); })();
