# 2048

Shared React Native game with a server-rendered Next.js web app and an Expo mobile app. The original Ruby rules start with 1–16 random tiles, each equally likely to be 2 or 4.

## Web

```bash
npm install
npm run dev
```

Open http://localhost:3000. Use the arrow keys or on-screen controls; `U` undoes a move and `N` starts a new board.

## Mobile

Install dependencies at the repository root, then run:

```bash
cd native
npx expo start
```

Open the project in Expo Go or a compatible iOS/Android development build. To enable hints, set `EXPO_PUBLIC_HINT_BASE_URL` when starting or building Expo to the HTTPS origin of the deployed Next.js server (for example `https://example.com`). This URL is public and must not contain credentials. Mobile may buffer hints until the full response arrives.

## AI hints

Set `MOONSHOT_AI_API_KEY` in the Next.js server environment (or `.env.local` for local development). Never prefix it with `NEXT_PUBLIC_` or put it in the mobile app. The `/api/hint` endpoint validates boards and streams Moonshot responses. Requests can be cancelled; changing the board discards stale hints.

The endpoint limits body size, provider response size, execution time, and requests/concurrency per server process. These are not distributed or per-user limits: before exposing the service publicly, add authentication and shared rate limiting at the deployment edge, as well as request timeouts. Configure your hosting platform to permit streaming and outbound HTTPS.

## Checks

```bash
node --test tests/*.test.ts
npm run lint
npm run build
```
