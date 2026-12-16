import { Redis } from "@upstash/redis";
import { applyAction, GameError, newRoom } from "./game";

const TTL = 60 * 60 * 12; // rooms expire after 12h idle

const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const redis = url && token ? new Redis({ url, token, automaticDeserialization: false }) : null;

// In-memory fallback for local development only.
const mem = globalThis.__cosMem || (globalThis.__cosMem = new Map());

const key = (code) => `cos:room:${code}`;

export const usingRedis = !!redis;

export async function loadRoom(code) {
  code = String(code || "").toUpperCase();
  if (!/^[A-Z]{4}$/.test(code)) return null;
  const raw = redis ? await redis.get(key(code)) : mem.get(key(code));
  return raw ? JSON.parse(raw) : null;
}

// Compare-and-set on the version number embedded in the JSON.
const CAS = `
local cur = redis.call('GET', KEYS[1])
if cur then
  local v = string.match(cur, '"version":(%d+)')
  if v ~= ARGV[1] then return 0 end
elseif ARGV[1] ~= '-1' then
  return 0
end
redis.call('SET', KEYS[1], ARGV[2], 'EX', ARGV[3])
return 1`;

async function casWrite(code, expectedVersion, state) {
  const json = JSON.stringify(state);
  if (redis) {
    const r = await redis.eval(CAS, [key(code)], [String(expectedVersion), json, String(TTL)]);
    return Number(r) === 1;
  }
  const cur = mem.get(key(code));
  const curV = cur ? JSON.parse(cur).version : -1;
  if (curV !== expectedVersion) return false;
  mem.set(key(code), json);
  return true;
}

function randomCode() {
  const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  let c = "";
  for (let i = 0; i < 4; i++) c += letters[Math.floor(Math.random() * letters.length)];
  return c;
}

export async function createRoom() {
  for (let i = 0; i < 20; i++) {
    const code = randomCode();
    const state = newRoom(code);
    if (await casWrite(code, -1, state)) return state;
  }
  throw new Error("Could not allocate a room code.");
}

// Runs mutate(state) with optimistic concurrency. mutate may throw GameError.
export async function updateRoom(code, mutate) {
  for (let attempt = 0; attempt < 8; attempt++) {
    const state = await loadRoom(code);
    if (!state) throw new GameError("Room not found. Check the code.");
    const prev = state.version;
    const result = mutate(state);
    state.version = prev + 1;
    if (await casWrite(state.code, prev, state)) return { state, result };
    await new Promise((r) => setTimeout(r, 30 + Math.random() * 80));
  }
  throw new GameError("The server is busy, please try again.");
}

export function authActor(state, auth) {
  if (auth?.board && auth.board === state.boardToken) return { kind: "board" };
  if (auth?.pid) {
    const p = state.players.find((x) => x.id === auth.pid);
    if (p && p.token === auth.token) return { kind: "player", id: p.id };
  }
  return null;
}

export { applyAction, GameError };
