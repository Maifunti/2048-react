# 2048

Shared React Native game with a server-rendered Next.js web app and an Expo mobile app. The original Ruby rules start with 1–16 random tiles, each equally likely to be 2 or 4.

Use Node.js and pnpm 12.30.1 (specified in `package.json`) to install and run the project.

## System architecture

```mermaid
flowchart LR
  Web[Next.js web app] -->|React Native Web| UI[Shared React Native UI]
  Mobile[Expo iOS / Android app] --> UI
  UI --> Logic[Shared game engine]
  UI -->|POST board| API[Next.js hint endpoint]
  API -->|Server-side API key| Moonshot[Moonshot AI]
  Moonshot -->|Streaming response| API
  API -->|Hint stream| UI
```

- **Web:** `app/page.tsx` creates a fresh game on each request and passes its initial state to `components/Game.tsx` for server rendering and client interaction. React Native Web renders the shared UI in the browser.
- **Mobile:** `native/App.tsx` initializes a game locally and renders the same shared UI through Expo.
- **Gameplay:** `lib/game.ts` handles moves, tile generation, undo, and win/loss detection locally. Game state is not stored in a database.
- **Hints:** The UI sends the current board to `app/api/hint/route.ts`. The server validates the request, calls Moonshot using a server-only credential, and streams the response back. Board changes cancel requests and discard stale hints.

## Web

```bash
pnpm install
pnpm dev
```

Open http://localhost:3000. Use the arrow keys or on-screen controls; `U` undoes a move and `N` starts a new board.

## Mobile

Install dependencies at the repository root, then run:

```bash
cd native
pnpm exec ../node_modules/.bin/expo start
```

Open the project in Expo Go or a compatible iOS/Android development build. To enable hints, set `EXPO_PUBLIC_HINT_BASE_URL` when starting or building Expo to the HTTPS origin of the deployed Next.js server (for example `https://example.com`). This URL is public and must not contain credentials. Mobile may buffer hints until the full response arrives.

## AI hints

Set `MOONSHOT_AI_API_KEY` in the Next.js server environment (or `.env.local` for local development). Never prefix it with `NEXT_PUBLIC_` or put it in the mobile app. The `/api/hint` endpoint validates boards and streams Moonshot responses. Requests can be cancelled; changing the board discards stale hints.

The endpoint limits body size, provider response size, execution time, and requests/concurrency per server process. These are not distributed or per-user limits: before exposing the service publicly, add authentication and shared rate limiting at the deployment edge, as well as request timeouts. Configure your hosting platform to permit streaming and outbound HTTPS.

## Checks

```bash
node --test tests/*.test.ts
pnpm lint
pnpm build
```
