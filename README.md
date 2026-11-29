# Mesotes

A pnpm + Turborepo monorepo.

| Path           | Role                                                    | Stack                                  |
| -------------- | ------------------------------------------------------- | -------------------------------------- |
| `apps/web`     | Web app                                                 | SvelteKit 3, Svelte 5, Tailwind CSS 4  |
| `apps/api`     | Public API: caching, persistence, response compression | Go 1.27, pgx, go-redis, gzhttp         |
| `apps/compute` | Low-level calculations                                  | Rust, axum                             |
| `e2e`          | End-to-end test                                         | Playwright, axe-core                   |

Postgres 19 and Redis 8 run in Docker (`compose.yaml`).

A request goes browser → `web` (form action) → `api` → Redis → Postgres → `compute`.
The API returns the first answer it finds, and saves computed answers to Postgres and Redis.

## Prerequisites

Node 24+, pnpm 10, Go 1.27, Rust (stable), and Docker.

## Commands

```sh
pnpm install

docker compose up -d postgres redis   # databases for local development
pnpm dev                              # web :5173, api :8080, compute :8081

pnpm build                            # build every app
pnpm check                            # svelte-check, contrast check, go vet, clippy

pnpm --filter e2e exec playwright install chromium   # once
pnpm test:e2e                         # build and start the whole stack in Docker, then run the e2e test

docker compose down                   # stop the stack (add -v to delete Postgres data)
```

The Docker stack serves the web app on http://localhost:3000. Ports bind to `127.0.0.1` only.

## Design tokens and fonts

The tokens are in [apps/web/src/routes/layout.css](apps/web/src/routes/layout.css), in Tailwind's `@theme`.

- **Colours:** OKLCH, inside the sRGB gamut. Tailwind's default palette is removed, so only tokens can be used: `bg-canvas`, `text-ink`, `bg-accent`, and so on.
- **Fonts:** Inter is self-hosted from `@fontsource-variable/inter` with its optical-size axis.
  - `font-sans` is Inter. Its optical size follows the font size.
  - `font-display` is Inter Display (`opsz` 32).

## Accessibility

The target is WCAG 2.2 at levels A, AA and AAA. Three things enforce it:

- **`pnpm check`** fails on any of Svelte's accessibility warnings. It also runs [scripts/check-contrast.ts](apps/web/scripts/check-contrast.ts), which fails if:
  - any token is outside the sRGB gamut;
  - any token is in no contrast pair;
  - any text pair is below 7:1, or any non-text pair is below 3:1.
- **The e2e test** runs axe-core with every WCAG A, AA and AAA rule, plus best practices.
- **The base styles** provide:
  - a 3px focus ring;
  - reduced motion when the user asks for it;
  - 44px targets;
  - a skip link;
  - button outlines in forced-colors mode.

Automated checks catch only part of WCAG. Keyboard, screen reader and zoom testing are still manual.
