# WebGPU helper kit: audit and upgrade plan

## Context

`apps/web/src/lib/webgpu/` (12 files, ~2,150 lines) is a generic kit that makes Babylon.js easier to
use and tunes the picture to the machine. Its one consumer is the race wheel at
`apps/web/src/routes/wheel/`. The ask: a deep audit for where performance and detail fall short of
what the hardware could give, plus what the kit does not yet use from the newest Babylon
(`@babylonjs/core` 9.39.0, which is the latest published) and how that could serve the wheel and its
explode/implode transition.

Method: three read-only audit agents (performance and tuning, Opus 5.5 xhigh; visual fidelity and
transition map, Opus 5.5 high; Babylon 9.39 capability survey, Sonnet 5.5 high), then three design
agents (quality loop, Opus 5.5 xhigh; image pipeline, Opus 5.5 xhigh; wheel demos, Sonnet 5.5 high).

How far to trust it: I re-checked the findings the plan leans on hardest against the code and
Babylon's source (the build lock, the ladder's ceiling, the wasted multisampling, metal and shadows,
the resize and bloom-kernel behaviour, what IBL shadows darken). The rest stand on the agents'
reading, each with a source citation, and get confirmed as they are acted on. Nothing was measured
on a GPU: every cost and memory figure here is an estimate, and getting real numbers is step 0.

**The aim.** Fidelity and performance together drive this work; neither is traded away for the
other. The wheel should show that Babylon on WebGPU can come close to Unreal for a scene of this
kind: one hard-surface object in a studio. Two limits are accepted. WebGPU has no ray tracing, so
parts reflecting each other and parts hiding a softbox are approximations. And a weaker machine gets
the best picture it can hold at the frame budget, which is the tuner's job, so the tuner must be
right at both ends of the ladder.

**Reference machine.** A laptop with an RTX 4060. The top of the ladder, every capture and every
timing in this plan are judged there. The kit already asks for the high-performance adapter
(`hardware.ts:19`), but on a laptop with two GPUs the browser may still be given the integrated one,
so step 0 confirms which GPU is drawing.

---

## 1. The state as it sits

### How the kit decides what to draw

| Piece | What it does today | Where |
|---|---|---|
| Probe | Reads the adapter's vendor, fallback flag and the user agent. Returns `low`, `medium` or `high`. **Never `ultra`.** Measures the display's frame interval; the frame budget is a whole number of display frames no longer than 16.7 ms (13.9 ms at 144 Hz). | `hardware.ts:53-83` |
| Tiers | Four tiers. Four fields are read once at build (segments 48/96/144/192, texture size 512/1024/2048/2048, sculpt cell 3.5/3/2.5/2 mm, environment 128/256/256/512). Five apply live (4x MSAA, shadow map 1024-4096, contact-hardening shadow, AO samples 0/8/16/32, bloom). | `quality.ts:25-70` |
| Tuner | Eight rungs of tier x render scale, from `low@0.5` to `ultra@1`. Judges one-second windows on frame interval and, where `timestamp-query` exists, GPU frame time. Steps down after two slow windows, up when GPU time is under 1/2 (same tier) or 1/3 (next tier) of the budget. Remembers the found level in `localStorage`. Settles behind the curtain before the first picture. | `tuner.ts:22-203` |
| Engine | All adapter features and maximum limits; canvas MSAA off; render bundles (`compatibilityMode = false`); async pipeline creation; three frames in flight; frames paced to the budget. Render scale through `setHardwareScalingLevel`. | `engine.ts:8-59` |

### What it draws

| Piece | What it does today | Where |
|---|---|---|
| Materials | One `PBRMaterial` wrapper: base colour, metallic/roughness, finish map, normal map, specular anti-aliasing, clear coat with orange peel, anisotropy, per-vertex "openness" occlusion. Lacquer and bare metal take **no lamp highlight** (`specularIntensity = 0`), by design, to avoid a doubled softbox. Shaders are pruned of dead WGSL. | `materials.ts:36-84`, `shaders.ts` |
| Environment | A procedural studio cube of seven softboxes in a near-black room, half-float, prefiltered on the GPU (4,096 samples), diffuse from spherical harmonics. Reflects nothing of the scene itself. | `environment.ts:74-146` |
| Lights and shadows | Two directional lamps where the two big softboxes are. All casters merged into one skinned mesh, so each lamp's shadow is one draw. Key lamp: PCSS capped at 2,048 on high/ultra; otherwise PCF. Maps render once and are redrawn on each frame the wheel moves. | `effects.ts:42-153`, `stage.ts:134-151,220-242` |
| Post | SSAO2 at half resolution on every tier, then the default pipeline: HDR half-float chain, 4x MSAA or FXAA, bloom, Khronos PBR Neutral tone mapping, dithering. No TAA, reflections, motion blur, depth of field or outline. | `effects.ts:155-195` |
| Geometry and textures | All procedural: revolved, drilled, swept and SDF-sculpted meshes with analytic normals and tangents; RGBA8 textures with full mips and 16x anisotropy; lettering rasterised to colour or height. Built on the main thread. | `geometry.ts`, `sculpt.ts`, `textures.ts`, `lettering.ts` |
| Compile staging | While shaders compile, frames go to a 16 px off-stage target, parts re-enter a few at a time, and the last whole picture stays on screen. | `effects.ts:197-250` |

### The wheel scene on top of it

- About 200-300 meshes counting instances, 50-70 materials, 60-90 textures, 2 lights, 8-9 full-screen passes at ultra (estimated from the code, not counted at run time).
- The transition is driven inside the render loop from `document.timeline.currentTime` (`stage.ts:401-423`), not by GSAP. `wheel.explode(amount)` moves pieces by **translation only**, through five overlapping phases, each eased within its stretch (`wheel.ts:84-106`, `parts.ts:302-326`). The camera re-centres and dollies out; the 24 s orbit carries on.
- Each moving frame redraws both shadow maps and asks the tuner to ignore that second.
- The loop renders every frame, moving or not (`stage.ts:386-428`).

### The two findings that matter most (both verified)

1. **The top detail is never built.** The wheel and the environment are built once from the probe's
   guess (`stage.ts:153,212`), and the probe cannot say `ultra`. The tuner then changes only effects
   and render scale. On an RTX 4060 lifted to ultra, the meshes, sculpt resolution and environment
   are still `high`'s, while the status line reads "ultra detail". A weak machine guessed `high`
   keeps heavy meshes at the bottom rung.
2. **Metal takes no shadow, and pays for one.** Metal has no diffuse, and `materials.ts:67` removes
   its lamp highlight, so it is lit by the environment alone and the lamps' shadow maps have nothing
   to darken. Nearly the whole wheel is metal: spokes cast nothing on the disc, hub or barrel. What
   metal does get is local: SSAO at a 2 cm radius, and the per-vertex openness term where a part has
   one. Nothing lets one part hide a softbox from another. Meanwhile every metal pixel still samples
   both shadow maps (up to 96 taps for the key lamp) and multiplies the result by zero
   (`lightFragment` in Babylon's WGSL computes `shadow` for every receiver; `stage.ts:204-207` makes
   every mesh a receiver).

### Already right, and to be left alone

Render bundles, async pipelines and off-stage compile staging; settling the level before the curtain
lifts; whole-frame GPU timing with a fallback; one-draw merged shadow casters with render-once maps;
scene-fitted lamp frustums; the HDR chain with PBR Neutral and dithering; specular anti-aliasing;
correct sRGB handling; fetching the engine only on machines that can run it. The 13.9 ms budget on
144 Hz displays also stays: the alternative is 48 fps, below the floor the code chose on purpose.

---

## 2. Things to improve on

Ordered as they should be done. "Certain" means the gain follows from the code; "measure" means the
change is designed but its worth depends on numbers step 0 provides.

### Step 0: make it measurable

Nothing in the repo times a frame on a real GPU (`e2e/wheel.spec.ts` runs without one), and the
per-tier captures in `exploded-view-pairs/` were made with a local patch that is not in the repo.

- `tuner.ts`: `autoTune` takes an optional pinned `Level`. Pinned, it starts there, never steps,
  never writes to `localStorage`, still reports. `stage.ts` reads it from `?level=ultra@1.5` and
  builds at that tier. This is the one permanent addition; it makes every before/after below a
  reproducible capture.
- Confirm in `chrome://gpu` that the browser draws on the RTX 4060 and not the integrated GPU. If it
  does not, set the browser to high performance in Windows' graphics settings before measuring.
- Temporary, not committed: per-pass GPU times read from the engine's render-target timers; Chrome's
  Performance panel for CPU per frame and each startup step; Chrome Task Manager for GPU memory.

### Certain wins

| # | Change | Where | Why |
|---|---|---|---|
| 1 | Set `image.samples` to 1 whenever ambient occlusion is on. | `effects.ts:182` | With SSAO first in the chain, the scene is drawn into the prepass, which is already 4x. The pipeline's own 4x target multisamples a full-screen quad: an estimated 80 MB at 1080p and a resolve per frame, for nothing. Captures should be pixel-identical. |
| 2 | Build at the level this machine last settled on; the probe's guess only on a first visit. | `tuner.ts` (export the starting tier from `recall()`), `stage.ts:153` | Finding 1 above. A strong machine gets the ultra build from its second visit, and a weak one a lighter build. The first visit is as today. The alternative, rebuilding once the tuner settles, doubles the first wait. |
| 3 | Tuner: tell a slow CPU from a slow GPU. A late frame with the GPU under half busy is not a reason to step down. | `tuner.ts:163` | Today a weak CPU walks the level down to `low@0.5` and nothing improves. |
| 4 | Tuner: a level is proven after it has held for `patience` windows, not one. | `tuner.ts:112,168,178` | Without GPU timing (Firefox, Safari) a borderline tier is retried every 7-10 s, and each try freezes the picture while shaders compile. |
| 5 | Tuner: room to step up within a tier follows the pixel ratio of the step (`0.7 x (scale / next)^2`), not a flat half. | `tuner.ts:169` | `0.5 -> 0.7` and `0.7 -> 1` nearly double the pixels, so a frame just under half the budget lands at 0.98 of it, fails, and becomes a permanent ceiling. |
| 6 | Tuner: forget ceilings when the canvas's device pixels change (resize, fullscreen, another monitor). | `tuner.ts` | A ceiling found in a large window wrongly binds a small one for the session. |
| 7 | Draw only when the picture changes. The loop and pacing keep running; `scene.render` is skipped when the camera, the wheel, the level and the staging are all still. | `stage.ts:386-428` | Under reduced motion, or once the visitor has stopped the orbit, the scene redraws an identical frame at full cost. On a laptop that heat is what later throttles the tuner down. |
| 8 | Size the canvas from the exact device-pixel box (`ResizeObserver`, `device-pixel-content-box`), and fix the bloom kernel to rendered pixels. | `engine.ts:57-59`, `stage.ts:276-283`, `effects.ts:187` | The canvas is sized from truncated CSS pixels, which blurs at 125% and 150% display scaling. Babylon also recomputes the bloom kernel at every resolution step, which makes new shader text and a visible hitch. |
| 9 | Opaque canvas (`premultipliedAlpha: false`). | `engine.ts:9` | Every pixel is opaque; the compositor need not blend it. |

### Measure, then decide

| # | Change | Where | What to measure |
|---|---|---|---|
| 10 | Rungs above `ultra@1`: `ultra@1.5` and `ultra@2` (supersampling), capped at the adapter's texture limit and about 8.3 M pixels. | `tuner.ts:22-31` | The ladder's top cannot spend spare GPU time, and supersampling is the one thing that fixes shading aliasing on threads and turned lines. Estimated memory is 0.8 GB at 1080p x1.5 and 1.4 GB at x2, so 4K gets neither. Check by capture that the browser's downscale at 1.5 does not shimmer; if it does, keep only 2. |
| 11 | Shadow filter quality by tier (PCSS is 32+64 taps a pixel at every tier that has it; PCF is 5x5 everywhere). | `effects.ts:127-136`, `quality.ts` | Per-pass GPU time and penumbra noise, pinned, at high versus medium quality. |
| 12 | Full-resolution SSAO on ultra, unless supersampling is adopted (at 2x, half-resolution AO is already display resolution). | `effects.ts:162` | Halos around thin spokes in pinned captures. |
| 13 | Counts that ignore the tier: sweep corners 4 steps (`geometry.ts:329`), fastener rings 48 (`parts.ts:338`), hole walls 16 sides (`geometry.ts:428`, harder: stitched to its neighbours), carbon and grain tiles 128-256 px, and `high` and `ultra` sharing one texture size. | as cited | Faceting and softness in pinned ultra captures, once step 2 makes ultra builds real. |
| 14 | Reverse depth buffer: one engine option. Babylon handles it in shadows, the prepass and the camera. | `engine.ts:9` | Decals sit 40 um proud of their surface; float depth resolves 77 um at 8 m. Look for shimmer on lettering with the wheel apart and zoomed out. Adopt only if it is seen: the option touches every depth comparison. |
| 15 | GPU timing's hidden cost: turning it on gives every render target its own timer, with a resolve and a readback per pass per frame. | `tuner.ts:103-104` | CPU time per frame with timing on and off. Act only if it is material. |
| 16 | Shading aliasing where supersampling is out of reach: turned lines moire on low and medium. Fade a normal map's relief in its smaller mips (a custom mip chain). | `textures.ts:46-61` | Pinned low and medium captures of the centre-lock nut. |
| 17 | Sculpted fillets band: vertices split into hard-edged groups when neighbouring crossings differ by more than 15 degrees, which a tight fillet does within one cell. | `sculpt.ts:157` | Pinned ultra capture of the upright's pocket. Fix by a threshold that allows for curvature, or finer cells there. |
| 18 | Shallow relief in 8-bit normal maps: the ground finish spans about four code values. | `textures.ts:46-61`, `parts.ts:390` | Banding in close captures of ground faces. Fix with a two-channel 16-bit map for those finishes only. |

### Look choices, for your eye (cheap, each a one-line change)

- Fog veils the wheel as well as the floor: about 3% at the default distance, 15% zoomed out (`stage.ts:112-115`). The wheel's materials can opt out.
- Exposure and contrast sit at their defaults under a very dark key; tyre and carbon mid-tones sink.
- Bloom's threshold of 1 against softbox reflections near 6.75 reads as glare on titanium more than as detail (`effects.ts:185`).
- The environment's lower half is near black, so polished undersides mirror nothing (`environment.ts:94`). A dim floor with its pool of light could be painted into the cube for free.

### Considered and rejected

- **A 4,096 PCSS key map.** Tap count and spread do not change with map size; only the minimum penumbra halves. Not worth four times the fill on every moving frame.
- **A Worker for sculpting and textures.** The solids are closures and cannot cross to a worker without moving whole part modules. Revisit only if a trace shows seconds of parallelisable build.
- **Fewer prefilter samples.** 4,096 is Babylon's own recommendation and a one-time cost.
- **`material.freeze()` and `freezeActiveMeshes`.** Small gain (Babylon rebinds whenever another material was drawn in between), and the default freeze would stop instanced parts moving in the explode.
- **A longer frame budget on fast displays**, as above.

### Noticed, outside the kit (not part of this plan)

- The status line is a live region that changes every second, which is noisy for screen readers (`+page.svelte:202`).
- The header's pause switch pauses GSAP only, so a transition already playing ignores it (`stage.ts:312-315`).
- A move to a display with a different refresh rate keeps the old frame budget; there is no event to detect it.

---

## 3. What is missing, and what it can do for the wheel

### 3a. Babylon 9.39 capabilities the kit does not use

Each was checked in the installed package. Verdicts are for this kit, not for Babylon in general.

| Capability | Verdict | What it would give the wheel, and what stands in the way |
|---|---|---|
| **Softbox occlusion from the lamps' own shadow maps** (a small material plugin; my design, not a Babylon feature) | **Spike first** | Each lamp stands where a softbox is, so a lamp's shadow says whether that softbox is hidden. Dim the environment reflection toward that softbox by the shadow metal already samples and discards. Spokes then shade the disc, on every tier, for about no GPU cost, and unlike IBL shadows it can cover lacquer too (rim, caliper). Limits: only the two softboxes that have lamps. Must prove the per-lamp shadow can be read inside Babylon's light loop, and that the WGSL pruner keeps it. If it fails, metal should at least stop receiving shadows it cannot show. |
| **IBL shadows** (`IblShadowsRenderPipeline`, voxel-traced) | **Spike second**, as a new top tier | Shadows from all seven softboxes, on diffuse and on reflections (verified in its material plugin). Heavy: an extra geometry pass, half-size tracing, and a re-voxelisation on every moving frame. Known obstacles: it conflicts with SSAO's prepass (SSAO must read its G-buffer instead); its `dispose()` leaves plugins and observers behind; it fetches blue noise from Babylon's CDN; it likely needs the `texture-formats-tier1` feature; lacquer reflections stay unshadowed. Pre-check the feature on target browsers before any work. |
| Supersampling rungs | In section 2, item 10 | The kit's own lever, no new Babylon feature. |
| Temporal AA (`TAARenderingPipeline`) | Skip | Babylon calls it "simple" and meant for stills. By default it switches off whenever the camera moves, and the camera orbits all the time; keeping it on needs velocity reprojection through the prepass. Its jitter plugin on every material means a full recompile to toggle. Supersampling covers the same aliasing. Revisit only if stills shimmer. |
| Screen-space reflections (`SSRRenderingPipeline`) | **Spike third** | Part-to-part reflections and the wheel in the floor. On polished metal, parts that do not reflect each other are the plainest tell against an Unreal render, which is why this is a spike and no longer deferred. The floor sits exactly at SSR's reflectivity cut-off, so a floor reflection is a deliberate change of look, and it needs prepass data the IBL tier would replace. It can only reflect what is on screen. |
| Depth of field (already inside the default pipeline) | Defer to the part-focus demo | A mild focus pull when one part is isolated. On the whole wheel it blurs what the visitor came to see. |
| Selection outline + GPU picking (`SelectionOutlineLayer`, `GPUPicker`) | Adopt with demo 4 | Needs no stencil buffer; composites before bloom and tone mapping. Adds pipelines for instanced parts. |
| Dithered fade plugin | Adopt with demo 4 | Fades parts while staying opaque, so no sorting and no change to depth or shadows. |
| GreasedLine | Adopt with demo 5 | Thick dashed lines for an axis and assembly guides. |
| Emissive + the existing bloom | Adopt with demo 6 | A glowing disc. No glow layer needed; bloom already takes anything above 1. |
| Frame graph / node render graph | No-go for now | It replaces camera rendering and camera post-processes, so the compile staging and both pipelines would be rewritten, and its shadow task redraws maps every frame. Only worth a spike if IBL shadows fail on the prepass conflict. |
| Motion blur | Reject | The wheel moves about 10 px a frame at most in a skip, 1 px in play. It would cost a velocity target on every tier change and soften the lettering. |
| HDR canvas output | Reject for now | Every tone mapper Babylon ships clamps to 0-1, so an extended canvas gains nothing without a tone map of our own, and it cannot be checked without an HDR display. |
| FSR 1 upscaling | Reject | Must be first in the chain, so everything after it runs at full size: the cost the low rungs exist to avoid. |
| Floor mirror (`MirrorTexture`) | Reject | Sets a scene clip plane, which compiles a new variant of every material, and draws the scene twice. |
| Area lights, clustered lights, GPU particles, volumetric light, OpenPBR, detail maps, iridescence | Not now | Area lights cast no shadows and fetch data from a CDN; clustered lights are for many point lights; dust and shafts do not read in a dark studio at this scale; the rest are art choices with no gap behind them. |

### 3b. Demos for the wheel and its transition

Ranked by what they add for the work they take. Everything rests on one fact: `wheel.explode(amount)`
is a pure function of the amount (`wheel.ts:84-106`), so whatever is added plays backwards for free.

| # | Demo | What the visitor sees | Added to the kit (generic) | In the wheel | Cost |
|---|---|---|---|---|---|
| 1 | **Choreography** | Bolts leave one after another in firing order, not as a block. Play eases in, and pause eases out instead of freezing. The four big fasteners unscrew before they slide off, and the witness stripe breaks and realigns. | Nothing. | `Move` gains an optional turn (`parts.ts:308`); `explode` applies it; `stage.ts:403-406` ramps speed. Spin kept under about 3 turns a second so hex heads do not strobe; fasteners built off-axis need rebuilding at their own origin. | Free on the GPU. Medium effort. |
| 2 | **Narrated stages** | A caption names each stage ("Caliper lifts off the disc"), on screen and to screen readers. The transition is visual only today. | Nothing. | Page only, from the phase constants (`parts.ts:320-326`). | None. Small. |
| 3 | **Camera that follows the work** | The camera eases toward the group that is moving, by up to a quarter, and back to the whole wheel at rest. This is what makes the unscrewing readable: bolts are about 15 px on screen. | `camera.ts`: a director that eases target and a radius factor, and lets go when the visitor takes over. | `explode` also returns the extent of the pieces in motion; `stage.ts:408-413` feeds it. | Free. Medium. |
| 4 | **Ask about a part** | A parts list (the ten groups) as real buttons, or a click on the canvas. The part is outlined and named with a leader line, the wheel plays just far enough to expose it, and the rest fades. | `fade.ts` (dithered fade), `picking.ts` (GPU pick, CSS to render pixels), a projection helper for labels, an outline built inside `createEffects`, and `mergeCasters.follow` learning to hide faded casters. | Names and spec lines for `stations` (`wheel.ts:47-58`), taken from text the parts already carry. Labels are DOM and SVG. | A mask pass while selected, one id pass per click. Large; the list and fade alone are medium. |
| 5 | **Guides** | A dashed line along the axle, and dashed lines from each fastener back to its seat: the technical-drawing answer to "where does this go". | `guides.ts`: dashed lines that can be updated. | Fed by `explode`'s extents and each mesh's rest position. | A few draws. Medium. |
| 6 | **Brake test** | With the wheel whole: it spins up, brakes, and the disc glows from dull red to orange across the swept band, blooms, and cools. | `Look.glow` on `material`, and a black-body ramp texture. | A GSAP tween on the `turning` node (`wheel.ts:32`), capped near 2.5 turns a second; the disc's rows are already radius (`disc.ts:171-192`). | Shadow maps redraw each spinning frame, as in a transition. Medium. |
| 7 | **Show the tuner's work** | The status line says what this level turns on, and a control pins a level. | A one-line description of a `Quality`; the pin from step 0. | A small control on the page. | A pin rebuilds effects. Small. |

Dropped as gimmicks or poor value: motion blur, a section cut (parts are hollow shells and would need caps), light shafts, dust and sparks, ghost copies of every part, a split-screen tier compare.

**For the scene as a whole:** a guided tour of the stations (demos 2, 3 and 4 in sequence); a comparison of finishes on the same part under the same lights; a teardown driven by scrolling, which the pure `explode` makes free to scrub.

---

## 4. Execution order

All six stages get done, in this order, which puts what a viewer sees ahead of housekeeping. Every
change is verified before the next. A spike that ends in a go is then built into the kit as part of
its stage.

- **A. Make ultra real and measurable.** *Done 2026-12-12; what was found is in `next-steps.md`.* Step 0, then wins 1 and 2. After this the reference machine builds the ultra wheel, and any level can be pinned for a capture. Files: `tuner.ts`, `stage.ts`, `effects.ts`.
- **B. The fidelity a viewer sees.** *Done 2026-12-12, but for the decision on the spike; what was found, and where the tuner departs from the items above, is in `next-steps.md`. The spike found that spokes cannot shade the disc this way: the disc mirrors neither lamp's softbox.*
  - The softbox occlusion spike, on a throwaway branch: go or no-go with captures and timings. It answers finding 2, the largest visible gap.
  - The tuner as one piece: items 3-6 with the supersampling rungs (item 10). They belong together, because rungs above `ultra@1` are reached only if the step-up rule (item 5) is right. Item 10's memory and shimmer checks still decide whether both rungs stay.
- **C. The rest, then measure.** *Done 2026-12-12, but for the pick of looks; what was measured, and what was decided on it, is in `next-steps.md`. None of items 11-18 is taken up.* Wins 7-9. Then record frame interval, GPU time per pass and GPU memory at each pinned level, decide items 11-18 on those numbers and report them, including what was rejected. Last, a before and after capture of each look choice in section 2, for your pick. Files: `stage.ts`, `engine.ts`, `effects.ts`, `quality.ts`.
- **D. Further spikes, on throwaway branches.** *Done 2026-12-12: both end in a no-go, to be confirmed; what was found is in `next-steps.md`. IBL shadows drop the wheel to 20 frames a second as it comes apart, and Babylon's reflections soften or speckle rough metal.* IBL shadows, after its feature pre-check; then screen-space reflections. Each ends in a go or no-go with captures and timings.
- **E. Showroom quality.** *Added 2026-12-12 at the owner's direction, ahead of the demos. A first pass was made the same day and the owner rejected it: the shade it added is wrong once the wheel is apart. What is to be mended, and what it found, changed and measured, is in `next-steps.md`.* The wheel, as it is today, is to look, act and breathe like a true professional racing wheel made for the showroom, and to look as good as it could. A showroom moves, and shows what it displays from every angle. So the wheel is judged live: from all the way round, close up and standing back, turning, coming apart and going back together. It is not judged from one still view. Stages A to D did not get it there. They made the kit build its top level and hold it, and their three attempts at parts that shade and mirror one another (the softbox spike, IBL shadows, Babylon's reflections) put nothing into the picture. This stage is judged by the owner's eye, and not by counts of pixels.
  - **Look first.** Whoever takes the stage goes all the way round the live wheel in a real window on the RTX 4060, whole and apart, still and moving, near and far, and writes down everything that does not look or act like a real racing wheel in a showroom, the worst first. That list is the stage's work, and comes ahead of the items below. Nobody has yet looked at the wheel this way: the items below come from the audit and the spikes.
  - **Settle what is open.** The softbox spike and the four look choices (fog, exposure, bloom's threshold, a floor in the reflections) all change the look, and all wait on the owner.
  - **Parts that mirror and shade one another.** This is finding 2, and still the largest gap that is known. Two routes are left. One is a reflections pass of the kit's own that mirrors only smooth surfaces, such as lacquer, and leaves every other pixel as it was: Babylon's pass got the reflection right there and spoiled the rough metal beside it. The other is lamps, with a shadow map each, for the strips or the front card, which are what light the disc, so that the spokes shade it.
  - **How it acts.** How the wheel turns, comes apart, goes back together and comes to rest, and how the camera goes round it, are part of the stage wherever the list finds them short. The choreography and the camera of stage F (demos 1 and 3) may be brought forward for it.
  - **Then whatever the list puts next:** materials, lighting, geometry or the tyre.
  - **Limits it works within.** The frame budget holds at `ultra@1` on the RTX 4060, with the wheel still and with it coming apart, so nothing is made again in every frame a part moves in. The lower tiers still hold their frame. Nothing softens or speckles what it does not improve. It is measured and judged on the RTX 4060 only, and in a real window as well as a headless one.
  - **Done when** the owner, going round the live wheel, whole and apart, still and moving, says it is there.
- **F. Demos.** All seven, in their ranked order: choreography with narrated stages (1, 2), the camera (3), asking about a part (4, list and fade before pick and outline), guides (5), the brake test (6), then showing the tuner's work (7).

Nothing is committed unless you ask.

## 5. Orchestration

One agent, the orchestrator, does the work in series. Subagents come in only at the two points
below, because most of the plan runs through the same few files and each change is verified before
the next.

| Stage | Who does it | Why |
|---|---|---|
| A. Step 0, wins 1 and 2 | Orchestrator alone, in series. | Small changes in `tuner.ts`, `stage.ts` and `effects.ts` that everything later stands on. |
| B. Softbox occlusion spike | One agent (Opus 5.5, high effort) in its own git worktree, started once stage A is in. | It works in the materials and shaders on a throwaway branch, so it cannot meet the tuner work, which runs beside it. |
| B. Tuner, items 3-6 and 10 | Orchestrator alone, in series. | All in `tuner.ts`, and the rules interact. |
| B, after the tuner work | One read-only reviewer (Opus 5.5, high effort). | The reviewer gets the diff, `tuner.ts` and those items of this plan, and not the orchestrator's reasoning, so its read is its own. |
| C. Wins 7-9, then measure | Orchestrator alone, with you for the captures. | `stage.ts` and `engine.ts` again; then the limit is the reference GPU and an eye on the captures. One pinned level at a time. |
| D. Further spikes | Orchestrator alone, in series: IBL shadows, then reflections. | Reflections need prepass data that an IBL tier would replace, so the second spike depends on how the first ends. |
| E. Showroom quality | For the owner to assign. The orchestrator of stages A to D is off this work from 2026-12-12, at the owner's direction. | Its bar is the owner's eye on the live wheel, so the owner sees it as it goes and says when it is there. |
| F. Demos | Orchestrator alone, in series. | Demos 1, 3 and 4 all go through `explode` and `stage.ts`. Demo 2 touches only the page, but it is too small to be worth a handoff. |

Rules that keep agents apart:

- Only one agent writes to a working tree at a time. A subagent that writes gets its own worktree;
  a reviewer gets read-only tools.
- No subagent commits to `main`, merges, or touches another agent's branch.
- Each brief states the goal, the files, the known obstacles from this plan and what to hand back
  (for a spike: go or no-go, with captures and timings).
- A subagent's report is a claim until the orchestrator has checked it against the code or the
  branch. Review findings are checked before they are acted on.

## 6. Verification

- `pnpm check` after every change (svelte-check with warnings as errors, contrast check), and `pnpm test:e2e` before finishing a stage; the e2e browser has no GPU, so it guards only the no-WebGPU paths.
- `pnpm dev`, then `/wheel?level=<tier>@<scale>` in a GPU-backed browser with reduced motion emulated, which holds the first view still for captures.
- Per change:
  - Item 1: before and after captures at `high@1` are pixel-identical; GPU memory drops.
  - Item 2: clear `localStorage`, load twice; the second build follows the settled tier.
  - Items 3-6: 6x CPU throttle holds the level; fullscreen and back lifts the ceiling; a borderline level left for minutes does not swing.
  - Item 7: settled and still, GPU use falls to about zero; drag, inertia, the buttons and the pause switch all still draw.
  - Item 8: at 125% and 150% display scaling the canvas matches the device-pixel box, and a first-time resolution step shows no long task.
  - Stage E: the live wheel in a real window on the RTX 4060, from all the way round, whole and apart, still and moving, passed by the owner; and the frame budget held at `ultra@1` with the wheel still and coming apart.
- What I may not be able to do myself: captures and timings need a real GPU behind the browser. If automation here cannot reach one, I will give you the exact URLs and what to read off the status line.
