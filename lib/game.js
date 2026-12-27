// Cult of Shadows — pure rules engine. No I/O here.
// Parties: "council" (blue) and "cult" (red). Roles: "member" or "leader" (the Cult Leader).

export const COUNCIL_TOTAL = 6;
export const CULT_TOTAL = 11;
export const COUNCIL_TO_WIN = 5;
export const CULT_TO_WIN = 6;
export const MIN_PLAYERS = 5;
export const MAX_PLAYERS = 10;

// [council members, cult members excluding leader]
const ROLE_COUNTS = { 5: [3, 1], 6: [4, 1], 7: [4, 2], 8: [5, 2], 9: [5, 3], 10: [6, 3] };

// Power granted when the Nth cult policy (index N-1) is enacted.
const POWER_TRACKS = {
  small: [null, null, "peek", "execute", "execute", null],
  medium: [null, "investigate", "special", "execute", "execute", null],
  large: ["investigate", "investigate", "special", "execute", "execute", null],
};

export function powerTrackFor(n) {
  if (n <= 6) return POWER_TRACKS.small;
  if (n <= 8) return POWER_TRACKS.medium;
  return POWER_TRACKS.large;
}

export const POWER_LABELS = {
  peek: "Policy Peek",
  investigate: "Investigate Loyalty",
  special: "Special Election",
  execute: "Execution",
};

function shuffle(arr, rng = Math.random) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function randomId(len = 12) {
  const chars = "abcdefghijkmnpqrstuvwxyz23456789";
  let s = "";
  for (let i = 0; i < len; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
}

export function newRoom(code) {
  return {
    code,
    version: 0,
    boardToken: randomId(24),
    phase: "lobby",
    players: [], // {id, name, token, alive}
    order: [], // seating order (player ids)
    narration: { id: 0, text: "Welcome to Cult of Shadows. Scan the code to join." },
    log: [],
    rejoin: null,
    game: null,
    lastResult: null, // summary of the previous game, shown in lobby
  };
}

export class GameError extends Error {}
const fail = (msg) => {
  throw new GameError(msg);
};

function say(state, text) {
  state.narration = { id: (state.narration?.id || 0) + 1, text };
}
function log(state, text) {
  state.log.push(text);
  if (state.log.length > 60) state.log.shift();
}

const P = (state, id) => state.players.find((p) => p.id === id);
const nameOf = (state, id) => P(state, id)?.name ?? "?";
const alivePlayers = (state) => state.order.map((id) => P(state, id)).filter((p) => p.alive);

function nextAliveAfter(state, id) {
  const n = state.order.length;
  const start = state.order.indexOf(id);
  for (let k = 1; k <= n; k++) {
    const cand = state.order[(start + k) % n];
    if (P(state, cand).alive) return cand;
  }
  return id;
}

export function eligibleChancellors(state) {
  const g = state.game;
  if (!g) return [];
  const alive = alivePlayers(state);
  return alive
    .filter((p) => p.id !== g.presidentId)
    .filter((p) => p.id !== g.lastElected?.chancellorId)
    .filter((p) => !(alive.length > 5 && p.id === g.lastElected?.presidentId))
    .map((p) => p.id);
}

function ensureDeck(state) {
  const g = state.game;
  if (g.deck.length < 3) {
    g.deck = shuffle(g.deck.concat(g.discard));
    g.discard = [];
    log(state, "The policy deck was reshuffled with the discard pile.");
    return true;
  }
  return false;
}

// ---------- lobby ----------
export function joinPlayer(state, name) {
  if (state.phase !== "lobby") fail("A game is in progress. Use 'Rejoin' instead.");
  name = String(name || "").trim().slice(0, 16);
  if (!name) fail("Enter a name.");
  if (state.players.length >= MAX_PLAYERS) fail("The room is full (10 players).");
  if (state.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) fail("That name is taken.");
  const player = { id: randomId(8), name, token: randomId(24), alive: true };
  state.players.push(player);
  state.order.push(player.id);
  log(state, `${name} joined.`);
  return player;
}

function startGame(state) {
  const n = state.players.length;
  if (n < MIN_PLAYERS || n > MAX_PLAYERS) fail(`Need ${MIN_PLAYERS}–${MAX_PLAYERS} players (have ${n}).`);
  state.order = shuffle(state.order);
  state.players.forEach((p) => (p.alive = true));
  const [council, cult] = ROLE_COUNTS[n];
  const roles = shuffle([
    ...Array(council).fill("council"),
    ...Array(cult).fill("cult"),
    "leader",
  ]);
  const roleMap = {};
  state.order.forEach((id, i) => (roleMap[id] = roles[i]));
  const deck = shuffle([...Array(COUNCIL_TOTAL).fill("council"), ...Array(CULT_TOTAL).fill("cult")]);
  const firstPresident = state.order[Math.floor(Math.random() * n)];
  state.game = {
    playerCount: n,
    roles: roleMap,
    powerTrack: powerTrackFor(n),
    deck,
    discard: [],
    council: 0,
    cult: 0,
    tracker: 0,
    presidentId: firstPresident,
    nomineeId: null,
    chancellorId: null,
    lastElected: null,
    votes: {},
    voteResult: null,
    presidentHand: null,
    chancellorHand: null,
    vetoRefused: false,
    lastEnacted: null,
    chaos: false,
    pendingPower: null,
    peek: null,
    investigations: [], // {by, target, party}
    history: [], // public record: elections, outcomes, chaos, powers
    powerTarget: null,
    nextPresidentOverride: null,
    resumeAfterId: null,
    winner: null,
    winReason: null,
  };
  state.phase = "night";
  state.rejoin = null;
  state.log = [];
  log(state, `Game started with ${n} players.`);
  say(
    state,
    "Night falls. Everyone, look at your phone and secretly check your party and your role. " +
      "Cultists, memorise your allies. When everyone is ready, tap Continue on the board."
  );
}

// ---------- rounds ----------
function beginNomination(state, presidentId) {
  const g = state.game;
  g.presidentId = presidentId;
  g.nomineeId = null;
  g.chancellorId = null;
  g.votes = {};
  g.voteResult = null;
  g.presidentHand = null;
  g.chancellorHand = null;
  g.vetoRefused = false;
  g.pendingPower = null;
  g.peek = null;
  g.powerTarget = null;
  g.chaos = false;
  state.phase = "nomination";
  say(state, `${nameOf(state, presidentId)} is the Presidential Candidate and will choose a Chancellor on their phone.`);
}

function advancePresidency(state) {
  const g = state.game;
  let next;
  if (g.nextPresidentOverride) {
    next = g.nextPresidentOverride;
    g.nextPresidentOverride = null;
  } else if (g.resumeAfterId) {
    next = nextAliveAfter(state, g.resumeAfterId);
    g.resumeAfterId = null;
  } else {
    next = nextAliveAfter(state, g.presidentId);
  }
  beginNomination(state, next);
}

function checkPolicyWin(state) {
  const g = state.game;
  if (g.council >= COUNCIL_TO_WIN) return endGame(state, "council", "Five Council policies were enacted.");
  if (g.cult >= CULT_TO_WIN) return endGame(state, "cult", "Six Cult policies were enacted.");
  return false;
}

function endGame(state, winner, reason) {
  const g = state.game;
  g.winner = winner;
  g.winReason = reason;
  state.phase = "gameOver";
  const leaderId = Object.keys(g.roles).find((id) => g.roles[id] === "leader");
  say(
    state,
    `${winner === "council" ? "The Council" : "The Shadow Cult"} wins! ${reason} The Cult Leader was ${nameOf(
      state,
      leaderId
    )}.`
  );
  log(state, `Game over: ${winner} wins. ${reason}`);
  return true;
}

function enactPolicy(state, policy, { chaos }) {
  const g = state.game;
  if (policy === "council") g.council++;
  else g.cult++;
  g.lastEnacted = policy;
  g.chaos = chaos;
  g.tracker = 0;
  if (chaos) {
    g.lastElected = null; // term limits reset
    g.history.push({ kind: "chaos", policy });
  } else {
    const e = lastElection(g);
    if (e) e.outcome = policy;
  }
  const reshuffled = ensureDeck(state);
  log(state, `${chaos ? "Chaos! The top policy was enacted: " : "Enacted: "}${policy === "council" ? "Council" : "Cult"} policy.`);
  if (checkPolicyWin(state)) return;
  g.pendingPower = !chaos && policy === "cult" ? g.powerTrack[g.cult - 1] : null;
  state.phase = "enacted";
  let text = chaos
    ? `Three governments have failed. The nation is in chaos, and the top policy is enacted: a ${
        policy === "council" ? "Council" : "Cult"
      } policy. Term limits are reset.`
    : `A ${policy === "council" ? "Council" : "Cult"} policy has been enacted.`;
  if (reshuffled) text += " The deck has been reshuffled.";
  if (g.pendingPower) text += ` The President gains a power: ${POWER_LABELS[g.pendingPower]}.`;
  if (!chaos && policy === "cult" && g.cult === 5) text += " Veto power is now unlocked.";
  say(state, text + " Tap Continue.");
}

function lastElection(g) {
  for (let i = g.history.length - 1; i >= 0; i--) if (g.history[i].kind === "election") return g.history[i];
  return null;
}

function failedGovernment(state, reasonText) {
  const g = state.game;
  g.tracker++;
  if (g.tracker >= 3) {
    ensureDeck(state);
    const top = g.deck.shift();
    enactPolicy(state, top, { chaos: true });
    return;
  }
  log(state, `${reasonText} Election tracker: ${g.tracker}/3.`);
  advancePresidency(state);
}

function startPower(state) {
  const g = state.game;
  const power = g.pendingPower;
  const pres = nameOf(state, g.presidentId);
  g.powerTarget = null;
  const e = lastElection(g);
  if (e) e.power = { type: power, targetId: null };
  if (power === "peek") {
    ensureDeck(state);
    g.peek = g.deck.slice(0, 3);
    state.phase = "power_peek";
    say(state, `President ${pres} secretly looks at the top three policies on their phone.`);
  } else if (power === "investigate") {
    state.phase = "power_investigate";
    say(state, `President ${pres}, choose a player to investigate on your phone.`);
  } else if (power === "special") {
    state.phase = "power_special";
    say(state, `President ${pres}, choose the next Presidential Candidate on your phone.`);
  } else if (power === "execute") {
    state.phase = "power_execute";
    say(state, `President ${pres}, choose a player to execute on your phone.`);
  }
}

// ---------- action dispatcher ----------
// actor: {kind: "board"} | {kind: "player", id}
export function applyAction(state, actor, action) {
  const t = action?.type;
  const g = state.game;
  const isBoard = actor.kind === "board";
  const me = actor.kind === "player" ? actor.id : null;
  const requireBoard = () => !isBoard && fail("Only the board can do that.");
  const requirePhase = (...ph) => !ph.includes(state.phase) && fail("That can't be done right now.");
  const requirePresident = () => me !== g.presidentId && fail("Only the President can do that.");

  switch (t) {
    case "kick": {
      requireBoard();
      requirePhase("lobby");
      const p = P(state, action.playerId);
      if (!p) fail("No such player.");
      state.players = state.players.filter((x) => x.id !== p.id);
      state.order = state.order.filter((x) => x !== p.id);
      log(state, `${p.name} was removed.`);
      return;
    }
    case "start":
      requireBoard();
      requirePhase("lobby");
      return startGame(state);

    case "rejoinPin": {
      requireBoard();
      if (state.phase === "lobby") fail("Players can simply join again in the lobby.");
      const p = P(state, action.playerId);
      if (!p) fail("No such player.");
      state.rejoin = { playerId: p.id, pin: String(Math.floor(1000 + Math.random() * 9000)) };
      return;
    }
    case "cancelRejoin":
      requireBoard();
      state.rejoin = null;
      return;

    case "abort":
      requireBoard();
      if (state.phase === "lobby") fail("No game in progress.");
      state.lastResult = null;
      return backToLobby(state, "The game was ended early.");

    case "backToLobby":
      requireBoard();
      requirePhase("gameOver");
      return backToLobby(state, "Back in the lobby. Players may join or leave before the next game.");

    case "continue": {
      requireBoard();
      if (state.phase === "night") return beginNomination(state, g.presidentId);
      if (state.phase === "electionResult") {
        if (g.voteResult === "passed") {
          g.chancellorId = g.nomineeId;
          g.lastElected = { presidentId: g.presidentId, chancellorId: g.chancellorId };
          if (g.cult >= 3 && g.roles[g.chancellorId] === "leader") {
            const e = lastElection(g);
            if (e) e.outcome = "leaderElected";
            return endGame(state, "cult", "The Cult Leader was elected Chancellor after three Cult policies.");
          }
          ensureDeck(state);
          g.presidentHand = g.deck.splice(0, 3);
          state.phase = "legislativePresident";
          // After 3+ Cult policies, an elected Chancellor is publicly confirmed as not the Cult Leader.
          say(
            state,
            "The government is formed. " +
              (g.cult >= 3 ? `${nameOf(state, g.chancellorId)} is confirmed not to be the Cult Leader. ` : "") +
              `President ${nameOf(state, g.presidentId)}, choose one policy to discard on your phone.`
          );
          if (g.cult >= 3) g.notLeaderConfirmed = [...(g.notLeaderConfirmed || []), g.chancellorId];
          return;
        }
        return failedGovernment(state, "The election failed.");
      }
      if (state.phase === "enacted") {
        if (g.pendingPower) return startPower(state);
        return advancePresidency(state);
      }
      if (state.phase === "vetoed") return failedGovernment(state, "The agenda was vetoed.");
      if (state.phase === "executionResult" || state.phase === "specialResult") return advancePresidency(state);
      return fail("Nothing to continue.");
    }

    case "nominate": {
      requirePhase("nomination");
      requirePresident();
      if (!eligibleChancellors(state).includes(action.playerId)) fail("That player is not eligible to be Chancellor.");
      g.nomineeId = action.playerId;
      g.votes = {};
      state.phase = "election";
      say(
        state,
        `${nameOf(state, g.presidentId)} nominates ${nameOf(state, g.nomineeId)} as Chancellor. Everyone, vote Yes or No on your phone.`
      );
      return;
    }
    case "cancelNomination":
      requirePhase("election");
      requirePresident();
      if (Object.keys(g.votes).length > 0) fail("Voting has already started.");
      return beginNomination(state, g.presidentId);

    case "vote": {
      requirePhase("election");
      const p = P(state, me);
      if (!p?.alive) fail("Executed players cannot vote.");
      g.votes[me] = !!action.yes;
      const alive = alivePlayers(state);
      if (alive.every((x) => x.id in g.votes)) {
        const yes = alive.filter((x) => g.votes[x.id]).length;
        const no = alive.length - yes;
        g.voteResult = yes > no ? "passed" : "failed";
        state.phase = "electionResult";
        g.history.push({
          kind: "election",
          presidentId: g.presidentId,
          nomineeId: g.nomineeId,
          votes: alive.map((x) => ({ id: x.id, yes: g.votes[x.id] })),
          result: g.voteResult,
          outcome: g.voteResult === "failed" ? "failed" : null,
          power: null,
        });
        log(state, `Vote for ${nameOf(state, g.presidentId)} / ${nameOf(state, g.nomineeId)}: ${yes} Yes, ${no} No.`);
        say(
          state,
          `The votes are in: ${yes} Yes, ${no} No. The election ${g.voteResult === "passed" ? "passes" : "fails"}.` +
            (g.voteResult === "failed" && g.tracker + 1 >= 3
              ? " That is the third failed government in a row."
              : "") +
            " Tap Continue."
        );
      }
      return;
    }

    case "presidentDiscard": {
      requirePhase("legislativePresident");
      requirePresident();
      const i = action.index;
      if (!(i >= 0 && i < 3)) fail("Pick a policy.");
      const [d] = g.presidentHand.splice(i, 1);
      g.discard.push(d);
      g.chancellorHand = g.presidentHand;
      g.presidentHand = null;
      state.phase = "legislativeChancellor";
      say(state, `Chancellor ${nameOf(state, g.chancellorId)}, choose one policy to enact on your phone.`);
      return;
    }
    case "chancellorEnact": {
      requirePhase("legislativeChancellor");
      if (me !== g.chancellorId) fail("Only the Chancellor can do that.");
      const i = action.index;
      if (!(i >= 0 && i < 2)) fail("Pick a policy.");
      const chosen = g.chancellorHand[i];
      g.discard.push(g.chancellorHand[1 - i]);
      g.chancellorHand = null;
      return enactPolicy(state, chosen, { chaos: false });
    }
    case "proposeVeto": {
      requirePhase("legislativeChancellor");
      if (me !== g.chancellorId) fail("Only the Chancellor can do that.");
      if (g.cult < 5) fail("Veto power is not unlocked yet.");
      if (g.vetoRefused) fail("The President already refused a veto this session.");
      state.phase = "vetoPending";
      say(state, `Chancellor ${nameOf(state, g.chancellorId)} wishes to veto this agenda. President ${nameOf(state, g.presidentId)}, do you agree?`);
      return;
    }
    case "vetoResponse": {
      requirePhase("vetoPending");
      requirePresident();
      if (action.agree) {
        g.discard.push(...g.chancellorHand);
        g.chancellorHand = null;
        ensureDeck(state);
        state.phase = "vetoed";
        const ev = lastElection(g);
        if (ev) ev.outcome = "vetoed";
        say(
          state,
          "The President agrees. Both policies are discarded and the election tracker advances." +
            (g.tracker + 1 >= 3 ? " That makes three failed governments." : "") +
            " Tap Continue."
        );
      } else {
        g.vetoRefused = true;
        state.phase = "legislativeChancellor";
        say(state, `The President refuses the veto. Chancellor ${nameOf(state, g.chancellorId)} must enact a policy.`);
      }
      return;
    }

    case "peekDone":
      requirePhase("power_peek");
      requirePresident();
      g.peek = null;
      log(state, `President ${nameOf(state, g.presidentId)} used Policy Peek.`);
      return advancePresidency(state);

    case "investigate": {
      requirePhase("power_investigate");
      requirePresident();
      if (g.powerTarget) fail("You already investigated someone.");
      const target = P(state, action.playerId);
      if (!target || !target.alive || target.id === me) fail("Choose another living player.");
      if (g.investigations.some((x) => x.target === target.id)) fail("That player has already been investigated.");
      const party = g.roles[target.id] === "council" ? "council" : "cult";
      g.investigations.push({ by: me, target: target.id, party });
      g.powerTarget = target.id;
      if (lastElection(g)?.power) lastElection(g).power.targetId = target.id;
      log(state, `President ${nameOf(state, me)} investigated ${target.name}.`);
      say(state, `President ${nameOf(state, me)} has investigated ${target.name}. Only the President knows the result.`);
      return;
    }
    case "investigateDone":
      requirePhase("power_investigate");
      requirePresident();
      if (!g.powerTarget) fail("Choose a player first.");
      return advancePresidency(state);

    case "specialElect": {
      requirePhase("power_special");
      requirePresident();
      const target = P(state, action.playerId);
      if (!target || !target.alive || target.id === me) fail("Choose another living player.");
      g.nextPresidentOverride = target.id;
      g.resumeAfterId = me;
      g.powerTarget = target.id;
      if (lastElection(g)?.power) lastElection(g).power.targetId = target.id;
      state.phase = "specialResult";
      log(state, `Special Election: ${nameOf(state, me)} chose ${target.name}.`);
      say(state, `Special Election! President ${nameOf(state, me)} chooses ${target.name} as the next Presidential Candidate. Tap Continue.`);
      return;
    }
    case "execute": {
      requirePhase("power_execute");
      requirePresident();
      const target = P(state, action.playerId);
      if (!target || !target.alive || target.id === me) fail("Choose another living player.");
      target.alive = false;
      g.powerTarget = target.id;
      if (lastElection(g)?.power) lastElection(g).power.targetId = target.id;
      log(state, `President ${nameOf(state, me)} executed ${target.name}.`);
      if (g.roles[target.id] === "leader") {
        return endGame(state, "council", `The Cult Leader, ${target.name}, was executed.`);
      }
      state.phase = "executionResult";
      say(
        state,
        `President ${nameOf(state, me)} has executed ${target.name}. ${target.name} was not the Cult Leader, and must stay silent for the rest of the game. Tap Continue.`
      );
      return;
    }
    default:
      fail("Unknown action.");
  }
}

function backToLobby(state, text) {
  const g = state.game;
  if (g?.winner) {
    state.lastResult = {
      winner: g.winner,
      reason: g.winReason,
      roles: state.order.map((id) => ({ name: nameOf(state, id), role: g.roles[id] })),
    };
  }
  state.game = null;
  state.phase = "lobby";
  state.rejoin = null;
  state.players.forEach((p) => (p.alive = true));
  say(state, text);
}

// ---------- views ----------
export function publicView(state) {
  const g = state.game;
  const base = {
    code: state.code,
    version: state.version,
    phase: state.phase,
    narration: state.narration,
    log: state.log.slice(-12),
    players: state.order.map((id) => {
      const p = P(state, id);
      return { id, name: p.name, alive: p.alive };
    }),
    lastResult: state.lastResult,
  };
  if (!g) return base;
  const votesVisible = state.phase !== "election";
  return {
    ...base,
    game: {
      playerCount: g.playerCount,
      powerTrack: g.powerTrack,
      council: g.council,
      cult: g.cult,
      tracker: g.tracker,
      deckCount: g.deck.length,
      discardCount: g.discard.length,
      presidentId: g.presidentId,
      nomineeId: g.nomineeId,
      chancellorId: g.chancellorId,
      lastElected: g.lastElected,
      eligible: state.phase === "nomination" ? eligibleChancellors(state) : [],
      voted: Object.keys(g.votes),
      votes: votesVisible && g.nomineeId ? g.votes : null,
      voteResult: g.voteResult,
      lastEnacted: g.lastEnacted,
      chaos: g.chaos,
      pendingPower: g.pendingPower,
      powerTarget: g.powerTarget,
      investigated: g.investigations.map((x) => x.target),
      notLeader: g.notLeaderConfirmed || [],
      history: g.history,
      vetoUnlocked: g.cult >= 5,
      vetoRefused: g.vetoRefused,
      winner: g.winner,
      winReason: g.winReason,
      roles: state.phase === "gameOver" ? g.roles : null,
    },
  };
}

export function boardView(state) {
  const v = publicView(state);
  if (state.rejoin) v.rejoin = { ...state.rejoin, name: nameOf(state, state.rejoin.playerId) };
  return v;
}

export function playerView(state, playerId) {
  const v = publicView(state);
  const g = state.game;
  const p = P(state, playerId);
  v.me = { id: p.id, name: p.name, alive: p.alive };
  if (!g) return v;
  const role = g.roles[playerId];
  v.me.party = role === "council" ? "council" : "cult";
  v.me.role = role === "leader" ? "leader" : "member";
  // Night knowledge: every Cult member sees all other Cult members and the Leader;
  // the Cult Leader never learns who the Cult members are.
  if (role === "cult") {
    v.me.allies = state.order
      .filter((id) => id !== playerId && g.roles[id] !== "council")
      .map((id) => ({ name: nameOf(state, id), role: g.roles[id] === "leader" ? "leader" : "member" }));
  }
  v.me.vote = playerId in g.votes ? g.votes[playerId] : null;
  if (state.phase === "legislativePresident" && playerId === g.presidentId) v.me.hand = g.presidentHand;
  if ((state.phase === "legislativeChancellor" || state.phase === "vetoPending") && playerId === g.chancellorId)
    v.me.hand = g.chancellorHand;
  if (state.phase === "vetoPending" && playerId === g.presidentId) v.me.vetoHand = g.chancellorHand?.length;
  if (state.phase === "power_peek" && playerId === g.presidentId) v.me.peek = g.peek;
  v.me.investigations = g.investigations
    .filter((x) => x.by === playerId)
    .map((x) => ({ name: nameOf(state, x.target), party: x.party }));
  return v;
}
