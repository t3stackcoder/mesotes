# Plan: a twin-turbo racing engine, and a prompt that builds the next scene

## Outcome

1. `/engine` shows a twin-turbo racing engine, built in the browser to the wheel's standard, that plays apart and back together with the wheel's controls.
2. Everything in `apps/web/src/routes/wheel` that a second scene can use lives in `@mesotes/webgpu`. The wheel looks and plays exactly as it does now.
3. The landing page has a section for the engine, as it has one for the wheel.
4. `/build-scene <subject>` builds the next scene the same way. It is the steps below, the bar, and a brief for each agent, kept in this repository. The engine is built by following it, which is its test.

## Decisions

These are the orchestrator's recommendations. They let the first agents start in parallel, so overrule any of them before work starts.

- **A Mesotes engine.** A 90° V8 with a flat-plane crank, four camshafts, four valves a cylinder, a dry sump, and a turbocharger outboard of each bank. Mesotes is its maker, as it is the wheel's: its name where a maker puts it, and its part numbers and ratings on the parts, in the wheel's lettering. No other maker's name, logo or design. The design agent settles the rest.
- **The engine only.** From sump to plenum and from damper to flywheel, with its turbochargers, manifolds and wastegates. No gearbox, intercoolers, radiators or chassis wiring.
- **True size, in metres.** An engine is about as large as the wheel, so the stage's camera limits, fog, shadow ranges and effects hold.
- **It comes apart in every direction.** The heads lift along their banks, the sump drops, the turbochargers leave sideways. The wheel says how far it reaches along its axle. The shared stage must frame and light the box a scene fills instead. This is the one place where the extraction is more than a move.
- **What it stands on** is the design agent's to propose.
- **The package stays free of Svelte.** It is built with `tsc`. The page's shell (curtain, controls, readout) becomes one shared component in `apps/web/src/lib`. Everything else that is shared goes to the package.
- **`/build-scene` is a project skill**, in `.claude/skills/build-scene`, so it is checked in beside CLAUDE.md and anyone's session can run it.
- **One working tree, no commits.** `wheel/stage.ts` has uncommitted work (zoom on the cursor), and the extraction starts from it. Agents that run in parallel write to different files. Nothing is committed until you say.

## The bar for a scene

The second and third lines are the engine's, and each scene's design step writes its own. The rest hold for every scene, and go into `/build-scene` as they are.

- Every part the thing has is there, down to its fasteners, seals and springs. At the top tier no texture stands in for a part.
- Real proportions, and a mechanism that would run: bore, stroke and rod length, crank throws and firing order, valve sizes and lift, cam timing, camshafts geared at half the crank's speed, compressor and turbine wheels with real blade forms.
- Each surface has the finish it is made with: cast and machined aluminium, forged and ground steel, anodised fittings, heat-coloured exhaust, carbon fibre, braided hose.
- It is a Mesotes product. The name, part numbers and ratings are cast, stamped or etched on its parts, as on the wheel and in the same lettering.
- It comes apart in an order its builder would accept, and its bolts turn out at their thread's pitch, as the centre lock does.
- It holds the frame budget at all four tiers, picked by the tuner.
- The same controls: to the start, reverse, pause, forward, to the end, the slider with its phase name, Follow parts and Reset view. A play takes ten seconds, a skip two.

## Steps

| Step | Work | Agent | Needs |
| --- | --- | --- | --- |
| 0 | Draft `/build-scene`: the playbook and each role's brief | orchestrator | — |
| 1a | Extract what the wheel can share | Opus 5.5 · high | — |
| 1b | Design the engine | Opus 5.5 · xhigh | 0 |
| 2 | Add what an engine needs to the package | Opus 5.5 · high | 1a, 1b |
| 3a | Block and sump | Opus 5.5 · high | 2 |
| 3b | Crank, rods and pistons | Opus 5.5 · high | 2 |
| 3c | Heads and valve train | Opus 5.5 · high | 2 |
| 3d | Cam drive, pumps and front cover | Sonnet 5.5 · high | 2 |
| 3e | Turbochargers and exhaust | Opus 5.5 · high | 2 |
| 3f | Intake, fuel and ignition | Sonnet 5.5 · high | 2 |
| 3g | Engine page and landing section | Sonnet 5.5 · medium | 1a |
| 4 | Assemble, sequence, put on the stage | Opus 5.5 · high | 3a–3f |
| 5 | Review | Opus 5.5 · xhigh | 4, 3g |
| 6 | Fix what the review found | Sonnet or Opus 5.5 · medium–high, by finding | 5 |
| 7 | Correct `/build-scene` by what the run taught | orchestrator | 6 |

Steps that share a number run in parallel, and 3g can start as soon as 1a is checked. Between steps the orchestrator checks each agent's work before the next builds on it: `pnpm check`, then both pages run and looked at in a browser that has WebGPU. An agent's report is a claim until then.

### 0 and 7. The prompt

`/build-scene` holds steps 1b to 6 as a playbook: who is briefed with what, on which model and effort, and what is checked before the next step. It holds one brief per role (designer, package, part builder, page, assembler, reviewer), each naming the wheel's files to read as the standard. Step 1a is not in it: the stage is shared once.

Every agent from 1b on is briefed from it. Where a brief had to be amended to get the engine right, step 7 puts the amendment into the skill, and takes out anything that turned out to be the engine's alone.

### 1a. Extract

Move, don't redesign. A thing is given a parameter only where the engine needs it to differ.

| From the wheel | To | Stays with the wheel |
| --- | --- | --- |
| `playback.ts`: `ease`, `journey`, `frameSpan` | package | the lock's thread, `detailFrame` |
| `parts.ts`: pieces and moves, fasteners, turned parts, metals and finishes, lettering on parts, copies round an axis | package | its timings |
| The part files: what is not the wheel's alone, such as a hose | package | the parts |
| `wheel.ts`: placing every piece for an amount, and saying what box the whole then fills | package | stations, what turns with the axle |
| `stage.ts`: the studio (backdrop, lamps, floor, environment), tuner and effects, the loop that draws only what changed, zoom on the cursor, play, skip, pause, seek, reset, wake | package | the shade under the tyre, its camera path, its sizes |
| `+page.svelte`: curtain, controls, readout, failure message | `apps/web/src/lib` | title, labels, phase names, the curtain's drawing |
| `scripts/wheel.test.ts`: tests of what moved | package, run by its `check` | tests of the lock and its camera |

Done when `pnpm check` passes and the wheel, at a pinned level, matches pictures taken before the change from the same views and amounts.

### 1b. Design the engine

Research how such an engine is really built. The result is code, not a document: `apps/web/src/routes/engine/design.ts`, which every builder imports. It holds each part's name and dimensions from one datum, the figures the mechanism runs on, every fastener's place and thread, the finish of each surface, what is written on each part, how many of each part each tier draws, and the disassembly as named phases with their stretch of the sequence and the way each part leaves. Its report lists what the package lacks to build it, and may redraw the split of step 3.

### 2. Add what an engine needs to the package

Only what 1b's report lists, and existing helpers first (`revolve`, `sweep`, `drilled`, `sculpt`, `turned`, `milled`, `carbonFibre`, the fasteners). Likely: gear teeth, coil springs, blades for the compressor and turbine wheels, scroll housings, and the finishes above. Each new form is proven on the stage here, before any part depends on it.

### 3. Build

One file and one builder per agent, as the wheel has: `block.ts`, `crank.ts`, `head.ts`, `drive.ts`, `turbo.ts`, `intake.ts`. Each returns its pieces as the wheel's builders do, takes its sizes from `design.ts`, and sheds detail by tier through `Quality`. Each agent reads the wheel file nearest its own first, and checks its part by drawing it.

3g builds `/engine/+page.svelte` on the shared shell, and the landing section: a new entry beside the wheel's, with its own line drawing in `lib/scenes` and a link to `/engine`.

### 4. Assemble and sequence

`engine.ts` gives each piece its moves. `playback.ts` holds the phase names and the close camera's path, with tests as the wheel's has. `stage.ts` puts the engine on the shared stage.

### 5 and 6. Review and fix

A fresh agent is given the diff, not our conclusions. It checks correctness, CLAUDE.md, that the wheel is unchanged, and that the package's new parts are general and not wheel-shaped or engine-shaped. It judges the engine against the bar above from pictures of every phase at every tier. The orchestrator verifies each finding before anyone fixes it.

## Risks

- **The wheel regresses in the extraction.** The draw loop is subtle (waking the GPU, lingering frames, effects made off stage). Hence move, don't redesign, and the before and after pictures.
- **Framing a box is new.** The camera's fit and the lamps' shadow ranges follow one axis today. This part of 1a is tested on its own.
- **An engine has several times the wheel's parts.** Building it in the browser may take far longer than the wheel's few seconds, and drawing it may not hold the budget. Bolts, valves and pistons are instanced, the design sets what each tier draws, and step 2 times a first rough count.
- **Some forms are new to the package:** blades, scrolls, cast ports. Step 2 settles them before step 3 starts.
- **An agent may have no WebGPU in its browser.** It then says so, and the orchestrator does the looking.
- **The prompt is proven on one scene.** It may still carry assumptions that are the engine's. Step 7 takes out those we can see, and the third scene finds the rest.
