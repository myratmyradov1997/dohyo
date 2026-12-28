// Таблица круга и сетка плей-офф: одинаковые у учеников и на большом экране.
"use strict";

// look — что открыть по щелчку: бои робота или бой плей-офф
function cupTable(c, mine = 0, look = null) {
  const hot = new Set(c.last.flatMap(([a, b]) => c.stage === "circle" ? [a, b] : []));
  const through = c.rows.length >= 8 ? 8 : c.rows.length >= 4 ? 4 : 2;
  return h("div", { class: "table" },
    h("h2", {}, c.stage === "circle" ? "Каждый с каждым" : "Итоги круга", h("small", {}, c.stage === "circle" ? `бой ${c.done} из ${c.total}` : c.group || "")),
    h("table", {},
      h("thead", {}, h("tr", {}, ["", "Робот", "Очки", "Победы", "Ничьи", "Поражения", "Раунды"].map(t => h("th", {}, t)))),
      h("tbody", {}, c.order.map((i, place) => {
        const r = c.rows[i];
        return h("tr", { class: [hot.has(i) && "hot", r.id === mine && "mine", place === through - 1 && "cut"].filter(Boolean).join(" ") },
          h("td", {}, String(place + 1)), h("td", {}, look ? h("button", { class: "link", title: "Посмотреть его бои", onclick: () => look(i) }, r.robot) : h("b", {}, r.robot), h("small", {}, r.name)), h("td", { class: "big" }, String(r.points)),
          h("td", {}, String(r.wins)), h("td", {}, String(r.draws)), h("td", {}, String(r.losses)), h("td", {}, `${r.taken}:${r.given}`));
      }))));
}

function cupBracket(c, look = null) {
  if (!c.duels.length && c.stage !== "over") return h("div", { class: "bracket" }, h("p", {}, c.stage === "playoff" ? "Плей-офф вот-вот начнётся." : "После круга лучшие роботы сойдутся в плей-офф."));
  return h("div", { class: "bracket" },
    c.podium.length > 0 && cupPodium(c),
    h("h2", {}, "Плей-офф"),
    c.duels.map((d, i) => {
      const side = (k, won) => h("span", { class: d.known && d.winner === k ? "won" : "" }, c.rows[k].robot, h("b", {}, d.known ? String(won) : ""));
      return h("div", { class: "duel" + (d.known ? "" : " live") }, h("small", {}, d.title, d.known ? "" : ", идёт сейчас"), side(d.a, d.won_a), side(d.b, d.won_b), d.by_place && h("em", {}, "поровну, прошёл тот, кто выше в таблице"), look && d.known && h("button", { class: "link", onclick: () => look(i) }, "Посмотреть бой"));
    }).reverse());
}

function cupPodium(c) {
  return h("div", { class: "podium" }, c.podium.map((k, i) => h("div", { class: "p" + (i + 1) }, h("i", {}, String(i + 1)), h("b", {}, c.rows[k].robot), h("span", {}, c.rows[k].name))));
}
