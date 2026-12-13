# Mesotes

A pnpm + Turborepo monorepo.

| Path              | Role                                                    | Stack                                 |
| ----------------- | ------------------------------------------------------- | ------------------------------------- |
| `apps/web`        | Web app                                                 | SvelteKit 3, Svelte 5, Tailwind CSS 4 |
| `apps/api`        | Public API: caching, persistence, response compression | Go 1.27, pgx, go-redis, gzhttp        |
| `apps/compute`    | Low-level calculations                                  | Rust, axum                            |
| `packages/webgpu` | 3D scenes on WebGPU, to be published to npm             | Babylon.js 9, TypeScript              |
| `e2e`             | End-to-end tests                                        | Playwright, axe-core                  |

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

pnpm build                            # build every app and package
pnpm check                            # tsc, svelte-check, contrast check, go vet, clippy

pnpm --filter e2e exec playwright install chromium   # once
pnpm test:e2e                         # build and start the whole stack in Docker, then run the e2e tests

docker compose down                   # stop the stack (add -v to delete Postgres data)
```

The Docker stack serves the web app on http://localhost:3000, bound to `127.0.0.1` by
`compose.override.yaml`, which `docker compose` reads on top of `compose.yaml`.

[CI](.github/workflows/ci.yml) runs `pnpm check` and `pnpm test:e2e` on every push to `main` and
every pull request.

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

The tokens are in [apps/web/src/routes/layout.css](apps/web/src/routes/layout.css), in Tailwind's `@theme`.

- **Colours:** every token is a shade from Tailwind's palette under a name that says what it is for: slate for the page and its text, and six hues (sky, violet, fuchsia, rose, emerald, teal) that the accent can be drawn in.
  - The dark theme uses the soft 300 shades and the light theme the deep 800 shades. The 400 to 600 shades in between are too vivid at this scale. A token that differs between the themes is written `light-dark(light, dark)`.
  - The palette itself is removed, so only tokens can be used: `bg-canvas`, `text-ink`, `bg-accent`, and so on.
  - The accent is sky until the visitor picks another hue with the accent picker in the header. `data-hue` names the hue: on `<html>` it is the visitor's choice, and on a scene of the landing page it is the scene's own colour.
  - Tailwind's palette reaches past sRGB into Display P3, so the contrast check tests each pair both as written and as an sRGB screen clips it.
- **Themes:** dark is the default. The switch in the header offers System, Light and Dark, and System follows the visitor's device.
  - A `theme` cookie and a `hue` cookie hold the choices. [src/hooks.server.ts](apps/web/src/hooks.server.ts) writes them into the server-rendered HTML, so the page never flashes the wrong theme or hue.
  - The switch and the accent picker are forms that post to `/theme`, so they work without JavaScript. With JavaScript, the themes cross-fade in place over half a second while the switch's thumb slides across, a hue changes at once, and the choice is saved in the background.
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

## WebGPU

[packages/webgpu](packages/webgpu) holds what a detailed 3D scene is built from, on Babylon.js. It draws with WebGPU or not at all: there is no WebGL to fall back on.

It is its own package, `@mesotes/webgpu`, so that it can be published to npm. The web app takes it as an npm user would: each module is imported by name, as `@mesotes/webgpu/geometry` is, from the JavaScript and types that `tsc` builds into `dist`, and `@babylonjs/core` is the app's to install. `pnpm dev`, `pnpm build` and `pnpm check` build the package first, and `pnpm dev` builds it again whenever its source changes. It is marked private, so it can't be published by mistake. Take that off to publish it: `pnpm publish` builds it first.

- **`probeHardware`** ([hardware.ts](packages/webgpu/src/hardware.ts)) asks the browser for the machine's fastest GPU, and measures the time a frame has: the display's own frame time, or, on a display that is faster than sixty frames a second, as many of its frames as fit in a sixtieth of a second. Where WebGPU can't run, it fails and says why. It imports none of the engine, so a page asks first and fetches the engine only for a machine that can use it.
- **`createEngine`** ([engine.ts](packages/webgpu/src/engine.ts)) creates the engine with every feature and the highest limits the GPU offers. Draws are recorded once and replayed, not encoded again each frame, and shaders are compiled off the main thread. It draws one frame in each such time, so on a faster display every frame is on the screen for as long as the next. `setRenderScale` gives the canvas as many pixels as its box has on the display, times the tuner's share, so a display scaled by 125% or 150% is not a pixel out and blurred.
- **`autoTune`** ([tuner.ts](packages/webgpu/src/tuner.ts)) holds a scene at the highest level the machine draws within that time. A level is a tier of [quality.ts](packages/webgpu/src/quality.ts) and a share of the display's resolution. Past the top tier that share is more than the whole, one and a half times and twice, where the GPU is timed and the canvas has few enough pixels: the browser brings the picture down to the display, which smooths the fine lines within a surface.
  - It judges a second of frames at a time, by the GPU's own time per frame where the browser gives it, and by the frame rate where it doesn't.
  - It steps down when frames run over, and up when there is room: for more resolution, when the frame would still take under 0.7 of its time once it has grown as the pixels grow, and for the next tier, whose effects can cost more than twice as much, when it takes under a third. A level it steps up to, which fails before it has held for two seconds, or five where the GPU isn't timed, is not climbed to again, and nor is one that fails a second time, so it can't swing between two levels for long. Such a level is tried again on a canvas with a fifth fewer pixels.
  - Where the GPU is timed, frames that come late while it is at work for under half the time between them are late for something a lower level would not mend, such as a slow processor, and are not judged.
  - A scene that moves a part of itself for a while says so in each such frame (`excuse`), and those seconds are not judged: a change of level would hold the part still while new effects are made.
  - A scene whose picture stands still need not draw it again, and says so in each frame it leaves undrawn (`idle`). The tuner then measures again from the next frame drawn, and reports nothing until a second of frames has been drawn.
  - The level it starts at is a guess, and a change of level stops the picture for a moment. So it first finds the level the machine holds, a third of a second at a time, and says when it has (`settled`). A scene that keeps its curtain down until then is not seen to change level.
  - How far the level it finds is from its guess, it has the browser keep, and a higher level that holds after is kept in its place. The next visit starts from there, and a scene is built at that level's tier (`buildTier`). A lower level it falls to once the scene is shown is not kept: a busy moment would otherwise be where every later visit started.
  - A level the page's address asks for, as `?level=ultra@1.5` does (`pinnedLevel`), is held whatever the machine makes of it, so that a picture or a timing can be made again at the same level.
- **`createEffects`** ([effects.ts](packages/webgpu/src/effects.ts)) builds what lies between a scene's geometry and the screen, at one tier: shadows, ambient occlusion, bloom, tone mapping and edge smoothing. The scene stays in linear light until the last of them.
  - A change of tier means new shaders for every part. Until they are compiled, frames are drawn off stage, so the last whole frame stays on the screen and the picture never blinks. The effects' own shaders are compiled off the main thread there as the parts' are, and the scene is told how far the compiling has got.
  - Before a scene is first drawn, its parts' shaders are made one part at a time (`compileShaders`). The browser reads a new shader ahead of everything else, so a scene that asked for them all at once would stop whatever the page shows meanwhile.
  - The subject stands still under its lamps and only the camera moves, so each lamp's shadows are drawn once, and once more in a frame in which the scene says a part has moved (`redrawShadows`).
  - What casts a shadow is given as one mesh (`mergeCasters`), which no camera draws. It keeps where each part stands, so a lamp's shadows are one draw however many parts there are, and a frame in which the parts move costs little more than one in which they stand. A part cut finer than a lamp's map can show casts a coarser cut of itself (`castAs`), whose flat faces and sharp edges are where the part's own are: every triangle that casts a shadow is drawn into every lamp's map.
  - What a lamp's shadows reach is the scene's to fit (`fitLamps`). A lamp that fits its own frustum does so in every frame, and whatever it shines on is then sent to the GPU again in each. A shadow is as soft, in metres, however wide the frustum it is drawn in.
  - A scene stands a lamp at each softbox of its studio. The lamps at the large ones light it. The others give no light, and each keeps a small map of what stands between its softbox and the scene. Every lamp's map is kept as a tile of one picture (`tileShadows`), which a softbox's shade is worked out from.
  - A lamp puts no light on bare metal, lacquered or not, so it is not told of a part made of it. That part's shader then has no lamp to work out and no shadow to read, and the picture is the same to the pixel.
- **`createStudioEnvironment`** ([environment.ts](packages/webgpu/src/environment.ts)) computes the softboxes of a photo studio as the image that lights the scene, so no HDR file is downloaded.
  - Lacquer and bare metal are lit by that image alone, which is mirrored in them as if nothing stood in the way. So a material ([materials.ts](packages/webgpu/src/materials.ts)) dims what it mirrors by as much of it as comes from softboxes that are hidden from it, which the lamps' shadows say (`shadeSoftboxes`). That is how a spoke shades the disc behind it. A softbox is broad, so its shade is dark, with an edge, where what hides it stands a few centimetres off, wider and fainter from further off, and gone by 35 cm. Nearer than a few centimetres, ambient occlusion carries it. Only the tiles of the softboxes a reflection takes light from are read. A GPU that cannot blend textures at their full precision (`float32-filterable`) draws the scene without this shade.
- **The rest make parts in code**, so a scene downloads no model and no texture.
  - [geometry.ts](packages/webgpu/src/geometry.ts) turns a profile about an axis (`revolve`), sweeps a section along a path (`sweep`), and skins a grid of points whose rows and columns follow a part's edges (`lattice`), which is how a tyre's tread gets true walls from few triangles.
  - [sculpt.ts](packages/webgpu/src/sculpt.ts) makes a cast or machined part. Its shape is given as solids that are joined and cut, with a fillet, a chamfer or a sharp edge where they meet, then meshed so that sharp edges stay sharp.
  - [lettering.ts](packages/webgpu/src/lettering.ts) writes on a part at a true size in metres, as a picture laid over it or as relief raised from its surface.
  - [textures.ts](packages/webgpu/src/textures.ts) generates textures such as a carbon weave, and [materials.ts](packages/webgpu/src/materials.ts) the materials that wear them.
  - [shaders.ts](packages/webgpu/src/shaders.ts) leaves out of a material's shader what the material never calls (`prune`), which is nearly half of it. The browser reads a new shader on the thread it draws the page with, so on a first visit each one holds the page's own animations up for half as long.
- **The test** is the page at `/wheel`, which the landing page links to: a centre-lock race wheel on its upright, seen from all the way round, built from these parts and no model file. It has a carbon fibre rim, a track tyre with a cut tread and a lettered sidewall whose bead sits behind the rim's lip, and a drilled brake disc under a six-piston caliper with its pins, springs, bleed nipples and pipe, fed by a braided line from the machined upright. While the wheel is built, which takes a few seconds, the page says what it is doing. The line under the wheel then says the level the tuner holds, and what it measured in the last second the wheel was drawn through: a picture that stands still is not drawn again. Buttons play the wheel apart, down to its bolts, and back together. A GPU with nothing to draw slows down, so from a picture that stood still the wheel sets off once a few frames have come on time, within half a second, and a pointer or the keyboard's focus coming to the buttons has those frames drawn ahead of the press. It sets off, turns back and stops gently, and until the visitor reaches for the camera, the camera turns to stand beside the wheel as it comes apart, where no piece hides another.
  - Drawing it needs a GPU, which the browser of the e2e tests is not given. So that is checked in the installed Chrome, which has one: by eye, and with the scripts in [e2e/wheel](e2e/wheel), which open the page that `pnpm dev` serves. [views.ts](e2e/wheel/views.ts) saves pictures of the wheel from nine fixed views, [compare.ts](e2e/wheel/compare.ts) compares two sets of them to the pixel, and [play.ts](e2e/wheel/play.ts) plays the wheel apart and back together, and says how each play's frames came.
  - It is drawn in Chrome, and in Firefox where Firefox is given the GPU. Safari has not been tried.
  - [e2e/wheel.spec.ts](e2e/wheel.spec.ts) holds to the other half: a visitor who can't be shown the wheel is told why, and is sent none of the engine.

## Accessibility

The target is WCAG 2.2 at levels A, AA and AAA. Three things enforce it:

- **`pnpm check`** fails on any of Svelte's accessibility warnings. It also runs [scripts/check-contrast.ts](apps/web/scripts/check-contrast.ts), which checks both themes and fails if:
  - any token is outside the Display P3 gamut;
  - any token is in no contrast pair;
  - any text pair is below 7:1, or any non-text pair is below 3:1. Each hue is tested as the accent: as text on the page, and as a fill under text.
- **The e2e tests** run axe-core in both themes and in every hue, with every WCAG A, AA and AAA rule, plus best practices. They also work every control from the keyboard, in reading order.
- **The base styles** provide:
  - a 3px focus ring;
  - reduced motion when the user asks for it (nothing on the landing page then moves);
  - a switch in the header that pauses every scene, and works without JavaScript;
  - 44px targets;
  - a skip link;
  - a sticky header that is opaque, and that anchors and focused elements stop below;
  - button outlines in forced-colors mode.

Automated checks catch only part of WCAG. Screen reader and zoom testing are still manual.
