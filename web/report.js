// Отчёт по журналу попыток: где класс застревает и какие ошибки повторяются.
"use strict";

function readLog(csv) {
  return csv.replace(/^\uFEFF/, "").split(/\r?\n/).slice(1).filter(Boolean).map(line => {
    const [time, group, name, kind, task, result, score, secs, gear, lines, why] = line.split(";");
    return { time: new Date(time.replace(" ", "T")).getTime(), group, name, kind, task, result, why: why || "", who: `${group}\n${name}`, line };
  });
}

function median(a) {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/// По каждой миссии: сколько начали, сколько прошли, сколько попыток и минут ушло у тех, кто прошёл.
function byMission(log, kind = "миссия", success = "выполнено") {
  const out = new Map();
  for (const r of log) {
    if (r.kind !== kind) continue;
    if (!out.has(r.task)) out.set(r.task, new Map());
    const people = out.get(r.task);
    if (!people.has(r.who)) people.set(r.who, { tries: 0, from: r.time, done: null });
    const p = people.get(r.who);
    if (p.done != null) continue; // после успеха ученик уже экспериментирует
    p.tries++;
    if (r.result === success) p.done = r.time;
  }
  return [...out].sort((a, b) => parseInt(a[0]) - parseInt(b[0])).map(([task, people]) => {
    const all = [...people.values()], done = all.filter(p => p.done != null);
    return { task, began: all.length, passed: done.length, tries: median(done.map(p => p.tries)), minutes: median(done.map(p => (p.done - p.from) / 60000)) };
  });
}

/// Одинаковые по смыслу ошибки складываем вместе: имена и числа в них разные.
function byMistake(log) {
  const out = new Map();
  for (const r of log) {
    if (!r.why) continue;
    const text = r.why.replace(/^Строка \d+: /, ""), key = text.split(/[.:] /)[0].replace(/«[^»]*»/g, "«…»").replace(/-?\d+([.,]\d+)?/g, "…");
    if (!out.has(key)) out.set(key, { times: 0, people: new Set(), code: r.result === "ошибка в коде", texts: new Map() });
    const e = out.get(key);
    e.times++; e.people.add(r.who); e.texts.set(text, (e.texts.get(text) || 0) + 1);
  }
  return [...out.values()].map(e => ({ times: e.times, people: e.people.size, code: e.code, text: [...e.texts].sort((a, b) => b[1] - a[1])[0][0] })).sort((a, b) => b.people - a.people || b.times - a.times);
}

/// Тот же журнал, но вместо имён номера: «Участник 7». Имя может встретиться и в столбце соперника.
function nameless(csv) {
  const nums = new Map(), rows = csv.replace(/^\uFEFF/, "").split(/\r?\n/).filter(Boolean).map(l => l.split(";"));
  for (const c of rows.slice(1)) { const who = `${c[1]}\n${c[2]}`; if (!nums.has(who)) nums.set(who, `Участник ${nums.size + 1}`); }
  return "\uFEFF" + rows.map((c, i) => {
    if (!i) return c.join(";");
    c[2] = nums.get(`${c[1]}\n${c[2]}`);
    if (c[3] === "вызов" || c[3] === "арена" || c[3] === "бой") c[4] = "робот участника";
    return c.join(";");
  }).join("\n") + "\n";
}

const num = x => x == null ? "—" : x.toLocaleString("ru-RU", { maximumFractionDigits: 1 });

async function report() {
  const pin = location.hash.slice(1) || store.get("pin", ""), main = $("#main");
  const r = await fetch("/api/journal", { headers: { "X-Pin": pin } });
  if (!r.ok) return main.replaceChildren(h("p", { class: "empty" }, (await r.json()).why, " ", h("a", { href: "/teacher" }, "Открыть страницу учителя")));
  const { bots } = await api("/api/meta"), csv = await r.text(), log = readLog(csv), groups = [...new Set(log.map(x => x.group))].filter(Boolean).sort((a, b) => a.localeCompare(b, "ru", { numeric: true }));
  const show = group => {
    const mine = log.filter(x => !group || x.group === group), missions = byMission(mine), mistakes = byMistake(mine);
    const rung = t => bots.findIndex(b => b.name === t), ladder = byMission(mine, "лестница", "победа").sort((a, b) => rung(a.task) - rung(b.task));
    const code = mistakes.filter(e => e.code).slice(0, 12), moves = mistakes.filter(e => !e.code).slice(0, 8);
    const list = (title, rows) => rows.length > 0 && h("section", {}, h("h2", {}, title), h("table", { class: "class" },
      h("thead", {}, h("tr", {}, h("th", {}, "Что видел ученик"), h("th", { class: "r" }, "Учеников"), h("th", { class: "r" }, "Раз"))),
      h("tbody", {}, rows.map(e => h("tr", {}, h("td", {}, e.text), h("td", { class: "r" }, String(e.people)), h("td", { class: "r" }, String(e.times)))))));
    main.replaceChildren(...[
      h("div", { class: "tools" },
        h("div", { class: "chips" }, ["", ...groups].map(g => h("button", { class: g === group ? "on" : "", onclick: () => show(g) }, g || "Все классы"))),
        h("button", { class: "quiet", onclick: () => print() }, "Напечатать"),
        h("button", { class: "quiet", onclick: () => save(`dohyo-${new Date().toISOString().slice(0, 10)}.csv`, csv, "text/csv") }, "Скачать журнал"),
        h("button", { class: "quiet", onclick: () => save(`dohyo-без-имён-${new Date().toISOString().slice(0, 10)}.csv`, nameless(csv), "text/csv") }, "Скачать без имён")),
      !mine.length && h("p", { class: "empty" }, "Попыток пока нет. Отчёт появится, когда ученики начнут запускать программы."),
      missions.length > 0 && h("section", {}, h("h2", {}, "Миссии"), h("table", { class: "class" },
        h("thead", {}, h("tr", {}, h("th", {}, "Миссия"), h("th", { class: "r" }, "Начали"), h("th", { class: "r" }, "Прошли"), h("th", { class: "r" }, "Попыток до успеха"), h("th", { class: "r" }, "Минут до успеха"))),
        h("tbody", {}, missions.map(m => h("tr", { class: m.began > 2 && m.passed * 2 < m.began ? "stuck" : "" }, h("td", {}, m.task), h("td", { class: "r" }, String(m.began)), h("td", { class: "r" }, String(m.passed)), h("td", { class: "r" }, num(m.tries)), h("td", { class: "r" }, num(m.minutes)))))),
        h("p", { class: "note" }, "Попытки и минуты — медиана по тем, кто прошёл. Красной чертой слева отмечено то, что не прошло больше половины начавших.")),
      ladder.length > 0 && h("section", {}, h("h2", {}, "Лестница"), h("table", { class: "class" },
        h("thead", {}, h("tr", {}, h("th", {}, "Соперник"), h("th", { class: "r" }, "Вышли против него"), h("th", { class: "r" }, "Победили"), h("th", { class: "r" }, "Боёв до победы"), h("th", { class: "r" }, "Минут до победы"))),
        h("tbody", {}, ladder.map(m => h("tr", { class: m.began > 2 && m.passed * 2 < m.began ? "stuck" : "" }, h("td", {}, `${rung(m.task) + 1}. ${m.task}`), h("td", { class: "r" }, String(m.began)), h("td", { class: "r" }, String(m.passed)), h("td", { class: "r" }, num(m.tries)), h("td", { class: "r" }, num(m.minutes))))))),
      list("Ошибки в коде", code), list("Почему миссия не засчитана", moves)].filter(Boolean));
  };
  show("");
}
if (typeof module !== "undefined") module.exports = { readLog, byMission, byMistake, nameless, median }; else report();
