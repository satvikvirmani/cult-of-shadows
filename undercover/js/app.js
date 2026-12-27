import { PACKS, TOTAL_PAIRS } from "./words.js";
import * as G from "./game.js";

const KEY = "undercover-v1";
const root = document.getElementById("app");

const fresh = () => ({
  screen: "setup",
  players: ["", "", "", "", ""].map((name) => ({ name, score: 0 })),
  roles: G.suggestedRoles(5),
  packs: PACKS.map((p) => p.id),
  used: [],
  game: null,
  seat: 0,       // who is holding the phone while words are dealt
  target: null,  // player picked in the vote, or peeking at their word
  guess: "",
  points: [],
});

let s = load();
let error = "";

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (!saved?.players) return fresh();
    const merged = { ...fresh(), ...saved };
    merged.packs = merged.packs.filter((id) => PACKS.some((p) => p.id === id));
    // Never reopen on a screen that shows someone's word.
    if (merged.screen === "word") merged.screen = "pass";
    if (merged.screen === "peek") merged.screen = "describe";
    // Only the first player can have looked, so a refresh here means "deal again", not "same roles again".
    if (merged.screen === "pass" && merged.seat === 0) { merged.game = null; merged.screen = "setup"; }
    return merged;
  } catch {
    return fresh();
  }
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private mode: play on without saving */ }
}

const esc = (v) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const nameOf = (i) => esc(s.game.players[i].name);
const ROLE = { civilian: "Civilian", undercover: "Undercover", white: "Mr. White" };

const match = (kind = "red") => `<svg class="match ${kind}" viewBox="0 0 14 60" aria-hidden="true">
  <rect class="stick" x="5" y="14" width="4" height="46"/><ellipse class="head" cx="7" cy="10" rx="5.5" ry="9"/></svg>`;
const wordSize = (w) => {
  const longest = Math.max(...w.split(/\s+/).map((x) => x.length));
  return longest > 11 || w.length > 24 ? "xs" : longest > 8 || w.length > 14 ? "sm" : "";
};
const btn = (act, label, cls = "", arg = "") =>
  `<button type="button" class="btn ${cls}" data-act="${act}" data-arg="${arg}">${label}</button>`;

/* ---------- Screens ---------- */
const screens = {
  setup() {
    const n = s.players.length;
    const max = Math.max(1, G.maxInfiltrators(n));
    const { undercover: u, white: w } = s.roles;
    const chosen = PACKS.filter((p) => s.packs.includes(p.id)).reduce((t, p) => t + p.pairs.length, 0);
    const groups = [...new Set(PACKS.map((p) => p.group))];
    const stepper = (role, label, note, value, min, top) => `
      <div class="step">
        <div><strong>${label}</strong><span>${note}</span></div>
        <div class="stepper">
          <button type="button" data-act="role" data-arg="${role}:-1" aria-label="Fewer: ${label}" ${value <= min ? "disabled" : ""}>−</button>
          <output>${value}</output>
          <button type="button" data-act="role" data-arg="${role}:1" aria-label="More: ${label}" ${value >= top ? "disabled" : ""}>+</button>
        </div>
      </div>`;
    return `
      <div class="setup">
        <header class="label hero">
          <div class="matches">${["red", "red", "red", "blue", "red", "red", "red"].map(match).join("")}</div>
          <h1 tabindex="-1">Undercover</h1>
          <p>One phone. Two almost identical words. Find who got the odd one.</p>
        </header>

        <div class="cols">
          <section>
            <h2>Players</h2>
            <ol class="players">
              ${s.players.map((p, i) => `
                <li>${match()}
                  <input data-name="${i}" value="${esc(p.name)}" maxlength="16" placeholder="Player ${i + 1}"
                    aria-label="Name of player ${i + 1}" autocomplete="off" autocapitalize="words" enterkeyhint="next">
                  ${p.score ? `<span class="score">${p.score} pts</span>` : ""}
                  <button type="button" class="x" data-act="remove" data-arg="${i}" aria-label="Remove player ${i + 1}" ${n <= G.MIN_PLAYERS ? "disabled" : ""}>×</button>
                </li>`).join("")}
            </ol>
            ${n < G.MAX_PLAYERS ? btn("add", "Add a player", "line") : `<p>That’s the full table: ${G.MAX_PLAYERS} players.</p>`}
          </section>

          <section>
            <h2>Who’s hiding</h2>
            ${stepper("undercover", "Undercover", "Gets a slightly different word", u, w ? 0 : 1, max - w)}
            ${stepper("white", "Mr. White", "Gets no word and has to bluff", w, u ? 0 : 1, max - u)}
            <p class="note">${plural(n - u - w, "Civilian")} against ${u + w}.</p>

            <h2>Word packs</h2>
            ${groups.map((g) => `
              <fieldset><legend>${g}</legend>
                ${PACKS.filter((p) => p.group === g).map((p) => `
                  <label class="pack"><input type="checkbox" data-pack="${p.id}" ${s.packs.includes(p.id) ? "checked" : ""}>
                    <span>${p.name}</span><small>${p.pairs.length}</small></label>`).join("")}
              </fieldset>`).join("")}
            <div class="row">${btn("packs", "Select all", "text", "all")}${btn("packs", "Clear", "text", "none")}</div>
          </section>
        </div>

        <details class="rules"><summary>How to play</summary>${RULES}</details>

        <div class="startbar">
          ${error ? `<p class="error" role="alert">${esc(error)}</p>` : ""}
          ${btn("start", "Deal the words", "main")}
          <p>${chosen.toLocaleString("en-IN")} of ${TOTAL_PAIRS.toLocaleString("en-IN")} word pairs in play</p>
        </div>
      </div>`;
  },

  pass() {
    return card("red", `
      <p class="kicker">${s.seat + 1} of ${s.game.players.length}</p>
      <p class="lead">Pass the phone to</p>
      <h1 tabindex="-1" class="big ${wordSize(s.game.players[s.seat].name)}">${nameOf(s.seat)}</h1>
      <p>Everyone else, look away.</p>`,
      btn("show", "Show my word", "main") + btn("quit", "Start over with a new deal", "text"));
  },

  word: () => card("yellow", secret(s.seat),
    btn("hide", s.seat + 1 < s.game.players.length ? "Hide it and pass on" : "Hide it and start", "main")),

  peek: () => card("yellow", secret(s.target), btn("to", "Hide it", "main", "describe")),

  describe() {
    const g = s.game;
    return `
      <div class="play">
        ${topbar()}
        <h1 tabindex="-1">${nameOf(g.order[0])} starts</h1>
        <p class="sub">Go round in this order. Each person says one word or short phrase about their secret word. Don’t say the word itself.</p>
        <ol class="order">${g.order.map((i) => `<li>${match()}<span>${nameOf(i)}</span></li>`).join("")}</ol>
        ${burnt()}
        <details class="rules"><summary>Forgot your word?</summary>
          <p>Take the phone somewhere private, then tap your name.</p>
          <div class="chips">${g.order.map((i) => btn("peek", nameOf(i), "line", i)).join("")}</div>
        </details>
        <div class="dock">${btn("to", "Everyone’s spoken. Vote", "main", "vote")}</div>
      </div>`;
  },

  vote() {
    const g = s.game;
    const alive = g.players.map((_, i) => i).filter((i) => !g.players[i].out);
    return `
      <div class="play">
        ${topbar()}
        <h1 tabindex="-1">Who’s out?</h1>
        <p class="sub">Discuss, then point on three. Tap whoever got the most votes.</p>
        <div class="ballot">${alive.map((i) => `
          <button type="button" data-act="pick" data-arg="${i}" aria-pressed="${s.target === i}">${match()}<span>${nameOf(i)}</span></button>`).join("")}
        </div>
        <div class="dock">
          ${btn("eliminate", s.target === null ? "Pick a player" : `Vote out ${nameOf(s.target)}`, "main").replace("data-act", `${s.target === null ? "disabled " : ""}data-act`)}
          <div class="row">${btn("to", "Back", "text", "describe")}${btn("tie", "It’s a tie, no one’s out", "text")}</div>
        </div>
      </div>`;
  },

  reveal() {
    const p = s.game.players[s.target];
    const good = p.role !== "civilian";
    return card(good ? "blue" : "red", `
      ${match("burnt")}
      <p class="lead">${esc(p.name)} was</p>
      <h1 tabindex="-1" class="big ${p.role === "civilian" ? "" : "sm"}">${ROLE[p.role]}</h1>
      <p>${p.role === "white" ? "One last chance: guess the Civilians’ word and win on the spot."
        : good ? "Good catch. Keep both words secret until the game ends." : "Wrong person. Someone at this table is very pleased."}</p>`,
      p.role === "white" ? btn("to", "Make the guess", "main", "guess") : btn("settle", "Carry on", "main"));
  },

  guess() {
    return card("yellow", `
      <h1 tabindex="-1" class="lead">${nameOf(s.target)}, what’s the Civilians’ word?</h1>
      <form id="guess"><input name="guess" aria-label="Your guess" maxlength="60" autocomplete="off" autocapitalize="words" spellcheck="false" required placeholder="Type your guess">
      <button class="btn main">Lock it in</button></form>`, "");
  },

  verdict() {
    return card("yellow", `
      <p class="lead">${nameOf(s.target)} guessed</p>
      <h1 tabindex="-1" class="big ${wordSize(s.guess)}">${esc(s.guess)}</h1>
      <p>That isn’t an exact match. If it’s only a spelling or a nickname, the Civilians can allow it.</p>`,
      btn("settle", "It’s wrong", "main") + btn("allow", "Allow it", "line"));
  },

  result() {
    const g = s.game;
    const title = { civilians: "Civilians win", infiltrators: "The hidden side wins", white: "Mr. White wins" }[g.winner];
    const table = s.players.map((p, i) => ({ ...p, i })).sort((a, b) => b.score - a.score);
    return `
      <div class="play result ${g.winner}">
        <h1 tabindex="-1">${title}</h1>
        <div class="pair">
          <div class="label red"><small>Civilians had</small><b class="${wordSize(g.civilianWord)}">${esc(g.civilianWord)}</b></div>
          <div class="label blue"><small>Undercover had</small><b class="${wordSize(g.undercoverWord)}">${esc(g.undercoverWord)}</b></div>
        </div>
        <p class="sub">From the pack: ${esc(g.pack)}</p>
        <table><thead><tr><th>Player</th><th>Was</th><th>Won</th><th>Total</th></tr></thead><tbody>
          ${table.map(({ i, score }) => `<tr><th scope="row">${nameOf(i)}</th><td>${ROLE[g.players[i].role]}</td>
            <td>${s.points[i] ? `+${s.points[i]}` : "0"}</td><td>${score}</td></tr>`).join("")}
        </tbody></table>
        <div class="dock">${btn("again", "Deal new words", "main")}
          <div class="row">${btn("to", "Change players or packs", "text", "setup")}${btn("zero", "Reset scores", "text")}</div></div>
      </div>`;
  },
};

const RULES = `
  <ol>
    <li>Pass the phone round. Everyone privately reads their word. Civilians share one word; Undercovers get a close cousin of it. Nobody is told which side they’re on. Mr. White gets no word, and knows it.</li>
    <li>In turn, each player describes their word with one word or short phrase. Be clear enough to look innocent, vague enough not to help Mr. White.</li>
    <li>Discuss and vote. The player with the most votes is out and their role is shown.</li>
    <li>If Mr. White is voted out, they get one guess at the Civilians’ word. A right guess wins the game.</li>
    <li>Civilians win when everyone hiding is out. The hidden side wins when only one Civilian is left.</li>
  </ol>
  <p>Points: each Civilian ${G.POINTS.civilian}, Mr. White ${G.POINTS.white}, Undercover ${G.POINTS.undercover}. Hidden players score only if they’re still in at the end, or if they’re the Mr. White who guessed right.</p>`;

const card = (tone, body, actions) => `
  <div class="stage ${tone}"><div class="label"><div class="body">${body}</div></div><div class="actions">${actions}</div></div>`;

// Civilians and Undercovers must see exactly the same card.
function secret(i) {
  const word = G.wordFor(s.game, i);
  return word === null
    ? `<p class="lead">${nameOf(i)}, you are</p><h1 tabindex="-1" class="big sm">Mr. White</h1><p>You have no word. Listen, blend in and work out theirs.</p>`
    : `<p class="lead">${nameOf(i)}, your word is</p><h1 tabindex="-1" class="big ${wordSize(word)}">${esc(word)}</h1><p>Someone here may have a different one. It could be you.</p>`;
}

function topbar() {
  const left = s.game.players.filter((p) => !p.out);
  const count = (r) => left.filter((p) => p.role === r).length;
  const hidden = [count("undercover") && `${count("undercover")} Undercover`, count("white") && `${count("white")} Mr. White`].filter(Boolean).join(" and ");
  return `<div class="topbar"><span><b>Round ${s.game.round}</b> ${hidden} still in</span>${btn("quit", "End game", "text")}</div>`;
}

function burnt() {
  const out = s.game.players.map((p, i) => ({ ...p, i })).filter((p) => p.out);
  return out.length ? `<ul class="out" aria-label="Voted out">${out.map((p) => `<li>${match("burnt")}<span>${esc(p.name)}, ${ROLE[p.role]}</span></li>`).join("")}</ul>` : "";
}

/* ---------- Actions ---------- */
function startGame() {
  const names = s.players.map((p, i) => p.name.trim() || `Player ${i + 1}`);
  const twice = names.find((n, i) => names.findIndex((m) => m.toLowerCase() === n.toLowerCase()) !== i);
  if (twice) { error = `Two players are called ${twice}. Change one so votes are clear.`; return; }
  const packs = PACKS.filter((p) => s.packs.includes(p.id));
  if (!packs.length) { error = "Pick at least one word pack."; return; }
  s.players = s.players.map((p, i) => ({ ...p, name: names[i] }));
  const draw = G.drawPair(packs, s.used);
  s.used = draw.used;
  s.game = G.deal(names, s.roles, draw);
  s.seat = 0;
  s.target = null;
  s.screen = "pass";
}

function finish(whiteSeat = null) {
  s.points = G.pointsFor(s.game, whiteSeat);
  s.players = s.players.map((p, i) => ({ ...p, score: p.score + s.points[i] }));
  s.screen = "result";
}

function whiteWins() {
  s.game = { ...s.game, winner: "white" };
  finish(s.target);
}

const actions = {
  add() { s.players.push({ name: "", score: 0 }); s.roles = G.suggestedRoles(s.players.length); focusName = s.players.length - 1; },
  remove(i) { s.players.splice(i, 1); s.roles = G.suggestedRoles(s.players.length); },
  role(arg) {
    const [role, d] = arg.split(":");
    s.roles = G.clampRoles({ ...s.roles, [role]: s.roles[role] + Number(d) }, s.players.length);
  },
  packs(which) { s.packs = which === "all" ? PACKS.map((p) => p.id) : []; },
  start: startGame,
  again: startGame,
  show() { s.screen = "word"; },
  hide() { if (++s.seat >= s.game.players.length) s.screen = "describe"; else s.screen = "pass"; },
  peek(i) {
    if (!confirm(`Only ${s.game.players[i].name} should be looking. Show the word?`)) return;
    s.target = Number(i); s.screen = "peek";
  },
  to(screen) { if (screen === "vote" || screen === "describe") s.target = null; s.screen = screen; },
  pick(i) { s.target = Number(i); },
  tie() { s.game = G.advance(s.game); s.target = null; s.screen = "describe"; },
  eliminate() { s.game = G.eliminate(s.game, s.target); s.screen = "reveal"; },
  settle() { s.game = G.advance(s.game); if (s.game.winner) finish(); else { s.target = null; s.screen = "describe"; } },
  allow: whiteWins,
  quit() { if (confirm("End this game? No points will be scored.")) { s.game = null; s.screen = "setup"; } },
  zero() { if (confirm("Set everyone’s total back to 0?")) s.players = s.players.map((p) => ({ ...p, score: 0 })); },
};

let focusName = null;
let shown = null;

function render() {
  root.innerHTML = screens[s.screen]();
  root.dataset.screen = s.screen;
  const moved = shown !== null && shown !== `${s.screen}${s.seat}`;
  shown = `${s.screen}${s.seat}`;
  if (moved) {
    scrollTo(0, 0);
    (root.querySelector("#guess input") ?? root.querySelector("h1"))?.focus({ preventScroll: true });
  }
  if (focusName !== null) root.querySelector(`[data-name="${focusName}"]`)?.focus();
  focusName = null;
  save();
}

root.addEventListener("click", (e) => {
  const el = e.target.closest("[data-act]");
  if (!el || el.disabled) return;
  error = "";
  const { act, arg } = el.dataset;
  const before = s.screen;
  actions[act](arg);
  render();
  // Keep keyboard focus in place when the screen only refreshed.
  if (before === s.screen && act !== "add") root.querySelector(`[data-act="${act}"][data-arg="${CSS.escape(arg)}"]`)?.focus({ preventScroll: true });
});

root.addEventListener("input", (e) => {
  const i = e.target.dataset.name;
  if (i !== undefined) { s.players[i].name = e.target.value; save(); }
});

root.addEventListener("change", (e) => {
  const id = e.target.dataset.pack;
  if (!id) return;
  s.packs = e.target.checked ? [...s.packs, id] : s.packs.filter((p) => p !== id);
  error = "";
  render();
  root.querySelector(`[data-pack="${id}"]`).focus({ preventScroll: true });
});

root.addEventListener("keydown", (e) => {
  if (e.key !== "Enter" || e.target.dataset.name === undefined) return;
  root.querySelector(`[data-name="${Number(e.target.dataset.name) + 1}"]`)?.focus();
});

root.addEventListener("submit", (e) => {
  e.preventDefault();
  s.guess = new FormData(e.target).get("guess").trim();
  if (!s.guess) return;
  if (G.isCorrectGuess(s.game, s.guess)) whiteWins();
  else s.screen = "verdict";
  render();
});

render();
