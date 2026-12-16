import { loadRoom, authActor } from "../../../lib/store";
import { boardView, playerView, publicView } from "../../../lib/game";
export const dynamic = "force-dynamic";
export async function GET(req) {
  const q = new URL(req.url).searchParams;
  const s = await loadRoom(q.get("code"));
  if (!s) return Response.json({ error: "Room not found." }, { status: 404 });
  const since = q.get("v");
  if (since !== null && Number(since) === s.version) return new Response(null, { status: 204 });
  const actor = authActor(s, { board: q.get("board"), pid: q.get("pid"), token: q.get("token") });
  let view;
  if (actor?.kind === "board") view = boardView(s);
  else if (actor?.kind === "player") view = playerView(s, actor.id);
  else view = { ...publicView(s), unauthorised: !!(q.get("pid") || q.get("board")) };
  return Response.json(view, { headers: { "Cache-Control": "no-store" } });
}
