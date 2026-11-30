# Mesotes

A pnpm + Turborepo monorepo.

| Path           | Role                                                    | Stack                                 |
| -------------- | ------------------------------------------------------- | ------------------------------------- |
| `apps/web`     | Web app                                                 | SvelteKit 3, Svelte 5, Tailwind CSS 4 |
| `apps/api`     | Public API: caching, persistence, response compression | Go 1.27, pgx, go-redis, gzhttp        |
| `apps/compute` | Low-level calculations                                  | Rust, axum                            |
| `e2e`          | End-to-end tests                                        | Playwright, axe-core                  |

Postgres 19 and Redis 8 run in Docker (`compose.yaml`).

The web app serves the landing page, whose form asks the API for the prime factors of a number.
The API answers from Redis, then Postgres, and asks `compute` only when both miss; it saves computed
answers to Postgres and Redis.

- **Redis is optional.** The API waits at most 100 ms for it, then goes on without it, and it starts without it. Postgres is the record: the API needs it to start, and to answer anything Redis doesn't hold.
- **Heavy work takes turns.** `compute` runs at most one heavy job per core and queues the rest. Light jobs skip the queue.
- **The web app is the one door in.** `compose.yaml` publishes its port and no other.
- **Every service restarts** if it fails.

## Prerequisites

Node 24+, pnpm 10, Go 1.27, Rust (stable), and Docker.

## Commands

```sh
pnpm install

# databases for local development, published on 127.0.0.1
docker compose -f compose.yaml -f compose.dev.yaml up -d postgres redis
pnpm dev                              # web :5173, api :8080, compute :8081

pnpm build                            # build every app
pnpm check                            # svelte-check, contrast check, go vet, clippy

pnpm --filter e2e exec playwright install chromium   # once
pnpm test:e2e                         # build and start the whole stack in Docker, then run the e2e tests

docker compose down                   # stop the stack (add -v to delete Postgres data)
```

The Docker stack serves the web app on http://localhost:3000, bound to `127.0.0.1`. Nothing here
puts it on the internet: there is no deployment configuration yet.

[CI](.github/workflows/ci.yml) runs `pnpm check` and `pnpm test:e2e` on every push to `main` and
every pull request.

## Design tokens and fonts

The tokens are in [apps/web/src/routes/layout.css](apps/web/src/routes/layout.css), in Tailwind's `@theme`.

- **Colours:** every token is a shade from Tailwind's palette under a name that says what it is for: slate for the page and its text, sky for the accent, and five scene colours (emerald, teal, violet, rose, fuchsia) for graphics.
  - The dark theme uses the soft 300 shades and the light theme the deep 800 shades. The 400 to 600 shades in between are too vivid at this scale.
  - The palette itself is removed, so only tokens can be used: `bg-canvas`, `text-ink`, `bg-accent`, and so on.
  - A scene draws in the accent. `data-hue` swaps the accent for a scene colour.
  - Tailwind's palette reaches past sRGB into Display P3, so the contrast check tests each pair both as written and as an sRGB screen clips it.
- **Themes:** dark is the default, in `@theme`. The light theme overrides every colour in `html[data-theme='light']`.
  - A `theme` cookie holds the choice. [src/hooks.server.ts](apps/web/src/hooks.server.ts) writes it into the server-rendered HTML, so the page never flashes the wrong theme.
  - The toggle is a form that posts to `/theme`, so it works without JavaScript. With JavaScript, the two themes cross-fade in place over half a second, and the choice is saved in the background.
  - The scrollbar keeps one neutral colour in both themes. It sits outside the cross-fade, so one that followed the theme would flip at once.
- **Fonts:** Inter is self-hosted from `@fontsource-variable/inter` with its optical-size axis.
  - `font-sans` is Inter. Its optical size follows the font size.
  - `font-display` is Inter Display (`opsz` 32).
  - It is used only if it is there for the first paint (`font-display: optional`), because swapping it in later re-wraps the text and moves the page. It is preloaded ([src/hooks.server.ts](apps/web/src/hooks.server.ts)) to give it the best chance. A visitor whose connection can't deliver it in time sees the system font on that visit, and Inter from the next.
  - Only the Latin file is declared. Other scripts, such as the Greek word in the footer, use the system font.

## Landing page

The page sells what the stack does for a product and its visitors. It has to behave the way it says the stack behaves, so it keeps to these rules:

- **Its claims are true of the running stack.** Each section describes something the stack does today, and the e2e tests hold it to that: [e2e/stack.spec.ts](e2e/stack.spec.ts) stops Redis and restarts the API without it.
- **It lets the visitor check.** The form near the end asks the stack for the prime factors of a number, and shows where the answer came from and how long the stack took.
  - It works without JavaScript: the form posts, and the page comes back at the form.
  - With JavaScript the answer arrives in place, and the keyboard focus stays where it was.
- **Its numbers are measured.** The figures under the hero come from the visitor's own browser, for that page load. A figure the browser can't supply is left out. The time beside an answer is measured by the web server, around its request to the API.
- **It paints from one request.** The styles are written into the page ([vite.config.ts](apps/web/vite.config.ts)), so the first paint needs the document and nothing else.
- **It arrives compressed.** [src/hooks.server.ts](apps/web/src/hooks.server.ts) gzips each rendered page, which adapter-node leaves alone.
- **Once painted, it doesn't move.**
  - A font that arrives late is not swapped in (see Fonts above).
  - A page can stall partway through arriving, and a browser paints what it has. A two-column section stays hidden until the section after it has begun to arrive, so it appears whole and not half-built.
  - The scrollbar's space is kept from the start, so it can't push the page sideways when the rest of a slowly arriving page makes it appear.
  - The figures under the hero appear together, once the page has loaded, in space that is kept for them.
- **A refresh is seamless.** SvelteKit restores the scroll position only once its scripts have started, which would paint the top of the page first. The layout hands restoration back to the browser as the page leaves, so the server-rendered page is in the right place from its first frame.
- **Its motion is CSS only.** Each section has a looping scene in [src/lib/scenes](apps/web/src/lib/scenes): an inline SVG with its keyframes.
  - Only `transform` and `opacity` animate, and no script runs per frame.
  - A scene's drawn state is a complete picture, because that is what a paused or reduced-motion visitor sees.
  - Scenes carry no text and are hidden from assistive technology. The copy beside each one says everything.
  - Section entrances follow the scroll position (`animation-timeline: view()`). Text moves but never fades, so it can't rest at low contrast.
- **It has a budget,** which the e2e tests enforce: at most 45 KB of compressed JavaScript, and no layout shift, even when the font arrives late.

## Accessibility

The target is WCAG 2.2 at levels A, AA and AAA. Three things enforce it:

- **`pnpm check`** fails on any of Svelte's accessibility warnings. It also runs [scripts/check-contrast.ts](apps/web/scripts/check-contrast.ts), which checks both themes and fails if:
  - any token is outside the Display P3 gamut;
  - any token is in no contrast pair;
  - the light theme doesn't override exactly the dark theme's tokens;
  - any text pair is below 7:1, or any non-text pair is below 3:1.
- **The e2e tests** run axe-core in both themes with every WCAG A, AA and AAA rule, plus best practices. They also work every control from the keyboard, in reading order.
- **The base styles** provide:
  - a 3px focus ring;
  - reduced motion when the user asks for it (nothing on the landing page then moves);
  - a switch in the header that pauses every scene, and works without JavaScript;
  - 44px targets;
  - a skip link;
  - a sticky header that is opaque, and that anchors and focused elements stop below;
  - button outlines in forced-colors mode.

Automated checks catch only part of WCAG. Screen reader and zoom testing are still manual.
