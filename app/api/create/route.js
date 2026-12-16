import { createRoom } from "../../../lib/store";
export const dynamic = "force-dynamic";
export async function POST() {
  try {
    const s = await createRoom();
    return Response.json({ code: s.code, boardToken: s.boardToken });
  } catch (e) {
    return Response.json({ error: e.message }, { status: 500 });
  }
}
