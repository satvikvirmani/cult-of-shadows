import { updateRoom, authActor, applyAction, GameError } from "../../../lib/store";
export const dynamic = "force-dynamic";
export async function POST(req) {
  try {
    const { code, auth, action } = await req.json();
    await updateRoom(String(code).toUpperCase(), (s) => {
      const actor = authActor(s, auth);
      if (!actor) throw new GameError("Not authorised for this room.");
      applyAction(s, actor, action);
    });
    return Response.json({ ok: true });
  } catch (e) {
    return Response.json({ error: e.message }, { status: e instanceof GameError ? 400 : 500 });
  }
}
