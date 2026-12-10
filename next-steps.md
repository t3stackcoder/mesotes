# Next steps: the wheel's performance

Written 2026-12-09, after a pass on the `/wheel` page's loader, reveal and exploded view.

## Where it stands

The work is in the working tree and **not committed**: [stage.ts](apps/web/src/routes/wheel/stage.ts), [wheel.ts](apps/web/src/routes/wheel/wheel.ts), [+page.svelte](apps/web/src/routes/wheel/+page.svelte), [tuner.ts](apps/web/src/lib/webgpu/tuner.ts), [effects.ts](apps/web/src/lib/webgpu/effects.ts) and the README's WebGPU section. `pnpm --filter web check` passes.

| Asked for | State |
|---|---|
| No stall a second after the curtain | Done. The tuner finds its level behind the curtain (`settled`). |
| Loader finishes before the curtain lifts | Done. The bar is at 100% when it lifts. |
| Smooth loader while shaders compile | Smooth on a repeat visit. Still about 25 fps for 1.6 s on a first visit. |
| A 2 second skip that is buttery smooth | 2 s, one ease. Late frames fell from 12–26% to 4–9%. Not zero. |

**Nobody has yet judged the motion by eye.** Every smoothness figure is a frame timing.

## To do, in order

1. **Look at it.** Use the production build, not the dev server, whose timings mean nothing: `docker compose up --build --wait --detach`, then http://localhost:3000/wheel. Check a first visit (clear the site's data), a repeat visit, both skips, Forward, Reverse and Pause. The header's pause switch was not tested at all.
2. **Check the resting shadow.** Its softness is now set in metres (`SOFTENING` in effects.ts) and is equal both ways. It used to be about a third softer one way than the other, and the new value is the mean of the two. If it looks wrong, that constant is the only thing to change.
3. **Commit**, if the look is right.
4. **Moving frames, if the skip still looks rough.** See below.
5. **First-visit loader, if it matters.** See below.

## What is left, and why

**Moving frames.** A frame the wheel moves in costs more than a frame has time for, so some are shown late. The cause is draw calls, not the GPU. Such a frame redraws both shadow maps, since what casts the shadows has moved: 92 casters for each of 2 lamps, so 184 draws on top of the 155 a standing frame has. Every draw costs processor time twice, on the page and then in the browser's GPU process, which works after the page hands over.

| | Standing frame | Moving frame |
|---|---|---|
| Draws | 155 | 339 |
| Page time | about 6 ms | about 8.4 ms |
| Browser's GPU process (from a trace) | about 5 ms | about 9 ms |
| Together | about 11 ms | about 17.5 ms |
| Late frames | about 1% | 4–9% |

A frame has 16.7 ms. A standing one fits with room to spare. A moving one sits at the limit, so any that runs a little slow is shown one refresh of the display late. The slowest 1% take 18–20 ms on the page alone. The GPU itself spends 7–9 ms of its 16.7 either way.

- Whether what is left can be seen is not known. On the 240 Hz display it was measured on, a late frame is 4 ms late, and each part is placed by the frame's own time, so the motion stays true and only its rhythm is uneven. On a 60 Hz display the same overrun would cost a whole frame and show more. That is reasoning: nothing was measured at 60 Hz.
- The one lever left is fewer draws: merge each piece's casters into one mesh that is drawn into the shadow maps and nowhere else. A piece moves as one, so nothing is lost. It is a change to how the wheel is built, and the merged mesh must be kept out of the camera's pass and out of the loop that makes shaders. The pieces have not been counted, so how many of the 184 draws it saves is not known yet. Count them first.
- Tried or ruled out, so not worth trying again:
  - Workers: there is nothing to share out. One thread hands draws to one GPU device.
  - A lower level from the tuner: the GPU has room to spare.
  - Redrawing shadows every other frame: a moving part then shades itself.
  - `freezeActiveMeshes`: copies of a part stop moving.
  - `freezeMaterials`: saves under 0.6 ms.
  - Babylon's snapshot rendering: helps standing frames only.

**First-visit loader.** The wheel has 36 distinct PBR shaders. The browser reads each for about 40 ms on the thread that also draws the page, so the loader's light steps along at 25 fps until they are read. The page cannot move that work. Two ways out:

- Slow or soften the light, so that 25 fps does not show. Small, but it changes the loader's look.
- Fewer shader variants. About nine pairs differ by a single line, which suggests one material drawn both as copies and not. That is work on the materials.

**Small hitches behind the curtain.** While "Tuning the picture" shows, the step from 80% to 100% resolution stops the loader for 51 ms (144 ms on a first visit). Bloom's blur shader depends on the resolution and is compiled on the spot. On this machine the tuner's first guess is always one step low. Remembering the level a machine settled at would skip the step on a repeat visit.

## Worth knowing before touching this code

- [effects.ts](apps/web/src/lib/webgpu/effects.ts) sets `engine._pipelineWaitOwner`, which Babylon marks internal, to have post-process shaders compile off the main thread while off stage. It removed a 436 ms freeze. Check it still holds after any Babylon upgrade (now 9.39.0): the sign of failure is that freeze coming back at the first drawn frame.
- `createEffects` now expects the scene to have fitted each lamp's frustum before it is called. `aim` in stage.ts does that. For a lamp left unfitted, the shadow's softness and set-back come out as nonsense.
- While the tuner finds its first level it judges a third of a second at a time. Two slow windows running send it down a level for good. It has settled right on every load so far, but that is the place to look if a machine settles too low.

## Unrelated, found along the way

- The e2e test "the page stays inside its performance budget" fails: the landing page sends 46,808 bytes of script against a budget of 46,080. It fails the same on the committed code.
- The README says of the WebGPU helpers that "No page of the site uses it yet", a few lines above its description of the wheel page that does.
- `git worktree list` shows a worktree left by an earlier session, at commit 2e3f669.

## Measuring again

The scripts were throwaway and are gone. What took time to find out:

- Drive Chrome itself, with its window open, through Playwright from `e2e/node_modules`. Without these flags Chrome takes the window for hidden and draws one frame a second: `--disable-features=CalculateNativeWinOcclusion --disable-backgrounding-occluded-windows --disable-renderer-backgrounding --disable-background-timer-throttling`.
- Time frames with nothing else running: wrap `requestAnimationFrame` in an init script, and count a frame as late when its time is more than 18.5 ms after the one before. A trace or a profile adds a fifth or more to every frame. A screenshot stops frames for long enough that the tuner steps down.
- The machine runs up to a fifth faster or slower from one run to the next. Compare old and new back to back: build the committed code in a scratch folder (`git archive HEAD apps/web | tar -x`) and serve it on another port.
- `vite preview` must be restarted after each build, or it serves the build before.

For reference, on this machine (240 Hz display, a frame every 16.7 ms), old against new:

| | Old | New |
|---|---|---|
| Page time, standing frame | 6.1–6.8 ms | 5.9–6.6 ms |
| Page time, moving frame | 10.1–11.7 ms | 8.2–8.6 ms |
| Sent to the GPU per moving frame | 509 KB | 43 KB |
| Late frames, standing | about 1% | about 1% |
| Late frames, skip | 12–26% | 4–9% |
| Late frames, Forward and Reverse | 12–25% | 5–8% |
| Curtain begins to lift, repeat visit | 8.8 s | 10.2 s |
