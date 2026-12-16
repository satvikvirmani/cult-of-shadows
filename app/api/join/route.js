import { updateRoom, GameError } from "../../../lib/store";
import { joinPlayer } from "../../../lib/game";
export const dynamic = "force-dynamic";
export async function POST(req) {
  try {
    const { code, name, rejoin } = await req.json();
    const { result } = await updateRoom(String(code).toUpperCase(), (s) => {
      if (rejoin) {
        // Rejoin with a PIN shown on the board: issues a fresh token (old device is logged out).
        if (!s.rejoin || s.rejoin.playerId !== rejoin.playerId || s.rejoin.pin !== String(rejoin.pin).trim())
          throw new GameError("Wrong PIN. Ask the board to show a rejoin PIN for you.");
        const p = s.players.find((x) => x.id === rejoin.playerId);
        p.token = Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
        s.rejoin = null;
        return { pid: p.id, token: p.token };
      }
      const p = joinPlayer(s, name);
      return { pid: p.id, token: p.token };
    });
    return Response.json(result);
  } catch (e) {
    return Response.json({ error: e.message }, { status: e instanceof GameError ? 400 : 500 });
  }
}
