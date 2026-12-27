# Cult of Shadows

A hidden-role party game for 5–10 players. One shared screen acts as the board and narrator; every player joins on their phone.

- **Board** (`/board/CODE`): QR code to join, Council and Shadow Cult policy tracks, election tracker, draw/discard counts, President and Chancellor, nomination, simultaneous vote reveal, spoken narration.
- **Phone** (`/play/CODE`): press-and-hold Party and Role tabs, voting, legislative choices, veto, and presidential powers (Policy Peek, Investigate Loyalty, Special Election, Execution).

## Run locally

```bash
npm install
npm run dev
```

Without Redis credentials, rooms are kept in memory (fine for local testing only).

## Deploy

Deploy to Vercel and connect an Upstash Redis database (Storage → Connect Database). The app reads `KV_REST_API_URL` / `KV_REST_API_TOKEN` (or `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN`).

## Structure

- `lib/game.js` — pure rules engine (roles, deck, elections, term limits, powers, veto, win conditions)
- `lib/store.js` — Redis storage with compare-and-set updates
- `app/api/*` — create, join, state (polling) and action endpoints
- `app/board`, `app/play` — board and phone screens

## Also in this repo

- [`undercover/`](undercover/README.md): Undercover, a separate pass-the-phone word game, deployed as its own Vercel project.
