// Панель слева: все команды робота на виду. Щелчок вставляет команду в программу, наведение объясняет её.
"use strict";

// имя команды для справки, что вставить, короткая подпись
const PALETTE = [
  ["Ехать", [["forward", "forward(60)", "вперёд"], ["back", "back(60)", "назад"], ["left", "left(40)", "влево"], ["right", "right(40)", "вправо"], ["motors", "motors(80, 100)", "дугой"], ["stop", "stop()", "стоп"], ["wait", "wait(0.3)", "ждать, с"]]],
  ["Где соперник", [["distance", "distance()", "впереди"], ["distance_left", "distance_left()", "слева"], ["distance_right", "distance_right()", "справа"], ["touch", "touch()", "касание"]]],
  ["Где край", [["line_left", "line_left()", "слева"], ["line_right", "line_right()", "справа"], ["line_back", "line_back()", "сзади"]]],
  ["О себе", [["heading", "heading()", "угол"], ["speed", "speed()", "скорость"], ["timer", "timer()", "время"]]],
  ["Python", [["while", "while True:", "всегда"], ["if", "if distance() < 80:", "если"], ["elif", "elif touch():", "или если"], ["else", "else:", "иначе"], ["for", "for i in range(4):", "4 раза"], ["def", "def escape():", "своя"], ["print", "print(distance())", "в журнал"]]],
];
const PYTHON_SAYS = {
  while: "while True: — повторять без конца всё, что ниже с отступом",
  if: "if условие: — выполнить строки с отступом, только если условие верно",
  elif: "elif условие: — проверить, если предыдущее условие не подошло",
  else: "else: — если ни одно условие не подошло",
  for: "for i in range(4): — повторить 4 раза, i считает от 0 до 3",
  def: "def имя(): — придумать свою команду, потом вызвать её: escape()",
};

class Palette {
  constructor(root, words, editor) {
    this.root = root; this.editor = editor;
    this.help = Object.fromEntries(words.map(w => [w.name, w.help])); Object.assign(this.help, PYTHON_SAYS);
    this.note = h("p", { class: "note" });
    const groups = PALETTE.map(([title, list]) => [h("h3", {}, title), h("ul", {}, list.map(([name, code, sign]) => h("li", {}, h("button", {
      type: "button", "data-word": name, onclick: () => this.put(code), onmouseenter: () => this.explain(name), onfocus: () => this.explain(name),
    }, h("code", {}, code), h("span", {}, sign)))))]);
    root.replaceChildren(h("div", { class: "list" }, groups, h("button", { class: "link", onclick: () => $("#words").showModal() }, "Все команды")), this.note);
    this.explain();
  }
  explain(name) {
    if (!name) { this.note.replaceChildren("Щёлкни по команде, и она появится в программе."); return; }
    const [call, ...rest] = (this.help[name] || "").split(" — ");
    this.note.replaceChildren(h("code", {}, call), " " + rest.join(" — "));
  }
  // Команды, о которых говорит текущее задание
  mark(text) {
    const used = new Set(text.match(/[a-z_]+/g) || []);
    for (const b of this.root.querySelectorAll("[data-word]")) b.classList.toggle("hot", used.has(b.dataset.word));
  }
  // Датчик встаёт внутрь строки, а команда — на свою строку с тем же отступом
  put(code) {
    const a = this.editor.area, v = a.value, at = a.selectionStart;
    if (a.selectionStart !== a.selectionEnd || /^(distance|line|touch|heading|speed|timer)/.test(code)) { this.editor.insert(code); return; }
    const from = v.lastIndexOf("\n", at - 1) + 1, stop = v.indexOf("\n", at), end = stop < 0 ? v.length : stop, line = v.slice(from, end);
    let pad = line.match(/^ */)[0];
    if (line.replace(/#.*/, "").trimEnd().endsWith(":") && !/^(elif|else)/.test(code)) pad += "    ";
    if (/^(elif|else)/.test(code) && line.trim() && !/^\s*(if|elif)\b/.test(line)) pad = pad.slice(4);
    const tail = code.endsWith(":") ? "\n" + pad + "    " : "";
    a.focus();
    if (line.trim()) { a.setSelectionRange(end, end); this.editor.insert("\n" + pad + code + tail); }
    else { a.setSelectionRange(from, end); this.editor.insert(line + code + tail); }
  }
}
