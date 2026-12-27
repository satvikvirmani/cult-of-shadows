"use client";
import { use, useEffect, useState } from "react";
import { useRoomState, sendAction, Emblem, PolicyCard, Icon, Avatar } from "../../client";
import { RulesSummary } from "../../rules";

export default function PlayPage({ params }) {
  const { code: rawCode } = use(params);
  const code = rawCode.toUpperCase();
  const storageKey = `cos-player-${code}`;
  const [auth, setAuth] = useState(undefined);
  useEffect(() => {
    try {
      setAuth(JSON.parse(localStorage.getItem(storageKey)) || null);
    } catch {
      setAuth(null);
    }
  }, [storageKey]);

  const save = (a) => {
    localStorage.setItem(storageKey, JSON.stringify(a));
    setAuth(a);
  };
  const forget = () => {
    localStorage.removeItem(storageKey);
    setAuth(null);
  };

  if (auth === undefined) return null;
  if (!auth) return <JoinScreen code={code} onJoined={save} />;
  return <PlayerScreen code={code} auth={auth} onLoggedOut={forget} />;
}

function JoinScreen({ code, onJoined }) {
  const { state, error } = useRoomState(code, null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [rejoinId, setRejoinId] = useState(null);
  const [pin, setPin] = useState("");

  async function submit(body) {
    setBusy(true);
    setErr("");
    try {
      const r = await fetch("/api/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, ...body }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      onJoined(j);
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }

  if (!state) return <main className="phone center-msg">{error || "Connecting…"}</main>;
  const inLobby = state.phase === "lobby";

  return (
    <main className="phone">
      <h1 className="title small">Cult of Shadows</h1>
      <p className="muted" style={{ textAlign: "center", margin: 0 }}>Room <span className="phone-room">{code}</span></p>
      {inLobby ? (
        <form
          className="panel"
          onSubmit={(e) => {
            e.preventDefault();
            submit({ name });
          }}
        >
          <h2>Join the game</h2>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" maxLength={16} autoFocus />
          <button className="btn primary big" disabled={busy || !name.trim()}>Join</button>
          <p className="muted small">{state.players.length}/10 players: {state.players.map((p) => p.name).join(", ") || "none yet"}</p>
        </form>
      ) : (
        <div className="panel">
          <h2>Game in progress</h2>
          <p>If you were already playing on another phone, ask someone at the board to tap <b>Rejoin a player</b> and choose your name. Then pick your name here and enter the PIN.</p>
          <div className="nominee-grid">
            {state.players.map((p) => (
              <button key={p.id} className={`btn nominee ${rejoinId === p.id ? "selected" : ""}`} onClick={() => setRejoinId(p.id)}>{p.name}</button>
            ))}
          </div>
          {rejoinId && (
            <form onSubmit={(e) => { e.preventDefault(); submit({ rejoin: { playerId: rejoinId, pin } }); }}>
              <input className="input" inputMode="numeric" value={pin} onChange={(e) => setPin(e.target.value)} placeholder="4-digit PIN" maxLength={4} />
              <button className="btn primary big" disabled={busy || pin.length !== 4}>Rejoin</button>
            </form>
          )}
        </div>
      )}
      {err && <p className="error">{err}</p>}
    </main>
  );
}

function PlayerScreen({ code, auth, onLoggedOut }) {
  const { state, error, refresh } = useRoomState(code, { pid: auth.pid, token: auth.token });
  const [tab, setTab] = useState("game");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    if (state?.unauthorised) onLoggedOut();
  }, [state?.unauthorised, onLoggedOut]);
  useEffect(() => {
    if (error === "Room not found.") onLoggedOut();
  }, [error, onLoggedOut]);

  // When an action is needed from this player, jump to the Game tab.
  const needsAction = state ? actionNeeded(state) : false;
  useEffect(() => {
    if (needsAction) {
      setTab("game");
      if (navigator.vibrate) navigator.vibrate(150);
    }
  }, [needsAction, state?.phase]);

  async function act(action) {
    setBusy(true);
    setMsg("");
    try {
      await sendAction(code, auth, action);
      await refresh();
    } catch (e) {
      setMsg(e.message);
    } finally {
      setBusy(false);
    }
  }

  if (!state || !state.me) return <main className="phone center-msg">{error || "Connecting…"}</main>;
  const me = state.me;
  const inGame = state.phase !== "lobby";

  return (
    <main className={`phone ${me.alive ? "" : "is-dead"}`}>
      <header className="phone-header">
        <span className="phone-who"><Avatar name={me.name} /><span className="phone-name">{me.name}</span></span>
        <span className="phone-room">{code}</span>
      </header>
      {inGame && (
        <nav className="tabs five">
          <button className={tab === "game" ? "active" : ""} onClick={() => setTab("game")}>
            Game{needsAction && <span className="dot" />}
          </button>
          <button className={tab === "common" ? "active" : ""} onClick={() => setTab("common")}>Common</button>
          <button className={tab === "party" ? "active" : ""} onClick={() => setTab("party")}>Party</button>
          <button className={tab === "role" ? "active" : ""} onClick={() => setTab("role")}>Role</button>
          <button className={tab === "rules" ? "active" : ""} onClick={() => setTab("rules")}>Rules</button>
        </nav>
      )}
      {msg && <p className="error">{msg}</p>}
      {error && <p className="error">{error}</p>}

      {!inGame && (
        <div className="panel">
          <h2>You're in!</h2>
          <p>Waiting for the board to start the game ({state.players.length}/10 players).</p>
          <ul className="plain-list">{state.players.map((p) => <li key={p.id}><Avatar name={p.name} size={28} />{p.name}{p.id === me.id ? <span className="muted"> (you)</span> : ""}</li>)}</ul>
          {state.lastResult && <p className="muted">Last game: {state.lastResult.winner === "council" ? "Council" : "Shadow Cult"} won.</p>}
          <button className="btn ghost tiny" onClick={() => confirm("Leave this room on this phone?") && onLoggedOut()}>Leave</button>
        </div>
      )}
      {inGame && tab === "common" && <CommonTab state={state} />}
      {inGame && tab === "party" && <PartyTab me={me} />}
      {inGame && tab === "role" && <RoleTab me={me} playerCount={state.game.playerCount} />}
      {inGame && tab === "rules" && <div className="panel"><RulesSummary /></div>}
      {inGame && tab === "game" && <GameTab state={state} act={act} busy={busy} />}
    </main>
  );
}

function actionNeeded(state) {
  const g = state.game;
  const me = state.me;
  if (!g || !me?.alive) return false;
  switch (state.phase) {
    case "nomination": return me.id === g.presidentId;
    case "election": return me.vote === null;
    case "legislativePresident": return me.id === g.presidentId;
    case "legislativeChancellor": return me.id === g.chancellorId;
    case "vetoPending": return me.id === g.presidentId;
    case "power_peek":
    case "power_investigate":
    case "power_special":
    case "power_execute": return me.id === g.presidentId;
    default: return false;
  }
}

function HoldToReveal({ children, label }) {
  const [shown, setShown] = useState(false);
  const on = (e) => { e.preventDefault(); setShown(true); };
  const off = () => setShown(false);
  return (
    <div
      className={`hold ${shown ? "shown" : ""}`}
      onPointerDown={on}
      onPointerUp={off}
      onPointerLeave={off}
      onPointerCancel={off}
      onContextMenu={(e) => e.preventDefault()}
    >
      {shown ? children : (
        <div className="hold-back">
          <div className="hold-eye"><Icon name="hold" size={28} /></div>
          <p>Press and hold to reveal {label}</p>
          <p className="muted small">Make sure no one is looking</p>
        </div>
      )}
    </div>
  );
}

function PartyTab({ me }) {
  return (
    <div className="panel">
      <h2>Party membership</h2>
      <HoldToReveal label="your party">
        <div className={`reveal-card ${me.party}`}>
          <Emblem party={me.party} size={80} />
          <div className="reveal-title">{me.party === "council" ? "Council" : "Shadow Cult"}</div>
          {me.investigations?.length > 0 && (
            <div className="investigations">
              <div className="small">Your investigations:</div>
              {me.investigations.map((x) => (
                <div key={x.name}>{x.name}: <b>{x.party === "council" ? "Council" : "Shadow Cult"}</b></div>
              ))}
            </div>
          )}
        </div>
      </HoldToReveal>
    </div>
  );
}

function RoleTab({ me, playerCount }) {
  const isLeader = me.role === "leader";
  return (
    <div className="panel">
      <h2>Secret role</h2>
      <HoldToReveal label="your role">
        <div className={`reveal-card ${me.party} ${isLeader ? "leader" : ""}`}>
          <div className="reveal-title">{isLeader ? "Cult Leader" : me.party === "council" ? "Council Member" : "Cult Member"}</div>
          {me.party === "council" && <p>Enact Council policies, or find and execute the Cult Leader.</p>}
          {me.party === "cult" && !isLeader && <p>Help the Cult Leader. Enact Cult policies, or get the Leader elected Chancellor once 3 Cult policies are enacted.</p>}
          {isLeader && <p>Stay hidden. Win by getting elected Chancellor once 3 Cult policies are enacted.</p>}
          {me.allies ? (
            <div className="allies">
              <div className="small">Your fellow Cultists:</div>
              {me.allies.map((a) => (
                <div key={a.name}><b>{a.name}</b>{a.role === "leader" ? " (Cult Leader)" : ""}</div>
              ))}
            </div>
          ) : isLeader ? (
            <p className="small">You don't know who your fellow Cultists are, but they know you.</p>
          ) : null}
        </div>
      </HoldToReveal>
    </div>
  );
}

function GameTab({ state, act, busy }) {
  const g = state.game;
  const me = state.me;
  const name = (id) => state.players.find((p) => p.id === id)?.name ?? "—";
  const [sel, setSel] = useState(null);
  useEffect(() => setSel(null), [state.phase]);
  const others = state.players.filter((p) => p.alive && p.id !== me.id);
  const isPres = me.id === g.presidentId;

  const status = (
    <div className="mini-board">
      <div className="mini-stat c-council"><b>{g.council}/5</b><span>Council</span></div>
      <div className="mini-stat c-cult"><b>{g.cult}/6</b><span>Cult</span></div>
      <div className="mini-stat"><b>{g.tracker}/3</b><span>Failed</span></div>
    </div>
  );

  if (!me.alive && state.phase !== "gameOver")
    return (
      <div className="panel">
        {status}
        <h2 className="c-cult">You have been executed</h2>
        <p>You are out of the game. Don't speak, vote, or reveal your role.</p>
      </div>
    );

  let body;
  switch (state.phase) {
    case "night":
      body = <><h2>Night falls</h2><p>Check your <b>Party</b> and <b>Role</b> tabs in secret. The board continues when everyone is ready.</p></>;
      break;
    case "nomination":
      body = isPres ? (
        <>
          <h2>Choose your Chancellor</h2>
          <p>You are the Presidential Candidate. Everyone will see your choice and vote on it.</p>
          <div className="nominee-grid">
            {others.map((p) => {
              const ok = g.eligible.includes(p.id);
              return (
                <button key={p.id} className={`btn nominee ${sel === p.id ? "selected" : ""}`} disabled={!ok || busy} onClick={() => setSel(p.id)}>
                  {p.name}
                  {!ok && <small>term-limited</small>}
                </button>
              );
            })}
          </div>
          <button className="btn primary big" disabled={!sel || busy} onClick={() => act({ type: "nominate", playerId: sel })}>Nominate {sel ? name(sel) : ""}</button>
        </>
      ) : (
        <><h2>Nomination</h2><p><b>{name(g.presidentId)}</b> is choosing a Chancellor.</p></>
      );
      break;
    case "election":
      body = (
        <>
          <h2>Vote</h2>
          <p>President <b>{name(g.presidentId)}</b><br />Chancellor <b>{name(g.nomineeId)}</b></p>
          {me.vote === null ? (
            <div className="vote-row">
              <button className="btn vote yes" disabled={busy} onClick={() => act({ type: "vote", yes: true })}>YES</button>
              <button className="btn vote no" disabled={busy} onClick={() => act({ type: "vote", yes: false })}>NO</button>
            </div>
          ) : (
            <p className="big-number">You voted {me.vote ? "YES" : "NO"}</p>
          )}
          <p className="muted small">{g.voted.length} of {state.players.filter((p) => p.alive).length} have voted. Votes are revealed together.</p>
          {isPres && g.voted.length === 0 && (
            <button className="btn ghost big" disabled={busy} onClick={() => act({ type: "cancelNomination" })}>Change nominee</button>
          )}
        </>
      );
      break;
    case "electionResult":
      body = <><h2>Election {g.voteResult}</h2><p>See the board for every player's vote.</p></>;
      break;
    case "legislativePresident":
      body = isPres && me.hand ? (
        <>
          <h2>Discard one policy</h2>
          <p>Tap the policy to <b>discard</b>. The other two go to Chancellor {name(g.chancellorId)}.</p>
          <div className="hand">
            {me.hand.map((c, i) => <PolicyCard key={i} party={c} selected={sel === i} onClick={() => setSel(i)} />)}
          </div>
          <button className="btn primary big" disabled={sel === null || busy} onClick={() => act({ type: "presidentDiscard", index: sel })}>Discard selected</button>
        </>
      ) : (
        <><h2>Legislative session</h2><p>President {name(g.presidentId)} is choosing a policy to discard.</p></>
      );
      break;
    case "legislativeChancellor":
      body = me.id === g.chancellorId && me.hand ? (
        <>
          <h2>Enact one policy</h2>
          <p>Tap the policy to <b>enact</b>. The other is discarded.</p>
          <div className="hand">
            {me.hand.map((c, i) => <PolicyCard key={i} party={c} selected={sel === i} onClick={() => setSel(i)} />)}
          </div>
          <button className="btn primary big" disabled={sel === null || busy} onClick={() => act({ type: "chancellorEnact", index: sel })}>Enact selected</button>
          {g.vetoUnlocked && !g.vetoRefused && (
            <button className="btn ghost big" disabled={busy} onClick={() => act({ type: "proposeVeto" })}>Propose veto</button>
          )}
          {g.vetoRefused && <p className="muted small">The President refused the veto. You must enact a policy.</p>}
        </>
      ) : (
        <><h2>Legislative session</h2><p>Chancellor {name(g.chancellorId)} is choosing a policy to enact.</p></>
      );
      break;
    case "vetoPending":
      body = isPres ? (
        <>
          <h2>Veto requested</h2>
          <p>Chancellor {name(g.chancellorId)} wants to veto this agenda. If you agree, both policies are discarded and the election tracker advances.</p>
          <div className="vote-row">
            <button className="btn vote yes" disabled={busy} onClick={() => act({ type: "vetoResponse", agree: true })}>Agree</button>
            <button className="btn vote no" disabled={busy} onClick={() => act({ type: "vetoResponse", agree: false })}>Refuse</button>
          </div>
        </>
      ) : me.id === g.chancellorId ? (
        <><h2>Veto proposed</h2><p>Waiting for the President to respond…</p></>
      ) : (
        <><h2>Veto proposed</h2><p>The Chancellor has asked to veto this agenda.</p></>
      );
      break;
    case "enacted":
      body = <><h2>{g.chaos ? "Chaos!" : "Policy enacted"}</h2><div className="hand"><PolicyCard party={g.lastEnacted} /></div></>;
      break;
    case "vetoed":
      body = <><h2>Agenda vetoed</h2><p>The election tracker advances.</p></>;
      break;
    case "power_peek":
      body = isPres && me.peek ? (
        <>
          <h2>Policy Peek</h2>
          <p>The next three policies, top card first. Keep them secret, or share what you like.</p>
          <div className="hand">{me.peek.map((c, i) => <PolicyCard key={i} party={c} />)}</div>
          <button className="btn primary big" disabled={busy} onClick={() => act({ type: "peekDone" })}>Done</button>
        </>
      ) : <><h2>Policy Peek</h2><p>The President is looking at the top 3 policies.</p></>;
      break;
    case "power_investigate":
      if (!isPres) body = <><h2>Investigate Loyalty</h2><p>{g.powerTarget ? `The President investigated ${name(g.powerTarget)}.` : "The President is choosing who to investigate."}</p></>;
      else if (!g.powerTarget)
        body = (
          <>
            <h2>Investigate Loyalty</h2>
            <p>Choose a player to see their <b>party membership</b>. Only you will see it, so you may tell the truth or lie.</p>
            <TargetPicker players={others.filter((p) => !g.investigated.includes(p.id))} sel={sel} setSel={setSel} />
            <button className="btn primary big" disabled={!sel || busy} onClick={() => act({ type: "investigate", playerId: sel })}>Investigate</button>
          </>
        );
      else {
        const res = me.investigations.find((x) => x.name === name(g.powerTarget));
        body = (
          <>
            <h2>Investigation result</h2>
            <HoldToReveal label="the result">
              <div className={`reveal-card ${res?.party}`}>
                <Emblem party={res?.party} size={64} />
                <div className="reveal-title">{name(g.powerTarget)} is {res?.party === "council" ? "Council" : "Shadow Cult"}</div>
              </div>
            </HoldToReveal>
            <p className="muted small">You can see this again later in your Party tab.</p>
            <button className="btn primary big" disabled={busy} onClick={() => act({ type: "investigateDone" })}>Done</button>
          </>
        );
      }
      break;
    case "power_special":
      body = isPres ? (
        <>
          <h2>Special Election</h2>
          <p>Choose the next Presidential Candidate. Afterwards, the presidency returns to the player after you.</p>
          <TargetPicker players={others} sel={sel} setSel={setSel} />
          <button className="btn primary big" disabled={!sel || busy} onClick={() => act({ type: "specialElect", playerId: sel })}>Choose</button>
        </>
      ) : <><h2>Special Election</h2><p>The President is choosing the next Presidential Candidate.</p></>;
      break;
    case "specialResult":
      body = <><h2>Special Election</h2><p>{name(g.powerTarget)} will be the next Presidential Candidate.</p></>;
      break;
    case "power_execute":
      body = isPres ? (
        <>
          <h2>Execution</h2>
          <p>Choose a player to execute. The board will announce who.</p>
          <TargetPicker players={others} sel={sel} setSel={setSel} />
          <button
            className="btn primary big danger"
            disabled={!sel || busy}
            onClick={() => confirm(`Execute ${name(sel)}?`) && act({ type: "execute", playerId: sel })}
          >
            Execute
          </button>
        </>
      ) : <><h2>Execution</h2><p>The President is choosing a player to execute.</p></>;
      break;
    case "executionResult":
      body = <><h2>{name(g.powerTarget)} was executed</h2></>;
      break;
    case "gameOver": {
      const won = (g.winner === "council") === (me.party === "council");
      body = (
        <>
          <h2 className={g.winner === "council" ? "c-council" : "c-cult"}>{g.winner === "council" ? "The Council wins!" : "The Shadow Cult wins!"}</h2>
          <p>{g.winReason}</p>
          <p className="big-number">{won ? "You won 🎉" : "You lost"}</p>
          <p className="muted">All roles are revealed on the board.</p>
        </>
      );
      break;
    }
    default:
      body = null;
  }
  return <div className="panel">{status}{body}</div>;
}

function TargetPicker({ players, sel, setSel }) {
  return (
    <div className="nominee-grid">
      {players.map((p) => (
        <button key={p.id} className={`btn nominee ${sel === p.id ? "selected" : ""}`} onClick={() => setSel(p.id)}>{p.name}</button>
      ))}
    </div>
  );
}

const POWER_NAMES = { peek: "Policy Peek", investigate: "Investigate Loyalty", special: "Special Election", execute: "Execution" };

function CommonTab({ state }) {
  const g = state.game;
  const name = (id) => state.players.find((p) => p.id === id)?.name ?? "—";
  const aliveCount = state.players.filter((p) => p.alive).length;
  const history = [...(g.history || [])].reverse();
  const total = (g.history || []).length;

  return (
    <div className="panel">
      <h2 className="section-title">Government</h2>
      <div className="gov-row">
        <div><span className="eyebrow">President</span><b>{name(g.presidentId)}</b></div>
        <div>
          <span className="eyebrow">{g.chancellorId ? "Chancellor" : g.nomineeId ? "Nominee" : "Chancellor"}</span>
          <b className={g.chancellorId || g.nomineeId ? "" : "muted"}>{g.chancellorId ? name(g.chancellorId) : g.nomineeId ? name(g.nomineeId) : "Not chosen"}</b>
        </div>
      </div>

      <h2 className="section-title">Enacted policies</h2>
      <div className="mini-track c-council">
        <span className="lbl">Council</span>
        {Array.from({ length: 5 }).map((_, i) => <i key={i} className={i < g.council ? "on" : ""} />)}
      </div>
      <div className="mini-track c-cult">
        <span className="lbl">Cult</span>
        {Array.from({ length: 6 }).map((_, i) => <i key={i} className={i < g.cult ? "on" : ""} title={g.powerTrack[i] ? POWER_NAMES[g.powerTrack[i]] : ""} />)}
      </div>
      <div className="common-meta">
        <span>Failed elections {g.tracker}/3</span>
        <span>Draw pile {g.deckCount}</span>
        <span>Discard {g.discardCount}</span>
        {g.vetoUnlocked && <span className="c-cult">Veto unlocked</span>}
      </div>

      <h2 className="section-title">Players</h2>
      <ul className="people">
        {state.players.map((p) => {
          const tags = [];
          if (p.id === g.presidentId) tags.push(["President", "gold"]);
          if (p.id === g.chancellorId) tags.push(["Chancellor", "gold"]);
          if (p.alive && g.lastElected && (p.id === g.lastElected.chancellorId || (p.id === g.lastElected.presidentId && aliveCount > 5))) tags.push(["Term-limited", ""]);
          if (g.investigated.includes(p.id)) tags.push(["Investigated", ""]);
          if (p.alive && g.notLeader?.includes(p.id)) tags.push(["Not the Leader", ""]);
          if (!p.alive) tags.push(["Executed", "dead"]);
          return (
            <li key={p.id} className={p.alive ? "" : "dead"}>
              <Avatar name={p.name} size={28} />
              <span className="who">{p.name}{p.id === state.me.id ? <span className="muted"> (you)</span> : ""}</span>
              <span className="tags">{tags.map(([t, c]) => <span key={t} className={`tag ${c}`}>{t}</span>)}</span>
            </li>
          );
        })}
      </ul>

      <h2 className="section-title">History</h2>
      {history.length === 0 && <p className="muted">No elections yet.</p>}
      <ol className="history">
        {history.map((h, i) => (
          <li key={total - i}>
            {h.kind === "chaos" ? (
              <div className="head">
                <span>Chaos: three failed governments. The top policy was enacted: <b className={h.policy === "council" ? "c-council" : "c-cult"}>{h.policy === "council" ? "Council" : "Cult"}</b></span>
                <span className="num">#{total - i}</span>
              </div>
            ) : (
              <>
                <div className="head">
                  <span><b>{name(h.presidentId)}</b> nominated <b>{name(h.nomineeId)}</b></span>
                  <span className="num">#{total - i}</span>
                </div>
                <div className="votes">
                  {h.votes.map((v) => <span key={v.id} className={`vote-pill ${v.yes ? "yes" : "no"}`}>{name(v.id)} {v.yes ? "Yes" : "No"}</span>)}
                </div>
                <div className="outcome">
                  {h.votes.filter((v) => v.yes).length} Yes · {h.votes.filter((v) => !v.yes).length} No ·{" "}
                  <Outcome h={h} />
                  {h.power && (
                    <> · {POWER_NAMES[h.power.type]}{h.power.targetId ? <> on <b>{name(h.power.targetId)}</b></> : ""}</>
                  )}
                </div>
              </>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}

function Outcome({ h }) {
  if (h.outcome === "failed") return <>Election failed</>;
  if (h.outcome === "vetoed") return <>Agenda vetoed</>;
  if (h.outcome === "leaderElected") return <span className="c-cult">Cult Leader elected</span>;
  if (h.outcome === "council") return <>Enacted <span className="c-council">Council</span></>;
  if (h.outcome === "cult") return <>Enacted <span className="c-cult">Cult</span></>;
  return <>Legislative session in progress</>;
}
