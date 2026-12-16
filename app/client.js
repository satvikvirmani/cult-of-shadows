"use client";
import { useEffect, useRef, useState, useCallback } from "react";

export function useRoomState(code, authParams) {
  const [state, setState] = useState(null);
  const [error, setError] = useState(null);
  const verRef = useRef(null);
  const authKey = JSON.stringify(authParams || {});

  const poll = useCallback(async () => {
    const q = new URLSearchParams({ code, ...(authParams || {}) });
    if (verRef.current !== null) q.set("v", verRef.current);
    try {
      const r = await fetch(`/api/state?${q}`, { cache: "no-store" });
      if (r.status === 204) return;
      const j = await r.json();
      if (!r.ok) {
        setError(j.error || "Error");
        return;
      }
      setError(null);
      verRef.current = j.version;
      setState(j);
    } catch {
      setError("Connection lost, retrying…");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, authKey]);

  useEffect(() => {
    verRef.current = null;
    let alive = true;
    let timer;
    const loop = async () => {
      if (!alive) return;
      if (!document.hidden) await poll();
      timer = setTimeout(loop, 1200);
    };
    loop();
    const onVis = () => !document.hidden && poll();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      alive = false;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [poll]);

  const refresh = useCallback(() => {
    verRef.current = null;
    return poll();
  }, [poll]);
  return { state, error, refresh };
}

export async function sendAction(code, auth, action) {
  const r = await fetch("/api/action", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code, auth, action }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "Something went wrong.");
  return j;
}

export function Emblem({ party, size = 40 }) {
  if (party === "council")
    return (
      <svg width={size} height={size} viewBox="0 0 40 40" aria-label="Council">
        <circle cx="20" cy="20" r="8" fill="currentColor" />
        {Array.from({ length: 8 }).map((_, i) => {
          const a = (i * Math.PI) / 4;
          return (
            <line
              key={i}
              x1={20 + Math.cos(a) * 12}
              y1={20 + Math.sin(a) * 12}
              x2={20 + Math.cos(a) * 17}
              y2={20 + Math.sin(a) * 17}
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
            />
          );
        })}
      </svg>
    );
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-label="Cult">
      <path d="M3 20 Q20 4 37 20 Q20 36 3 20 Z" fill="none" stroke="currentColor" strokeWidth="3" />
      <circle cx="20" cy="20" r="6" fill="currentColor" />
      <circle cx="20" cy="20" r="2" fill="#120a14" />
    </svg>
  );
}

export function PolicyCard({ party, small, onClick, selected, faceDown }) {
  return (
    <button
      type="button"
      className={`policy ${faceDown ? "back" : party} ${small ? "small" : ""} ${selected ? "selected" : ""}`}
      onClick={onClick}
      disabled={!onClick}
    >
      {faceDown ? (
        <span className="policy-back">?</span>
      ) : (
        <>
          <Emblem party={party} size={small ? 26 : 44} />
          <span className="policy-name">{party === "council" ? "Council" : "Cult"}</span>
        </>
      )}
    </button>
  );
}

const ICON_PATHS = {
  peek: <><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></>,
  investigate: <><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.2-4.2" /></>,
  special: <><path d="M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6L3.3 9.3l6.1-.7Z" /></>,
  execute: <><path d="M6 6l12 12M18 6 6 18" /></>,
  voice: <><path d="M4 9v6h4l5 4V5L8 9H4Z" /><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" /></>,
  mute: <><path d="M4 9v6h4l5 4V5L8 9H4Z" /><path d="m17 9 5 6M22 9l-5 6" /></>,
  repeat: <><path d="M4 12a8 8 0 0 1 14-5.3L20 9" /><path d="M20 4v5h-5" /><path d="M20 12a8 8 0 0 1-14 5.3L4 15" /><path d="M4 20v-5h5" /></>,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
  book: <><path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2Z" /><path d="M4 19V5" /></>,
  stop: <><rect x="5" y="5" width="14" height="14" rx="2" /></>,
  narrator: <><path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3Z" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></>,
  hold: <><path d="M9 11V5.5a1.5 1.5 0 0 1 3 0V11" /><path d="M12 10V4.5a1.5 1.5 0 0 1 3 0V11" /><path d="M15 10.5V6.5a1.5 1.5 0 0 1 3 0V14a6 6 0 0 1-6 6h-1a6 6 0 0 1-5-2.7L3.6 14a1.5 1.5 0 0 1 2.4-1.8L9 15" /></>,
};

export function Icon({ name, className = "icon", size }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICON_PATHS[name]}
    </svg>
  );
}

const AVATAR_TONES = ["#d9a54a", "#7fb3d5", "#c9a27e", "#9bc7a4", "#e3b5a4", "#b7b09c", "#8fc1c9", "#d6c38b", "#c7a6a0", "#a9c0a0"];
export function Avatar({ name, size }) {
  const n = String(name || "?");
  let h = 0;
  for (const ch of n) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const style = { background: AVATAR_TONES[h % AVATAR_TONES.length], ...(size ? { width: size, height: size } : {}) };
  return <span className="avatar" style={style} aria-hidden="true">{n.slice(0, 1).toUpperCase()}</span>;
}
