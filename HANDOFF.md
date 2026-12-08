# Handoff: the race wheel at `/wheel`

This is where the wheel stands and what is left to do on it. It is written for whoever picks the work up next and has not seen the conversation that produced it.

## What it is and how to see it

A procedural race wheel (carbon rim, track tyre, drilled disc, six-piston caliper, upright), drawn with Babylon.js 9.39 on WebGPU only. It exists to test the helpers in `apps/web/src/lib/webgpu`.

- The page is `apps/web/src/routes/wheel`. Run `pnpm dev` in `apps/web` and open `/wheel` in a browser that has WebGPU. The camera goes once round the wheel every 24 seconds.
- The landing page links to it from its section on the Babylon.js helpers (`#scenes`).
- A dev server that was running while Babylon was upgraded from 9.38.1 to 9.39.0 fails with `createMultipleRenderTarget is not a function`: its dependency cache holds both versions. Restart it.

## State of the code

Nothing is committed. Everything is uncommitted work on `main`: branch before committing.

- New: `apps/web/src/lib/webgpu/`, `apps/web/src/routes/wheel/`, `e2e/wheel.spec.ts`.
- Changed: `README.md`, `apps/web/package.json`, `pnpm-lock.yaml`, `apps/web/src/routes/+page.svelte`.

What passed on the last run, after the final change:

- `pnpm check` and `pnpm build` in `apps/web`.
- `e2e/wheel.spec.ts`, 2 tests. Both only test what a browser without WebGPU is told. No automated test draws the wheel.
- By eye, on the production build, in headless Chrome on an integrated AMD Radeon 890M: opening view, back view, caliper close-up.
- Settled at high detail, 100% resolution: 8.7 ms a frame, 6.6 ms of it on the GPU.

## Left to do

### Faults that can be seen

1. **Bare metal is dark from behind.** The back face of the disc and the upright are lit only by the room. The lamp behind the wheel (`back` in `stage.ts`) is kept to rubber and paint because it casts no shadows. Two trials that lit the metal both failed:
   - Lamp low behind, on every part: the upright flares to white seen from straight behind and low.
   - Lamp high behind (`0, -1, -1`), on every part: the back looks good, but in the opening view it shines through the brake onto the inside of the barrel, the hub and the caliper.

   The fix that has not been tried is a shadow map for the back lamp. Shadows are made in `createEffects` (`lib/webgpu/effects.ts`) for the key only. With shadows the lamp could be raised and allowed onto metal. It costs a second shadow pass.
2. **A small glint on the caliper's lacquer** near its upper lug, seen from dead straight behind and low.
3. **The inner sidewall's lettering reads flatter than the outer's.** The back lamp is nearly level with the axle, so it lights the raised letters head-on.
4. **The back lamp lifts the far shoulder of the tread slightly in the opening view** (10 to 16 levels out of 255). It reads as light coming round from behind. Judge whether to keep it.
5. **The caliper's upper lug has a ragged edge at medium detail** (3 mm sculpting cells), seen close from behind.
6. **The upright is plain**: four arms and a hexagon for a hub nut, sculpted at twice the caliper's cell size. It was built to carry the caliper, not to be looked at.
7. **From behind, the lacquered inside of the barrel shows a broad pale sheen** that may be too bright. Not looked into.

### Detail that was never built

- A brake hose to the caliper.
- Countersinks on the disc's drilled holes.
- Orange-peel texture in the caliper's paint.
- The inner sidewall repeats everything on the outer one except the side marking. A real tyre carries its full DOT code on one side only.

### Not checked

- The accessibility (axe) test has not been run since the caliper, tyre and lighting were last changed.
- GPU time at low, medium and ultra has not been measured since the second sidewall texture and the back lamp were added. The earlier figures were 1.2 ms, 2.3 ms and 18.6 ms.
- Time to build the whole wheel has never been measured. The second sidewall texture adds to it.
- Tall and narrow windows (600×900, 390×844) have not been looked at since the last changes. The camera code was not touched.
- No GPU other than the Radeon 890M, and no browser other than Chrome.

## What will catch you out

- **Babylon's `RawTexture` clamps at its edges by default.** `dataTexture` in `textures.ts` sets it to tile. A texture that must not tile has to be set back, as the centre cap's is.
- **In Babylon's PBR materials a light's `specular` colour does nothing.** A lamp cannot be made to light without highlights.
- **Rubber is nearly black** (albedo 0.033), so a lamp needs an intensity near 3 to show it, and that same lamp blows out bare metal.
- **A softbox added behind in the environment greys the floor in the front view** (38 to 74 out of 255 for one of radiance 8) and still leaves the back sidewall dark. The environment is in `lib/webgpu/environment.ts`.
- **A sculpted feature smaller than about one cell comes out ragged.** Cell sizes are in `quality.ts`; the caliper's chamfers are 4.5 mm for that reason.
- **Playwright's own Chromium has no GPU.** To see the wheel from a script, launch system Chrome (`channel: 'chrome'`), headless. Dragging turns the camera about 0.01 radians a pixel: from the opening view, 246 pixels to the right is straight behind and 68 to the left is straight in front.
- `CLAUDE.md` at the root of the repository sets the rules for all work here.
