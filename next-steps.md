# Next step: the loader's light

Written 2026-12-09.

One thing is left on the `/wheel` page. The light that goes round the tyre while the wheel loads still stutters, and it has to look smooth.

## Why it stutters

Chrome draws every page, and runs every WebGPU call, on one thread of its GPU process. While that thread does a long piece of work for the wheel, it presents nothing: the light stands still, then jumps to where it should be. The page cannot move that work to another thread, and what could be taken off it has been. What remains:

- **Every visit:** two stalls in the first second, of about 170 ms and 55 ms, while the browser finds the GPU and makes its device. Then four of 25 to 42 ms, each while the GPU's memory for the picture is set aside.
- **A first visit as well:** 37 pairs of shaders, each read for 13 to 21 ms, and a handful of shaders compiled once and kept, at 58 to 172 ms each.

So the stalls stay, and the light has to be one that does not show them.

## What to change

The light is the `.glint` box in [+page.svelte](apps/web/src/routes/wheel/+page.svelte): an arc of 55° with round ends, turning once every 1.4 seconds. The drawing is 112 px across, so the arc's hard edge moves at 224 px a second, and a 40 ms stall is a jump of 9 px.

Soften it, slow it, or both: a light that fades out at each end and has no edge to jump, turning more slowly. How far to go is a matter of looks, to be judged by eye.

Three things must stay as they are:

- What turns is a box about the drawing, and it turns by a CSS animation of `transform` alone. That is the one kind of motion the browser carries on with while the page is busy (see the comment above `.glint`).
- A visitor who asks for less motion gets a light that stands still.
- The step's name and the progress bar are not part of this.

## How to check

- Use the production build, not the dev server, whose timings mean nothing: `docker compose up --build --wait --detach`, then http://localhost:3000/wheel.
- Watch the light all the way to the curtain's lift, and most of all through "Compiling the shaders". Do it on a first visit (clear the site's data) and on a repeat visit.
- `pnpm --filter web check` must pass.
