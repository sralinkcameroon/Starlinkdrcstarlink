# Cloudflare deployment

This project can run as a Cloudflare Worker with the React/Vite output served as static assets. The Worker handles the Telegram approval API and webhook callbacks at the same `/api/...` paths used by the browser.

## First-time setup

Install dependencies with `pnpm install`, then add the Telegram values to the Worker secrets:

```sh
pnpm wrangler secret put TELEGRAM_BOT_TOKEN
pnpm wrangler secret put TELEGRAM_CHAT_ID
pnpm wrangler secret put TELEGRAM_WEBHOOK_SECRET
```

Set `TELEGRAM_WEBHOOK_URL` only when the deployed URL is known ahead of time. Otherwise the Worker derives `https://<current-host>/api/telegram/webhook` when the first approval request is submitted.

## Local Cloudflare preview

```sh
pnpm cf:dev
```

## Deploy

```sh
pnpm cf:deploy
```

The React SPA is uploaded from `dist/public`, and Wrangler routes `/api/*` to `worker/index.ts`. `compatibility_flags = ["nodejs_compat"]` is enabled for the shared Telegram module's Node-compatible crypto APIs.

For production-scale approval state across multiple Worker isolates, replace the current short-lived in-memory approval map with a Durable Object or KV-backed store. The existing Manus/Node deployment remains unchanged and continues to use the current in-memory behavior.
