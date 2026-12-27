// Общее для всех страниц: создание элементов, запросы, мелкие надписи.
"use strict";

const $ = (q, root = document) => root.querySelector(q);

function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "class") el.className = v;
    else if (k === "style") el.style.cssText = v;
    else if (k in el && k !== "list") el[k] = v;
    else el.setAttribute(k, v);
  }
  el.append(...kids.flat(9).filter(x => x != null && x !== false));
  return el;
}

// Текст с `кодом` в обратных кавычках и переводами строк — в элементы, без разметки из строки.
function rich(text) {
  return text.split("\n").map(line => h("p", {}, line.split("`").map((part, i) => i % 2 ? h("code", {}, part) : part)));
}

class Refused extends Error { constructor(status, why) { super(why); this.status = status; } }

async function api(path, body, headers = {}) {
  if (window.HOME) {
    const r = await window.HOME.ask(path, body, headers["X-Token"]), data = JSON.parse(r.text);
    if (r.status !== 200) throw new Refused(r.status, data.why);
    return data;
  }
  let res;
  try {
    res = await fetch(path, body === undefined ? { headers } : { method: "POST", headers, body: JSON.stringify(body) });
  } catch { throw new Refused(0, "Сервер не отвечает. Проверь, что ноутбук учителя включён и ты в той же сети."); }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Refused(res.status, data?.why || `Ошибка ${res.status}`);
  return data;
}

const GEARS = ["Быстрая", "Обычная", "Силовая"];
const GEAR_SAYS = [
  "Быстрая: 105 см/с. С разгона поддевает медленных, а в долгом толкании слабее. Поворачивает резко, ставь мощность поворота поменьше.",
  "Обычная: 78 см/с. Ровная и послушная.",
  "Силовая: 42 см/с. Лоб в лоб толкает сильнее всех, но её легко поддеть с разгона. Поворачивай на полной мощности."];
const REASONS = {
  out: "вытолкнул с ринга", both: "упали оба", still: "оба стоят", clinch: "упёрлись друг в друга", points: "выиграл по решению судьи", time: "время вышло", goal: "выполнено", fail: "не выполнено",
};

// Итоги раундов, как в таблицах сумо: белый круг — победа, чёрный — поражение, треугольник — ничья.
function star(winner, side = 1) {
  const kind = winner === 0 ? "draw" : winner === side ? "win" : "loss";
  return h("i", { class: "star " + kind, title: { draw: "ничья", win: "победа", loss: "поражение" }[kind] });
}

const store = {
  get(k, d = null) { try { return JSON.parse(localStorage.getItem("dohyo." + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem("dohyo." + k, JSON.stringify(v)); } catch {} },
};

function save(name, text, type = "text/plain;charset=utf-8") {
  const a = h("a", { href: URL.createObjectURL(new Blob([text], { type })), download: name });
  document.body.append(a); a.click(); a.remove();
}

// Робот в файле — это обычная программа, а в первой строке подписано, чей он.
const FILE_HEAD = "# Дохё";
function robotFile(r) { const t = s => String(s).replaceAll("|", " "); return `${FILE_HEAD} | имя: ${t(r.name)} | класс: ${t(r.group)} | робот: ${t(r.robot)} | передача: ${r.gear}\n${r.code}`; }
function readRobot(text, fileName) {
  text = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const first = text.split("\n", 1)[0], r = { name: fileName.replace(/\.[^.]*$/, ""), group: "", robot: "", gear: 1, code: text, above: 0 };
  if (first.startsWith(FILE_HEAD)) {
    const get = k => first.match(new RegExp(`${k}: ([^|]*)`))?.[1].trim() || "";
    Object.assign(r, { name: get("имя") || r.name, group: get("класс"), robot: get("робот"), gear: Number(get("передача")) || 0, code: text.slice(first.length + 1), above: 1 });
  }
  return r;
}

function plural(n, one, few, many) {
  const a = n % 10, b = n % 100;
  return `${n} ${b > 10 && b < 20 ? many : a === 1 ? one : a > 1 && a < 5 ? few : many}`;
}
