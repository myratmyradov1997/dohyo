// Страница ученика: миссии, лестница, арена, турнир.
"use strict";

const TABS = [["missions", "Миссии"], ["ladder", "Лестница"], ...(window.HOME ? [] : [["friends", "Арена"], ["cup", "Турнир"]])];
const state = { meta: null, me: null, tab: "missions", task: 0, foe: 0, friend: 0, gear: 1, slots: {}, run: null, busy: false };
let ring, show, editor, cupTimer;

const headers = () => ({ "X-Token": state.me?.token || "" });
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

// На входе крутится настоящий бой двух соперников из лестницы.
async function demo() {
  const canvas = $("#demo"), r = new Ring(canvas, state.meta), s = new Show(r);
  r.rays = [true, true];
  try { s.load(await api("/api/demo")); s.onend = () => setTimeout(() => $("#gate").hidden || s.load(s.tape), 1500); } catch {}
}

function enter(me) {
  state.me = me;
  $("#gate").hidden = true; $("#app").hidden = false;
  const local = store.get("slots." + me.id, {});
  state.slots = Object.fromEntries(me.slots.map(s => [s.key, s.code]));
  Object.assign(state.slots, local);
  const saved = me.slots.find(s => s.key === "robot");
  state.gear = store.get("gear." + me.id, saved ? saved.gear : 1);
  const at = me.missions.findIndex(x => x !== 2);
  state.task = at < 0 ? 0 : at;
  state.foe = Math.min(me.rank, state.meta.bots.length - 1);
  $("#who").replaceChildren(h("b", {}, me.name), me.group ? ` ${me.group}` : "", h("span", { title: "С этим кодом можно продолжить на другом компьютере" }, `код ${me.pass}`));
  $("#who").append(window.HOME ? "" : h("a", { href: "/home", download: "Дохё дома.html", title: "Миссии и лестница в одном файле, работает без интернета" }, "Скачать для дома"));
  if (window.HOME) $("#who span").remove();
  if (!editor) build();
  const [tab, n] = location.hash.slice(1).split("/");
  open(TABS.some(t => t[0] === tab) ? tab : at < 0 ? "ladder" : "missions", n);
}

function build() {
  editor = new Editor($("#code"), state.meta.words);
  ring = new Ring($("#ring"), state.meta);
  show = new Show(ring);
  let timer;
  editor.onchange = code => {
    state.slots[slot()] = code; store.set("slots." + state.me.id, state.slots);
    clearTimeout(timer); timer = setTimeout(check, 600);
  };
  editor.onrun = run;
  $("#go").onclick = run;
  $("#play").onclick = () => show.toggle();
  $("#seek").oninput = e => { show.pause(); show.seek(+e.target.value * (show.tape?.dt || 0)); };
  $("#speed").onclick = e => { show.speed = { 1: 0.25, 0.25: 0.5, 0.5: 2, 2: 1 }[show.speed]; e.target.textContent = String(show.speed).replace(".", ",") + "×"; };
  show.onframe = facts; show.onend = verdict;
  show.onstate = () => { $("#play").classList.toggle("on", show.playing); $("#play").setAttribute("aria-label", show.playing ? "Пауза" : "Играть"); };
  $("#words-open").onclick = () => $("#words").showModal();
  document.addEventListener("keydown", e => {
    if (e.target.closest("textarea, input:not([type=range]), dialog, button") || !show.tape) return;
    if (e.key === " ") { e.preventDefault(); show.toggle(); }
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); show.pause(); show.seek(show.t + (e.key === "ArrowLeft" ? -1 : 1) * show.tape.dt); }
  });
  words();
  gears();
}

// ---- вкладки и задание ----

function open(tab, n) {
  state.tab = tab;
  if (n != null && n !== "") {
    if (tab === "missions" && state.meta.missions[+n - 1]) state.task = +n - 1;
    if (tab === "ladder" && state.meta.bots[+n - 1] && +n - 1 <= state.me.rank) state.foe = +n - 1;
  }
  history.replaceState(null, "", "#" + tab + (tab === "missions" ? "/" + (state.task + 1) : tab === "ladder" ? "/" + (state.foe + 1) : ""));
  $("#tabs").replaceChildren(...TABS.map(([id, title]) => h("button", { class: id === tab ? "on" : "", onclick: () => open(id) }, title)));
  const cup = tab === "cup";
  $(".desk").hidden = cup; $(".arena").hidden = cup; $("#cup").hidden = !cup;
  clearInterval(cupTimer);
  if (cup) { show.pause(); watchCup(); return; }
  $("#gears").hidden = tab === "missions" && state.task < 8;
  editor.value = state.slots[slot()] ?? starter();
  say("");
  brief();
  blank();
}

function starter() {
  if (state.tab === "missions") return state.meta.missions[state.task].starter;
  // первая программа для лестницы — своя же из последней миссии, если она есть
  return state.slots.m9 ?? state.slots.m8 ?? state.meta.missions[9].starter;
}

function blank() {
  state.run = null;
  ring.marks = state.tab === "missions" ? state.meta.missions[state.task].marks : [];
  const m = state.meta.missions[state.task], fight = state.tab !== "missions";
  ring.scene = fight ? [-0.24, 0, 0, 0.24, 0, Math.PI] : m.scene;
  ring.foe = fight ? "robot" : m.foe;
  ring.names = [state.me.name, state.tab === "ladder" ? state.meta.bots[state.foe].name : fight ? "?" : state.meta.bots[state.task === 8 ? 2 : 4].name];
  show.load(null);
  $("#shout").replaceChildren();
  $("#score").replaceChildren(h("p", { class: "idle" }, state.tab === "missions" ? state.meta.missions[state.task].topic : "Пять раундов, стартовые позиции каждый раз разные"));
  facts(0);
}

function brief() {
  const box = $("#brief");
  if (state.tab === "missions") box.replaceChildren(...missionBrief());
  if (state.tab === "ladder") box.replaceChildren(...ladderBrief());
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
      h("button", { class: "link", onclick: () => { hint.hidden = !hint.hidden; } }, "Подсказка"),
      h("button", { class: "link", onclick: () => { editor.value = m.starter; editor.onchange(m.starter); } }, "Вернуть заготовку")),
    hint,
  ];
}

// Лестница набрана как бандзукэ — афиша турнира сумо: чем выше разряд, тем крупнее имя.
function ladderBrief() {
  const { bots } = state.meta, me = state.me, b = bots[state.foe];
  return [
    h("div", { class: "banzuke" }, bots.map((x, i) => h("button", {
      class: `r${i}` + (i === state.foe ? " on" : "") + (me.ladder[i] === 2 ? " beaten" : ""), disabled: i > me.rank, onclick: () => open("ladder", i + 1), title: i > me.rank ? "Сначала победи предыдущего" : x.rank,
    }, h("small", {}, x.rank), h("b", {}, x.name))).reverse()),
    h("h2", {}, b.name, h("small", {}, b.rank)),
    h("div", { class: "text" }, h("p", {}, b.about), h("p", {}, `Передача: ${GEARS[b.gear].toLowerCase()}. Чтобы пройти дальше, выиграй серию из пяти раундов.`)),
    h("div", { class: "links" },
      me.ladder[state.foe] === 2 && h("button", { class: "link", onclick: readBot }, "Посмотреть его программу"),
      window.HOME && h("button", { class: "link", onclick: takeAway }, "Сохранить робота для турнира")),
  ].filter(Boolean);
}

// Дома турнира нет: робота сохраняют в файл и приносят учителю.
function takeAway() {
  const d = $("#secret"), name = h("input", { maxLength: 24, value: store.get("robot", ""), placeholder: "Имя робота", "aria-label": "Имя робота" });
  d.replaceChildren(h("h2", {}, "Робот для турнира"), h("p", {}, "Сохрани файл и передай учителю. В нём твоя программа, имя и передача."),
    h("form", { class: "send", onsubmit: e => {
      e.preventDefault();
      const robot = name.value.trim() || state.me.name; store.set("robot", robot);
      save(`${robot}.py`, robotFile({ name: state.me.name, group: state.me.group, robot, gear: state.gear, code: editor.value })); d.close();
    } }, name, h("button", { class: "go small" }, "Сохранить файл")));
  d.showModal();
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
    const paint = () => list.replaceChildren(...(others.length ? others.map(x => h("button", { class: x.id === state.friend ? "on" : "", onclick: () => { state.friend = x.id; state.rivalName = x.robot; paint(); } },
      h("b", {}, x.robot), h("span", {}, `${x.name}${x.group ? ", " + x.group : ""}`), h("small", {}, x.rank ? state.meta.bots[x.rank - 1].rank : "новичок"))) : [h("p", {}, "Пока здесь пусто. Твой робот может стать первым.")]));
    paint();
  } catch (e) { list.replaceChildren(h("p", {}, e.message)); }
}

async function send(robot) {
  try {
    const r = await api("/api/submit", { code: editor.value, gear: state.gear, robot }, headers());
    if (r.ok === false) return complain(r.error);
    state.me = { ...state.me, ...r, slots: state.me.slots };
    say(`${r.robot} на арене.`, "good"); brief();
  } catch (e) { say(e.message, "bad"); }
}

function gears() {
  $("#gears").replaceChildren(...GEARS.map((g, i) => h("button", {
    role: "radio", "aria-checked": String(i === state.gear), title: ["Быстрее всех, но толкает слабо", "Середина", "Медленная, зато толкает сильнее всех"][i],
    onclick: () => { state.gear = i; store.set("gear." + state.me.id, i); gears(); },
  }, g)));
}

// ---- запуск ----

function say(text, kind = "") { const p = $("#say"); p.className = "say " + kind; p.replaceChildren(...rich(text).flatMap(x => [...x.childNodes])); }

function complain(e) { editor.setError(e.line); say(`Строка ${e.line}: ${e.msg}`, "bad"); }

async function check() {
  try {
    const r = await api("/api/check", { code: editor.value });
    if (r.ok) { editor.setError(0); if ($("#say").classList.contains("bad")) say(""); } else { editor.error = r.error.line; editor.marks(); say(`Строка ${r.error.line}: ${r.error.msg}`, "bad"); }
  } catch {}
}

async function run() {
  if (state.busy) return;
  state.busy = true; $("#go").disabled = true;
  const code = editor.value, gear = state.gear;
  try {
    editor.setError(0); say("");
    if (state.tab === "missions") {
      const task = state.task, r = await api("/api/mission/" + task, { code }, headers());
      if (!r.ok) return complain(r.error);
      progress(r.me);
      state.run = { kind: "mission", task, ...r };
      ring.names = [state.me.name, state.meta.bots[task === 8 ? 2 : 4].name];
      $("#score").replaceChildren(h("p", { class: "idle" }, state.meta.missions[task].title, r.variants > 1 ? `, расстановка ${r.variant + 1} из ${r.variants}` : ""));
      start(r.tape);
    } else {
      const foe = state.tab === "ladder" ? "bot:" + state.foe : "player:" + state.friend;
      if (state.tab === "friends" && !state.friend) return say("Пока некого вызвать: на арене нет других роботов.", "bad");
      const r = await api("/api/fight", { code, gear, foe }, headers());
      if (!r.ok) return complain(r.error);
      state.run = { kind: "fight", code, gear, foeId: foe, round: 0, bot: state.tab === "ladder" ? state.foe : null, tapes: { 0: r.tape }, ...r };
      progress(r.me);
      ring.names = [state.me.name, r.foe];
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

function scoreboard() {
  const r = state.run;
  $("#score").replaceChildren(
    h("div", { class: "side east" }, h("b", {}, state.me.robot || state.me.name), h("span", {}, r.rounds.map(x => star(x.winner)))),
    h("div", { class: "rounds" }, r.rounds.map((x, i) => h("button", { class: i === r.round ? "on" : "", onclick: () => watch(i), title: REASONS[x.reason] }, String(i + 1)))),
    h("div", { class: "side west" }, h("b", {}, r.foe), h("span", {}, r.rounds.map(x => star(x.winner, 2)))));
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
  const o = r.rounds[r.round], who = o.winner === 1 ? state.me.name : r.foe;
  const text = o.winner ? `Раунд ${r.round + 1}: ${who} ${REASONS[o.reason]}` : `Раунд ${r.round + 1}: ничья, ${REASONS[o.reason]}`;
  if (tape.error) complain(tape.error);
  else if (tape.done != null && o.winner !== 1) say(`Программа закончилась через ${tape.done.toFixed(1).replace(".", ",")} с, и робот остался без управления. Чтобы он действовал весь раунд, оберни команды в \`while True:\`.`, "bad");
  if (r.round < r.rounds.length - 1) { box.replaceChildren(h("b", {}, text), next("Следующий раунд", () => watch(r.round + 1))); return; }
  const total = `${r.a}:${r.b}`;
  if (r.won && r.bot != null) {
    brief();
    const top = r.bot === state.meta.bots.length - 1;
    box.replaceChildren(h("b", {}, top ? `Ты ёкодзуна! ${total}` : `Победа ${total}. Твой разряд: ${state.meta.bots[r.bot].rank}`), top ? next(window.HOME ? "Сохранить робота" : "На арену", () => window.HOME ? takeAway() : open("friends")) : next("Следующий соперник", () => open("ladder", r.bot + 2)));
  } else box.replaceChildren(h("b", {}, r.won ? `Победа ${total}` : r.a === r.b ? `Ничья ${total}` : `Поражение ${total}`));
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

async function watchCup() {
  const box = $("#cup");
  let version = -1;
  const tick = async () => {
    try {
      const c = await api("/api/cup");
      if (c.version === version) return;
      version = c.version;
      box.replaceChildren(...(c.stage === "idle" ? [h("h2", {}, "Турнир ещё не начался"), h("p", {}, "Его запускает учитель. Чтобы участвовать, отправь робота на арену.")] : [cupTable(c, state.me.id), cupBracket(c)]));
    } catch (e) { box.replaceChildren(h("p", {}, e.message)); version = -1; }
  };
  await tick();
  if (state.tab === "cup") cupTimer = setInterval(tick, 1000);
}

(async () => {
  try {
    state.meta = await api("/api/meta");
    const token = store.get("token");
    if (!token) return gate();
    try { enter(await api("/api/me", undefined, { "X-Token": token })); } catch (e) { if (e.status === 401) gate(); else throw e; }
  } catch (e) { document.body.replaceChildren(h("p", { class: "lost" }, e.message, " ", h("button", { onclick: () => location.reload() }, "Попробовать ещё раз"))); }
})();
