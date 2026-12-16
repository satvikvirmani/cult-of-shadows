"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Emblem } from "./client";
import { RulesSummary } from "./rules";

export default function Home() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function host() {
    setBusy(true);
    setErr("");
    try {
      const r = await fetch("/api/create", { method: "POST" });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      localStorage.setItem(`cos-board-${j.code}`, j.boardToken);
      router.push(`/board/${j.code}`);
    } catch (e) {
      setErr(e.message || "Could not create a room.");
      setBusy(false);
    }
  }

  return (
    <main className="home">
      <header className="home-hero">
        <div className="home-emblems">
          <span className="c-council"><Emblem party="council" size={44} /></span>
          <span className="c-cult"><Emblem party="cult" size={44} /></span>
        </div>
        <h1 className="title">Cult of <em>Shadows</em></h1>
        <p className="subtitle">A hidden-role party game for 5–10 players. The Council must root out the Shadow Cult before its Leader seizes power.</p>
        <div className="facts">
          <span className="fact">5–10 players</span>
          <span className="fact">One shared board</span>
          <span className="fact">Every player on their phone</span>
          <span className="fact">Spoken narration</span>
        </div>
      </header>
      <div className="home-cards">
        <section className="panel">
          <span className="eyebrow">Step 1</span>
          <h2>Host on the shared screen</h2>
          <p>Open this on a TV, laptop or tablet everyone can see. It runs the narration and shows the board.</p>
          <button className="btn primary big" onClick={host} disabled={busy}>
            {busy ? "Creating room…" : "Host a new game"}
          </button>
        </section>
        <section className="panel">
          <span className="eyebrow">Step 2</span>
          <h2>Join on your phone</h2>
          <p>Scan the QR code on the board, or type the 4-letter room code.</p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (/^[A-Za-z]{4}$/.test(code)) router.push(`/play/${code.toUpperCase()}`);
              else setErr("Room codes are 4 letters.");
            }}
          >
            <input
              className="input code-input"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase().slice(0, 4))}
              placeholder="ABCD"
              autoCapitalize="characters"
            />
            <button className="btn big">Join room</button>
          </form>
        </section>
      </div>
      {err && <p className="error">{err}</p>}
      <details className="rules-summary">
        <summary>How to play</summary>
        <RulesSummary />
      </details>
    </main>
  );
}

