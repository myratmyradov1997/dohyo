// Прежние версии программ: каждый запуск запоминается в браузере, к удачному варианту можно вернуться.
"use strict";

const PAST_KEEP = 30, PAST_SIZE = 600000;

class Past {
  constructor(id) { this.key = "past." + id; this.all = store.get(this.key, {}); }
  of(slot) { return this.all[slot] || []; }
  // note — чем кончился запуск, good — удался ли он
  keep(slot, code, gear, note = "", good = null) {
    if (!code.trim()) return;
    const list = this.all[slot] ??= [], last = list[0];
    if (last && last.code === code && last.gear === gear) { if (note) Object.assign(last, { note, good, at: Date.now() }); }
    else list.unshift({ at: Date.now(), code, gear, note, good });
    // тесно: самые старые неудачные уходят первыми, удачные держим дольше
    while (list.length > PAST_KEEP) { let i = list.length - 1; while (i > 0 && list[i].good) i--; list.splice(i || list.length - 1, 1); }
    while (JSON.stringify(this.all).length > PAST_SIZE) {
      const longest = Object.values(this.all).sort((a, b) => b.length - a.length)[0];
      if (longest.length < 2) break;
      longest.pop();
    }
    store.set(this.key, this.all);
  }
}

// Построчное сравнение: какие строки старой версии сейчас изменены и какие появились.
function compare(old, now) {
  const a = old.replace(/\n+$/, "").split("\n"), b = now.replace(/\n+$/, "").split("\n");
  if (a.length * b.length > 1e6) return a.map(t => ["", t]); // очень длинные программы показываем без сравнения
  const best = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) best[i][j] = a[i] === b[j] ? best[i + 1][j + 1] + 1 : Math.max(best[i + 1][j], best[i][j + 1]);
  const out = [];
  for (let i = 0, j = 0; i < a.length || j < b.length;) {
    if (i < a.length && j < b.length && a[i] === b[j]) { out.push(["", a[i]]); i++; j++; }
    else if (i < a.length && (j >= b.length || best[i + 1][j] >= best[i][j + 1])) out.push(["old", a[i++]]);
    else out.push(["new", b[j++]]);
  }
  return out;
}

function pastDialog(past, slot, now, fights, restore) {
  const d = $("#secret"), list = past.of(slot), view = h("div", { class: "version" });
  const time = t => { const x = new Date(t), today = x.toDateString() === new Date().toDateString(); return x.toLocaleString("ru", { ...(today ? {} : { day: "numeric", month: "short" }), hour: "2-digit", minute: "2-digit" }); };
  const pick = i => {
    const v = list[i], same = v.code.trimEnd() === now.trimEnd();
    names.querySelectorAll("button").forEach((b, k) => b.classList.toggle("on", k === i));
    view.replaceChildren(
      h("pre", {}, compare(v.code, now).map(([kind, text]) => h("span", { class: kind }, (kind === "old" ? "− " : kind === "new" ? "+ " : "  ") + text + "\n"))),
      h("p", { class: "legend" }, same ? "Эта версия сейчас в редакторе." : "Красные строки были в той версии, зелёные появились позже."),
      h("button", { class: "go", disabled: same, onclick: () => { d.close(); restore(v); } }, "Вернуть эту версию"));
  };
  const names = h("div", { class: "names" }, list.map((v, i) => h("button", { type: "button", onclick: () => pick(i) },
    h("b", {}, time(v.at)), h("small", { class: v.good ? "good" : v.good === false ? "bad" : "" }, v.note || "без запуска", fights ? `, ${KINDS[v.gear].name.toLowerCase()}` : ""))));
  d.replaceChildren(h("h2", {}, "Версии программы"),
    list.length ? h("div", { class: "garage past" }, names, view) : h("p", {}, "Здесь появится каждая версия, которую ты запустишь. К любой можно будет вернуться."),
    h("button", { class: "quiet", onclick: () => d.close() }, "Закрыть"));
  d.showModal();
  if (list.length) pick(0);
}
