// Pure rules for Undercover. No DOM, no storage: every function takes state and returns new state.
export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 20;
export const POINTS = { civilian: 2, white: 6, undercover: 10 };

/** Infiltrators must start as a strict minority. */
export const maxInfiltrators = (n) => Math.floor((n - 1) / 2);

export function suggestedRoles(n) {
  const max = maxInfiltrators(n);
  const white = n >= 5 ? 1 : 0;
  return { undercover: Math.max(1, Math.min(max - white, Math.round(n / 4))), white };
}

/** Clamp a role choice so the game stays playable: 1..max infiltrators in total. */
export function clampRoles({ undercover, white }, n) {
  const max = Math.max(1, maxInfiltrators(n));
  let u = Math.min(Math.max(0, undercover), max);
  const w = Math.min(Math.max(0, white), max - u);
  if (u + w === 0) u = 1;
  return { undercover: u, white: w };
}

// Unbiased enough for a party: 32-bit crypto randomness.
export function randomInt(n) {
  const buf = new Uint32Array(1);
  globalThis.crypto.getRandomValues(buf);
  return Math.floor((buf[0] / 2 ** 32) * n);
}

export function shuffle(list, rnd = randomInt) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = rnd(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export const pairKey = ([a, b]) => `${a}|${b}`;

/** Pick an unused pair from the chosen packs. When all are used, the history for those packs restarts. */
export function drawPair(packs, used = [], rnd = randomInt) {
  const all = packs.flatMap((p) => p.pairs.map((pair) => ({ pack: p.name, pair })));
  const usedSet = new Set(used);
  let pool = all.filter((x) => !usedSet.has(pairKey(x.pair)));
  let nextUsed = used;
  if (pool.length === 0) {
    const keys = new Set(all.map((x) => pairKey(x.pair)));
    nextUsed = used.filter((k) => !keys.has(k));
    pool = all;
  }
  const pick = pool[rnd(pool.length)];
  return { ...pick, used: [...nextUsed, pairKey(pick.pair)] };
}

export function deal(names, roles, { pack, pair }, rnd = randomInt) {
  const { undercover, white } = clampRoles(roles, names.length);
  const [civilianWord, undercoverWord] = shuffle(pair, rnd);
  const deck = shuffle(
    names.map((_, i) => (i < undercover ? "undercover" : i < undercover + white ? "white" : "civilian")),
    rnd,
  );
  const game = {
    players: names.map((name, i) => ({ name, role: deck[i], out: false })),
    pack, civilianWord, undercoverWord,
    round: 1, order: [], winner: null,
  };
  return { ...game, order: speakingOrder(game, rnd) };
}

export const wordFor = (g, i) =>
  ({ civilian: g.civilianWord, undercover: g.undercoverWord, white: null })[g.players[i].role];

/** Seats go round the table from a random starter. Mr. White never opens round one. */
export function speakingOrder(g, rnd = randomInt) {
  const alive = g.players.map((_, i) => i).filter((i) => !g.players[i].out);
  const starters = g.round === 1 ? alive.filter((i) => g.players[i].role !== "white") : alive;
  const at = alive.indexOf(starters[rnd(starters.length)]);
  return [...alive.slice(at), ...alive.slice(0, at)];
}

export function outcome(g) {
  const alive = g.players.filter((p) => !p.out);
  const civilians = alive.filter((p) => p.role === "civilian").length;
  if (civilians === alive.length) return "civilians";
  if (civilians <= 1) return "infiltrators";
  return null;
}

export const eliminate = (g, i) => ({
  ...g,
  players: g.players.map((p, k) => (k === i ? { ...p, out: true } : p)),
});

/** Settle after a vote (or a wrong Mr. White guess): either someone has won or the next round starts. */
export function advance(g, rnd = randomInt) {
  const winner = outcome(g);
  if (winner) return { ...g, winner };
  const next = { ...g, round: g.round + 1 };
  return { ...next, order: speakingOrder(next, rnd) };
}

export const normalize = (s) =>
  s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()
    .replace(/^\s*(the|a|an)\s+/, "").replace(/[^\p{L}\p{N}]/gu, "");

export const isCorrectGuess = (g, guess) =>
  normalize(guess) !== "" && normalize(guess) === normalize(g.civilianWord);

/** Points for this game, by seat. `whiteSeat` is the Mr. White who guessed right, if that ended it. */
export function pointsFor(g, whiteSeat = null) {
  return g.players.map((p, i) => {
    if (g.winner === "white") return i === whiteSeat ? POINTS.white : 0;
    if (g.winner === "civilians") return p.role === "civilian" ? POINTS.civilian : 0;
    return p.role !== "civilian" && !p.out ? POINTS[p.role] : 0;
  });
}
