import test from "node:test";
import assert from "node:assert/strict";
import * as G from "../js/game.js";
import { PACKS, TOTAL_PAIRS } from "../js/words.js";

const names = (n) => Array.from({ length: n }, (_, i) => `P${i}`);
const pick = { pack: "x", pair: ["Tea", "Coffee"] };
const make = (roles) => ({
  players: roles.map((r, i) => ({ name: `P${i}`, role: r[0] === "c" ? "civilian" : r[0] === "u" ? "undercover" : "white", out: false })),
  civilianWord: "The Café", undercoverWord: "Bar", round: 1, order: [], winner: null,
});

test("word bank is large, well formed and free of duplicates", () => {
  assert.ok(TOTAL_PAIRS > 1500);
  const seen = new Set();
  for (const p of PACKS) for (const pair of p.pairs) {
    assert.equal(pair.length, 2, pair.join());
    assert.ok(pair[0] && pair[1] && G.normalize(pair[0]) !== G.normalize(pair[1]), pair.join());
    const k = pair.map(G.normalize).sort().join("|");
    assert.ok(!seen.has(k), `duplicate ${k}`);
    seen.add(k);
  }
});

test("every legal setup deals the right roles and never starts decided", () => {
  for (let n = 3; n <= 20; n++) for (let u = 0; u <= 10; u++) for (let w = 0; w <= 10; w++) {
    const r = G.clampRoles({ undercover: u, white: w }, n);
    const g = G.deal(names(n), r, pick);
    const count = (role) => g.players.filter((p) => p.role === role).length;
    assert.equal(count("undercover"), r.undercover);
    assert.equal(count("white"), r.white);
    assert.ok(r.undercover + r.white >= 1);
    assert.equal(G.outcome(g), null);
    assert.equal(g.order.length, n);
    assert.notEqual(g.players[g.order[0]].role, "white");
  }
});

test("suggested roles are already legal", () => {
  for (let n = 3; n <= 20; n++) assert.deepEqual(G.clampRoles(G.suggestedRoles(n), n), G.suggestedRoles(n));
});

test("win conditions", () => {
  let g = make(["c", "c", "c", "u"]);
  assert.equal(G.advance(G.eliminate(g, 3)).winner, "civilians");
  g = G.advance(G.eliminate(g, 0));
  assert.equal(g.winner, null);
  assert.equal(g.round, 2);
  assert.ok(!g.order.includes(0));
  assert.equal(G.advance(G.eliminate(g, 1)).winner, "infiltrators");
});

test("scoring", () => {
  const g = make(["c", "c", "u", "w", "u"]);
  assert.deepEqual(G.pointsFor({ ...g, winner: "civilians" }), [2, 2, 0, 0, 0]);
  assert.deepEqual(G.pointsFor({ ...G.eliminate(g, 2), winner: "infiltrators" }), [0, 0, 0, 6, 10]);
  assert.deepEqual(G.pointsFor({ ...g, winner: "white" }, 3), [0, 0, 0, 6, 0]);
});

test("Mr. White's guess ignores case, accents, articles and spaces", () => {
  const g = make(["c", "c", "w"]);
  assert.ok(G.isCorrectGuess(g, " cafe "));
  assert.ok(!G.isCorrectGuess(g, "bar"));
  assert.ok(!G.isCorrectGuess(g, "  "));
});

test("pairs do not repeat until the chosen packs run out", () => {
  const packs = [{ name: "a", pairs: [["1", "2"], ["3", "4"], ["5", "6"]] }];
  let used = ["keep|me"];
  const got = new Set();
  for (let i = 0; i < 3; i++) { const d = G.drawPair(packs, used); used = d.used; got.add(d.pair[0]); }
  assert.equal(got.size, 3);
  assert.deepEqual(G.drawPair(packs, used).used.length, 2);
});

test("every seat is equally likely to be Mr. White or Undercover", () => {
  const n = 5, runs = 20000;
  const white = Array(n).fill(0), under = Array(n).fill(0);
  for (let k = 0; k < runs; k++) {
    G.deal(names(n), { undercover: 1, white: 1 }, pick).players.forEach((p, i) => {
      if (p.role === "white") white[i]++;
      if (p.role === "undercover") under[i]++;
    });
  }
  // Expected 4000 each; 300 is more than 5 standard deviations.
  for (const c of [...white, ...under]) assert.ok(Math.abs(c - runs / n) < 300, `${white} / ${under}`);
});
