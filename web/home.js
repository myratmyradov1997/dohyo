// Домашняя версия: вместо сервера — та же программа на Blood, собранная в WebAssembly и вложенная в страницу.
"use strict";

class Home {
  constructor(module, store) { this.module = module; this.store = store; this.inst = null; }

  async boot() {
    this.inst = await WebAssembly.instantiate(this.module, {});
    this.inst.exports.__wasm_call_ctors?.();
  }

  async ask(path, body, token = "") {
    if (!this.inst) await this.boot();
    const e = this.inst.exports;
    const text = new TextEncoder().encode(JSON.stringify({ path, token, body: body === undefined ? "" : JSON.stringify(body), saved: this.store.get("home", "") || "", seed: Math.floor(Math.random() * 1e15), now: Date.now() }));
    try {
      const at = e.blood_alloc(text.length, 16) >>> 0;
      new Uint8Array(e.memory.buffer, at, text.length).set(text);
      // размер ответа заранее неизвестен: если не влез, спрашиваем ещё раз с нужным местом
      for (let room = 1 << 19; ;) {
        const out = e.blood_alloc(room, 16) >>> 0, n = e.dohyo_ask(at, text.length, out, room) >>> 0;
        if (n > room) { e.blood_free(out, room); room = n; continue; }
        const answer = new TextDecoder().decode(new Uint8Array(e.memory.buffer, out, n));
        e.blood_free(out, room); e.blood_free(at, text.length);
        const cut = answer.indexOf("\n"), head = JSON.parse(answer.slice(0, cut));
        if (head.saved) this.store.set("home", head.saved);
        return { status: head.status, text: answer.slice(cut + 1) };
      }
    } catch (err) {
      // сбой внутри модуля портит его память: в следующий раз начнём с чистого
      this.inst = null;
      throw err;
    }
  }
}
if (typeof module !== "undefined") module.exports = { Home };
