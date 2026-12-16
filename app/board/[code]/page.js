"use client";
import { use, useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { useRoomState, sendAction, Emblem, PolicyCard, Icon, Avatar } from "../../client";
import { RulesSummary } from "../../rules";

const POWER_LABELS = { peek: "Policy Peek", investigate: "Investigate", special: "Special Election", execute: "Execution" };

export default function BoardPage({ params }) {
  const { code } = use(params);
  const [boardToken, setBoardToken] = useState(null);
  useEffect(() => setBoardToken(localStorage.getItem(`cos-board-${code}`) || ""), [code]);
  if (boardToken === null) return null;
  if (!boardToken)
    return (
      <main className="center-msg">
        <h2>This device isn't the board for room {code}.</h2>
        <p>Only the device that created the room can act as its board.</p>
        <a className="btn" href="/">Host a new game</a>
      </main>
    );
  return <Board code={code} boardToken={boardToken} />;
}

function useNarrator(narration) {
  const [enabled, setEnabled] = useState(true);
  const lastId = useRef(null);
  useEffect(() => {
    if (!narration) return;
    if (lastId.current === null) {
      lastId.current = narration.id; // don't replay old narration on page load
      return;
    }
    if (narration.id === lastId.current) return;
    lastId.current = narration.id;
    if (!enabled || typeof window === "undefined" || !window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(narration.text);
    u.rate = 0.95;
    u.pitch = 0.9;
    const voices = window.speechSynthesis.getVoices();
    const v = voices.find((x) => /en[-_](GB|US)/i.test(x.lang) && /male|daniel|google uk/i.test(x.name)) || voices.find((x) => /^en/i.test(x.lang));
    if (v) u.voice = v;
    window.speechSynthesis.speak(u);
  }, [narration, enabled]);
  const replay = () => {
    if (!narration || !window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(new SpeechSynthesisUtterance(narration.text));
  };
  return { enabled, setEnabled, replay };
}

function Board({ code, boardToken }) {
  const { state, error, refresh } = useRoomState(code, { board: boardToken });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [showRules, setShowRules] = useState(false);
  const [showRejoin, setShowRejoin] = useState(false);
  const narrator = useNarrator(state?.narration);

  async function act(action) {
    setBusy(true);
    setMsg("");
    // unlock speech on first user gesture (browser autoplay rules)
    try {
      if (window.speechSynthesis && !window.__cosSpeechUnlocked) {
        window.__cosSpeechUnlocked = true;
        window.speechSynthesis.speak(new SpeechSynthesisUtterance(" "));
      }
    } catch {}
    try {
      await sendAction(code, { board: boardToken }, action);
      await refresh();
    } catch (e) {
      setMsg(e.message);
    } finally {
      setBusy(false);
    }
  }

  if (!state) return <main className="center-msg">{error || "Loading…"}</main>;
  if (state.unauthorised)
    return <main className="center-msg">This device isn't the board for room {code}.</main>;

  const name = (id) => state.players.find((p) => p.id === id)?.name ?? "—";
  const g = state.game;

  return (
    <main className="board">
      <header className="board-header">
        <div className="brand">
          <span className="c-council"><Emblem party="council" size={28} /></span>
          <span className="brand-name">Cult of Shadows</span>
          <span className="c-cult"><Emblem party="cult" size={28} /></span>
        </div>
        <div className="room-code"><span className="eyebrow">Room</span> <b>{code}</b></div>
        <div className="header-actions">
          <button className="btn ghost" onClick={() => narrator.setEnabled(!narrator.enabled)}>
            <Icon name={narrator.enabled ? "voice" : "mute"} /> {narrator.enabled ? "Voice on" : "Voice off"}
          </button>
          <button className="btn ghost" onClick={narrator.replay}><Icon name="repeat" /> Repeat</button>
          {state.phase !== "lobby" && (
            <button className="btn ghost" onClick={() => setShowRejoin(true)}><Icon name="user" /> Rejoin a player</button>
          )}
          <button className="btn ghost" onClick={() => setShowRules(true)}><Icon name="book" /> Rules</button>
          {state.phase !== "lobby" && state.phase !== "gameOver" && (
            <button
              className="btn ghost danger"
              onClick={() => confirm("End this game and return to the lobby?") && act({ type: "abort" })}
            >
              <Icon name="stop" /> End game
            </button>
          )}
        </div>
      </header>

      <div className="narration" aria-live="polite">
        <span className={`narration-mark ${narrator.enabled ? "speaking" : ""}`} title="Narrator"><Icon name="narrator" /></span>
        <p key={state.narration?.id}>{state.narration?.text}</p>
      </div>

      {error && <p className="error">{error}</p>}
      {msg && <p className="error">{msg}</p>}

      {state.phase === "lobby" ? (
        <Lobby state={state} code={code} act={act} busy={busy} />
      ) : (
        <div className="board-grid">
          <section className="tracks">
            <Track kind="council" count={g.council} />
            <Track kind="cult" count={g.cult} powerTrack={g.powerTrack} />
            <div className="track-footer">
              <div className="piles">
                <div className="pile"><div className="pile-card" /> <span>Draw pile: <b>{g.deckCount}</b></span></div>
                <div className="pile"><div className="pile-card discard" /> <span>Discard: <b>{g.discardCount}</b></span></div>
              </div>
              <ElectionTracker n={g.tracker} />
              {g.vetoUnlocked && <div className="veto-badge">Veto unlocked</div>}
            </div>
          </section>

          <section className="side">
            <div className="government">
              <div className="gov-slot president">
                <span className="eyebrow">President</span>
                <span className="gov-name">{name(g.presidentId)}</span>
              </div>
              <div className="gov-slot">
                <span className="eyebrow">{g.chancellorId ? "Chancellor" : g.nomineeId ? "Nominee" : "Chancellor"}</span>
                <span className={`gov-name ${g.chancellorId || g.nomineeId ? "" : "empty"}`}>{g.chancellorId ? name(g.chancellorId) : g.nomineeId ? name(g.nomineeId) : "Not chosen"}</span>
              </div>
            </div>
            <PhasePanel state={state} act={act} busy={busy} name={name} />
          </section>

          <section className="players-strip">
            {state.players.map((p) => {
              const tags = [];
              if (p.id === g.presidentId) tags.push("President");
              if (p.id === g.chancellorId) tags.push("Chancellor");
              else if (p.id === g.nomineeId && !g.chancellorId) tags.push("Nominee");
              if (g.lastElected && state.phase === "nomination") {
                if (p.id === g.lastElected.chancellorId) tags.push("Term-limited");
                else if (p.id === g.lastElected.presidentId && state.players.filter((x) => x.alive).length > 5) tags.push("Term-limited");
              }
              if (g.investigated.includes(p.id)) tags.push("Investigated");
              if (g.notLeader?.includes(p.id) && p.alive) tags.push("Not the Leader");
              const voted = g.voted.includes(p.id);
              const vote = g.votes ? g.votes[p.id] : undefined;
              const role = g.roles?.[p.id];
              return (
                <div key={p.id} className={`player-chip ${p.alive ? "" : "dead"} ${role ? "r-" + role : ""} ${p.id === g.presidentId ? "is-pres" : ""}`}>
                  <Avatar name={p.name} />
                  <div className="chip-name">{p.name}</div>
                  <div className="chip-tags">{p.alive ? tags.join(" · ") : "Executed"}</div>
                  {role && <div className="chip-role">{role === "leader" ? "Cult Leader" : role === "cult" ? "Cult" : "Council"}</div>}
                  {state.phase === "election" && p.alive && (
                    <div className={`chip-vote ${voted ? "done" : ""}`}>{voted ? "Voted ✓" : "Voting…"}</div>
                  )}
                  {vote !== undefined && g.votes && state.phase === "electionResult" && (
                    <div className={`chip-vote ${vote ? "yes" : "no"}`}>{vote ? "YES" : "NO"}</div>
                  )}
                </div>
              );
            })}
          </section>
        </div>
      )}

      {showRules && (
        <div className="modal" onClick={() => setShowRules(false)}>
          <div className="modal-body" onClick={(e) => e.stopPropagation()}>
            <h2>Rules</h2>
            <RulesSummary />
            <button className="btn" onClick={() => setShowRules(false)}>Close</button>
          </div>
        </div>
      )}
      {showRejoin && (
        <RejoinModal state={state} act={act} onClose={() => { setShowRejoin(false); if (state.rejoin) act({ type: "cancelRejoin" }); }} />
      )}
    </main>
  );
}

function Lobby({ state, code, act, busy }) {
  const [qr, setQr] = useState("");
  const joinUrl = typeof window !== "undefined" ? `${window.location.origin}/play/${code}` : "";
  useEffect(() => {
    if (joinUrl) QRCode.toDataURL(joinUrl, { margin: 1, width: 320, color: { dark: "#120a14", light: "#f3e9d2" } }).then(setQr);
  }, [joinUrl]);
  const n = state.players.length;
  return (
    <div className="lobby">
      <div className="join-box">
        {qr && <img src={qr} alt="QR code to join" className="qr" />}
        <p className="join-url">{joinUrl.replace(/^https?:\/\//, "")}</p>
        <p className="big-code">{code}</p>
      </div>
      <div className="lobby-players">
        <h2>Players <span className="muted">{n}/10</span></h2>
        {n === 0 && <p className="muted">Waiting for players to join…</p>}
        <ul>
          {state.players.map((p) => (
            <li key={p.id}>
              <Avatar name={p.name} />
              <span>{p.name}</span>
              <button className="btn tiny ghost" onClick={() => act({ type: "kick", playerId: p.id })}>Remove</button>
            </li>
          ))}
        </ul>
        {n < 5 && (
          <div className="empty-seats">
            {Array.from({ length: 5 - n }).map((_, i) => <div key={i} className="empty-seat">Open seat</div>)}
          </div>
        )}
        <p className="muted">Seating order and the first President are chosen at random when the game starts.</p>
        <button className="btn primary big" disabled={busy || n < 5 || n > 10} onClick={() => act({ type: "start" })}>
          {n < 5 ? `Need ${5 - n} more player${5 - n === 1 ? "" : "s"}` : "Start game"}
        </button>
        {state.lastResult && (
          <div className="last-result">
            <h3>Last game: {state.lastResult.winner === "council" ? "Council" : "Shadow Cult"} won</h3>
            <p className="muted">{state.lastResult.reason}</p>
            <ul className="roles-list">
              {state.lastResult.roles.map((r) => (
                <li key={r.name} className={`r-${r.role}`}>{r.name}: {r.role === "leader" ? "Cult Leader" : r.role === "cult" ? "Cult" : "Council"}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}

function Track({ kind, count, powerTrack }) {
  const slots = kind === "council" ? 5 : 6;
  return (
    <div className={`track track-${kind}`}>
      <div className="track-title">
        <Emblem party={kind} size={26} />
        <span className="display">{kind === "council" ? "Council" : "Shadow Cult"}</span>
        <span className="track-count">{count}/{slots}</span>
      </div>
      <div className="track-slots">
        {Array.from({ length: slots }).map((_, i) => {
          const filled = i < count;
          const power = powerTrack?.[i];
          const last = i === slots - 1;
          return (
            <div key={i} className={`slot ${filled ? "filled" : ""} ${i === count ? "next" : ""}`}>
              {filled ? (
                <PolicyCard party={kind} small />
              ) : (
                <div className="slot-empty">
                  {power && <Icon name={power} className="slot-icon" />}
                  <span className="slot-text">
                    {power ? POWER_LABELS[power] : last ? (kind === "council" ? "Council wins" : "Cult wins") : ""}
                  </span>
                  {kind === "cult" && i === 4 && <span className="slot-sub">+ Veto</span>}
                </div>
              )}
            </div>
          );
        })}
      </div>
      {kind === "cult" && <div className="track-note">After 3 Cult policies: if the Cult Leader is elected Chancellor, the Cult wins.</div>}
    </div>
  );
}

function ElectionTracker({ n }) {
  return (
    <div className="tracker">
      <span>Failed elections</span>
      {[1, 2, 3].map((i) => (
        <span key={i} className={`tracker-dot ${i <= n ? "on" : ""}`} />
      ))}
      <span className="muted small">3 = chaos</span>
    </div>
  );
}

function PhasePanel({ state, act, busy, name }) {
  const g = state.game;
  const cont = (label = "Continue") => (
    <button className="btn primary big" disabled={busy} onClick={() => act({ type: "continue" })}>{label}</button>
  );
  switch (state.phase) {
    case "night":
      return (
        <div className="phase">
          <h3>Night phase</h3>
          <p>Everyone checks their secret party and role on their phone.</p>
          {cont("Everyone is ready")}
        </div>
      );
    case "nomination":
      return (
        <div className="phase">
          <h3>{name(g.presidentId)}, choose your Chancellor</h3>
          <div className="nominee-grid">
            {state.players.filter((p) => p.alive && p.id !== g.presidentId).map((p) => {
              const ok = g.eligible.includes(p.id);
              return (
                <button key={p.id} className="btn nominee" disabled={!ok || busy} onClick={() => act({ type: "nominate", playerId: p.id })}>
                  {p.name}
                  {!ok && <small>term-limited</small>}
                </button>
              );
            })}
          </div>
        </div>
      );
    case "election": {
      const alive = state.players.filter((p) => p.alive).length;
      return (
        <div className="phase">
          <h3>Vote on your phones</h3>
          <p>President <b>{name(g.presidentId)}</b> + Chancellor <b>{name(g.nomineeId)}</b></p>
          <p className="big-number">{g.voted.length}<small> / {alive} voted</small></p>
          <div className="progress"><span style={{ width: `${(g.voted.length / alive) * 100}%` }} /></div>
          {g.voted.length === 0 && (
            <button className="btn ghost" disabled={busy} onClick={() => act({ type: "cancelNomination" })}>Change nominee</button>
          )}
        </div>
      );
    }
    case "electionResult": {
      const yes = Object.values(g.votes || {}).filter(Boolean).length;
      const no = Object.values(g.votes || {}).length - yes;
      return (
        <div className="phase">
          <h3 className={g.voteResult === "passed" ? "c-council" : "c-cult"}>Election {g.voteResult === "passed" ? "passed" : "failed"}</h3>
          <p className="big-number">{yes} Yes · {no} No</p>
          {cont()}
        </div>
      );
    }
    case "legislativePresident":
    case "legislativeChancellor":
    case "vetoPending": {
      const who = state.phase === "legislativePresident" ? `President ${name(g.presidentId)}` : `Chancellor ${name(g.chancellorId)}`;
      const cards = state.phase === "legislativePresident" ? 3 : 2;
      return (
        <div className="phase">
          <h3>Legislative session</h3>
          <div className="facedown-row">
            {Array.from({ length: cards }).map((_, i) => <PolicyCard key={i} faceDown />)}
          </div>
          {state.phase === "vetoPending" ? (
            <p>The Chancellor has proposed a <b>veto</b>. Waiting for President {name(g.presidentId)} to agree or refuse…</p>
          ) : (
            <p>{who} is choosing…</p>
          )}
          {g.vetoRefused && state.phase === "legislativeChancellor" && <p className="muted">The veto was refused.</p>}
        </div>
      );
    }
    case "enacted":
      return (
        <div className="phase">
          <h3>{g.chaos ? "Chaos! Top policy enacted" : "Policy enacted"}</h3>
          <div className="enacted-card"><PolicyCard party={g.lastEnacted} /></div>
          {g.pendingPower && <p>Presidential power: <b>{POWER_LABELS[g.pendingPower]}</b></p>}
          {cont()}
        </div>
      );
    case "vetoed":
      return (
        <div className="phase">
          <h3>Agenda vetoed</h3>
          <p>Both policies were discarded. The election tracker advances.</p>
          {cont()}
        </div>
      );
    case "power_peek":
      return <div className="phase"><h3>Policy Peek</h3><p>President {name(g.presidentId)} is looking at the top 3 policies on their phone…</p></div>;
    case "power_investigate":
      return (
        <div className="phase">
          <h3>Investigate Loyalty</h3>
          {g.powerTarget ? (
            <p>President <b>{name(g.presidentId)}</b> investigated <b>{name(g.powerTarget)}</b>. Only the President knows the result.</p>
          ) : (
            <p>President {name(g.presidentId)} is choosing who to investigate…</p>
          )}
        </div>
      );
    case "power_special":
      return <div className="phase"><h3>Special Election</h3><p>President {name(g.presidentId)} is choosing the next Presidential Candidate…</p></div>;
    case "specialResult":
      return (
        <div className="phase">
          <h3>Special Election</h3>
          <p><b>{name(g.powerTarget)}</b> will be the next Presidential Candidate.</p>
          {cont()}
        </div>
      );
    case "power_execute":
      return <div className="phase"><h3>Execution</h3><p>President {name(g.presidentId)} is choosing a player to execute…</p></div>;
    case "executionResult":
      return (
        <div className="phase">
          <h3 className="c-cult">{name(g.powerTarget)} was executed</h3>
          <p>They were not the Cult Leader. They may no longer speak, vote or run for office.</p>
          {cont()}
        </div>
      );
    case "gameOver":
      return (
        <div className={`phase gameover ${g.winner}`}>
          <Emblem party={g.winner} size={64} />
          <h3>{g.winner === "council" ? "The Council wins!" : "The Shadow Cult wins!"}</h3>
          <p>{g.winReason}</p>
          <p className="muted">Every player's role is shown below.</p>
          <button className="btn primary big" disabled={busy} onClick={() => act({ type: "backToLobby" })}>Back to lobby</button>
        </div>
      );
    default:
      return null;
  }
}

function RejoinModal({ state, act, onClose }) {
  return (
    <div className="modal" onClick={onClose}>
      <div className="modal-body" onClick={(e) => e.stopPropagation()}>
        <h2>Rejoin a player</h2>
        {state.rejoin ? (
          <>
            <p>
              On the new phone, open the join link (room <b>{state.code}</b>), tap <b>Rejoin</b>, choose <b>{state.rejoin.name}</b> and enter this PIN:
            </p>
            <p className="big-code">{state.rejoin.pin}</p>
            <p className="muted">The PIN can only be used once. The player's old device is signed out.</p>
          </>
        ) : (
          <>
            <p>Use this only if a player switched to a different phone. The same phone rejoins automatically. Choose the player:</p>
            <div className="nominee-grid">
              {state.players.map((p) => (
                <button key={p.id} className="btn nominee" onClick={() => act({ type: "rejoinPin", playerId: p.id })}>{p.name}</button>
              ))}
            </div>
          </>
        )}
        <button className="btn" onClick={onClose}>Close</button>
      </div>
    </div>
  );
}
