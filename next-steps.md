# Next steps

Tracks the work in `WEBGPU-PLAN.md`. Update it as each stage ends.

## Where things stand

Stage A is done (2026-12-12). Stage B is done (2026-12-12), but for one decision that is the
owner's: whether the softbox spike goes into the kit. Stage C is done (2026-12-12), but for the
owner's pick among the look choices. Stages D and E are not started.

| Stage | State |
|---|---|
| A. Make ultra real and measurable | Done |
| B. The fidelity a viewer sees | Done, but for the decision on the spike |
| C. The rest, then measure | Done, but for the pick of looks |
| D. Further spikes | Next |
| E. Demos | Not started |

## To decide: the softbox occlusion spike

The spike is on the branch `spike/softbox-occlusion`, commit `360c49b`. It is not merged. Its
pictures and timings are not in the repo.

- **What it does.** A material plugin in `materials.ts`, on every material `material()` makes.
  Where a surface's reflection points at the key's softbox or the one behind, the reflection is
  dimmed by that lamp's shadow, which Babylon has already read. No shadow map is read again.
- **It does not do what the plan hoped: spokes do not shade the disc.** The disc's faces stand
  upright and both lamps' softboxes are about 48 degrees up, so from no camera above the floor
  does the disc mirror either. It is lit by the strips and the cards, which have no lamps.
- **What it does darken.** The lower inside of the barrel, which mirrored a softbox the wheel
  itself hides, the tops of the spokes, the ring under the hub nut, the walls of the tyre's
  grooves, and the floor inside the wheel's shadow. The floor is a change of look.
- **What it costs.** Nothing that was measured: 5.6 ms at `ultra@1` with it and without, on the
  RTX 4060, wheel still, and 5.8 ms both ways with the wheel moving. The shaders are 1.6% longer
  and there are still 36 pairs of them.
- **What to weigh.**
  - It finds its place in Babylon's shader by that shader's text. A Babylon that words it
    differently leaves the effect out and says nothing, so going in, it needs a check that the
    text was found.
  - At `low`, up to 0.3% of pixels along edges come out brighter. The spike took this for the
    edge smoothing answering the new contrast and did not confirm it.
  - Not looked at: frames in which the wheel moves, the medium and high tiers, the Radeon 890M.
- **Checked by the orchestrator:** the commit is as reported, the text it looks for is in the
  installed Babylon once, and the before and after pictures at `ultra@1` show the barrel and the
  balance weights darker and the disc unchanged.
- **If spokes are to shade the disc,** that takes lamps for the strips or the front card, with a
  shadow map each, or the IBL shadows of stage D.

Recommended: take it into the kit, with the check on Babylon's text, once the owner has looked at
the floor and the barrel. It is right where it applies and costs nothing.

## To pick: the look choices

A before and after of each is in `exploded-view-pairs/look-choices/`, which git ignores. Each file
is one view at `ultra@1`, 1600 by 900, with before on the left. Nothing of them is in the code.

| Choice | What was tried | Files | Pixels that change by more than 2 of 255 |
|---|---|---|---|
| Fog off the wheel | Every material but the floor's opts out of fog | `no-fog-on-wheel-whole`, `-far` | 13% at the first view, 5% at 4 m |
| Exposure | 1.3 in place of 1 | `exposure-1.3-whole`, `-tread` | 98% |
| Bloom's threshold | 3 in place of 1 | `bloom-threshold-3-whole`, `-nut` | 0.3% at the first view, 3% close to the centre lock |
| A floor in the reflections | The floor's pool of light painted into the lower half of the environment, 0.15 at its middle against the room's 0.02 | `floor-in-reflections-whole`, `-contact`, `-caliper` | 2% at the first view, 10% at the caliper |

The orchestrator looked at one of the nine files, to see that the pairs are sound. It recommends
none: these are for the owner's eye.

## Next: stage D

IBL shadows after its feature pre-check, then screen-space reflections, each on a throwaway branch.
These carry over:

1. **The spike**, once it is decided (above).
2. **The look choices**, once they are picked (above).
3. **Supersampling by eye**, in a real window: the step to it after the curtain on a first visit,
   and whether `ultra@1.5` reads as sharp as it measures. The stop at that step is now a third as
   long (below).
4. **A still picture and a hidden tab.** A picture that stands still is no longer drawn again. Hide
   the tab for a while, come back, and see that the wheel is still on the canvas. Automation here
   could not hide a tab.

## What stage C changed

Wins 7 to 9, in `engine.ts`, `stage.ts` and `tuner.ts`. Items 11 to 18 changed nothing (below).

- **Win 7, draw only when the picture changes.** The loop and its pacing run on. The scene is drawn
  while the camera, the wheel or the canvas changes, while effects are made off stage, while the
  tuner finds its level and while shaders compile, and for three frames after.
- **Win 8, the canvas's size.** It is the canvas's box in the display's own pixels, as a
  `ResizeObserver` gives it, times the tuner's scale. A browser that doesn't give the box gets the
  CSS size times the pixel ratio, as before. The engine's hardware scaling level is no longer set,
  so Babylon keeps the bloom's kernel at 96 rendered pixels.
- **Win 9, an opaque canvas.**

Three things go beyond the plan's items.

- **The tuner has `idle`.** The stage calls it in each frame it leaves undrawn. The tuner then
  measures again from the next frame drawn, reports nothing until a second of frames has been
  drawn, and does not judge that second. Without it the GPU's time for an undrawn frame, which is
  about nothing, would have walked the level up.
- **The status line holds the last second that was measured** while the picture stands still. And
  the tuner does not climb while it stands still, since it has nothing to judge.
- **A pinned level is drawn in every frame**, so that it can be timed with the view held still.

## What stage C found

On the RTX 4060 in the installed Chrome, headless, on the dev server, with nothing else at work on
the GPU.

**The wins.**

- **A still picture costs nothing.** Settled and still, no render pass is begun. Drawing takes up
  again for a drag and its inertia, the arrow keys, the mouse wheel, the buttons, a resize and the
  header's pause switch, and stops again after each. The picture three seconds into a rest is the
  same in every pixel.
- **The canvas matches its box.** At a display scaling of 125%, 150% and 175% (set for the browser,
  not emulated) the canvas had the box's pixels in 8 cases of 8. The old sizing was a pixel out in
  6 of them.
- **A step of resolution stops the page for a third as long.** On a first visit, at a canvas of
  1250 by 584, the frames at the steps to `ultra@1.5` and `ultra@2` were 125 and 150 ms apart
  before, and 38 and 50 ms after. No task on the page ran over 50 ms either way: the stop was in
  the browser's GPU process, compiling the blur's new shader.
- **The price of that:** the bloom is as wide in rendered pixels at every level, so on the screen
  it is narrower at a higher scale and on a scaled display. At `ultra@2`, 0.27% of pixels differ by
  more than 2 of 255 from before, all about the centre lock and the bolt heads.
- **Nothing else moved.** At every level drawn at 100% or without bloom, the picture before and
  after is the same in every pixel. The opaque canvas costs and saves nothing that was measured:
  19.4 to 19.6 ms at `ultra@2` with it and without.

**Each level, pinned, on a canvas of 1920 by 1080.** Times are in milliseconds for a frame.

| Level | Pixels drawn | Frame every | GPU | The scene | Occlusion | Bloom and the rest of the chain | Not in a timed pass | Textures on the GPU |
|---|---|---|---|---|---|---|---|---|
| `low@0.5` | 960 x 540 | 16.7 | 2.6 | 2.3 | | 0.0 | 0.5 | 33 MB |
| `low@0.7` | 1344 x 756 | 16.7 | 3.1 | 2.5 | | 0.1 | 0.6 | 44 MB |
| `low@1` | 1920 x 1080 | 16.7 | 3.0 | 2.2 | | 0.1 | 0.6 | 68 MB |
| `medium@0.8` | 1536 x 864 | 16.7 | 3.8 | 1.9 | 1.1 | 0.3 | 0.4 | 179 MB |
| `medium@1` | 1920 x 1080 | 16.7 | 5.0 | 2.4 | 1.8 | 0.5 | 0.6 | 237 MB |
| `high@0.8` | 1536 x 864 | 16.7 | 5.3 | 3.4 | 1.0 | 0.2 | 0.8 | 322 MB |
| `high@1` | 1920 x 1080 | 16.7 | 5.5 | 3.3 | 1.2 | 0.2 | 0.9 | 437 MB |
| `ultra@1` | 1920 x 1080 | 16.7 | 5.5 | 3.1 | 1.3 | 0.2 | 0.9 | 521 MB |
| `ultra@1.5` | 2880 x 1620 | 16.7 | 10.4 | 6.0 | 3.4 | 0.5 | 1.9 | 921 MB |
| `ultra@2` | 3840 x 2160 | 19.4 to 23.4, late | 19.4 to 23.1 | 10.6 | 7.6 | 1.1 | 3.8 | 1,482 MB |

- The passes were timed over four seconds, a little after the GPU column, so a row's parts do not
  sum to it exactly. The last pass, to the canvas, is not timed apart and is in "not in a timed
  pass" with the resolves.
- **The readings wander with heat.** `ultra@2` read 19.4 to 20.3 ms in six short runs and 23.1 ms
  at the end of a run of all ten levels. Its row's parts are from that warm run.
- **The low tier does not get cheaper with fewer pixels** on this GPU: about 3 ms at every scale.
- **The page's processor time is the larger share at `ultra@1`:** 7.9 ms of a frame, against the
  GPU's 5.5 ms.

Timings were also taken on the Radeon 890M, which the plan did not ask for. They varied by 40%
from one run to the next and decide nothing here.

## Items 11 to 18 (decided: none is taken up)

Each was judged by the orchestrator, from timings and from captures enlarged three to ten times.
None was judged by the owner's eye, and none on a 4K display. A visitor comes no nearer than
0.45 m. Close-ups were taken at 0.225 m or nearer, which at 1080p shows what 4K shows at 0.45 m.

| # | Item | Found | Decided |
|---|---|---|---|
| 11 | Shadow filtering by tier | The key's shadow at medium filtering: 5.4 ms against 5.7 at `ultra@1`. The back lamp's at medium: no change. Up to 1.1% of pixels change by more than 2 of 255. | Left. 0.3 ms is not worth a second setting. |
| 12 | Occlusion at full resolution on ultra | 5.8 ms against 4.6 at 1600 by 900. No halo round the spokes at half resolution, enlarged three times, and the picture at full resolution looks the same. | Rejected. |
| 13 | Counts that ignore the tier | No facet on a spoke's corner, a bolt head, the centre lock or a hole's wall at 0.225 m. Carbon and lettering are sharp there. | Rejected. |
| 14 | Reverse depth | Wheel apart, from 6 m: nine pixels differ by more than 20, all one glint on a bolt. No lettering was found to shimmer without it. It costs nothing. | Rejected, as the plan has it: adopt only if it is seen. |
| 15 | What timing the GPU costs | 0.3 to 0.6 ms of the page's 7.9 ms of processor time a frame. | Left on. |
| 16 | Shading aliasing at low and medium | The picture's change as the camera turns a thousandth of a radian, about the centre lock, at the 99th centile: 18 at `low@1`, 17 at `medium@1`, 17 at `ultra@1`. No moire in the captures. | Rejected. |
| 17 | Sculpted fillets band | The upright's pocket is smooth at 0.225 m. | Rejected. |
| 18 | Shallow relief in 8-bit normal maps | The axle's ground journal shows no bands at 0.12 m. | Rejected. |

## The step up to more pixels (decided: left as it is)

Stage B asked whether the rule is too wary: at 1080p the RTX 4060 stays at `ultra@1`, 5.5 ms where
the rule wants 5.2, though `ultra@1.5` would hold at 10.4 ms.

- The rule takes a frame's time to grow as its pixels do. From `ultra@1` to `ultra@1.5` it grew
  1.9 times for 2.25 times the pixels. From `ultra@1.5` to `ultra@2` it grew 1.9 times for 1.8
  times the pixels: more than the rule takes.
- A level fails at 0.85 of a frame's time and is stepped up to at 0.7. The same level read 18%
  slower warm than cool, which is most of that gap.
- So the rule stays. What it costs is that this machine at 1080p draws `ultra@1` with two thirds
  of its frame to spare.

## What stage B changed in the tuner

All in `tuner.ts`, with the README brought into line.

- **Item 3, a slow processor.** A second of late frames is not judged when the GPU was at work for
  under half the time between frames. The plan had "under half the frame budget". That was tried
  first and failed: with the processor slowed six times the frames came a quarter of a second
  apart, the GPU's time for each read 15 to 35 ms, and the level walked down from `ultra@2` to
  `high@1`. A GPU with that little to do slows its own clock.
- **Item 4, holding.** A level counts as held after two windows running, five where the GPU can't
  be timed. A level stepped up to that fails before then is not climbed to again.
- **Item 5, room to step up.** Within a tier, `0.7 x (scale / next)^2` of the frame budget.
- **Item 6, ceilings.** A ceiling is set aside on a canvas with under 0.8 of the pixels it was
  found at, and applies again if the canvas grows back. The plan had "when the pixels change". The
  review showed that one row of pixels lost would then cost a browser with no GPU timer two
  shader compiles for a level known to fail.
- **Item 10, supersampling.** `ultra@1.5` and `ultra@2`, where the rung draws at most 8.3 M pixels
  and fits the GPU's largest texture. A canvas that grows past that is brought down before the
  next frame is drawn. Both rungs stay: see the findings.

Four things go beyond the plan's items. Each came from a measurement or from the review.

- **A level that fails a second time is not climbed to again**, whether or not it had held. Before,
  a level that held for a while and then failed was retried for ever: in a simulation of a level
  that holds for half of each turn of the camera, the old tuner changed level 19 times in four
  minutes and the new one 3 times.
- **A level the tuner falls through on its way down is no longer a ceiling.** Before, one busy
  moment capped the level for the rest of the visit.
- **Supersampling is left to GPUs that can be timed.** Without a timer the tuner only knows that
  the frame rate holds, and would sit at four times the pixels with the GPU flat out.
- **A stored level that is not a whole number is rounded.** Before, it broke the page.

## What the tuner remembers (settled)

It keeps the level it finds behind the curtain, as before. After that it keeps a **higher** level
that holds, and never a lower one.

- Keeping a higher level fixes what stage A found: a first visit that settles on `ultra@1` and
  climbs to `ultra@2` ten seconds later now starts the second visit at `ultra@2`, built at ultra,
  with no change of level after the curtain.
- Keeping a lower level was tried and dropped. The tuner steps up to a level only with more room
  than the level needs to hold (0.7 of the budget against 0.85). So a machine holding `high@1` at
  13 ms that falls to `high@0.8` in a busy moment can never climb back, and if that were kept,
  every later visit would start there too. The review found this, and a simulation confirms it.
- What this costs: a machine that really has become slower since it was last found starts too
  high and is walked down behind the curtain on each visit, until a visit finds it lower there.

## What stage B found

On the RTX 4060 in the installed Chrome, headless, on the dev server. The softbox spike was using
the same GPU for part of the time, so the GPU times are a first look.

- **Supersampling is reached and remembered.** At a canvas of 1250 by 584 a first visit lifts the
  curtain at `ultra@1` and steps to `ultra@1.5` and then `ultra@2` within fifteen seconds of
  that. The second visit builds ultra and starts at `ultra@2`.
- **At 1080p the RTX 4060 stops at `ultra@1`, by a hair.** Pinned, on a canvas of 1920 by 1080:

  | Level | GPU time | Textures on the GPU |
  |---|---|---|
  | `ultra@1` | 5.6 ms | 521 MB |
  | `ultra@1.5` | 10.7 ms | 921 MB |
  | `ultra@2` | 20.3 ms, frames late | 1,482 MB |

  The step to `ultra@1.5` needs `ultra@1` under 5.2 ms, and it read 5.4 and 5.6. The rule takes
  the frame's time to grow as the pixels do, which predicts 12.6 ms where 10.7 was measured. Stage
  C's numbers, taken with nothing else on the GPU, decide whether the rule should be less wary.
- **The downscale at 1.5 does not shimmer by measurement.** Nine pictures at each level, the
  camera turned a thousandth of a radian between them. The change from one to the next, at the
  99th centile of pixels, on a scale of 255: 13.6 at `ultra@1`, 10.9 at `ultra@1.5`, 10.7 at
  `ultra@2`. Nobody has yet judged it by eye in a window.
- **A canvas that grows is never drawn too large.** From `ultra@2` at 1250 by 584 to a canvas of
  2585 by 1432, no frame had more pixels than the canvas's own.
- **A processor slowed six times leaves the level alone** for 25 seconds, and the tuner climbs on
  when it is let go.
- **With the GPU's timer hidden** the RTX 4060 stops at `ultra@1`, and the Radeon 890M at `high@1`
  with no change of level in 52 seconds.
- **The Radeon 890M, timed,** holds `high@1` at 7 to 9 ms on both visits.

Not checked: any of it by eye in a real window, Firefox or Safari, and a real display of 4K.

## The landing page's script budget (set)

`landing.spec.ts` allowed 45 KB and the page loads 46,806 bytes: 38 KB of framework, and 8 KB of
layout and page, which was 4 KB when the budget was written. Stage B adds nothing to it. The
budget is now 46 KB, the least that passes, so the next addition is still caught.
`pnpm test:e2e`: 76 passed before the change and the budget test alone failed; it passes now.

## How to measure on this machine

- **Which GPU draws.** The installed Chrome is set to high performance in Windows and draws on the
  RTX 4060. The Chromium that browser automation uses by default draws on the Radeon 890M, because
  Chrome ignores the adapter preference on Windows. To automate on the RTX 4060, point the
  automation at the installed Chrome (`CODEGPT_BROWSER_PATH`).
- **Comparing captures.** The wheel's textures are made with `Math.random`, so two loads differ in
  about 15% of their pixels. Replace `Math.random` with a seeded generator before the page loads,
  and two loads are identical. Emulate reduced motion to hold the view still, and hide the status
  line and the buttons, which sit over the canvas.
- **Counting GPU memory.** Wrapping `GPUDevice.prototype.createTexture` before the page loads lists
  every texture with its size, format and sample count.
- **Trying the tuner's rules.** `autoTune` runs under Node against a made-up engine and clock: it
  needs `performance.now`, `document`, `localStorage` and `devicePixelRatio`, and an engine with
  `enabledExtensions`, `getGPUFrameTimeCounter`, `getRenderingCanvas`, `getCaps`,
  `areAllEffectsReady` and the two frame observables. That gives each rule a case of its own, and
  the old tuner can be run on the same cases.
- **Hiding the GPU's timer.** Wrapping `GPUAdapter.prototype.requestDevice` and the adapter's
  `features` before the page loads, to drop `timestamp-query`, gives the path Firefox and Safari
  take.
- **Timing a still view.** A pinned level is drawn in every frame, so it can be timed with reduced
  motion emulated. Without a pin, a still picture is not drawn and the status line holds its last
  reading: leave reduced motion off, or drag.
- **A display's scaling.** An emulated pixel ratio does not scale the box a `ResizeObserver`
  gives. Start the browser with `--force-device-scale-factor=1.25` and no emulated viewport.
- **The GPU's time for each pass.** With timing on, each render target has `gpuTimeInFrame`, and
  the engine has `gpuTimeInFrameForMainPass`. Reading them from outside the page needs a handle on
  the engine, which stage C put in `stage.ts` for the measuring and took out again.
- **Run to run.** Take a level's time from several short runs. A long run warms the GPU, and the
  last levels in it read slow.

The scripts used for stages A to C were temporary and are not in the repo.
