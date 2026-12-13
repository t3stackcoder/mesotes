# Plan: what Babylon.js can still give the wheel

## Mission

You are the principal architect, acting as orchestrator. You plan the work, assemble a team of
subagents for it, and answer for what they deliver. Each subagent gets the model and effort its
task needs, from Sonnet 5.5 at medium effort to Opus 5.5 at extra high: Sonnet for reading,
listing and mechanical changes, Opus for judgement, rendering and review. Independent work runs in
parallel. Measurements on the reference machine run alone, since anything else on the GPU would
skew them. Every subagent's report is checked before anything is built on it. As
[CLAUDE.md](CLAUDE.md) says: as simple as possible, but no simpler. The balance below decides every
trade, and the owner has the last word on the look.

## The aim

Find what Babylon.js 9 and WebGPU offer that [@mesotes/webgpu](packages/webgpu) does not use,
and bring in what makes the wheel at `/wheel` more real, without a frame that stutters.

The package is on the latest Babylon.js, 9.39.0. So the question is not whether it is behind, but
how much of that release it uses, and whether what it does by hand has a better answer there.

Everything is judged on the reference machine: the RTX 4060, in the installed Chrome, in a real
window.

## The balance

Every change is weighed by three things, in this order.

1. **Realism is the goal.** The wheel should look like a photograph of the real parts in a real
   studio: light and materials that behave as they would. It is what is pushed for, and the last
   thing given up.
2. **Smoothness is the floor.** Whatever moves does so without a late frame, a stutter or a
   hitch. It is not traded away, except for an exception named in this file with its reason,
   such as the build before the wheel is first shown.
3. **Fidelity is the budget.** Resolution, shadow sharpness, geometry, texture detail and
   sampling take whatever time a frame has left.

When something has to give, fidelity gives first. Then a realism feature moves up a tier, so a
machine that draws it smoothly keeps it and one that can't goes without. Smoothness does not give.

Realism is often cheap: right values for a material, and light that obeys the physics, cost
little in a frame. So a change is first made right, then made detailed.

## How a change is judged

- **Pictures.** The nine views ([views.ts](e2e/wheel/views.ts)) before and after, compared to the
  pixel ([compare.ts](e2e/wheel/compare.ts)), and against the reference photographs. A change of
  look is drawn two or three ways, side by side, for the owner to pick.
- **Motion.** [play.ts](e2e/wheel/play.ts) plays the wheel apart and back together, on Windows'
  *Balanced* and *Power saver* plans. A change may add no late frame. The GPU's time for a frame,
  still and moving, is recorded before and after at every level the tuner climbs to.
- **Tiers.** Each feature names the lowest tier it is drawn at, and the tuner still finds and
  holds a level on the reference machine.
- **Hitches.** Whatever compiles shaders or builds resources does so before the wheel is shown,
  or off stage, never while it moves.
- **The rest.** `pnpm check` and `pnpm test:e2e` pass, so a visitor without a GPU is still told
  why and sent none of the engine. The README's WebGPU section stays true.

## 1. A baseline

Before anything changes, record the wheel as it is: the nine views at each tier, `play.ts` on both
power plans, and the GPU's time for a frame, still and moving, at each level. Every later step is
compared with this, so it is measured fresh, and kept with the pictures it was made from.

## 2. References

Gather photographs of the real parts under studio light: a carbon fibre rim, a drilled brake disc,
a six-piston caliper, a track tyre's sidewall and tread, bare, lacquered and turned metal, and a
braided line. The owner approves the set. Every judgement of realism is made against it, so that it
is not taste each time.

## 3. What the package uses

Read every module of the package and list each Babylon.js and WebGPU feature it uses: the module,
the tiers it is on, and what it costs. Mark what the package does by hand where Babylon.js may have
its own, such as the studio's light computed in code and the softbox shade. This is read from the
code, not from the README, and written here.

| Feature | Module | Tiers | Cost | By hand? |
| ------- | ------ | ----- | ---- | -------- |

## 4. What Babylon.js 9 offers

List what 9.39.0 offers for rendering, from its changelog, its documentation and the installed
source, not from memory.

- **In scope:** lights, shadows, materials, the light of the environment, post-processing,
  anti-aliasing, the frame graph, compute shaders, geometry, textures and shaders made in code,
  animation, and what makes a frame cheaper, such as snapshot rendering, culling and instancing.
- **Out of scope** unless the wheel needs it: physics, GUI, XR, audio, particles, sprites,
  navigation, Gaussian splats and model loaders.

## 5. The gaps

One table of every feature from step 4 that the package does not use. For each: what it would make
more real or smoother on the wheel, its likely cost in a frame, the tier it would sit in, and a
verdict of **adopt**, **try** or **skip**, with the reason. Skipping because the wheel has no use
for it is a verdict. What matters is that each is decided, not left unasked. The owner reviews the
table before anything is tried.

| Feature | What it would give the wheel | Likely cost | Tier | Verdict | Why |
| ------- | ---------------------------- | ----------- | ---- | ------- | --- |

These bear most on what the wheel shows, so they are checked first. Each is from memory until
step 4 confirms what 9.39.0 has.

- **Rectangular area lights.** The studio's softboxes are rectangles. Today they light the wheel
  as an image computed in code, with a lamp at each for shadows.
- **Shadows of the environment's light.** Babylon.js's own answer to what the softbox shade does
  by hand: dimming what a part mirrors where something stands between it and the light.
- **The OpenPBR material,** which may model clear-coated carbon and bare metals more truly.
- **The frame graph,** which could hold the chain of effects the package builds by hand.
- **Temporal anti-aliasing, screen-space reflections, depth of field and motion blur.**
- **Compute shaders,** to make textures and geometry on the GPU, so the wheel is ready sooner.

## 6. Experiments

Each **try** is made on the wheel, one at a time, the most realism for the least time first. Each
is judged as above, then adopted, moved up a tier, or dropped, and the outcome and its reason go
into the table. A dropped experiment leaves no code behind.

## 7. Adoption

What any scene would use goes into the package, and what only the wheel needs stays in the wheel's
own code. What it replaces is removed. Its tier, its cost and what it does are written into the
README, and the wheel is measured again against the baseline.

## A second scene

The wheel stays the test until a gap marked **adopt** or **try** cannot be shown on it: glass and
other clear materials, liquids, particles, or a scene of many objects. Then a second scene is
proposed to the owner, with the gaps it would show, before any of it is built.
