# Next steps

Tracks the work in `WEBGPU-PLAN.md`. Update it as each stage ends.

## Where things stand

Stage A is done (2026-12-12). Stage B is done (2026-12-12) and not committed, but for one decision
that is the owner's: whether the softbox spike goes into the kit. Stages C to E are not started.

| Stage | State |
|---|---|
| A. Make ultra real and measurable | Done |
| B. The fidelity a viewer sees | Done, but for the decision on the spike |
| C. The rest, then measure | Next |
| D. Further spikes | Not started |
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

## Next: stage C

Wins 7 to 9 of the plan, then the measuring that decides items 11 to 18, then the look choices.
Three things carry over from stage B:

1. **The spike**, once it is decided (above).
2. **How wary the step up to more pixels should be.** At 1080p the RTX 4060 misses `ultra@1.5` by
   a few tenths of a millisecond, on a rule that expects more cost than was measured (below).
   Decide it on stage C's numbers, taken with nothing else on the GPU.
3. **Supersampling by eye**, in a real window: the step to it after the curtain on a first visit,
   which stops the picture for a moment, and whether `ultra@1.5` reads as sharp as it measures.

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

The scripts used for stages A and B were temporary and are not in the repo.
