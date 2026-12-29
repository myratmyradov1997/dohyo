// Страница ученика: миссии, лестница, арена, турнир.
"use strict";

const TABS = [["missions", "Миссии"], ["ladder", "Лестница"], ...(window.HOME ? [] : [["friends", "Арена"], ["cup", "Турнир"]])];
const state = { meta: null, me: null, tab: "missions", task: 0, foe: 0, friend: 0, gear: 1, slots: {}, run: null, busy: false };
let past, ring, show, editor, palette, foePortrait, cupTimer;

const headers = () => ({ "X-Token": state.me?.token || "" });
// в лестнице и на арене дерётся робот под своим именем, в миссиях — ученик
const mine = () => state.tab !== "missions" && state.me.robot || state.me.name;
// Записи в браузере привязаны к личному ключу: номера повторяются, если учитель начал с чистой папки.
const own = me => me.token.slice(0, 10);
const slot = () => state.tab === "missions" ? "m" + state.task : "robot";

// ---- вход ----

function gate() {
  $("#gate").hidden = false; $("#app").hidden = true;
  const form = $(".gate-form"), say = $(".say", form);
  form.name.value = store.get("name", "");
  form.group.value = store.get("group", "");
  form.name.focus();
  form.onsubmit = async e => {
    e.preventDefault(); say.textContent = "";
    try {
      const me = await api("/api/join", { name: form.name.value, group: form.group.value, pass: form.pass.value });
      store.set("group", me.group); store.set("name", me.name); store.set("token", me.token);
      enter(me);
    } catch (err) {
      say.textContent = err.message;
      if (err.status === 409 || err.status === 403) { $(".pass", form).hidden = false; form.pass.focus(); }
    }
  };
  demo();
}

let demoView;
// На входе крутится настоящий бой двух соперников из лестницы.
async function demo() {
  demoView?.dispose();
  const canvas = $("#demo"), r = demoView = new View(canvas, state.meta, { toggle: false }), s = new Show(r);
  r.rays = [true, true]; r.skins = [7, 9]; r.names = [7, 9].map(i => state.meta.bots[i].name);
  try { const tape = await api("/api/demo"); s.onend = () => setTimeout(() => $("#gate").hidden || r.dead || s.load(tape), 1500); s.load(tape); } catch {}
}

function enter(me) {
  state.me = me; past = new Past(own(me));
  $("#gate").hidden = true; $("#app").hidden = false; demoView?.dispose();
  const local = store.get("slots." + own(me), {});
  state.slots = Object.fromEntries(me.slots.map(s => [s.key, s.code]));
  // черновик из этого браузера берём, только если на сервере с тех пор ничего не поменялось:
  // иначе ученик работал за другим компьютером, и там программа новее
  const synced = store.get("synced." + own(me), {});
  for (const [key, code] of Object.entries(local)) {
    if (key in state.slots && key in synced && synced[key] !== state.slots[key]) { if (code !== synced[key]) past.keep(key, code, 1, "черновик с этого компьютера"); }
    else state.slots[key] = code;
  }
  store.set("slots." + own(me), state.slots); state.synced = Object.fromEntries(me.slots.map(s => [s.key, s.code])); store.set("synced." + own(me), state.synced);
  const saved = me.slots.find(s => s.key === "robot");
  state.gear = store.get("gear." + own(me), saved ? saved.gear : 1);
  const at = me.missions.findIndex(x => x !== 2);
  state.task = at < 0 ? 0 : at;
  state.foe = Math.min(me.rank, state.meta.bots.length - 1);
  $("#who").replaceChildren(h("b", {}, me.name), me.group ? ` ${me.group}` : "", h("span", { title: "С этим кодом можно продолжить на другом компьютере" }, `код ${me.pass}`));
  $("#who").append(window.HOME ? h("button", { class: "link", onclick: takeAway }, "Сохранить робота для турнира") : h("a", { href: "/home", download: "Дохё дома.html", title: "Миссии и лестница в одном файле, работает без интернета" }, "Скачать для дома"));
  if (window.HOME) $("#who span").remove();
  if (!editor) build();
  const [tab, n] = location.hash.slice(1).split("/");
  open(TABS.some(t => t[0] === tab) ? tab : at < 0 ? "ladder" : "missions", n);
}

function build() {
  editor = new Editor($("#code"), state.meta.words);
  palette = new Palette($("#palette"), state.meta.words, editor);
  ring = new View($("#ring"), state.meta);
  show = new Show(ring);
  editor.onchange = code => {
    const key = slot(); state.slots[key] = code; store.set("slots." + own(state.me), state.slots);
    // запоминаем, чья это программа: через полсекунды ученик может быть уже в другом задании
    if (draft && draft.key !== key) flush();
    clearTimeout(draft?.timer); draft = { key, code, gear: key === "robot" ? state.gear : 1, timer: setTimeout(flush, 600) };
  };
  editor.onrun = run;
  $("#go").onclick = run;
  $("#play").onclick = () => show.toggle();
  $("#line-back").onclick = () => show.line(-1);
  $("#line-next").onclick = () => show.line(1);
  $("#past").onclick = () => pastDialog(past, slot(), editor.value, state.tab !== "missions", v => {
    past.keep(slot(), editor.value, state.gear);
    put(v.code);
    if (state.tab !== "missions") { state.gear = v.gear; store.set("gear." + own(state.me), v.gear); gears(); if (!state.run) blank(); }
    say("Версия возвращена.", "good");
  });
  $("#seek").oninput = e => { show.pause(); show.seek(+e.target.value * (show.tape?.dt || 0)); };
  $("#speed").onclick = e => { show.speed = { 1: 0.25, 0.25: 0.5, 0.5: 2, 2: 1 }[show.speed]; e.target.textContent = String(show.speed).replace(".", ",") + "×"; };
  show.onframe = facts; show.onend = verdict;
  show.onstate = () => { $("#play").classList.toggle("on", show.playing); $("#play").setAttribute("aria-label", show.playing ? "Пауза" : "Играть"); };
  const side = on => { document.body.classList.toggle("no-palette", !on); $("#words-open").setAttribute("aria-expanded", String(on)); };
  side(store.get("palette", true));
  // на узком экране панель не помещается: там команды открываются окном
  $("#words-open").onclick = () => {
    if (innerWidth <= 1100) return $("#words").showModal();
    const on = document.body.classList.contains("no-palette"); store.set("palette", on); side(on);
  };
  $("#garage-open").onclick = () => garage(state.tab === "ladder" ? 3 + state.foe : state.gear);
  document.addEventListener("keydown", e => {
    if (e.target.closest("textarea, input:not([type=range]), dialog, button") || !show.tape) return;
    if (e.key === " ") { e.preventDefault(); show.toggle(); }
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); show.pause(); show.seek(show.t + (e.key === "ArrowLeft" ? -1 : 1) * show.tape.dt); }
  });
  words();
}

function put(code) { editor.value = code; editor.onchange(code); }

// ---- вкладки и задание ----

function open(tab, n) {
  flush();
  state.tab = tab;
  if (n != null && n !== "") {
    if (tab === "missions" && state.meta.missions[+n - 1]) state.task = +n - 1;
    if (tab === "ladder" && state.meta.bots[+n - 1] && +n - 1 <= state.me.rank) state.foe = +n - 1;
  }
  history.replaceState(null, "", "#" + tab + (tab === "missions" ? "/" + (state.task + 1) : tab === "ladder" ? "/" + (state.foe + 1) : ""));
  $("#tabs").replaceChildren(...TABS.map(([id, title]) => h("button", { class: id === tab ? "on" : "", onclick: () => open(id) }, title)));
  const cup = tab === "cup";
  $(".desk").hidden = cup; $(".arena").hidden = cup; $("#cup").hidden = !cup;
  $("#palette").hidden = cup; $("#words-open").hidden = cup; $(".work").classList.toggle("whole", cup);
  clearInterval(cupTimer);
  if (cup) { show.pause(); watchCup(); return; }
  $("#gears").hidden = tab === "missions";
  if (tab !== "missions") gears();
  editor.value = state.slots[slot()] ?? starter();
  say("");
  brief();
  blank();
}

// ---- связь с учителем: «Внимание на доску» и начало турнира ----

let silent = 0, held = false, wasCup = "idle";
async function pulse() {
  const d = $("#hold");
  try {
    const p = await api("/api/pulse"); silent = 0; held = p.held;
    if (p.held) {
      if (!d.open) { show?.pause(); document.activeElement?.blur(); d.showModal(); }
      d.replaceChildren(h("b", {}, "Внимание на доску"), h("p", {}, p.note || "Учитель скажет, когда продолжить. Программа сохранена."));
    } else if (d.open) d.close();
    const live = p.cup === "circle" || p.cup === "playoff";
    $("#tabs").classList.toggle("live", live);
    if (live && wasCup === "idle" && state.me && state.tab !== "cup") say("Турнир начался! Он на вкладке «Турнир».", "good");
    wasCup = live ? p.cup : "idle";
  } catch { if (++silent > 2) { held = false; d.close(); } } // связь пропала: никого не держим взаперти
}

const LADDER_START = `# Робот ищет соперника, но толкает слабо
# и не видит белую линию. Улучши его!
while True:
    if distance() < 80:
        forward(60)
    else:
        right(30)
`;

function starter() { return state.tab === "missions" ? state.meta.missions[state.task].starter : firstRobot(); }

function firstRobot() {
  // в лестницу ученик приходит со своей программой, если уже сдал экзамен или бой с Торопыгой
  for (const i of [9, 8]) if (state.me.missions[i] === 2 && state.slots["m" + i]) return state.slots["m" + i];
  return LADDER_START;
}

function blank() {
  state.run = null;
  ring.marks = state.tab === "missions" ? state.meta.missions[state.task].marks : [];
  const m = state.meta.missions[state.task], fight = state.tab !== "missions";
  ring.scene = fight ? [-0.24, 0, 0, 0.24, 0, Math.PI] : m.scene;
  ring.foe = fight ? "robot" : m.foe;
  dress();
  ring.names = [mine(), state.tab === "friends" ? state.rivalName || "" : state.meta.bots[ring.skins[1] ?? 0].name];
  show.load(null);
  $("#shout").replaceChildren();
  $("#score").replaceChildren(h("p", { class: "idle" }, state.tab === "missions" ? state.meta.missions[state.task].topic : "Пять раундов с разных стартовых позиций"));
  facts(0);
}

// Как выглядят роботы на ринге: вид своего и облик соперника из лестницы.
function dress(foeGear) {
  const bot = state.tab === "ladder" ? state.foe : state.tab === "missions" && state.task >= 8 ? (state.task === 8 ? 2 : 4) : null;
  ring.skins = [null, bot];
  ring.gears = [state.tab === "missions" ? 1 : state.gear, foeGear ?? (bot == null ? 1 : state.meta.bots[bot].gear)];
}

function brief() {
  const box = $("#brief");
  foePortrait?.stop(); foePortrait = null;
  if (state.tab === "missions") box.replaceChildren(...missionBrief());
  if (state.tab === "ladder") box.replaceChildren(...ladderBrief());
  const m = state.meta.missions[state.task];
  palette.mark(state.tab === "missions" ? m.text + m.hint : "");
  if (state.tab === "friends") friendsBrief(box);
}

function missionBrief() {
  const m = state.meta.missions[state.task], hint = h("div", { class: "hint", hidden: true }, rich(m.hint));
  return [
    h("ol", { class: "steps" }, state.meta.missions.map((x, i) => h("li", {}, h("button", {
      class: ["", "tried", "done"][state.me.missions[i]] + (i === state.task ? " on" : ""), title: x.title, "aria-label": `Миссия ${i + 1}. ${x.title}`, onclick: () => open("missions", i + 1),
    }, String(i + 1))))),
    h("h2", {}, m.title),
    h("div", { class: "text" }, rich(m.text)),
    h("div", { class: "links" },
      h("button", { class: "link", onclick: () => { hint.hidden = !hint.hidden; hint.scrollIntoView({ block: "nearest" }); } }, "Подсказка"),
      m.more && state.me.missions[state.task] !== 2 && (state.me.mission_tries?.[state.task] || 0) >= 2 && h("button", { class: "link more", onclick: () => example(m) }, "Показать пример"),
      h("button", { class: "link", onclick: () => { past.keep(slot(), editor.value, 1); put(m.starter); } }, "Вернуть заготовку")),
    hint,
  ];
}

// Лестница набрана как бандзукэ — афиша турнира сумо: чем выше разряд, тем крупнее имя.
function ladderBrief() {
  const { bots } = state.meta, me = state.me, b = bots[state.foe], face = h("canvas", { title: "Покрути робота", "aria-hidden": "true" });
  // места мало: подсказка встаёт на место описания
  const about = h("div", { class: "text" }, rich(b.about), h("p", {}, "Чтобы пройти дальше, выиграй 3 раунда из 5.")), hint = h("div", { class: "hint", hidden: true }, rich(b.hint));
  foePortrait = new Portrait(face, { gear: b.gear, skin: state.foe, side: 1 });
  return [
    h("div", { class: "banzuke" }, bots.map((x, i) => h("button", {
      class: `r${i}` + (i === state.foe ? " on" : "") + (me.ladder[i] === 2 ? " beaten" : ""), disabled: i > me.rank, onclick: () => open("ladder", i + 1), title: i > me.rank ? "Сначала победи предыдущего" : x.rank,
    }, h("small", {}, x.rank), h("b", {}, x.name))).reverse()),
    h("div", { class: "rival" }, face,
      h("div", {},
        h("h2", {}, b.name, h("small", {}, `${b.rank}, ${KINDS[b.gear].name.toLowerCase()}`)),
        about, hint,
        h("div", { class: "links" },
          me.ladder[state.foe] === 2 && h("button", { class: "link", onclick: readBot }, "Его программа"),
          me.ladder[state.foe] !== 2 && h("button", { class: "link", onclick: e => { about.hidden = hint.hidden; hint.hidden = !hint.hidden; e.target.textContent = hint.hidden ? "Подсказка" : "Описание"; } }, "Подсказка"),
          me.ladder[state.foe] !== 2 && b.more && (me.ladder_tries?.[state.foe] || 0) >= 2 && h("button", { class: "link more", onclick: () => example(b) }, "Показать пример"),
          me.rank > 1 && h("button", { class: "link", onclick: trial }, "Проверить на всех")))),
  ];
}

// Вторая ступенька подсказки: слова и кусочек программы. Остальное ученик собирает сам.
function example(b) {
  const d = $("#secret"), [text, code] = b.more.split("\n\n");
  d.replaceChildren(h("h2", {}, b.name ? `Как победить: ${b.name}` : b.title), h("div", { class: "text" }, rich(text)), h("pre", {}, code),
    h("p", {}, "Это не вся программа, а одна её часть. Разбери, что она делает, и встрой в свою."),
    h("form", { method: "dialog" }, h("button", { class: "go" }, "Понятно")));
  d.showModal();
}

// Гараж: любого робота можно покрутить крупно.
function garage(at) {
  const d = $("#secret"), canvas = h("canvas", { "aria-label": "Робот в 3D, его можно вращать" }), about = h("div", { class: "text" });
  const all = [...KINDS.map((k, i) => ({ name: k.name, says: k.says, gear: i, skin: null, side: 0 })), ...state.meta.bots.map((b, i) => ({ name: b.name, says: `${b.rank}, ${KINDS[b.gear].name.toLowerCase()}. ${b.about}`, gear: b.gear, skin: i, side: 1 }))];
  let big;
  const pick = i => {
    list.querySelectorAll("button").forEach((b, k) => b.classList.toggle("on", k === i));
    about.replaceChildren(h("h2", {}, all[i].name), ...rich(all[i].says)); big?.set(all[i]);
  };
  const button = (x, i) => h("button", { type: "button", onclick: () => pick(i) }, x.name);
  const list = h("div", { class: "names" }, h("h3", {}, "Твой робот"), all.slice(0, 3).map(button), h("h3", {}, "Лестница"), all.slice(3).map((x, i) => button(x, i + 3)));
  d.replaceChildren(h("div", { class: "garage" }, list, h("div", {}, canvas, about)), h("button", { class: "go", onclick: () => d.close() }, "Закрыть"));
  d.showModal();
  big = new Portrait(canvas, all[at]); d.addEventListener("close", () => big.stop(), { once: true });
  pick(at);
}

// Дома турнира нет: робота сохраняют в файл и приносят учителю.
function takeAway() {
  const d = $("#secret"), name = h("input", { maxLength: 24, value: store.get("robot", ""), placeholder: "Имя робота", "aria-label": "Имя робота" });
  d.replaceChildren(h("h2", {}, "Робот для турнира"), h("p", {}, "Сохрани файл и передай учителю. В нём твоя программа, имя и вид робота."),
    h("form", { class: "send", onsubmit: e => {
      e.preventDefault();
      const robot = name.value.trim() || state.me.name; store.set("robot", robot);
      save(`${robot}.py`, robotFile({ name: state.me.name, group: state.me.group, robot, gear: state.gear, code: state.tab === "ladder" ? editor.value : state.slots.robot || firstRobot() })); d.close();
    } }, name, h("button", { class: "go small" }, "Сохранить файл")));
  d.showModal();
}

// Стало ли лучше: новая программа против всех, кого ученик уже победил. Разряд от этого не меняется.
async function trial() {
  const d = $("#secret"), code = editor.value, gear = state.gear, foes = state.meta.bots.map((b, i) => i).filter(i => state.me.ladder[i] === 2);
  const rows = foes.map(i => h("tr", {}, h("td", {}, state.meta.bots[i].name), h("td", { class: "rounds" }, [0, 1, 2, 3, 4].map(k => dot(null, k))), h("td", {}, "…")));
  const sum = h("p", { class: "say", "aria-live": "polite" }, `${KINDS[gear].name}, по пять раундов с каждым.`);
  d.replaceChildren(h("h2", {}, "Проверка на всех побеждённых"), sum, h("table", { class: "trial" }, h("tbody", {}, rows)), h("button", { class: "go", onclick: () => d.close() }, "Закрыть"));
  d.showModal();
  const lost = [];
  for (const [k, i] of foes.entries()) {
    if (!d.open || !rows[k].isConnected) return;
    try {
      const r = await api("/api/trial", { code, gear, foe: "bot:" + i }, headers());
      if (!r.ok) { d.close(); return complain(r.error); }
      if (!r.won) lost.push(state.meta.bots[i].name);
      rows[k].children[1].replaceChildren(...r.winners.map((w, n) => dot(w, n)));
      rows[k].children[2].replaceChildren(r.won ? h("span", { class: "good" }, "победа") : h("button", { class: "link", onclick: () => { d.close(); open("ladder", i + 1); run(); } }, "Посмотреть бой"));
    } catch (e) { sum.textContent = e.message; sum.className = "say bad"; return; }
  }
  sum.className = "say " + (lost.length ? "bad" : "good");
  sum.textContent = lost.length ? `Эта программа проигрывает тем, кого ты уже побеждал: ${lost.join(", ")}.` : "Побеждает всех, как и раньше.";
}

async function readBot() {
  try {
    const code = await api("/api/bot/" + state.foe, undefined, headers()), d = $("#secret");
    d.replaceChildren(h("h2", {}, "Программа: " + state.meta.bots[state.foe].name), h("pre", {}, code), h("button", { class: "go", onclick: () => d.close() }, "Закрыть"));
    d.showModal();
  } catch (e) { say(e.message, "bad"); }
}

async function friendsBrief(box) {
  const me = state.me, name = h("input", { maxLength: 24, value: me.robot || "", placeholder: "Имя робота", "aria-label": "Имя робота" });
  const list = h("div", { class: "friends" }, h("p", {}, "Загружаю…"));
  box.replaceChildren(
    h("h2", {}, "Арена"),
    h("div", { class: "text" }, h("p", {}, "Отправь робота сюда, и он попадёт в турнир, а одноклассники смогут вызвать его на бой. Код робота никто не увидит. Улучшил программу — отправь ещё раз.")),
    h("form", { class: "send", onsubmit: e => { e.preventDefault(); send(name.value); } }, name, h("button", { class: "go small" }, me.sent ? "Обновить робота" : "Отправить на арену")),
    list);
  try {
    const all = await api("/api/arena");
    const others = all.filter(x => x.id !== me.id).sort((a, b) => b.rank - a.rank);
    if (!others.some(x => x.id === state.friend)) state.friend = others[0]?.id || 0;
    state.rivalName = others.find(x => x.id === state.friend)?.robot || "";
    if (!state.run && state.tab === "friends") blank();
    const paint = () => list.replaceChildren(...(others.length ? others.map(x => h("button", { class: x.id === state.friend ? "on" : "", onclick: () => { state.friend = x.id; state.rivalName = x.robot; paint(); blank(); } },
      h("b", {}, x.robot), h("span", {}, `${x.name}${x.group ? ", " + x.group : ""}`), h("small", {}, x.rank ? state.meta.bots[x.rank - 1].rank : "новичок"))) : [h("p", {}, "Пока здесь пусто. Твой робот может стать первым.")]));
    paint();
  } catch (e) { list.replaceChildren(h("p", {}, e.message)); }
}

async function send(robot) {
  try {
    drop(); const code = editor.value, gear = state.gear, r = await inOrder(() => api("/api/submit", { code, gear, robot }, headers()));
    if (r.ok === false) return complain(r.error);
    kept("robot", code);
    past.keep("robot", code, gear, "отправлен на арену", true);
    state.me = { ...state.me, ...r, slots: state.me.slots };
    say(`${r.robot} на арене.`, "good"); brief();
  } catch (e) { say(e.message, "bad"); }
}

// Карточки «Гонщик, Универсал, Бульдозер»: портрет и две шкалы вместо слова «передача».
function gears() {
  const box = $("#gears"), scale = (title, n) => h("span", { class: "scale" }, title, h("i", { style: `--n:${n}` }));
  if (!box.firstChild) box.append(...KINDS.map((k, i) => {
    const canvas = h("canvas", { "aria-hidden": "true" });
    new Portrait(canvas, { gear: i, skin: null, side: 0, still: true });
    return h("button", { type: "button", role: "radio", title: k.says, onclick: () => { state.gear = i; store.set("gear." + own(state.me), i); gears(); if (!state.run) blank(); say(k.says); } },
      canvas, h("span", {}, h("b", {}, k.name), scale("скорость", k.fast), scale("сила", k.strong)));
  }));
  [...box.children].forEach((b, i) => b.setAttribute("aria-checked", String(i === state.gear)));
}

// ---- запуск ----

function say(text, kind = "") { const p = $("#say"); p.className = "say " + kind; p.replaceChildren(...rich(text).flatMap(x => [...x.childNodes])); }

function complain(e) { editor.setError(e.line); say(`Строка ${e.line}: ${e.msg}`, "bad"); }

// Сервер сохранил эту программу: теперь она там такая же, как здесь.
function kept(key, code) { state.synced[key] = code; store.set("synced." + own(state.me), state.synced); }

// Запросы, которые сохраняют программу, идут строго по одному: старый черновик не обгонит новый запуск.
let draft = null, queue = Promise.resolve();
function inOrder(send) { const p = queue.then(send); queue = p.catch(() => {}); return p; }
function flush() { if (!draft) return; const d = draft; draft = null; clearTimeout(d.timer); check(d); }
function drop() { clearTimeout(draft?.timer); draft = null; } // запуск сам сохранит программу

async function check({ key, code, gear }) {
  const who = headers();
  try {
    const r = await inOrder(() => api("/api/check", { code, key, gear }, who));
    if (who["X-Token"] !== headers()["X-Token"]) return;
    kept(key, code);
    if (key !== slot() || code !== editor.value) return; // пока шёл ответ, ученик ушёл дальше
    if (r.ok) { editor.setError(0); if ($("#say").classList.contains("bad")) say(""); } else { editor.error = r.error.line; editor.marks(); say(`Строка ${r.error.line}: ${r.error.msg}`, "bad"); }
  } catch {}
}

async function run() {
  if (state.busy) return;
  state.busy = true; $("#go").disabled = true; drop();
  // ученик мог уйти, пока сервер считал: успех засчитан, но чужой бой в новом задании не показываем
  const place = () => [state.tab, state.task, state.foe, state.friend].join(), here = place();
  const code = editor.value, gear = state.gear;
  try {
    editor.setError(0); say("");
    if (state.tab === "missions") {
      const task = state.task, r = await inOrder(() => api("/api/mission/" + task, { code }, headers()));
      kept("m" + task, code);
      if (!r.ok) return here === place() && complain(r.error);
      past.keep("m" + task, code, 1, r.passed ? "выполнено" : "не выполнено", r.passed);
      progress(r.me);
      if (here !== place()) return state.tab === "missions" && brief();
      if (!r.passed && r.me.mission_tries[task] >= 2 && !$(".more")) brief(); // открылся пример
      state.run = { kind: "mission", task, ...r };
      dress();
      $("#score").replaceChildren(h("p", { class: "idle" }, state.meta.missions[task].title, r.variants > 1 ? `, расстановка ${r.variant + 1} из ${r.variants}` : ""));
      start(r.tape);
    } else {
      const foe = state.tab === "ladder" ? "bot:" + state.foe : "player:" + state.friend;
      if (state.tab === "friends" && !state.friend) return say("Пока некого вызвать: на арене нет других роботов.", "bad");
      const r = await inOrder(() => api("/api/fight", { code, gear, foe }, headers()));
      kept("robot", code);
      if (!r.ok) return here === place() && complain(r.error);
      past.keep("robot", code, gear, `${r.foe} ${r.a}:${r.b}`, r.won);
      if (here !== place()) { progress(r.me); return state.tab === "ladder" && brief(); }
      state.run = { kind: "fight", code, gear, foeId: foe, round: 0, bot: state.tab === "ladder" ? state.foe : null, tapes: { 0: r.tape }, ...r };
      progress(r.me); dress(r.foe_gear);
      ring.names = [mine(), r.foe];
      if (state.run.bot != null && (r.won || state.me.ladder_tries?.[state.run.bot] >= 2 && !$(".more"))) brief(); // победа или открылся пример
      scoreboard(); start(r.tape);
    }
  } catch (e) {
    say(e.message, "bad");
    if (e.status === 401) { store.set("token", null); gate(); }
  } finally { state.busy = false; $("#go").disabled = false; }
}

function progress(me) { state.me = { ...state.me, ...me, slots: state.me.slots }; }

function start(tape) {
  $("#shout").replaceChildren();
  $("#seek").max = tape.frames - 1;
  if (innerWidth < 900) $(".arena").scrollIntoView({ behavior: "smooth" });
  show.load(tape);
}

// Счёт: кружок каждого раунда закрашен цветом робота, который его выиграл.
function scoreboard() {
  const r = state.run;
  $("#score").replaceChildren(
    h("b", { class: "side east" }, mine()),
    h("div", { class: "tally" }, h("strong", { class: "east" }, String(r.a)), ":", h("strong", { class: "west" }, String(r.b))),
    h("b", { class: "side west" }, r.foe),
    h("div", { class: "rounds" }, "Раунды", r.rounds.map((x, i) => h("button", { class: `dot ${SIDES[x.winner]}${i === r.round ? " on" : ""}`, onclick: () => watch(i), title: roundText(i), "aria-label": roundText(i) }, dotText(x.winner, i)))));
}

function roundText(i) {
  const r = state.run, o = r.rounds[i];
  if (o.reason === "alone") return `Раунд ${i + 1}: ${o.winner === 1 ? r.foe : mine()} ${REASONS.alone}`;
  return o.winner ? `Раунд ${i + 1}: ${o.winner === 1 ? mine() : r.foe} ${REASONS[o.reason]}` : `Раунд ${i + 1}: ничья, ${REASONS[o.reason]}`;
}

async function watch(i) {
  const r = state.run;
  try {
    r.tapes[i] ??= await api("/api/replay", { code: r.code, gear: r.gear, foe: r.foeId, round: i }, headers());
    if (state.run !== r) return;
    r.round = i; scoreboard(); start(r.tapes[i]);
  } catch (e) { say(e.message, "bad"); }
}

// Когда запись доиграла: чем кончилось и что делать дальше.
function verdict() {
  const r = state.run;
  if (!r) return;
  const box = $("#shout"), tape = show.tape;
  const next = (text, go) => h("button", { class: "go", onclick: go }, text);
  if (r.kind === "mission") {
    if (tape.error) complain(tape.error); else say(r.say, r.passed ? "good" : "bad");
    if (!r.passed) return;
    brief();
    const last = r.task === state.meta.missions.length - 1;
    box.replaceChildren(h("b", {}, "Выполнено"), last ? next("К лестнице", () => open("ladder")) : next("Дальше", () => open("missions", r.task + 2)));
    return;
  }
  const total = `${r.a}:${r.b}`, top = r.bot === state.meta.bots.length - 1;
  const onward = () => !(r.won && r.bot != null) ? "" : top ? next(window.HOME ? "Сохранить робота" : "На арену", () => window.HOME ? takeAway() : open("friends")) : next("Следующий соперник", () => open("ladder", r.bot + 2));
  const o = r.rounds[r.round], text = roundText(r.round), call = t => h("b", { class: SIDES[o.winner] }, t);
  if (tape.error) complain(tape.error);
  else if (tape.done != null && o.winner !== 1) say(`Программа закончилась через ${tape.done.toFixed(1).replace(".", ",")} с, и робот остался без управления. Чтобы он действовал весь раунд, оберни команды в \`while True:\`.`, "bad");
  else if (tape.why) say(tape.why, "bad");
  else say("");
  if (r.round < r.rounds.length - 1) { box.replaceChildren(call(text), next("Следующий раунд", () => watch(r.round + 1)), onward()); return; }
  if (r.won && r.bot != null) {
    box.replaceChildren(h("b", {}, top ? `Ты ёкодзуна! ${total}` : `Победа ${total}. Твой разряд: ${state.meta.bots[r.bot].rank}`), onward());
  } else {
    const end = r.won ? `Победа ${total}` : r.a > r.b ? `Счёт ${total}, а нужно выиграть 3 раунда` : r.a === r.b ? `Ничья ${total}` : `Поражение ${total}`;
    box.replaceChildren(call(text), h("b", {}, end));
  }
}

// ---- датчики, переменные и print на текущем кадре ----

function facts(f) {
  const tape = show?.tape;
  $("#seek").value = f;
  $("#clock").textContent = (tape ? show.t : 0).toFixed(1).replace(".", ",") + " с";
  const p = tape?.at("a", f), far = v => p == null ? "—" : v >= 100 ? "пусто" : v + " см", yes = v => p == null ? "—" : v ? "True" : "False";
  const rows = [["distance_left()", far(p?.left)], ["distance()", far(p?.front)], ["distance_right()", far(p?.right)],
    ["line_left()", yes(p?.bits & 1)], ["line_right()", yes(p?.bits & 2)], ["line_back()", yes(p?.bits & 4)], ["моторы", p ? `${p.l}, ${p.r}` : "—"]];
  pairs($("#sensors"), rows);
  const vars = new Map();
  if (tape) for (const [at, name, value] of tape.watch) { if (at > f) break; vars.set(name, [value, f - at < 10]); }
  pairs($("#vars"), [...vars].map(([k, [v, hot]]) => [k, v, hot]), "Появятся, когда программа их создаст");
  const said = tape ? tape.log.filter(l => l[0] <= show.t + 1e-6) : [], log = $("#log");
  if (log.dataset.n !== String(said.length) || !said.length) {
    log.dataset.n = said.length;
    log.replaceChildren(...said.slice(-60).map(([t, text]) => h("li", {}, h("time", {}, t.toFixed(1).replace(".", ",")), text)));
    if (!said.length) log.append(h("li", { class: "none" }, "Сюда попадёт всё, что выведет print()"));
    log.scrollTop = log.scrollHeight;
  }
  if (editor) editor.setNow(tape && !tape.error && state.run && editor.value === (state.slots[slot()] ?? editor.value) ? p?.line || 0 : 0);
  if (tape?.cuts.some(c => f >= c && f < c + 25)) { if (!$("#shout").firstChild) $("#shout").replaceChildren(h("i", {}, "Судья развёл роботов")); }
  else if ($("#shout i")) $("#shout").replaceChildren();
}

function pairs(dl, rows, empty) {
  if (!rows.length) { dl.replaceChildren(h("dt", { class: "none" }, empty)); return; }
  dl.replaceChildren(...rows.flatMap(([k, v, hot]) => [h("dt", {}, k), h("dd", { class: hot ? "hot" : v === "True" ? "yes" : "" }, v)]));
}

// ---- команды ----

function words() {
  const group = (title, home) => [h("h3", {}, title), h("dl", {}, state.meta.words.filter(w => w.home === home).flatMap(w => {
    const [call, ...rest] = w.help.split(" — ");
    return [h("dt", {}, h("button", { onclick: () => { $("#words").close(); editor.insert(call.replace(/\(.*\)/, m => m === "()" ? "()" : "()")); } }, call)), h("dd", {}, rest.join(" — "))];
  }))];
  $("#words").replaceChildren(
    h("header", {}, h("h2", {}, "Команды робота"), !window.HOME && h("a", { href: "/cheatsheet", target: "_blank" }, "Версия для печати"), h("button", { class: "quiet", onclick: () => $("#words").close() }, "Закрыть")),
    h("p", {}, "Нажми на команду, и она появится в программе."),
    ...group("Робот", "robot"), ...group("Из Python", ""), ...group("import random", "random"), ...group("import math", "math"));
}

// ---- турнир ----

let cupTurn = 0;
async function watchCup() {
  const box = $("#cup"), mine = ++cupTurn;
  let version = -1, id = 0;
  const tick = async () => {
    try {
      const c = await api("/api/cup");
      if (mine !== cupTurn || state.tab !== "cup") return;
      if (id && c.id !== id && $("#secret .bouts")) $("#secret").close(); // начался другой турнир
      id = c.id;
      if (c.version === version) return;
      version = c.version;
      box.replaceChildren(...(c.stage === "idle" ? [h("h2", {}, "Турнир ещё не начался"), h("p", {}, "Его запускает учитель. Чтобы участвовать, отправь робота на арену.")] : [
        h("div", {}, cupTable(c, state.me.id, i => Bouts.robot(c, i).catch(e => say(e.message, "bad"))), h("p", { class: "legend" }, "Нажми на робота, и увидишь все его бои.")),
        cupBracket(c, i => Bouts.duel(c, i))]));
    } catch (e) { box.replaceChildren(h("p", {}, e.message)); version = -1; }
  };
  await tick();
  if (state.tab === "cup" && mine === cupTurn) cupTimer = setInterval(tick, 1000);
}

(async () => {
  try {
    state.meta = await api("/api/meta");
    if (!window.HOME) { const d = $("#hold"); // второй Escape браузер отменить не даёт, поэтому окно открываем снова
      d.addEventListener("cancel", e => e.preventDefault()); d.addEventListener("close", () => { if (held) { d.showModal(); d.focus(); } });
      document.addEventListener("keydown", e => { if (held && e.key === "Escape") e.preventDefault(); }, true); pulse(); setInterval(pulse, 3000); }
    const token = store.get("token");
    if (!token) return gate();
    try { const me = await api("/api/me", undefined, { "X-Token": token }); enter(me); } catch (e) { if (e.status === 401) gate(); else throw e; }
  } catch (e) { document.body.replaceChildren(h("p", { class: "lost" }, e.message, " ", h("button", { onclick: () => location.reload() }, "Попробовать ещё раз"))); }
})();
