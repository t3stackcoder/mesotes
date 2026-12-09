# Handoff: the race wheel at `/wheel`

This is where the wheel stands and what is left to do on it. It is written for whoever picks the work up next and has not seen the conversations that produced it.

## What it is and how to see it

A procedural race wheel (carbon rim, track tyre, drilled disc, six-piston caliper and its brake line, machined upright, and the stub axle it turns on), drawn with Babylon.js 9.39 on WebGPU only. It exists to test the helpers in `apps/web/src/lib/webgpu`.

- The page is `apps/web/src/routes/wheel`. Run `pnpm dev` in `apps/web` and open `/wheel` in a browser that has WebGPU. A loading screen names each step while the wheel is built. Then the camera goes once round the wheel every 24 seconds, until the visitor takes hold of it.
- A toolbar in the upper right corner of the scene has one slider, "Exploded view". At 0 the wheel is whole. As it is moved, the wheel comes apart along its axle into every part that unbolts.
- The landing page links to it from the last of its sections on what a visitor gets (`#detail`).
- A dev server that was running while Babylon was upgraded from 9.38.1 to 9.39.0 fails with `createMultipleRenderTarget is not a function`: its dependency cache holds both versions. Restart it.

## State of the code

Four passes are committed on `main`: the first version (`f5aed5d`), a second that made the wheel fit to present (`20482d2`), a third, for detail (`4658b6b`), and a fourth (`c4d5f1d`). The fourth did the three things the owner asked for after the third: finer detail still, a loading screen whose light turns smoothly, and the wheel drawn on the RTX 4060.

- The fourth pass changed, in `apps/web/src/lib/webgpu`: `effects.ts`, `geometry.ts`, `textures.ts`.
- In `apps/web/src/routes/wheel`: `caliper.ts`, `disc.ts`, `line.ts`, `parts.ts`, `rim.ts`, `stage.ts`, `tyre.ts`, `upright.ts`.
- Changed: this file.
- The commit after the fourth pass has two things the owner asked for once they had looked at it:
  - `+page.svelte` in `apps/web/src/routes/wheel`, where the loading screen's light became a `div`.
  - The landing page, `apps/web/src/routes/+page.svelte`, and a new scene for it, `apps/web/src/lib/scenes/Detail.svelte`. The owner disliked the card that named Babylon.js and listed six things the helpers do. That section is now the seventh of the page's benefits, in the same shape as the other six: a heading ("Detail down to the last bolt."), a paragraph on detail and on what each machine's GPU can draw in time, the link to the wheel, and a scene. Babylon.js is named once, in the small line under the link. The owner looked at it and called it a huge change for the better.
  - This file's account of both.
  - Checked with these changes: `pnpm check`, the new section by eye in light and dark, wide and narrow, and at four moments of its scene, and `pnpm test:e2e`, with 76 passed and the same 1 failed. The whole suite ran before the scene's loops were written out. After that only `landing.spec.ts` ran again: 27 passed, and the same 1 failed.

**A fifth pass is on `main` too** (`88213df`). It did the four things asked for by `WHEEL-REALISM.html`: a report on how real the wheel looks, with pictures of it taken on the RTX 4060. That file is at the root of the owner's working copy and is not in the repository. It is 2 MB, and nobody asked for it to be added.

- The fifth pass changed, in `apps/web/src/lib/webgpu`: `environment.ts`, `geometry.ts`, `materials.ts`.
- In `apps/web/src/routes/wheel`: `disc.ts`, `rim.ts`, `stage.ts`, `tyre.ts`.
- Changed: this file.

**A sixth change is on `main` too**, in the commit after `8fc308f`. The owner marked, on a picture taken from behind, five fasteners that did not look as real as the caliper's bolts and the banjo's: the nuts on the upright's three joints and on the two pad pins. They asked that these match the others, with lettering where it belongs, and the same for what is on the other side.

- It changed, in `apps/web/src/routes/wheel`: `caliper.ts`, `parts.ts`, `upright.ts`.
- Changed: this file.

**A seventh pass is on `main` too**, in the commit after `2e3f669`. It did what `EXPLODED-VIEW-PLAN.md` asks for: a slider that takes the wheel apart, and a real hub and stub axle for it to come apart from. That file is at the root of the owner's working copy and is not in the repository.

- The seventh pass changed, in `apps/web/src/lib/webgpu`: `effects.ts`, `geometry.ts`.
- In `apps/web/src/routes/wheel`: `+page.svelte`, `brake.ts`, `caliper.ts`, `disc.ts`, `line.ts`, `parts.ts`, `rim.ts`, `stage.ts`, `tyre.ts`, `upright.ts`, `wheel.ts`.
- New: `axle.ts`, in `apps/web/src/routes/wheel`.
- Changed: this file, and `.gitignore`.
- The plan asks that pictures of every new part be kept for the owner to judge the work by. They are in `exploded-view-pairs`, at the root of the working copy, and are not in the repository: 260 MB of stills, which `.gitignore` keeps out at the owner's word. What is in that folder is under "What passed on the last run".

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

### What the fourth pass did

**Finer detail.** The owner asked that every part go under the knife once more. What was added is what a part carries once it has been made, fitted and checked.

- **Marks** (`stamped` in `parts.ts`). A band of small writing round a part, darker or paler than the metal, as a stamp or a laser leaves it. The caliper's mounting bolts carry their maker and alloy, the banjo bolt its thread, the bearing's screws their grade, each cap over a bore of the caliper its bore and torque, the axle's end its thread and its nut's torque, and the bell what the disc is and how thin it may wear.
- **Stripes of lacquer** (`witness`). Each fastener that is torqued has a yellow stripe from its head onto what it holds: the caliper's mounting bolts, the banjo bolt, the axle's nut, and the nuts on the upright's joints.
- **Lock nuts and seats** (`lockNut`, `spotFace`). The axle's nut, the joints' nuts and the pad pins' nuts are flanged lock nuts with twelve points. The paint is faced off the caliper under each cap, pin, nut and fitting, so that each seats on metal.
- **Tool marks** (`turned` and `milled` in `textures.ts`, `finishFor` in `parts.ts`). A turned part shows the lathe's lines, as close together on a small part as on a large one. The upright shows the passes of a mill, 0.6 mm apart, under its anodising.
- **The caliper** (`caliper.ts`). Under each cap of the outer half is the mouth of its bore. The inner half's crowns are as cast, and the middle one is faced for the banjo. A bleed screw has a shoulder, six flats and a nipple, and its rubber cap a rolled lip and a tab.
- **The upright** (`upright.ts`). The maker's plate is riveted to the back of the steering arm: the part's number, its alloy, its serial number, and a square code.
- **The brake line** (`line.ts`). A sleeve of black plastic is shrunk onto the hose near the union. It says on two sides what the hose is and when it was made.
- **The disc** (`disc.ts`). The bell is turned, and the washers under its screws are thinner.
- **The rim** (`rim.ts`). A clip of spring wire locks the centre-lock nut, with its ears in two of the nut's slots. Four steel weights of five grams are stuck inside the barrel on foam tape, each pressed with its weight. The maker's label is stuck there too: the rim's size, its load and pressure, its serial number, and bars.
- **The tyre** (`tyre.ts`). The light, ragged fringe on the walls of the tread's slots is gone. A wall had one row of vertices at its lip and one at its foot, and faded between them from the light of the tread's face to the dark of the slot. It now has a third row just under the lip, as dark as the foot. A slot's end is a steep wall 1.5 mm long, where it was a ramp of 6 mm that showed as pale facets.
- **`revolve`** (`geometry.ts`) closes the ends of a part turn only where its profile is closed. A part turn of an open profile is a patch with nothing behind it, which is how a label is laid inside the barrel (`patch` in `rim.ts`).
- **`lattice`** (`geometry.ts`) gives its mesh no openness unless one of its points has one. The parts are now drawn by 29 shaders, where they were drawn by 33.

**The loading screen's light.** It stopped and started, and the cause is now measured. A script traced Chrome while the wheel loaded: every frame the browser put on the screen, and what each of its threads did between two frames that came late.

- **The light was turned by the page, and stood still whenever the page was busy.** This was found after the fourth pass was committed, when the owner looked and said the light was still far too jerky. The light was an `svg` element with a CSS rotation. On a display that is scaled, as this laptop's is by 1.5, Chrome does not turn an `svg` element on the compositor: a trace shows `compositeFailed: 1024` on the animation, which is "transform-related property cannot be accelerated on target". So the page's main thread turned it, and it stood still for about a second while the caliper was built. `+page.svelte` now turns a `div` about the drawing, which the compositor turns at any scale.
- **The fourth pass said the animation was not at fault, and was wrong.** It measured in headless Chrome and in a window with a Playwright viewport. Both have a scale of 1, where Chrome does turn an `svg` element on the compositor. And it counted the frames Chrome showed, which went on being shown while the light in them stood still: the progress line is a `div`, and was moving. What follows about the GPU process is true of the frames, and is all that stops the light now.
- **One thread of Chrome's GPU process puts every frame on the screen, the page's own included, and it also does what WebGPU asks.** While it does, nothing is shown. Nearly all the stops in the frames were in "Compiling the shaders".
- **Shaders.** Babylon writes a part's shaders when the part is first asked whether it is ready, and `scene.whenReadyAsync()` asks every part in one go. The GPU process then read them in runs, and showed nothing for 60 to 170 ms at a time. `stage.ts` now asks the parts one at a time, and waits for a frame after each that needed new shaders. The process reads one part's shaders, shows a frame, and reads the next.
- **Pipelines.** A part's pipelines are compiled when it is first drawn, each on a thread of the GPU process, and Chrome gives that process the processor before it gives it to the page. Drawn all at once, the parts had 24 to 29 pipelines compiling on a machine with 24 threads. The page got no processor, Chrome judged it unresponsive (`ThrottleUnresponsiveClient` in the trace) and stopped asking it for frames, and the light stood still for half a second. `effects.ts` now takes the casters out of the frame when it goes off stage, and lets them back in after each frame, as many as there is room for: no more pipelines compile at once than half the machine's threads. It does so at a change of tier as at the first picture.
- **Chrome keeps what it compiles.** On a second visit it reads shaders and pipelines from its disk, and the light never stopped for longer than 0.1 seconds, before these changes as after them. What is described here is a first visit, or the first after the shaders change, which is what anyone working on the wheel sees each time.
- The figures are under "What passed on the last run", and what still stops the light is under "Left to do".

**The RTX 4060.** The wheel has now been drawn on it, in headless Chrome and in a window, both started with `--force_high_performance_gpu`.

- **It is drawn the same.** Ten views at high detail differ from the Radeon's by 0.3 to 2.2 of 255 a channel on average. Two loads on the Radeon differ by 0.1 to 1.8, since each load grains its metals afresh.
- **The tuner climbs to ultra and holds.** It starts at high detail, as the probe says, and is at ultra at 100% resolution within 12 seconds, where a frame takes the GPU 3.6 to 4.4 ms. The Radeon holds high detail, at 9.3 to 9.7 ms.
- **The first picture comes about a second later than on the Radeon**: 12.9, 10.9 and 9.7 seconds against 10.5, 10.5 and 9.9, taken in turn while the machine ran slowly. All of that second is before the wheel is built. Chrome takes 2 to 3 seconds to hand the page the 4060, and under one to hand it the Radeon.
- **The light stops as it does on the Radeon.**
- **The owner's own Chrome still draws on the Radeon**, and which GPU it uses is theirs to choose. See "Left to do".

### What the fifth pass did

The report names four changes, in the order of what each would gain, and gives a check for each. All four were made. The report's angles are used here as it gives them: 0° faces the spokes and 180° the upright, and a positive elevation looks down.

**The tyre stands on a footprint** (`tyre.ts`, `stage.ts`). The axle was one tyre's radius above the floor, so the tyre met the floor along a line and seemed to hover.

- The axle is 3 mm lower (`AXLE_HEIGHT`, which `stage.ts` now uses where it used `TYRE_RADIUS`). The wheel is off the car and carries its own weight, so the press is slight.
- Every point of the tread and of both sidewalls goes through `standing`. It lifts the tread's face onto the floor where it would be under it, which makes a flat 9 cm long, and it rounds the flat's edge over half a millimetre of height. A point down a groove is lifted as the face above it is, so the grooves keep their depth and are open at the ground. The sidewalls bow out by a millimetre each side at the middle of the footprint, by less toward its ends, and by nothing at the rim's lip.
- Both sidewalls are lattices. One was a turned profile and the other its copy turned over, and neither could have a flat at one place around it.
- The floor is darker under the tyre (`shadeUnderTyre` in `stage.ts`). For each place on the floor it works out how much of the room is seen past the tyre: 128 rays, tested against the tyre's outline (`outlineAt` in `tyre.ts`). It is black under the footprint and gone 0.5 m away. It takes that share of the room's light and half that share of the lamp's: none, 0.6 and all of the lamp's were looked at in the opening view, and the reason for half is written where it is set. The key's cast shadow is as it was, and softens outward from the footprint.

**The tread's faces and its cuts have different finishes** (`tyre.ts`). All of the tread was one roughness.

- The tread has a picture of how rough it is (`finish` in `materials.ts`). It is read through the second texture coordinates: along it by how open a point is, and down it by the point's place across the tread. `meshFrom` used to give those coordinates a v of 0.5, and now gives each vertex's own.
- The running faces are scrubbed dull, at a roughness of 0.78, in streaks 4 mm wide that run around the tyre, each up to 0.07 rougher or smoother than that. The shoulders and the inside of every cut keep the mould's satin, 0.5, which is the sidewalls' too.
- A groove's wall has a line of points just under its lip, as a slot's had since the fourth pass, so the wall is as dark and as smooth as the floor from there down.
- The lip of a slot is bevelled, by 15% of the slot's depth. It was a knife edge.
- **A fault found on the way.** One wall of every slot had its middle row near its foot, where it was meant to be just under its lip, so that wall still faded from light to dark.

**A spoke spreads into the barrel** (`rim.ts`). It was a bar swept into the barrel, and ended where the two crossed.

- A spoke is one lattice now, where it was a `sweep`. As far as 0.87 of its length it is the bar it was. From there each line along its skin leaves the bar the way the bar runs, and turns to lie down on a patch of the barrel 38 mm wide: a Hermite curve of 16 steps.
- The front of the spoke comes level with the dished face of the flange at that face's inner edge, so the two are one surface there. Its sides and back come down on the flange's bevel and on the bore.
- The lines fan out from the patch's middle. They first left the patch square to its outline, and the spoke's face then overhung its side halfway along: folds of up to 81°, which looked torn. Measured on a copy of the spread, no fold is now over 27°, which matters because `lattice` keeps a hard edge at 30°.
- The bar's sections are cut along the axle, not square to the bar, which leans. Its last ring is then as far short of the barrel all the way round. Cut square, its back was 7 mm from the bore, and the skin curled there.
- The weave is laid by the metre along each line of the skin, so the tows turn with the spread and keep their width.
- The levelling off that the third pass gave a spoke's last tenth is gone, and so is the small flare at its end. The spread does both.

**The disc's face has a highlight with an edge** (`environment.ts`, `disc.ts`). From behind, the iron was one even tone at every angle.

- The card behind the wheel spanned 56° each side of the axle, and a flat face mirrored the whole of it from anywhere behind. It now spans 24° each side and is a fifth brighter. By 205° the highlight has an edge that lies across the disc, and at 225° it holds the top of the disc while the rest has dimmed. The upright stays darker than the iron throughout. An offset card was tried first: it left the disc dark from one side of the wheel and lit from the other.
- The band the pads sweep is as rough as it was, 0.45, and the margins either side of it are rougher, 0.7, as well as darker. This is a second use of `finish`.
- **Face on, the iron is still close to one tone, and no card will change that.** For scored metal Babylon bends the normal toward the eye across the scoring before it looks up the room (`getAnisotropicBentNormals` in its shaders). Seen along its axis, a face scored in rings then mirrors nearly one spot of the room all over: by that function, within 1.3° from where the opening view stands, where a plain face would span 13°. At 180° the iron stands apart from the upright and from its own darker margins, and has a faint gradient, and that is all.

### What the sixth change did

**Why the five did not match.** Each was a plated nut on a stainless washer round the plain end of a stainless stud: three bright metals, with nothing written on any of them. From where a visitor stands they were white buttons beside the caliper's bolts, which are one warm grey with a dark ring of writing. The lock nut's points were low, and its collar and the stud's end made a stack of narrow rings.

- **A flange nut** (`flangeNut` in `parts.ts`). It is forged as a twelve-point bolt's head is, and `boltHead` and it share their rings (`wrenchedRings`). Its top face is flat from its points in to its thread, which is where it is stamped. `flangeNutStroke` gives the way a stripe runs over it, as `lockNutStroke` does for a lock nut.
- **The joints** (`upright.ts`). The washer, the nut and the pin are titanium. The nut is stamped `MES  TI  M10 x 1.5`. The pin stands 4.5 mm out of the nut, with two turns of its thread showing, and has a socket in its end for the key that holds it (`threadedEnd`, given a `key`). The stripe is as it was, and begins clear of the socket.
- **The pad pins** (`caliper.ts`). Each is a titanium bolt. Its head, on the side the wheel shows, has twelve points and a flange, and is stamped `MES  TI-6AL-4V`, as the bolts that hold the caliper on are. Its nut is a flange nut stamped `MES  TI  M6 x 1.0`. They have no stripe: a pad pin comes out at every change of pads.
- **`lockNut` is now the axle's nut alone**, which was not marked and is as it was. `buttonScrew` is gone, since nothing used it.
- **`threadedEnd` is a `fastener`**, where it was a turned profile, so that its end can have a socket.

### What the seventh pass did

The owner asked for an exploded view, and for the axle the wheel never had: its hub was a nut on the end of nothing, and the upright had no bore for one. The plan set a bar for every part the view would show, and held to one thing throughout: at slider 0 the picture is the one drawn before. How far that held is under "What can be seen".

**The slider** (`+page.svelte`). A toolbar pinned in the upper right corner of the scene, with one tool: a range input in a label, "Exploded view", from 0 to 1 in steps of 0.01. To a screen reader it says "Assembled", or "40% apart". `showWheel` now resolves with `{ explode, dispose }`, where it resolved with a function.

**Pieces and moves** (`parts.ts`, `wheel.ts`, `brake.ts`).

- **Every builder returns pieces, where it returned meshes.** A piece is the meshes that stay together, and the moves they go by. A move is a way to go, in the frame the piece was built in, over a stretch of the slider, and it eases in and out of its stretch.
- **There are five stretches, in the order a wheel is taken apart in.** The plan had two, and with two the caliper lifted off the disc while the barrel was still round it.
  - From 0 to 0.3 the rim goes forward off the hub, and everything behind it backs 0.2 m out of the barrel together (`CLEAR`). The caliper cannot lift inside the barrel.
  - From 0.2 to 0.3 the caliper's two bolts back out of the upright's ears.
  - From 0.28 to 0.45 the caliper lifts 0.21 m off the disc, straight out from the axle, and its hose goes with it.
  - From 0.4 to 0.7 the groups part along the axle, each to its station.
  - From 0.6 to 1 each group opens into its parts. In the caliper the pad pins are drawn first, the springs come out through the windows after them, and the pads go last.
- **The stations are one table** in `wheel.ts`: how far along the axle each group stands at slider 1. The nut that holds the wheel on is 0.44 m before the wheel and the rim 0.3. Behind it, the bell is at 0.26, the disc and the caliper at 0.3, the axle at 0.47, and the upright at 0.65, with the bearings and the axle's nut. The tyre stays on its footprint.
- **`explode` in `wheel.ts`** sets every mesh from where it rests, and says how far the wheel then reaches along the axle, before it and behind.

**The camera and the shadows** (`stage.ts`, `effects.ts`).

- The camera keeps the middle of the wheel's reach in the middle of the frame. It stands back by as much as the wheel has grown since the slider last moved, so a visitor who has come closer stays closer. Apart, the wheel is longest seen from beside it, and `spanOf` fits its length to the frame's width and its height to the frame's height.
- The shadow maps are still drawn once. `createEffects` now returns `{ remove, redrawShadows }`, and `stage.ts` has them drawn once more each time the slider moves. It also widens each lamp's range by 0.55 of how far the parts have gone, which fits the maps to the parts where they now are.

**The axle** (`axle.ts`). What the wheel, the bell and the upright share with it is there: where each sits along the axle, and how far from it.

- **One forging**, from its nose to its tail. It is blacked where it was turned, and bright where it was ground after: the journals, the bell's pilot and the land the seal's lip runs on. A groove is turned at every shoulder and where a thread runs out, and the edge of every step is broken. It is hollow, with a plug in each end.
- **A drive flange** with five pegs pressed into it, each up to a collar on a faced seat. Between the pegs the flange is scalloped, and a mill's passes show round its edge. Its back is etched with its maker, part number, steel, heat and serial number, and with a square code, and has an inspector's dot of paint.
- **Each end says its thread and its nut's torque**: the nose pale on black, the tail dark on bright steel.
- **Two bearings**, a matched pair set back to back: ground races, a rubber seal at each face, the maker's marks etched on the outer race and moulded in the seal, and a "V" etched across the outsides of both, as a pair is marked.
- **Two spacers** between them, one on the axle and one in the upright, each etched with its length.
- **A lip seal** in the upright's front wall: a pressed case, a rubber lip, and the coiled spring that draws it onto the axle. Its size is moulded in its face.
- **On the tail, a lock nut on a hardened washer**, with a stripe of lacquer from the axle's end over the nut onto the washer.

**The halves that were hidden.** A part that comes off shows what it sat on, and what was inside it.

- **The kit** (`parts.ts`). A bolt or a screw has a shank: a thread in relief, its run-out and a plain grip (`underHead`). A nut is threaded right through, with both mouths countersunk. A washer has a hole. `spotFace` has the hole its face is round, tapped where it is tapped. `capNut` is a nut closed over the end of a stem.
- **`drilled`** (`geometry.ts`) turns a profile as `revolve` does, and drills a row of round holes in any of its sides. Each hole has a wall, a floor unless it goes through, and a countersink, and is darker inside for a material made with `openness`. `sweep` can close its ends.
- **`turnedPart`** (`parts.ts`) is a part turned in one piece and left in more than one finish, as the axle is: each stretch of its skin has a surface from `SURFACES`, and the tool's lines end where the tool did.
- **`written`** (`parts.ts`) lays a band of writing on any side of a turned part's profile, sunk or standing. `stamped` could only write on a flat face that looks up the axis, and is now `written` for such a face of a metal part. `etched` is `written` for any straight side of one.
- **`patch` and `squareCode`** came to `parts.ts` from the rim and the upright, since the caliper and the axle use them too. `patch` now lays its sheet on any band of a profile, where the rim's own could only face in at the axle.
- **The rim** (`rim.ts`). The hub the spokes grow from sits on the axle's journal. Its back clamps the bell's crown to the flange, has five sockets for the pegs, and is etched round with what it is. The nut that holds the wheel on has an inside: a bore that its cap is pressed into, a shoulder over the end of the axle's nose, its thread, and the foot it is tightened down on. The cap is a cup pressed from sheet, with a skirt sprung into that bore. The valve goes square through the side of the well: inside the tyre it has a head on a rubber washer, its stem is threaded to its end, and its cap is blind and tapped.
- **The disc** (`disc.ts`). Between the two plates are 48 vanes, each with round ends and a fillet into each plate, dark and rough as they were cast. The ring's inner edge is the same, with its corners broken. The bell's crown sits on the pilot and has five holes for the pegs, each countersunk at the back for a peg's collar. Its ten screws have shanks, and go through holes in the brim into the ring.
- **The caliper** (`caliper.ts`). Each bore has a piston that stands out of the wall to meet the pad: a steel nose with a sunk face, vents across its rim, and a rubber boot. A pad is a lining moulded on a steel plate, with a shim of stainless sheet on its back. The lining has chamfered ends, a slot and a wear groove. The plate has a tab at each end, two eyes for the pins, and its maker's print. Under each pin is a spring of two riveted leaves. Each pin is a bolt right across the windows. Each cap has its thread, and the crown under it is faced and tapped. A bleed screw has its thread and its seat, and each port is tapped. The back of each lug is faced for the upright's ear and tapped.
- **The brake line** (`line.ts`). The banjo's eye has its hole, and so has each copper seal. The banjo bolt is drilled up its end. The caliper's crown is tapped for it. The union's body has a cone at each end about the hole the fluid goes through, and the bracket is punched for its screw and for the union.
- **The upright** (`upright.ts`). The housing is bored from the back for the bearings, as far as a shoulder, and on through its front wall for the seal. The ring that holds the bearings in has a spigot that goes down the bore to the rear bearing's outer race. Its six screws have their holes, tapped, in a face on the housing's back. Each ear has a hole for the caliper's bolt and is faced bare on both sides. Each joint's pin stands out of the arm through its washer.
- **The tyre** (`tyre.ts`). It has an inside: both beads, and a liner of butyl in the fine lines a bladder leaves, with the maker's label stuck to it.
- **A stripe of lacquer is cut where it crosses from one part to the next**, and each length stays on its own part when they come apart.

**What the bar sent back.** Step 5 of the plan set every new or newly shown part beside its nearest equal on the wheel, at slider 1, from 7.5 to 30 cm, at ultra, medium and low detail: 46 views at each. Three faults came back, and were mended.

- **The faced back of the caliper's lower lug was bitten by the fillet of the housing beside it**, which left a crescent of face with a ragged tip. The casting is now dished clear of the face (`DISH` in `caliper.ts`): a hollow that rises as the square of how far out it is, so it has no edge for the mesher to lose. A sharp cut was tried first, and left a sliver a millimetre wide at the crescent's tip.
- **The back of a pad's shim was a blank bright sheet.** It is etched with what it is, and rubbed dark in a ring where each piston's rim has borne on it, broken at the rim's vents. The outer pad is the inner one turned about, so its shim's back is a patch of its own with the rings the other way round.
- **Ground steel showed a woven pattern up close**, on the bearings most. The pattern came from the depth of the finish's lines, not from how they scatter light: `SURFACES.ground` has them at 0.06 of a texel, where it had 0.2.

**Where it left the plan.** Each of these was chosen, and none was asked for.

- The plan had two stretches of the slider, and there are five. It had `wheel.ts` and `brake.ts` each add stations, and a `reach` beside `explode`: the stations are one table in `wheel.ts`, and `explode` returns the reach.
- The plan allowed three changes to the picture at slider 0. There are more: see "What can be seen".
- **The axle's nose has no groove and no cross-hole for the nut's clip**, which the plan asked for so that the clip locks onto something. As it was drawn before this pass, the clip lies in the nut's recess 10 mm ahead of the end of the nose. To reach the nose it would have to move, and the assembled picture with it.
- The plugs in the axle's ends are discs in its mouths, with no threaded body. They stay in.
- The seal's seat in the upright is a bore with a lip half a millimetre high for the seal to stop against, where the plan had a groove. The seat for the bearings' ring lies over a sinking in the solid that widens to the chamfer round the housing's back, and the ring overhangs that chamfer by 2 mm.
- A pad's lining is 2 mm thinner than it was, and the pistons stand 2.2 mm out of the wall, to make room for the plate and the shim.
- The hose lifts 22 mm off the caliper's crown when its group opens, so that the lower seal and the crown's face can be seen. A hose would not stretch so.

### What passed on the last run

After the seventh pass:

- `pnpm check` and `pnpm build` in `apps/web`, after the final change. No unused import or local in the wheel's folder, by `tsc --noUnusedLocals`.
- `pnpm test:e2e`, the whole suite against the Docker stack rebuilt from the final working tree: 76 passed and 1 failed. The failure is the landing page's budget, as before (see below). No automated test draws the wheel or moves the slider. The suite also ran before the last change, which pointed the rim and the upright's plate at the kit's `patch` and `squareCode`, with the same result.
- **The slider by keyboard**, in headless Chrome. It is the seventh stop of the Tab key, and shows a focus ring 3 px wide. An arrow key moves it by 0.01 and Page Up by 0.1, Home and End take it to 0 and 1, and the parts move at each. It is 160 px by 44.
- **axe**, on the page with the wheel drawn, assembled and apart, by its A, AA, AAA and best-practice rules: no violations, and 44 rules passed.
- **By eye**, in headless Chrome on the 4060 at ultra detail, in still pictures of 1440×900. All of them are kept in `exploded-view-pairs`, in the folders named here.
  - Slider 0: the ten views round the wheel, before the pass (`assembled/before`) and after it (`assembled/after`). `assembled/differs` is the second set with every pixel that differs by over 40 of 255 painted magenta.
  - Slider 0.25, 0.5, 0.75 and 1 (`apart`): from the opening view, from in front, from behind, from each side, from above and from a quarter behind. The parts come off in their order, their shadows go with them, and the camera stands back far enough to hold them all.
  - Slider 1, from 7.5 to 30 cm (`ultra`): 46 views, one of every new or newly shown part and of the equals it is judged beside. The sheets in `sheets` set each group side by side. A is the axle beside the nut that holds the wheel on and the upright. B is the bearings, the spacers, the seal and the axle's nut. C is every fastener, beside one of the caliper's bolts. D is every seat. E is the pads, the pistons and the springs. F is the inside of the tyre, beside its sidewall. G is the disc and the bell, H the upright's bore beside its outside, and I and J the valve's head and the hub.
  - The same 46 with the wheel built as the medium tier builds it (`medium`) and as the low tier does (`low`).
- **Slider 0 against the commit before the pass** (`2e3f669`), over the ten views. On average a channel differs by 0.13 to 0.49 of 255, where two loads of that commit differ by 0.14 to 0.30. But 0 to 1817 pixels of a view differ by over 40, where 0 to 3 do between two loads. So the assembled picture is not within what two loads differ by, which the plan asked for. What differs is listed under "What can be seen".
- **Frame time** at ultra detail on the 4060, in headless Chrome, with the tuner settled. Whole, a frame every 10.2 to 11.9 ms, 3.4 to 4.0 of it on the GPU. Apart, every 9.4 to 10.0 ms, and 3.3 to 3.8.
- **Dragging the slider** from end to end and back, five seconds each way, with the tuner as a visitor has it: three runs, and the tuner held ultra detail in each. While it is dragged a frame comes every 16.5 to 19.7 ms, of which the GPU takes 4.4 to 6.1. The tuner steps down at 20 ms held for two seconds, so the margin is thin. After the plan's fourth step, and before its fifth, it held at high, medium and low detail too. Those three were not tried again.
- **The first picture**, on the dev server, three loads after the pass, three before it and three after, taken in turn: 11.9, 12.3 and 11.8 seconds, then 9.3, 8.9 and 9.7, then 11.5, 11.4 and 11.8. It comes about 2.5 seconds later. The builders are 1.65 seconds of that. The caliper takes 2.1 to 2.4 seconds where it took 1.1 to 1.4, the tyre 1.1 to 1.4 where it took 0.8 to 1.0, the rim 0.3 where it took 0.18, and the axle, which is new, 0.2 to 0.3. The rest was not split up: there are 30 more materials, and each needs its shaders and pipelines. Only the difference is to be relied on, since every time here depends on what else the machine was doing (see the fourth pass).
- **What a frame draws** at ultra detail, counted before the pass and after. Meshes: 294, where there were 215. Draws a frame: 155, where there were 107. Vertices: 764,189, where there were 392,300. Triangles: 1,014,052, where there were 515,908. Materials: 75, where there were 45. Textures: 132, where there were 75. They are the same whole and apart: a part that cannot be seen while the wheel is whole is drawn all the same.

After the sixth change:

- `pnpm check` and `pnpm build` in `apps/web`. No unused import or local in the wheel's folder, by `tsc --noUnusedLocals`.
- By eye, in headless Chrome on the 4060 at ultra detail, in still pictures of 1200×900, each taken before the change as well: the wheel from behind and from in front, and, closer than a visitor gets, a caliper bolt, each joint's nut, a pad pin's nut and its head, straight on and from the side.

After the fifth pass:

- `pnpm check` and `pnpm build` in `apps/web`, after the final change. No unused import or local, by `tsc --noUnusedLocals`.
- `pnpm test:e2e`, the whole suite against the Docker stack rebuilt from the final working tree: 76 passed and 1 failed. The failure is the landing page's budget, which is not the wheel's and fails at the last commit too (see below). No automated test draws the wheel.
- By eye, in headless Chrome on the 4060 at ultra detail, in still pictures of 1360×920. The report's own six views and its checks' views were taken before the pass as well, to set these beside:
  - The footprint: both low three-quarter views (40° and 320°, at +6°), face on at +1.5°, from straight behind and from the side with the eye near the floor, and from overhead. The tyre is flat on the floor in each, and the dark under it is where they touch whichever side the cast shadow falls.
  - The tread: at +55°, at +70° and from overhead, and along the tread from axle height. The crown and shoulders show before the cuts do, and the grooves read deeper than they did.
  - The spokes: at 315°, 340° and 0°, all at +30°, and four nearer views of where a spoke meets the barrel, one from under it and behind.
  - The disc: at 140°, 160°, 180°, 195°, 205° and 225°, at wheel size and nearer.
- The same wheel built as the low tier builds it, and as the medium does: the footprint from behind and from the side, and the spokes' feet from two sides. The barrel shows its 48 sides at low detail, as it did, and the feet lie on it with no gap.
- The spread of a spoke, measured on a copy of its arithmetic: every point of it stands clear of the barrel until its last ring, which is 0.2 mm under the barrel's skin, and no two neighbouring faces meet at more than 27°.

After the fourth pass, and not taken again since:

- `pnpm check` and `pnpm build` in `apps/web`, after the final change. No unused import or local, by `tsc --noUnusedLocals`.
- `pnpm test:e2e`, the whole suite against the Docker stack rebuilt from the final working tree: 76 passed and 1 failed. The failure is not the wheel's, and is in the last commit too (see below). No automated test draws the wheel.
- By eye, in headless Chrome at 1440×900:
  - On the Radeon at high detail: ten views round the wheel, and, closer than a visitor gets, each mark and stripe, the plate, the hose's label, the weights, the rim's label, the clip and the tread's slots.
  - On the Radeon at low and at medium detail: the opening view, and the closest views from behind and from in front.
  - On the 4060 at high and at ultra detail: the same ten views.
- A change of tier with the casters let in a few at a time: started at ultra on a canvas of twice the pixels each way, the tuner stepped down to high and then to medium, and the wheel was whole after each, shadows included.
- **Every time in this file depends on what else the machine was doing.** In this pass the same load took 4 seconds, 8, and 10, at different hours: the laptop had restarted, and ran at half its speed for a while. Only figures taken in turn, one after the other, are compared here.
- **The cost of this pass in time**, to the first picture on the dev server, taken in turn: 4.1, 4.1 and 4.0 seconds, against 3.5, 3.6 and 3.4 at the last commit. Building the new parts is 0.2 of the 0.6 seconds. Their shaders and pipelines are most of the rest, and the two changes to loading are 0.1 to 0.2 (4.2, 4.2 and 4.1 with them, against 4.2, 4.0 and 3.9 without).
- **The cost in frame time**, at high detail in the opening view: the GPU takes 9.4 ms a frame, where it took 8.8.
- **The frames shown, on a first visit**, in a window on the laptop's own display, which shows 60 frames a second. These count frames, not the light's movement in them: see "The light, watched" below. Two loads with the changes to loading and two without, taken in turn:
  - Frames that came two or more late: 6 and 6, against 14 and 13.
  - Time the light stood still in all: 0.44 and 0.41 seconds, against 1.03 and 0.95.
  - The longest stop: 0.17 and 0.17 seconds, against 0.30 and 0.27.
  - Pipelines compiling at once: 12 or 13 at most, against 27 to 29.
  - Headless Chrome gave the same figures within a tenth.
- **The frames shown, on a second visit**, in the same Chrome profile: 3 late frames, the longest 0.09 seconds, with the changes and without.
- **The light, watched.** A script opens the page in a real window at the display's own scale of 1.5, records each picture Chrome shows, and reads the light's angle off it. On the production build, first visits, before the light was made a `div` and after. The two were not taken in turn, but within ten minutes of each other:
  - Pictures in which the light had moved: 117 of 182 and 139 of 222 before. 181 of 182, 175 of 176 and 184 of 185 after.
  - Times it stood still for over a tenth of a second: 3 and 5 before, 1, 3 and 1 after.
  - How long that was in all: 1.27 and 1.85 seconds before. 0.17, 0.37 and 0.15 after.
  - The longest: 0.95 and 1.20 seconds before, while the caliper was built. 0.17, 0.17 and 0.15 after, which is the first frame's pipelines.
  - On the dev server, three loads each way taken in turn, read by an earlier cut of the script: the longest was 0.95 to 1.02 seconds before and 0.23 to 0.28 after. That cut also counted a stop at the end that was the wheel showing through the curtain as it faded, not the light.
- **The light, watched, on a second and a third visit** in one Chrome profile, as a `div`: it never stood still for a tenth of a second. The longest were 0.07 and 0.08 seconds.
- **The light, with the machine at half speed**, in headless Chrome, one load at a time and not in turn, so these say less:
  - Without the changes, two loads: 12 stops of over a tenth of a second in each, 2.3 and 2.4 seconds in all, the longest 0.44 and 0.58. In one, Chrome judged the page unresponsive for 0.26 seconds.
  - With them as they are committed, one load: 9 such stops, 1.9 seconds in all, the longest 0.76, which was the first frame's pipelines. The page was not judged unresponsive.
  - With an earlier cut of them, which waited a set time after each shader where this one waits for a frame, two loads: 3 and 6 such stops, 0.6 and 1.3 seconds in all, the longest 0.27 and 0.59.
  - At that speed one part's shaders take the GPU process 45 ms to read, so for over a second the light turns at about 20 frames a second.
- On the 4060, one load, with that earlier cut: 2 stops of over a tenth of a second, 0.17 and 0.25 seconds.

## Left to do

### What still stops the light

On a first visit it still stops, for these. A second visit has the first, at 0.09 seconds, and two of the third. Watched, a first visit has one stop that the eye can catch, which is the second of these. The page's own work no longer stops the light at all.

1. **0.1 to 0.2 seconds as the page appears.** Chrome paints the page for the first time, and then makes WebGPU's device, which is one command on the thread that shows frames. Neither is the wheel's.
2. **0.17 seconds at the first frame, and 0.5 to 0.76 with the machine at half speed.** This is the longest stop left. Babylon makes the pipelines of its post-processes (ambient occlusion, bloom and tone mapping: nine pipelines) in the frame that first needs them, on that thread. It says so where it documents `asynchronousPipelineCreation`: "Other draws (the bounding boxes of occlusion queries, post-processes, sprites, particles...) still create their pipelines synchronously". Its `engine.createRenderPipelineAsync` makes a pipeline ahead of time for a mesh, and nothing public does it for a post-process. Two ways on, neither tried: ask Babylon for it, or draw each post-process once before the first frame, a frame apart, into a target of the same format.
3. **About 0.05 seconds, three or four times**: as the engine starts, when the studio's environment is drawn, and at the first frames off stage and on.
4. **The shaders themselves.** One part's shaders take the GPU process 10 to 45 ms to read, by the machine's speed, and there are 29 parts' worth. It shows a frame between each two. On a fast machine that cannot be seen. On a slow one the light turns at 20 frames a second for a second.

### Which GPU Chrome draws on

The owner's Chrome draws the wheel on the Radeon, and the page cannot change that: Chrome on Windows ignores `powerPreference` (https://crbug.com/369219127), as the last handoff found. There are two ways to give it the 4060, and both are the owner's to take, since both change their browser for every site.

- Start Chrome with `--force_high_performance_gpu`. Tried, in a window: the line under the wheel says `nvidia lovelace`. A Chrome that is already running ignores the flag, so every one of its windows must be closed first.
- Give `chrome.exe` a preference in Windows: Settings, System, Display, Graphics, and "High performance". Not tried. Windows holds no preference for it now.

### What can be seen

1. **The first picture comes about 2.5 seconds later than before the seventh pass**, which is on top of the 0.6 that the fourth added. The caliper is still the costliest step, and now takes 2.1 to 2.4 seconds. The plan left this cost for the owner to weigh. They have been told the figure, and have not said. A part that cannot be seen while the wheel is whole is built and drawn all the same, so a wheel that is never taken apart pays for it too.
2. **Very close, the twelve points of a lock nut show lines in the shape of a star round its chamfer.** A visitor comes no nearer than shows it.
3. **A machine with a fast GPU starts a level low** and climbs in its first seconds: the 4060 starts at high detail and is at ultra within 12 seconds. Its parts are still built at the probe's tier, so nothing is lost once it has climbed. A start that is too low is drawn smoothly while one that is too high is not.
4. **What a second scene could use is still in the wheel's folder**: the fasteners, the seven finishes and the marks (`parts.ts`), and the loop that asks for shaders one part at a time (`stage.ts`). The owner means Mesotes to be a framework, and asked what the helpers can build. None of these was asked to be moved.
5. Thought of in the fourth pass and not built: a wheel-speed sensor and its lead, the dots of paint a tyre fitter leaves on a sidewall, and a finer casting for the caliper, whose crowns show their facets from closer than a visitor gets.
6. **Face on from behind, the disc's iron is still close to one tone.** The fifth pass's account says why. What would change it is a highlight worked out for scored metal from the cards themselves, which Babylon does not do, or a face that is not evenly scored.
7. **A spoke's foot is as bright as the spoke where it lies down on the bore**, and the bore mirrors a third as much of the room. From in front the foot reads as a fillet that catches the light. From under the wheel and behind, where a visitor's camera does not go, its edge shows as a lip.
8. **The weave of a spoke's foot and the weave of the barrel meet at an angle** along the foot's edge. They are two parts with two layups, as they were. The report asked that the fibre follow the turn, and it does, up to that edge.
9. **Views from behind are a little darker** than before the fifth pass, since the card there is a third as wide. Nothing was added to make up for it.
10. **The upright's three arms end where the car's suspension and steering would begin, and each joint's nut holds nothing.** Its stud stands on the arm's face and stops there: the arm's end is solid, and no joint is modelled. The stud also runs along the axle, which no suspension joint does, so a real joint would mean reshaping the arms' ends. The owner asked what the nuts do, was told this, and chose to leave them.
11. **At slider 0 the picture is not quite the one drawn before the seventh pass.** The plan allowed three changes: the front of the upright's housing is 6 mm further back, the bearings' ring shows its spigot from behind, and the bell's screws are turned 2°. There are these as well, each small, and each can be found in `exploded-view-pairs/assembled`:
    - Vanes show through the disc's holes and between its plates, where there was nothing.
    - The inner edge of the disc's back plate is dark and grained.
    - Through the caliper's windows, the pads' eyes and the forked ends of the springs show, and so does the gap of 2.2 mm between a pad and the wall, where a piston now stands.
    - The lobes of the axle's flange show from behind.
    - The casting is dished beside its lower lug, which is 186 pixels of one view.
12. **Apart, a visitor's camera can go in among the parts.** It comes no nearer than 0.45 m to its target, as before, but its target is now the middle of the spread, which is on the axle between the bell and the disc, and the parts stand along the axle for 0.84 m each way from there. The caliper lifts out to where the camera turns, and the camera passes within centimetres of it. From straight behind, the camera at its nearest is inside the upright, which is then not drawn. The plan scales the camera's distance and its furthest limit with the spread and leaves its nearest alone, and so does the code. A visitor who could not come this near could not look closely at any part either. Which it should be is the owner's to choose. It has been put to them, and they have not said.
13. **While the slider is dragged, a frame comes every 16.5 to 19.7 ms on the 4060 at ultra detail**, and the tuner steps down at 20. Every move of the slider redraws both shadow maps. A slower GPU was not tried at the end of the pass: its tuner may step down during a drag.
14. **The lines of a turned finish shimmer into a weave from about 0.15 m**, on the axle's spacers as on the nut that holds the wheel on, which is older. They are 0.2 mm apart. Ground steel did the same and worse, until its lines were made shallower. A turned part's lines are as deep as they were.
15. **The caliper's casting, from close.** The boss of each port has a ragged skirt at every tier, as it had before this pass, and it can be seen with the wheel whole. The casting's fillets show their facets in what they mirror. A few small facets are left where the dish beside the lower lug meets the fillet.
16. **The pads.** The edges of a pad's plate are sharp, where the bar asks that an edge be broken. Its end tabs bear on nothing: the casting has no walls for them. The pins go through the walls of the windows, which have no holes for them. The rings rubbed on a shim's back are even and clean, and read as drawn more than as worn.
17. **Smaller things the bar would send back.** The banjo bolt is drilled up its end, and has no hole across it for the fluid to come in by. The valve's nut is the kit's plain `nut`, with nothing written on it. The hose's nut leaves the union about 10° off the union's axis, since the hose goes with the caliper, which lifts straight out from the axle. Ground steel blooms brightly under the key lamp.

### Found, and not the wheel's

- **`landing.spec.ts`, "the page stays inside its performance budget", fails.** The landing page is sent 46,794 bytes of script against a budget of 46,080. The last commit sent 46,801, so it failed before this pass. With the landing page's new section it is sent 46,815, and after the fifth pass, which did not touch that page, 46,812 on one run and 46,814 on the next. After the seventh, which did not touch it either, 46,812 on both of two runs. The section's scene was first written with two loops and sent 46,954, so its spokes and bars are written out as markup.
- `README.md` says of the helpers that "No page of the site uses it yet", three paragraphs above its account of the wheel.

### Not checked

- **The owner has not said how the seventh pass looks.** They were given the page to look at, and asked for the pass to be committed. The plan says the bar is judged by eye, and first by the agent's. Every judgement in this file's account of that pass is the agent's, on still pictures. The pictures are in `exploded-view-pairs` so that the owner can judge the same things.
- The seventh pass was looked at on the 4060 only, in headless Chrome, and in stills. Nobody has watched the slider move in a window, and the Radeon was not used. What the hidden parts cost a frame on the Radeon, which holds high detail with less to spare, was not measured.
- With the wheel apart, a visitor can bring the camera nearer to the caliper, the upright, the bell, the disc and the axle than the stills of step 5 were taken from. Those parts were not judged from there. One still from each of seven sides was taken with the camera at its nearest, and looked at for faults and not against the bar.
- The frame time before the pass was not taken in turn with the frame time after it. Whole, the GPU takes 3.4 to 4.0 ms a frame on the 4060, where the fourth pass measured 3.6 to 4.4.
- The medium and low tiers were looked at with the wheel apart, in the 46 views. They were not looked at whole at the end of the pass, nor at the slider's other stops.
- The slider was not tried by touch, nor with a screen reader: its name and its value's text were read from the page by a script.
- `drilled` and the other changes to `geometry.ts` have no automated test, as that file has none. They were looked at on the wheel.
- **The sixth change.** The owner looked at it in their own Chrome, on the local Docker stack rebuilt from the working tree, and said the nuts look great. The agent looked at it on the 4060 only, at the tier the probe gives it. `pnpm test:e2e` was not run after it: no test draws the wheel. What its three new marks cost in time to the first picture was not measured.
- **The owner has not looked at the fifth pass.** Its checks were made by the agent that did the work, on still pictures. The report asks that the wheel be turned slowly from 315° through 0°, and that the highlight be watched as it crosses the disc. Stills at steps of 15° to 25° stand in for both.
- The fifth pass was looked at on the 4060 only. The Radeon was not used.
- What the fifth pass costs in time to the first picture was not measured against the commit before it. On the dev server the first picture came after 7.5 to 9.7 seconds over a dozen loads, with other work running on the machine. It adds 40 points around each spoke where there were 20 and 16 rings along it, a picture of 128 texels a side for the floor, and two small pictures of roughness.
- No browser other than Chrome.
- The owner has not said how the light looks since it was made a `div`. A script has read its angle off the pictures Chrome showed, which is nearer to looking than counting frames was, and is still not a person's eye.
- Nothing was traced with a slow machine and the old and the new loading taken in turn. The half-speed figures above were taken as the machine happened to slow down.
- The 4060's figures are from one or three loads each.
- `geometry.ts` has no automated test. Its changes were looked at on the wheel.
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
- **Shadow maps are drawn once**, when the first whole frame is on stage (`effects.ts`), and once more each time the slider moves (`redrawShadows`). Anything else that is made to move under the lamps must ask for that too, or it will leave its shadow behind.
- **A part that is not in a piece stays where it was built** when the wheel comes apart, and casts no shadow: `wheel.ts` gathers its meshes from the pieces. A mark, a stripe of lacquer or a faced seat is a mesh of its own, and goes in the piece of the part it is on.
- **A piece's moves are in the frame it was built in.** Every such frame is turned about the axle and no other way, which is how `explode` in `wheel.ts` can say how far the wheel reaches along the axle from the moves alone. A piece under a node that leans would make that wrong.
- **A piece that must wait for another has a later stretch of the slider.** The pad pins, the springs and the pads have stretches of their own inside the last one (`PINS`, `SPRINGS`, `PADS` in `caliper.ts`).
- **`explode` in `stage.ts` moves the camera by how much the spread has grown since it was last called**, not to a distance worked out afresh. That keeps a visitor's own zoom, and undoes itself on the way back.
- **A hole smaller than a cell is not sculpted.** The solid has a wider well where the hole is, and a faced seat is laid over the well, with the hole's own wall and thread: `spotFace` over the `WELLS` in `caliper.ts` and over the ears in `upright.ts`, and a `drilled` ring over the sinking in the back of the upright's housing.
- **Where a fillet would come down on a face that must stay flat, hollow the solid smoothly clear of the face** (`DISH` in `caliper.ts`). A sharp cut there leaves a sliver finer than a cell, which comes out ragged.
- **The lines of a finish glitter into a weave from close when they are deep.** `SURFACES.ground` in `parts.ts` has them at 0.06 of a texel for that reason.
- **A material made with `openness` is black on a mesh that has no second texture coordinates.** Give one only to a mesh that says how open each vertex is, as `drilled` does down its holes.
- **The pad before the disc is the one behind it, turned about**: each of its meshes is an instance. The back of its shim is not, since the pistons differ from one end of the caliper to the other, and the rings they rub must lie the other way round.
- **`pnpm test:e2e` rebuilds the Docker stack from the working tree** before it runs, and one of its tests stops Redis and restarts the API. It takes about ten minutes.
- **Don't give the shadows a `normalBias`.** Every hard edge has two vertices with two normals, and the bias pulls them apart.
- **A sculpted feature smaller than about one cell comes out ragged**, and so does a land narrower than a cell between two edges. Cell sizes are in `quality.ts`. The upright's chamfers are 4.5 mm for that reason. The caliper and the line's fittings are cut at a fraction of the tier's cell, so theirs can be smaller.
- **A fillet from `join` swells every face within its reach**, flat ones too. A machined part is better made as levels: outlines filleted in plan, each cut to its height with `chamfer`, and the levels joined sharply with `Math.min`, as the upright is.
- **Building the wheel holds the main thread for about a second at a time.** On the loading screen only what the compositor can move alone (a CSS rotation, a transition of `transform`) keeps moving, and each step waits for a paint before it starts.
- **Chrome's compositor does not turn an `svg` element when the display is scaled.** It turns one at a device pixel ratio of 1, and leaves it to the main thread at 1.5. Put the animation on an HTML element about the drawing. A trace taken with the category `devtools.timeline` has an `Animation` event for each animation, and `compositeFailed` on it when the compositor has refused it.
- **Frames shown are not the light moving.** Headless Chrome, and a window that Playwright has given a viewport, have a device pixel ratio of 1. A context made with `viewport: null` has the display's own. To know what a visitor sees, record what Chrome shows (`Page.startScreencast`) in such a window and read the light's angle off each picture.
- **One thread of Chrome's GPU process shows every frame of the page and does everything WebGPU asks.** What the wheel asks of it in one go is a stop in all that is on the screen, however the page is animated. A shader costs it 5 to 20 ms to read. A pipeline that Babylon makes in the frame that needs it costs it 20 to 60 ms.
- **A part asked whether it is ready before the scene has set up its pre-pass is given shaders it is never drawn with.** `stage.ts` calls `scene.prePassRenderer.update()` first, as the scene does. Without it every shader was made twice.
- **Babylon makes no shaders until its table of reflections is ready** (`scene.environmentBRDFTexture`), and the table's load event fires before it is. `stage.ts` asks it until it says so.
- **The casters are out of the frame while effects are staged** (`effects.ts`), and come back as their pipelines compile. A caster that is disabled when the effects are made is left as it is.
- **Chrome keeps the shaders and pipelines it has compiled, by profile.** A browser a script starts has a new profile, so it sees a first visit every time. Playwright's `launchPersistentContext` sees a second.
- **Headless Chrome shows 240 frames a second on this laptop, and a window shows 60.** A stop is counted from the frames the GPU process swaps (`SwapBuffers` in a trace), not from `requestAnimationFrame`.
- **Playwright's `innerText()` waits 30 seconds for an element that has gone.** A script that read the loading screen's step that way made two loads in five look as if they had stalled for 40 seconds.
- **A mark is turned with its stripe.** `stamped` breaks its writing at angle 0, and the stripe of lacquer that crosses a head is laid in that break.
- **What lies on a surface stands 0.04 mm proud of it** (`PROUD` in `parts.ts`): marks, labels, tape.
- **A gsap tween killed while it is paused runs again when it is unpaused.** `stage.ts` forgets the camera's tween when it kills it.
- **The site's Tailwind theme has no `white` or `black`.** The loading screen's colours are its own, in the page's style block.
- **Playwright's own Chromium has no GPU.** To see the wheel from a script, launch system Chrome (`channel: 'chrome'`), headless. It draws on the Radeon, and on the 4060 when it is started with `--force_high_performance_gpu`. Two such browsers drawing at once share the GPU, and each one's tuner then measures the other. A visitor comes no nearer than 0.45 m from the wheel's centre, and cannot move the camera's target, so a closer look at a part means setting `camera.lowerRadiusLimit` and `camera.target` from the script. With the wheel apart the target is the middle of the spread (see "What can be seen"). A script moves the slider by setting the input's `value` and sending it an `input` event. Dragging turns the camera about 0.01 radians a pixel: from the opening view, 246 pixels to the right is straight behind and 68 to the left is straight in front.
- **The axle is not one tyre's radius above the floor.** It is at `AXLE_HEIGHT` (`tyre.ts`), 3 mm lower. `TYRE_RADIUS` is the tyre where nothing presses on it.
- **The footprint is built into the tyre where it stands**, at the bottom of the tread and of both sidewalls, and the floor's shade is a picture made once. A wheel that is made to turn will carry its flat round with it. Turn the rim and what it holds, and leave the tyre's vertices where they are, or work the flat out in the shader.
- **The floor's shade is worked out from `outlineAt`** (`tyre.ts`), which reads the tyre's section. A tyre of another section is shaded to suit. One that is moved off the middle of the floor is not: `shadeUnderTyre` takes the tyre to stand over the middle of its picture.
- **A vertex's second texture coordinates are its openness and its own v** (`meshFrom`). A material made with `openness` reads only the first of them. The tread's `finish` reads both, and so its picture's rows are places across the tread.
- **A `finish` can only make a place smoother than the material's `roughness`**, since its green is a part of it. Give the material the roughest that any place is, as the tread (1) and the disc's face (0.7) do.
- **`lattice` keeps a hard edge where two faces meet at more than 30°.** A skin that is meant to be smooth needs enough points to stay under that where it turns tightest. The spoke's outline has six to a corner for this: with four, the folds beside the bar's corners measured 30°, right at the limit.
- **A spoke's foot ends 0.2 mm under the barrel's skin** (`UNDER` in `rim.ts`). The barrel is drawn with flat sides. On the bore they lie inside its true round, which only covers more of the foot. On the dished face they lie up to 0.1 mm behind it at the low tier, by the arithmetic, so the foot is covered at every tier, and would not be at much less than 0.2 mm.
- **A scored face seen along its axis mirrors one spot of the room** (see the fifth pass). A card can be given an edge for such a face to find from the side. It cannot shape the face from straight in front.
- **The dev server does not send a module as it is written.** Numbers lose their leading zero and a table is laid out a value to a line. A script that changes a module on its way to the page, as the ones that set the camera and tried the cards did, should find its place by a name and not by a line of the source.
- `CLAUDE.md` at the root of the repository sets the rules for all work here.
