# Handoff: the race wheel at `/wheel`

This is where the wheel stands and what is left to do on it. It is written for whoever picks the work up next and has not seen the conversations that produced it.

## What it is and how to see it

A procedural race wheel (carbon rim, track tyre, drilled disc, six-piston caliper and its brake line, machined upright), drawn with Babylon.js 9.39 on WebGPU only. It exists to test the helpers in `apps/web/src/lib/webgpu`.

- The page is `apps/web/src/routes/wheel`. Run `pnpm dev` in `apps/web` and open `/wheel` in a browser that has WebGPU. A loading screen names each step while the wheel is built. Then the camera goes once round the wheel every 24 seconds, until the visitor takes hold of it.
- The landing page links to it from its section on the Babylon.js helpers (`#scenes`).
- A dev server that was running while Babylon was upgraded from 9.38.1 to 9.39.0 fails with `createMultipleRenderTarget is not a function`: its dependency cache holds both versions. Restart it.

## State of the code

The first version is committed (`f5aed5d`). A second pass, to make the wheel fit to present, is on the branch `polish-the-wheel`, which is not yet merged into `main`.

- Changed in `apps/web/src/lib/webgpu`: `effects.ts`, `environment.ts`, `materials.ts`, `quality.ts`, `sculpt.ts`, `tuner.ts`.
- Changed in `apps/web/src/routes/wheel`: `+page.svelte`, `brake.ts`, `parts.ts`, `rim.ts`, `stage.ts`, `tyre.ts`.
- Changed: `README.md`, and this file.

### What the second pass did

- **Lighting.** A second softbox and a second shadowed lamp stand behind the wheel, opposite the key, so the disc's back and the upright are lit from behind and nothing shines through the brake. A lamp puts no highlight on lacquer, which mirrors the softboxes already. The floor is brightest under the wheel and falls away into the dark. The rubber is darker and its sidewall smoother.
- **Detail.** The upright is a machined part: arms milled in levels with pockets, eyes for the suspension's joints with nuts and washers, and the screws that hold the bearing. A braided line runs from a union on the upright to a banjo on the caliper. The disc's holes are countersunk and its faces show the bands the pads sweep. Bolt heads have turned corners. The axle's end is stepped, threaded and drilled. Only the outer sidewall carries the week the tyre was made.
- **The mesher** (`sculpt.ts`). A crossing is narrowed onto the surface where it was placed by a straight line, and an edge vertex takes the normal that agrees with its triangle's own facing where it sampled the solid nearby. Chamfers that came out ragged at medium and low detail are now clean.
- **Loading.** `showWheel` tells the page each step as it begins and resolves once the first picture is on the canvas. The page hangs a curtain over the stage until then.
- **Level changes after loading**, which looked like the page reloading:
  - A level that fails before it has held for a second is never climbed to again, on the way down as on the way up.
  - A step up to the next tier asks for two thirds of a frame's time to spare, not half.
  - Only the key lamp's shadow hardens at contact, and every shadow map is drawn once, since nothing under the lamps moves. High detail took the GPU 6.6 ms a frame with one shadowed lamp, 13.5 ms when the second was added, and takes 8.2 ms now.
- **Two faults found on the way.** Shadow casters were set back along their normals, which parted the two sides of every hard edge and let streaks of light through the tyre onto the floor, plain to see at medium and low detail. And the camera's tween, killed while it waited for new effects, set off again when they were ready.

### What passed on the last run, after the final change

- `pnpm check` and `pnpm build` in `apps/web`.
- `e2e/wheel.spec.ts`, 2 tests, against the production build served by `node build` on another port: port 3000 was taken on this machine. Both only test what a browser without WebGPU is told. No automated test draws the wheel. The Docker stack and the rest of the e2e suite were not run.
- axe, run by a throwaway script in system Chrome against the production build: no violations with the loading screen up, and none with the wheel drawn.
- By eye, in headless Chrome on an integrated AMD Radeon 890M, at 1440×900:
  - Opening view, views from behind along the camera's path, close-ups of the caliper, the upright and the brake line, at high detail.
  - The floor shadow and the tread at all four tiers.
  - Windows of 600×900 and 390×844.
  - For a visitor who asks for less motion: the loading screen's mark does not turn and the camera does not move.
- GPU time a frame by tier, at pixel ratio 1: low 1.6 ms, medium 2.8 ms, high 8.2 ms, ultra 18 to 20 ms.
- The production build, loaded with nothing else on the GPU, at pixel ratio 1: one page load, the first picture after about 6 seconds, and high detail at 100% resolution from that picture on, with no change of level in 45 seconds.
- The dev server at pixel ratio 2 (2880×1800), with nothing else on the GPU: high detail at 100%, then at 80% after 2 seconds, then medium detail at 100% after 6, which it held to the end of a 40 second run.

## Left to do

### What can be seen

1. **From behind and close in, the inside of the barrel is pale all the way round.** It is the front softbox mirrored in the lacquer at a grazing angle, where any lacquer is a mirror, and it is what a real barrel would show through the spokes. Along the camera's own path it is a crescent and reads well. If it is to be dimmed, `environmentIntensity` on the `barrel carbon` material does it, and dims the lip in the front view with it.
2. **On a display too fine for the GPU, the level still steps down in the first seconds**, as in the pixel ratio 2 figures above. Each step is needed, and no step blanks the picture. The probe (`hardware.ts`) starts every AMD, Nvidia and Apple GPU at high detail and full resolution, whatever the size of the canvas, and cannot tell an integrated GPU from a discrete one.
   - Tried and taken out: finding the level behind the loading screen, by judging a quarter of a second at a time until a level held. The GPU's time for a frame read lower while the canvas was covered than once it was shown (7 to 12 ms against 15 to 16 ms, with a second browser on the GPU), so the wheel was shown at a level it then had to leave.
3. **The ultra tier costs more than twice the high tier**, nearly all of it for sampling a 4096 texel shadow map with contact hardening: 10 ms on the 890M. 32 samples of ambient occlusion against 16 cost nothing that could be measured.

### Detail that was never built

- Orange-peel texture in the caliper's paint.

### Not checked

- No GPU other than the Radeon 890M, and no browser other than Chrome.
- The Docker stack, and the e2e suite other than `wheel.spec.ts`.
- How the tuner settles at pixel ratios 1.5 and 2 on the final build. The last runs of those were made while another browser was drawing on the same GPU, and say nothing of a machine left alone.
- `sculpt.ts` has no automated test. Its changes were measured in a throwaway harness, at all four cell sizes, and looked at on the wheel.
- The first handoff said the back lamp lifts the far shoulder of the tread in the opening view. The lighting has changed since, and this was not measured again.

## What will catch you out

- **Babylon's `RawTexture` clamps at its edges by default.** `dataTexture` in `textures.ts` sets it to tile. A texture that must not tile has to be set back, as the centre cap's and the floor's are.
- **In Babylon's PBR materials a light's `specular` colour does nothing.** A lamp cannot be made to light without highlights. `specularIntensity` on the material can, which is how lacquer is kept clear of them (`materials.ts`).
- **Rubber is nearly black** (albedo 0.022), so the lamps are bright (5 and 4), and bare metal that faces one is close to white.
- **The floor takes little from the room** (`environmentIntensity` 0.15, in `stage.ts`). A floor that mirrored the softboxes as the wheel does would be grey to the horizon.
- **Shadow maps are drawn once**, when the first whole frame is on stage (`effects.ts`). Anything that is made to move under the lamps will leave its shadow behind until its map's `refreshRate` is set back.
- **Don't give the shadows a `normalBias`.** Every hard edge has two vertices with two normals, and the bias pulls them apart.
- **A sculpted feature smaller than about one cell comes out ragged**, and so does a land narrower than a cell between two edges. Cell sizes are in `quality.ts`. The chamfers are 4.5 mm for that reason.
- **A fillet from `join` swells every face within its reach**, flat ones too. A machined part is better made as levels: outlines filleted in plan, each cut to its height with `chamfer`, and the levels joined sharply with `Math.min`, as the upright is.
- **Building the wheel holds the main thread for about a second at a time.** On the loading screen only what the compositor can move alone (a CSS rotation, a transition of `transform`) keeps moving, and each step waits for a paint before it starts.
- **A gsap tween killed while it is paused runs again when it is unpaused.** `stage.ts` forgets the camera's tween when it kills it.
- **The site's Tailwind theme has no `white` or `black`.** The loading screen's colours are its own, in the page's style block.
- **Playwright's own Chromium has no GPU.** To see the wheel from a script, launch system Chrome (`channel: 'chrome'`), headless. Two such browsers drawing at once share the GPU, and each one's tuner then measures the other. Dragging turns the camera about 0.01 radians a pixel: from the opening view, 246 pixels to the right is straight behind and 68 to the left is straight in front.
- `CLAUDE.md` at the root of the repository sets the rules for all work here.
