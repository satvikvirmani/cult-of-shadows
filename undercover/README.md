# Undercover

A pass-the-phone word game for 3–20 players. Civilians share a word, Undercovers get a close cousin of it, and Mr. White gets nothing. Describe, vote, repeat.

Static site: no build step, no backend, no dependencies. The game in progress, scores and used words live in the browser's `localStorage`.

- `js/words.js`: the word packs. Add a pair by adding `Word A|Word B` to a pack. The two "2026" packs are dated, so refresh them as the news moves on.
- `js/game.js`: the rules, with no DOM access.
- `js/app.js`, `style.css`: the screens.

```bash
npx serve undercover
node --test undercover/tests/*.mjs
```

It deploys as its own Vercel project with Root Directory `undercover`, separate from Cult of Shadows.
