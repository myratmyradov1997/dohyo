// Редактор: подсветка Python, отступы, номера строк, строка с ошибкой и строка, которую робот выполняет сейчас.
"use strict";

const KEYWORDS = new Set("if elif else while for in break continue pass def return global import from as and or not is True False None".split(" "));
const TOKEN = /(#.*)|((?:[fF])?(?:"(?:[^"\\\n]|\\.)*"?|'(?:[^'\\\n]|\\.)*'?))|(\b\d+(?:\.\d+)?\b)|([A-Za-z_А-Яа-яЁё][\wА-Яа-яЁё]*)|(\s+|.)/g;

class Editor {
  constructor(root, words) {
    this.robot = new Set(words.filter(w => w.home === "robot").map(w => w.name));
    this.other = new Set(words.filter(w => w.home !== "robot").map(w => w.name));
    this.gutter = h("div", { class: "gutter", "aria-hidden": "true" });
    this.back = h("div", { class: "lines", "aria-hidden": "true" });
    this.view = h("pre", { class: "paint", "aria-hidden": "true" });
    this.area = h("textarea", { spellcheck: false, autocapitalize: "off", autocomplete: "off", wrap: "off", "aria-label": "Программа робота" });
    this.area.setAttribute("autocorrect", "off");
    root.classList.add("editor");
    root.append(this.gutter, h("div", { class: "sheet" }, this.back, this.view, this.area));
    this.onchange = () => {}; this.onrun = () => {};
    this.error = 0; this.now = 0;
    this.area.addEventListener("input", () => { this.error = 0; this.now = 0; this.paint(); this.onchange(this.value); });
    this.area.addEventListener("scroll", () => this.scroll());
    this.area.addEventListener("keydown", e => this.key(e));
  }
  get value() { return this.area.value; }
  set value(v) { this.area.value = v; this.error = 0; this.now = 0; this.paint(); this.area.scrollTop = 0; this.scroll(); }

  scroll() {
    const { scrollTop: y, scrollLeft: x } = this.area;
    this.view.style.transform = `translate(${-x}px, ${-y}px)`;
    this.back.style.transform = this.gutter.firstChild ? `translateY(${-y}px)` : "";
    this.gutter.style.setProperty("--y", -y + "px");
  }

  paint() {
    const text = this.value, lines = text.split("\n");
    if (this.count !== lines.length) {
      this.count = lines.length;
      this.gutter.replaceChildren(h("div", {}, lines.map((_, i) => h("span", {}, String(i + 1)))));
      this.back.replaceChildren(...lines.map(() => h("div")));
    }
    const out = document.createDocumentFragment();
    let prev = "";
    for (const m of text.matchAll(TOKEN)) {
      const [all, note, str, num, name] = m;
      let kind = note ? "note" : str ? "str" : num ? "num" : "";
      if (name) kind = KEYWORDS.has(name) ? "key" : this.robot.has(name) && prev !== "." ? "robot" : this.other.has(name) && prev !== "." ? "lib" : prev === "def" ? "def" : "";
      out.append(kind ? h("span", { class: "t-" + kind }, all) : all);
      if (all.trim()) prev = all;
    }
    out.append("\n");
    this.view.replaceChildren(out);
    this.marks();
  }

  marks() {
    const rows = this.back.children, nums = this.gutter.firstChild?.children || [];
    for (let i = 0; i < rows.length; i++) {
      const c = i + 1 === this.error ? "bad" : i + 1 === this.now ? "now" : "";
      if (rows[i].className !== c) { rows[i].className = c; if (nums[i]) nums[i].className = c; }
    }
  }
  setError(line) { this.error = line; this.marks(); if (line) this.reveal(line); }
  setNow(line) { if (this.now === line) return; this.now = line; this.marks(); }

  reveal(line) {
    const lh = parseFloat(getComputedStyle(this.area).lineHeight), y = (line - 1) * lh;
    if (y < this.area.scrollTop || y > this.area.scrollTop + this.area.clientHeight - 2 * lh) this.area.scrollTop = Math.max(0, y - this.area.clientHeight / 2);
  }

  // Вставка с сохранением истории отмены
  insert(text) {
    this.area.focus();
    if (!document.execCommand("insertText", false, text)) {
      const a = this.area; a.setRangeText(text, a.selectionStart, a.selectionEnd, "end");
      a.dispatchEvent(new Event("input"));
    }
  }

  key(e) {
    const a = this.area, s = a.selectionStart, end = a.selectionEnd, v = a.value;
    const from = v.lastIndexOf("\n", s - 1) + 1, head = v.slice(from, s);
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); this.onrun(); return; }
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      let pad = head.match(/^ */)[0];
      const code = head.replace(/#.*/, "").trimEnd();
      if (code.endsWith(":")) pad += "    ";
      else if (/^\s*(break|continue|pass|return)\b/.test(code)) pad = pad.slice(4);
      this.insert("\n" + pad);
    } else if (e.key === "Tab") {
      e.preventDefault();
      if (s !== end || e.shiftKey) {
        const stop = v.indexOf("\n", Math.max(s, end - 1)), to = stop < 0 ? v.length : stop;
        const block = v.slice(from, to), next = block.split("\n").map(l => e.shiftKey ? l.replace(/^ {1,4}/, "") : l && "    " + l).join("\n");
        a.setSelectionRange(from, to); this.insert(next);
        if (s !== end) a.setSelectionRange(from, from + next.length);
        else { const at = Math.max(from, s - (block.length - next.length)); a.setSelectionRange(at, at); }
      } else this.insert(" ".repeat(4 - head.length % 4));
    } else if (e.key === "Backspace" && s === end && head && !head.trim() && head.length % 4 === 0 && !e.altKey && !e.metaKey && !e.ctrlKey) {
      e.preventDefault(); a.setSelectionRange(s - 4, s); document.execCommand("delete") || this.insert("");
    } else if (e.key === "Escape") a.blur();
  }
}
