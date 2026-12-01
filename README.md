# Mesotes

A pnpm + Turborepo monorepo.

| Path           | Role                                                   | Stack                                                |
| -------------- | ------------------------------------------------------ | ---------------------------------------------------- |
| `apps/web`     | Web app                                                | SvelteKit 3, Svelte 5, Tailwind CSS 4, shadcn-svelte |
| `apps/api`     | Public API: caching, persistence, response compression | Go 1.27, pgx, go-redis, gzhttp                       |
| `apps/compute` | Low-level calculations                                 | Rust, axum                                           |
| `e2e`          | End-to-end tests                                       | Playwright, axe-core                                 |

Postgres 19 and Redis 8 run in Docker (`compose.yaml`).

The web app serves the landing page, whose form asks the API for the prime factors of a number.
The API answers from Redis, then Postgres, and asks `compute` only when both miss; it saves computed
answers to Postgres and Redis.

- **Redis is optional.** The API waits at most 100 ms for it, then goes on without it, and it starts without it. Postgres is the record: the API needs it to start, and to answer anything Redis doesn't hold.
- **Heavy work takes turns.** `compute` runs at most one heavy job per core and queues the rest. Light jobs skip the queue.
- **The web app is the one door in.** Locally, `compose.override.yaml` publishes its port and no other. On a server, the proxy routes to it alone.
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
pnpm --filter web test                # mount every component in Chromium and test it
pnpm test:e2e                         # build and start the whole stack in Docker, then run the e2e tests

docker compose down                   # stop the stack (add -v to delete Postgres data)
```

The Docker stack serves the web app on http://localhost:3000, bound to `127.0.0.1` by
`compose.override.yaml`, which `docker compose` reads on top of `compose.yaml`.

[CI](.github/workflows/ci.yml) runs `pnpm check`, the component tests and `pnpm test:e2e` on every push
to `main` and every pull request.

## Deploying

[scripts/deploy-dokploy.ts](scripts/deploy-dokploy.ts) sets the stack up on a [Dokploy](https://dokploy.com)
server and deploys it. Dokploy builds from GitHub, so push to `main` first.

```sh
# .env.dokploy, which git ignores:
#   DOKPLOY_URL=https://dokploy.example.com
#   DOKPLOY_API_KEY=...            # Dokploy: Settings > API Keys
#   DOMAIN=mesotes.example.com     # its DNS must already point at the server
#   BEHIND_TLS_PROXY=true          # only if a proxy in front, such as a Cloudflare Tunnel, serves https
node --env-file=.env.dokploy scripts/deploy-dokploy.ts
```

- It makes a project and a Compose service, both named `mesotes`, that build `compose.yaml` from `main`. Dokploy's Traefik serves the web app at `https://$DOMAIN` with a Let's Encrypt certificate. With `BEHIND_TLS_PROXY=true`, Traefik serves plain http and leaves https to the proxy in front.
- The server reads `compose.yaml` alone, so no port is published. The services share a network of their own, which Traefik joins (Dokploy's isolated deployment).
- The first run chooses a random Postgres password. Later runs keep it, update the settings, and deploy again. A run with a new `DOMAIN` adds it and leaves the old one, which you can delete in Dokploy.
- It waits for the deployment and fails if the deployment fails. At the end it prints a webhook URL. Add it to the GitHub repository, and Dokploy deploys every push to `main`.

## Design tokens and fonts

The tokens are in [apps/web/src/routes/layout.css](apps/web/src/routes/layout.css).

- **Colours:** Tailwind's palette, and on top of it the colour roles under shadcn's names (`background`, `foreground`, `card`, `primary`, `muted`, `border`, `ring`, and so on), so the site and its components draw from one set.
  - Each role is a variable in the base layer, made of Tailwind shades: slate for the page and its text. A role that differs between the themes is written `light-dark(light, dark)`.
  - `primary` is the accent. It is sky until the visitor picks another of Tailwind's 26 colour families with the accent picker in the header. `data-hue` names the family: on `<html>` it is the visitor's choice, and on a scene of the landing page it is the scene's own colour. The dark theme draws a family in a soft shade and the light theme in a deep one, and each family names its own pair, because the shades that reach 7:1 differ from one family to the next.
  - `primary-hover` is the one role shadcn doesn't have. It leans a hovered fill towards the text colour, so the text on it only gains contrast.
  - `ring`, the focus ring, stays the page's accent inside a scene drawn in another hue.
  - `dark:` follows the visitor's chosen theme, not the device's setting.
  - `target-size` gives a control drawn smaller than 44px a 44px target, out of sight.
- **Themes:** dark is the default. The switch in the header offers System, Light and Dark, and System follows the visitor's device.
  - A `theme` cookie and a `hue` cookie hold the choices. [src/hooks.server.ts](apps/web/src/hooks.server.ts) writes them into the server-rendered HTML, so the page never flashes the wrong theme or hue.
  - The switch and the accent picker are forms that post to `/theme`, so they work without JavaScript. With JavaScript, the themes cross-fade in place over half a second while the switch's thumb slides across, a hue changes at once, and the choice is saved in the background.
  - The scrollbar keeps one neutral colour in both themes. It sits outside the cross-fade, so one that followed the theme would flip at once.
- **Fonts:** Inter is self-hosted from `@fontsource-variable/inter` with its optical-size axis.
  - `font-sans` is Inter. Its optical size follows the font size.
  - `font-display` is Inter Display (`opsz` 32).
  - It is used only if it is there for the first paint (`font-display: optional`), because swapping it in later re-wraps the text and moves the page. It is preloaded ([src/hooks.server.ts](apps/web/src/hooks.server.ts)) to give it the best chance. A visitor whose connection can't deliver it in time sees the system font on that visit, and Inter from the next.
  - Only the Latin file is declared. Other scripts, such as the Greek word in the footer, use the system font.

## Components

[apps/web/src/lib/components/ui](apps/web/src/lib/components/ui) holds every component [shadcn-svelte](https://shadcn-svelte.com) offers, added with its CLI ([components.json](apps/web/components.json)). No page of the site uses them yet. They are the project's own code now, and they were changed where they fell short of the accessibility target below:

- **Focus:** every focus ring is drawn opaque in the ring colour, not at half strength. The rings shadcn draws in the destructive colour, and an invalid field's glow, give way to it. Menu items, options and other parts that showed focus only by a faint fill have a 2px ring as well.
- **Size:** every control is a 44px target. Buttons, fields, selects, toggles, tabs and calendar days are 44px; a checkbox, radio, switch or slider thumb keeps its size and has a 44px target round it.
- **State:** a pressed toggle and the active tab are marked by more than a faint fill, and a slider's or progress bar's track is edged so it can be seen.
- **Structure:** each slider thumb carries the slider's name; a disabled option says so to a screen reader; the tooltip and hover card have their roles; the sidebar is a navigation landmark; nothing that is not an option sits in a listbox; and a calendar has no landmarks inside it.

[apps/web/tests/ui](apps/web/tests/ui) mounts each component in Chromium, through Playwright, from a fixture that shows its every variant and state, and tests it as the Accessibility section says. A component added without a fixture fails the tests.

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
  - Svelte's and SvelteKit's code is shared by every page, so what one page uses of them, the landing page downloads too. The form parts below name their attributes one by one for that reason: spreading them (`{...rest}`) would add 1.3 KB to this page.

## Forms

[apps/web/src/lib/forms](apps/web/src/lib/forms) holds what a form that saves data is built from. No page of the site uses it yet.

- **`saveForm`** ([save-form.svelte.ts](apps/web/src/lib/forms/save-form.svelte.ts)) is attached to a plain `<form method="POST">`.
  - Without JavaScript the form posts, and the page comes back with the action's answer.
  - With JavaScript the form is sent in place, and the visitor is told what a page load could not tell them: that it is on its way, that it is slow, that no answer came.
  - The fields are left to the browser. Each takes what the server sent as its default, so what is typed before the page's scripts arrive is kept.
- **`saveAction`** ([server/save-action.ts](apps/web/src/lib/forms/server/save-action.ts)) is the server's half. It reads the fields against a zod schema. Every way an action can end short of saving comes back as a refusal that carries what was typed, and a press that arrives twice is saved once.
- **`Field`, `Submit` and `Textarea`** are the markup around them: a labelled input with a line kept for its message, a button that shows the form is on its way, and a textarea that keeps its text when the server renders it.
- **The tests** are in [e2e/forms.spec.ts](e2e/forms.spec.ts). They drive the pages under `/stress/forms`, which exist for them: nothing links there, and they ask not to be indexed. Each page's `+page.server.ts` says what it asks. Together they cover:
  - each kind of answer, with JavaScript and without it;
  - a form sent again before its first answer, and seven quick presses of each row of a list;
  - a connection that fails under a send, an answer that cannot be read, and a server restarted under an open page;
  - a press that reaches the server twice;
  - input given before the page's scripts arrive, in a field of every kind;
  - a form of 500 rows.

## Accessibility

The target is WCAG 2.2 at levels A, AA and AAA. Three things enforce it:

- **`pnpm check`** fails on any of Svelte's accessibility warnings. It also runs [scripts/check-contrast.ts](apps/web/scripts/check-contrast.ts), which asks Tailwind what every class in `src` draws, and fails if:
  - a class names a colour that doesn't exist, which Tailwind would drop without a word;
  - a colour is drawn, or a role defined, that no contrast pair checks;
  - any text pair is below 7:1, or any non-text pair is below 3:1, in either theme and in any of the 26 hues. A see-through colour is checked blended over what lies beneath, and each pair as a Display P3 screen and as an sRGB screen shows it.
- **The component tests** ([apps/web/tests/ui](apps/web/tests/ui)) run axe-core on every component in both themes, hovered and at rest, and in every hue, with every WCAG A, AA and AAA rule, plus best practices. Where axe can't look, they check that every keyboard stop shows a 2px focus ring that nothing cuts off, that every control is a 44px target, that each component fits a window 320px wide, and that every popup opens from the keyboard, closes on Escape and gives the focus back.
- **The e2e tests** run axe-core on the site in both themes and in every hue, with the same rules. They also work every control from the keyboard, in reading order.
- **The base styles** provide:
  - a 3px focus ring;
  - reduced motion when the user asks for it (nothing on the landing page then moves);
  - a switch in the header that pauses every scene, and works without JavaScript;
  - 44px targets;
  - a skip link;
  - a sticky header that is opaque, and that anchors and focused elements stop below;
  - button outlines in forced-colors mode.

Automated checks catch only part of WCAG. Screen reader and zoom testing are still manual.
