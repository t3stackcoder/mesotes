# Next steps

Tracks the work in `WEBGPU-PLAN.md`. Update it as each stage ends.

## Where things stand

Stage A is done (2026-12-12). Stages B to E are not started.

| Stage | State |
|---|---|
| A. Make ultra real and measurable | Done |
| B. The fidelity a viewer sees | Next |
| C. The rest, then measure | Not started |
| D. Further spikes | Not started |
| E. Demos | Not started |

## Next: stage B

1. **Softbox occlusion spike.** One agent in its own git worktree, on a throwaway branch. It hands
   back a go or no-go with captures and timings. Brief it with the known obstacles in section 3a of
   the plan.
2. **The tuner as one piece.** Items 3 to 6 with the supersampling rungs (item 10), all in
   `tuner.ts`. This work also settles what the tuner remembers (below).
3. **A read-only review** of the tuner diff, by a reviewer who gets the diff and the plan's items
   but not the reasoning behind the changes.

### What the tuner remembers (stage B's to settle)

The tuner writes its level down once, when it first settles, and not when it steps afterwards. So
the next visit can build at a tier the machine has already outgrown. On the RTX 4060, one first
visit settled on `ultra@1` and the second visit built ultra. Another first visit settled on
`high@1`, stepped up to ultra a second later, and the ultra build came only on the third visit.

The alternative is to remember every level that holds, which also remembers a dip caused by a busy
moment. Item 4 redefines when a level counts as held, so the choice is made with that rule, and is
reported with the evidence for it when stage B ends.

### The landing page's script budget (stage B's to set)

`landing.spec.ts:167` fails on `main` with 46,810 bytes against a limit of 46,080, with or without
stage A's changes. Stage B sets the budget as it needs.

## What stage A changed

- **A level can be pinned.** `/wheel?level=ultra@1.5` builds the wheel at that tier and holds it at
  that level. The tuner still measures and reports, never steps, and writes nothing to
  `localStorage`. The scale may be anything up to 2. An address that asks for a level there isn't
  leaves the tuner in charge.
- **The wheel is built at the tier the machine last settled on.** `buildTier` in `tuner.ts` gives
  that tier, and the probe's tier on a first visit.
- **The image pipeline no longer multisamples when ambient occlusion is on** (`effects.ts`).

## What stage A found

Measured in a headless browser at a 1265 by 652 canvas, one-second readings, so treat the timings
as a first look and not as the numbers stage C will record.

- **Win 1 is free.** Captures at `high@1` before and after are identical in every pixel. One
  4x half-float target is gone: 26 MB at this size, which is 66 MB at 1080p.
- **Pins and the build tier work on both GPUs.** A pin at `ultra` builds the 512 environment, a pin
  at `low` the 128 one, and a stored level one above the guess builds ultra.
- **The RTX 4060 has room to spare.** GPU time per frame against a 16.7 ms budget:

  | Level | RTX 4060 | Radeon 890M |
  |---|---|---|
  | `low@0.5` | 2.2 ms | 1.7 ms |
  | `high@1` | 5.1 ms | 6.0 ms |
  | `ultra@1` | 5.5 ms | 6.9 ms |
  | `ultra@1.5` | 5.7 ms | 10.9 ms |

- **A machine last found low builds low, then climbs.** The status line can then read "high
  detail" over a low build until the next visit. This is the reverse of the plan's first finding,
  and it follows from the memory question above.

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

The scripts used for stage A were temporary and are not in the repo.
