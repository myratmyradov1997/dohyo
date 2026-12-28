// Просмотр боёв турнира: любой робот круга против любого и открытые бои плей-офф.
"use strict";

const Bouts = {
  of: c => path => api(path, undefined, { "X-Cup": String(c.id) }),
  // бои одного робота: слева соперники со счётом, справа ринг
  async robot(c, i) {
    const ask = Bouts.of(c);
    const all = (await ask("/api/bouts/" + i)).sort((x, y) => c.order.indexOf(x.foe) - c.order.indexOf(y.foe));
    const list = all.map(b => ({
      name: c.rows[b.foe].robot, score: `${b.taken}:${b.given}`, side: b.taken > b.given ? "good" : b.taken < b.given ? "bad" : "",
      load: async () => { const s = await ask(`/api/bouts/${i}/${b.foe}`); return { a: s.a, b: s.b, winners: s.winners, tape: k => ask(`/api/bouts/${i}/${b.foe}/${k}`) }; },
    }));
    Bouts.open(c, `Бои робота «${c.rows[i].robot}»`, list, list.length ? "" : "Этот робот ещё ни с кем не дрался.");
  },
  duel(c, at) {
    const ask = Bouts.of(c);
    const known = c.duels.map((d, i) => ({ d, i })).filter(x => x.d.known);
    Bouts.open(c, "Плей-офф", known.map(({ d, i }) => ({
      name: `${c.rows[d.a].robot} — ${c.rows[d.b].robot}`, score: `${d.won_a}:${d.won_b}`, side: "",
      load: async () => ({ a: d.a, b: d.b, winners: d.rounds.map(r => r.winner), tape: k => ask(`/api/cup/${i}/${k}`) }),
    })), "", known.findIndex(x => x.i === at));
  },
  open(c, title, list, empty, first = 0) {
    const d = $("#secret"), canvas = h("canvas"), head = h("div", { class: "score" }), stage = h("div", { class: "pit" }, canvas);
    const play = h("button", { class: "round", "aria-label": "Играть", onclick: () => show.toggle() }), seek = h("input", { type: "range", min: 0, max: 1, step: 1, value: 0, "aria-label": "Перемотка", oninput: () => { show.pause(); show.seek(+seek.value * show.tape.dt); } });
    const names = h("div", { class: "names" }, list.map((x, i) => h("button", { type: "button", onclick: () => pick(i) }, h("b", {}, x.name), h("em", { class: x.side }, x.score))));
    d.replaceChildren(h("h2", {}, title), empty ? h("p", {}, empty) : h("div", { class: "garage bouts" }, names, h("div", { class: "arena" }, head, stage, h("div", { class: "reel" }, play, seek))), h("button", { class: "go", onclick: () => d.close() }, "Закрыть"));
    d.showModal();
    if (empty) return;
    const ring = new View(canvas, state.meta), show = new Show(ring), bot = r => r.id >= 100000 ? r.id - 100000 : null;
    d.addEventListener("close", () => { show.pause(); ring.dispose(); d.replaceChildren(); }, { once: true });
    show.onstate = () => { play.classList.toggle("on", show.playing); play.setAttribute("aria-label", show.playing ? "Пауза" : "Играть"); };
    show.onframe = f => { seek.value = f; };
    let turn = 0;
    const fail = e => head.replaceChildren(h("p", { class: "idle" }, e.message));
    const pick = async i => {
      const mine = ++turn;
      names.querySelectorAll("button").forEach((b, k) => b.classList.toggle("on", k === i));
      try {
        const s = await list[i].load(); if (mine !== turn) return;
        const A = c.rows[s.a], B = c.rows[s.b], count = w => String(s.winners.filter(x => x === w).length);
        Object.assign(ring, { names: [A.robot, B.robot], gears: [A.gear, B.gear], skins: [bot(A), bot(B)], rays: [true, true], foe: "robot" });
        const round = async k => {
          const now = ++turn;
          head.replaceChildren(h("b", { class: "side east" }, A.robot), h("div", { class: "tally" }, h("strong", { class: "east" }, count(1)), ":", h("strong", { class: "west" }, count(2))), h("b", { class: "side west" }, B.robot),
            h("div", { class: "rounds" }, "Раунды", s.winners.map((w, n) => h("button", { class: `dot ${SIDES[w]}${n === k ? " on" : ""}`, title: `Раунд ${n + 1}`, onclick: () => round(n) }, dotText(w, n)))));
          try { const tape = await s.tape(k); if (now !== turn || !d.open) return; seek.max = tape.frames - 1; show.load(tape); } catch (e) { fail(e); }
        };
        show.onend = () => {};
        await round(0);
      } catch (e) { if (mine === turn) fail(e); }
    };
    pick(Math.max(0, first));
  },
};
