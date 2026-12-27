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
  let res;
  try {
    res = await fetch(path, body === undefined ? { headers } : { method: "POST", headers, body: JSON.stringify(body) });
  } catch { throw new Refused(0, "Сервер не отвечает. Проверь, что ноутбук учителя включён и ты в той же сети."); }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Refused(res.status, data?.why || `Ошибка ${res.status}`);
  return data;
}

const GEARS = ["Быстрая", "Обычная", "Силовая"];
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

function plural(n, one, few, many) {
  const a = n % 10, b = n % 100;
  return `${n} ${b > 10 && b < 20 ? many : a === 1 ? one : a > 1 && a < 5 ? few : many}`;
}
