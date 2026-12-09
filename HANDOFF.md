# Handoff: the race wheel at `/wheel`

This is where the wheel stands and what is left to do on it. It is written for whoever picks the work up next and has not seen the conversations that produced it.

## What it is and how to see it

A procedural race wheel (carbon rim, track tyre, drilled disc, six-piston caliper and its brake line, machined upright), drawn with Babylon.js 9.39 on WebGPU only. It exists to test the helpers in `apps/web/src/lib/webgpu`.

- The page is `apps/web/src/routes/wheel`. Run `pnpm dev` in `apps/web` and open `/wheel` in a browser that has WebGPU. A loading screen names each step while the wheel is built. Then the camera goes once round the wheel every 24 seconds, until the visitor takes hold of it.
- The landing page links to it from its section on the Babylon.js helpers (`#scenes`).
- A dev server that was running while Babylon was upgraded from 9.38.1 to 9.39.0 fails with `createMultipleRenderTarget is not a function`: its dependency cache holds both versions. Restart it.

## State of the code

Three passes are committed on `main`: the first version (`f5aed5d`), a second that made the wheel fit to present (`20482d2`), and a third, for detail, which is the commit after `d9e1cd1`.

- The third pass changed, in `apps/web/src/lib/webgpu`: `effects.ts`, `geometry.ts`, `materials.ts`, `sculpt.ts`, `textures.ts`, `tuner.ts`.
- In `apps/web/src/routes/wheel` it split `brake.ts`, which now only puts the brake together, into `disc.ts`, `caliper.ts`, `upright.ts` and `line.ts`. It rewrote `parts.ts`, and changed `rim.ts`, `wheel.ts` and a comment in `stage.ts`.
- Changed: this file.

### What the second pass did

- **Lighting.** A second softbox and a second shadowed lamp stand behind the wheel, opposite the key, so the disc's back and the upright are lit from behind and nothing shines through the brake. A lamp puts no highlight on lacquer, which mirrors the softboxes already. The floor is brightest under the wheel and falls away into the dark. The rubber is darker and its sidewall smoother.
- **Detail.** The upright is a machined part: arms milled in levels with pockets, eyes for the suspension's joints with nuts and washers, and the screws that hold the bearing. A braided line runs from a union on the upright to a banjo on the caliper. The disc's holes are countersunk and its faces show the bands the pads sweep. Bolt heads have turned corners. The axle's end is stepped, threaded and drilled. Only the outer sidewall carries the week the tyre was made.
- **The mesher** (`sculpt.ts`). A crossing is narrowed onto the surface where it was placed by a straight line, and an edge vertex takes the normal that agrees with its triangle's own facing where it sampled the solid nearby. Chamfers that came out ragged at medium and low detail are now clean.
- **Loading.** `showWheel` tells the page each step as it begins and resolves once the first picture is on the canvas. The page hangs a curtain over the stage until then.
- **Level changes after loading**, which looked like the page reloading:
  - A level that fails before it has held for a second is never climbed to again, on the way down as on the way up.
  - A step up to the next tier asks for two thirds of a frame's time to spare, not half.
  - Only the key lamp's shadow hardens at contact, and every shadow map is drawn once, since nothing under the lamps moves. High detail took the GPU 6.6 ms a frame with one shadowed lamp, 13.5 ms when the second was added, and 8.2 ms after this.
- **Two faults found on the way.** Shadow casters were set back along their normals, which parted the two sides of every hard edge and let streaks of light through the tyre onto the floor, plain to see at medium and low detail. And the camera's tween, killed while it waited for new effects, set off again when they were ready.

### What the third pass did

It was asked for because the small parts still looked like a toy's: the caliper most of all, then its nuts and its line, then the rim's hardware.

- **Why they did.** Every small part was one bright steel, and a lamp's highlight lay over each as a white haze that flattened it. Bolts were plain prisms that stood on nothing. The caliper was a slab.
- **Finishes** (`parts.ts`). There are seven where there was one steel: stainless, zinc plate, black oxide, titanium, copper, black anodising and rubber. Bare metal now takes no highlight from a lamp, as lacquer already took none (`materials.ts`): it mirrors the room, and that is what gives it form.
- **A kit of fasteners** (`parts.ts`), each built about the z axis, standing on z = 0: hexagon and twelve-point heads with turned corners and a forged dimple, flanged heads, socket cap screws and button screws with countersunk sockets, nuts, washers, threads and threaded ends, and a tube along a path.
- **The caliper** (`caliper.ts`). The casting has a raised crown over each of its six bores, in three sizes, a band along its outer edge, small chamfers, and ears for its bolts. It is sculpted finer than the upright is. Its paint has orange peel. The maker's name is printed on the outer band, and the foundry's marks stand out of the inner one under the paint. Each outer bore has a titanium cap with a socket. The pad pins have button heads in front and nuts on threads behind. The mounting bolts are titanium twelve-points on washers. The bleed screws have rubber caps. The pipe between the halves now goes round the disc's edge: it used to pass through the disc.
- **The brake line** (`line.ts`). A banjo sculpted with its neck, a copper seal either side of it and a titanium bolt through it. Sleeves crimped in two bands. A finer braid of flat bands of wire. On the upright, a bracket bent from sheet under one of the bearing's screws, and a union of five parts through it.
- **The upright** (`upright.ts`). A plated ring holds the bearing, under six black cap screws. Each joint has a stainless washer, a plated nut and the threaded end of its stud.
- **The disc** (`disc.ts`). The bell is a hat with a flat brim, held to the disc by ten titanium cap screws on washers. The bobbins it had stood on a cone.
- **The rim** (`rim.ts`).
  - The spokes used to stop 8 mm short of the barrel, with open ends. Each now levels off over its last tenth and runs on into the barrel.
  - The centre-lock nut has twelve flutes milled round its side and twelve slots across its face.
  - The axle's end has a thread, a washer and a nut.
  - The valve is a rubber seat, a nut, a threaded stem and a knurled cap.
  - The bore of the barrel is a part of its own, which mirrors a third as much of the room as the flanges do. That settles the pale barrel the last handoff left open.
- **Seats** (`effects.ts`). Ambient occlusion is set to the size of a bolt head: a radius of 2 cm, and shading from 1 mm of depth. Each part now darkens the seat it stands on, and reads as a part of its own. At its old settings nothing under 2 cm deep was shaded at all.
- **The mesher** (`sculpt.ts`) lays texture coordinates over a part as over a box, a triangle at a time. Given a point at a time, the paint's peel was smeared across every triangle that lay between two sides.
- **`lattice`** (`geometry.ts`). Where its rows close to a point, as a bolt head's rings do at its middle, the point had no tangent, and brushed metal showed a white dot there. It takes its neighbour's.
- **The ultra tier** cost more than twice the high tier, and now costs a tenth more. Nearly all of it was the key lamp's shadow, which hardens at contact, read from a map of 4096. That one map is held to 2048 and the shadow looks the same.
- **The tuner** (`tuner.ts`) starts a level lower for each time the canvas has twice the pixels of an ordinary one. At pixel ratios 1.5 and 2 it used to start too high and step down once or twice in the first seconds. It now starts where it used to end, and holds.

### What passed on the last run

- `pnpm check` and `pnpm build` in `apps/web`, after the final change. No unused import or local, by `tsc --noUnusedLocals`.
- `pnpm test:e2e`, the whole suite against the Docker stack rebuilt from the working tree, before a last change to one comment: 76 passed and 1 failed. The failure is not the wheel's, and is in the last commit too (see below). No automated test draws the wheel.
- By eye, in headless Chrome on an integrated AMD Radeon 890M, at 1440×900:
  - At all four tiers: the opening view, the closest a visitor gets from behind, and the caliper from in front.
  - At high detail, closer than a visitor gets: the caliper from both sides, its lug, the banjo, the line, the union, the hub, the valve, the bell, a joint of the upright, and the ends of the spokes from three sides.
- GPU time a frame by tier, at pixel ratio 1 in the opening view: low 1.6 ms, medium 3.1 ms, high 8.3 to 9.4 ms, ultra 9.2 to 10.4 ms.
- The cost of this pass, at high detail, each view timed in the last commit and then in this pass: the opening view 8.9 against 9.3 ms, straight behind 11.4 against 11.8 ms, the closest view from behind 10.7 against 11.8 ms, the closest from in front 9.2 against 10.4 ms.
- The production build, at pixel ratio 1: the first picture after about 8 seconds, where it was 6, and high detail at 100% resolution from that picture on, with no change of level in 40 seconds. At pixel ratio 2: medium detail at 100% from the first picture, with no change in 30 seconds.
- The dev server, for 24 seconds from the first picture: high at 100% at pixel ratio 1, high at 80% at 1.5, and medium at 100% at 2, each with no change of level.
- The back lamp adds nothing to the far shoulder of the tread in the opening view: its brightness is 48.3 of 255 with the lamp and 48.2 without. The first handoff said it lifted it.

## Left to do

### Asked for next

The owner asked for these three after the third pass, and then asked that they be left for whoever comes next. Nothing in the code was changed for them. They also asked that the work be committed and pushed when it is done.

1. **Draw the wheel on the RTX 4060.** The owner's laptop has an NVIDIA GeForce RTX 4060 as well as the Radeon 890M, and their Chrome (158) draws the wheel on the Radeon: the line under the wheel says `amd rdna-3`. Every figure in this file was measured on the Radeon for the same reason. What was found before the work was stopped:
   - The code already asks for the fastest GPU (`ADAPTER` in `hardware.ts`, which the probe and the engine both use). Chrome on Windows ignores the ask and says so in the console: "The powerPreference option is currently ignored when calling requestAdapter() on Windows. See https://crbug.com/369219127". Asked for a fast GPU, for a frugal one or for neither, it hands the page the Radeon.
   - Headless Chrome started with `--force_high_performance_gpu` hands the page `nvidia lovelace` for all three. Started with `--use-webgpu-power-preference=force-high-performance`, it hands back no adapter at all.
   - Windows holds no GPU preference for `chrome.exe` on this machine. Giving it one (Settings, System, Display, Graphics) was not tried, and neither was Chrome's own flags page.
   - As far as the last agent knows, WebGPU gives a page no other way to choose a GPU, so this may not be the code's to fix. That was not confirmed.
   - The wheel has never been drawn on the 4060. Where the tuner settles there, and whether anything is drawn differently, is not known.
2. **The loading screen's spinner is choppy, and "needs to be buttery smooth".** It is the light that goes round the tyre in `+page.svelte`: an SVG turned by a CSS animation of `transform`, chosen because the browser can carry that on while the page is held still, as building the wheel holds it for about a second at a time. Why it is choppy all the same was not measured. Two guesses of the last agent's, neither tested: the animation is not in fact carried on off the main thread, or the GPU's own process, which draws the page as well as the wheel, is held up by the wheel's textures and shaders.
3. **Another pass for "super fine details that may have been missed".** The owner's eye is sharp. Their complaints so far have been small parts that look like a toy's, and parts that read as one piece with what they stand on. Known and not done: the fringe on the tread's slots (below). Thought of in the third pass and not built: markings on the heads of the bolts, a label on the brake hose, and more to see on the upright, which is dark and plain.

### What can be seen

1. **The wheel takes about 8 seconds to its first picture**, 2 more than before this pass. The caliper's casting is the costliest step: 0.8 seconds at high detail, cut at 0.6 of the tier's cell so that its crowns are round. The new parts and their textures are the rest.
2. **Close in, the walls of the tread's slots show a light, ragged fringe.** It was seen in this pass and not looked into.
3. **A machine with a fast GPU and a fine display now starts a level or two low** and climbs in its first seconds. Its parts are still built at the probe's tier, so nothing is lost once it has climbed. The probe cannot tell such a machine from an integrated GPU, and a start that is too low is drawn smoothly while one that is too high is not.

### Found, and not the wheel's

- **`landing.spec.ts`, "the page stays inside its performance budget", fails.** The landing page is sent 46,801 bytes of script against a budget of 46,080. The last commit sends 46,793, so it failed before this pass. This pass adds 8 bytes, to the list of the app's routes.
- `README.md` says of the helpers that "No page of the site uses it yet", three paragraphs above its account of the wheel.

### Not checked

- No GPU other than the Radeon 890M, and no browser other than Chrome.
- The tuner's start on a canvas of many pixels was measured on this one GPU. The size it calls ordinary (`ORDINARY` in `tuner.ts`) was set from those measurements.
- `sculpt.ts` and `geometry.ts` have no automated test. Their changes were looked at on the wheel, at all four tiers.
- axe was not run again. Nothing on the page outside the canvas changed.
- The times above were taken with the owner's own dev server and browser open on the same machine. Each pair that is compared was taken one after the other, so the comparison holds better than the figures do.

## What will catch you out

- **Babylon's `RawTexture` clamps at its edges by default.** `dataTexture` in `textures.ts` sets it to tile. A texture that must not tile has to be set back, as the centre cap's and the floor's are.
- **In Babylon's PBR materials a light's `specular` colour does nothing.** A lamp cannot be made to light without highlights. `specularIntensity` on the material can, which is how lacquer is kept clear of them (`materials.ts`).
- **Rubber is nearly black** (albedo 0.022), so the lamps are bright (5 and 4).
- **Bare metal and lacquer take no highlight from a lamp** (`materials.ts`), and a metal takes no other light from one, so no lamp's shadow falls on bare metal. It is lit by the room, and shaded by ambient occlusion. A third of the highlight was tried: it brought the haze back and no shadow that could be seen.
- **Ambient occlusion shades nothing shallower than its `epsilon`**, which Babylon starts at 2 cm (`effects.ts`). At 1 mm, with a radius of 2 cm, it shades seats and nothing further apart than that. The low tier has none.
- **The shadow that hardens at contact reads its map many times a pixel.** On a map of 4096 it cost 12.5 ms a frame on the 890M, against 2.9 ms on one of 2048. `effects.ts` holds that map to 2048.
- **The tuner starts lower on a canvas of many pixels**, but the parts are built once, at the probe's tier (`stage.ts`). Only the effects and the resolution follow the tuner.
- **Fasteners are built about the z axis, standing on z = 0** (`parts.ts`), then turned with `aim` or a rotation and moved. A ring of one may be at radius 0, to close it.
- **A sculpted part's texture coordinates are laid over it as over a box** (`tile` in `sculpt.ts`), which suits a finish that runs no one way. Where two sides of the box meet, the pattern doesn't.
- **The floor takes little from the room** (`environmentIntensity` 0.15, in `stage.ts`). A floor that mirrored the softboxes as the wheel does would be grey to the horizon.
- **Shadow maps are drawn once**, when the first whole frame is on stage (`effects.ts`). Anything that is made to move under the lamps will leave its shadow behind until its map's `refreshRate` is set back.
- **Don't give the shadows a `normalBias`.** Every hard edge has two vertices with two normals, and the bias pulls them apart.
- **A sculpted feature smaller than about one cell comes out ragged**, and so does a land narrower than a cell between two edges. Cell sizes are in `quality.ts`. The upright's chamfers are 4.5 mm for that reason. The caliper and the line's fittings are cut at a fraction of the tier's cell, so theirs can be smaller.
- **A fillet from `join` swells every face within its reach**, flat ones too. A machined part is better made as levels: outlines filleted in plan, each cut to its height with `chamfer`, and the levels joined sharply with `Math.min`, as the upright is.
- **Building the wheel holds the main thread for about a second at a time.** On the loading screen only what the compositor can move alone (a CSS rotation, a transition of `transform`) keeps moving, and each step waits for a paint before it starts.
- **A gsap tween killed while it is paused runs again when it is unpaused.** `stage.ts` forgets the camera's tween when it kills it.
- **The site's Tailwind theme has no `white` or `black`.** The loading screen's colours are its own, in the page's style block.
- **Playwright's own Chromium has no GPU.** To see the wheel from a script, launch system Chrome (`channel: 'chrome'`), headless. It draws on the Radeon. Started with `--force_high_performance_gpu` it was handed the 4060, but the wheel was not drawn that way. Two such browsers drawing at once share the GPU, and each one's tuner then measures the other. A visitor comes no nearer than 0.45 m from the wheel's centre, and cannot move the camera's target, so a closer look at a part means setting `camera.lowerRadiusLimit` and `camera.target` from the script. Dragging turns the camera about 0.01 radians a pixel: from the opening view, 246 pixels to the right is straight behind and 68 to the left is straight in front.
- `CLAUDE.md` at the root of the repository sets the rules for all work here.
