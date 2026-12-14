# A twin-turbo racing engine and a Codex skill for the next scene

Build a working exploded view early. Use the real stage to prove the engine comes apart cleanly, stays in frame and fits the rendering budget. Then replace one rough assembly at a time. Each replacement should leave a playable scene.

## How we work under constraints

**Keep the result fixed. Question the work we think it takes.** The engine needs 32 valves. How many distinct meshes do they need? Which moves can they share? Which details can a shadow map actually resolve?

For each consequential design choice, the lead and the builder work through these questions in order.

1. **What must stay true?** Name the visible result, mechanical relationship or measured limit at stake. Treat the proposed implementation, including the ones in this plan, as open to challenge.
2. **Can we remove the cause of failure?** Derive mating parts from one dimension. Generate repeated shapes once. Compute a fixed value when the part is built. Look for work to delete before making it faster.
3. **What is the smallest test that could prove us wrong?** Try the worst case early, on the real code path. A single valve proves its shape. A full bank in motion exposes the cost of repetition. Use the cheapest test that answers the question.
4. **Did the whole scene improve?** Compare like for like. Check what the change costs elsewhere, including startup, memory, motion, appearance and code complexity. Discard complexity that earns no repeatable gain. Keep the simplest design that meets the standard.

When a test fails, change the assumption that led to it and rerun the same test. Keep independent work moving. Lowering the standard, hiding a part, widening a budget after a miss or buying faster hardware leaves the original problem open.

## What ships

- `/engine` builds a Mesotes racing engine in the browser. It comes apart and goes back together with the wheel's controls.
- `/wheel` looks and plays as it does today, including zoom towards the cursor. Both scenes use `@mesotes/webgpu` and a shared Svelte shell.
- The landing page gives the engine its own section, line drawing and link beside the wheel.
- `$build-scene <subject>` runs the same workflow for the next scene. Write the Codex skill first and use it to build the engine.

## The standard

**For every scene**

- Model at true size in metres. At the top tier, model every part down to the fasteners, seals and springs. Preserve the shape and function of the assembly as detail decreases.
- Give each surface its manufactured finish. Cast, stamp or etch the Mesotes name, part numbers and ratings where a maker would put them, using the wheel's lettering. Use original designs throughout.
- Take things apart in an order a builder would accept. Threaded fasteners turn at their pitch until they disengage. Reversing or seeking returns each part to the same pose at the same point in the sequence.
- Meet the measured frame budget on hardware suited to each of the four quality tiers. Check both automatic tuning and fixed levels.
- Keep the wheel's controls for start, reverse, pause, forward, end, the phase slider, Follow parts and Reset view. Full playback takes ten seconds and a skip takes two.

**For this engine**

- A 90° V8 with a flat-plane crank, four camshafts, four valves per cylinder, a dry sump and one outboard turbocharger per bank. Include the manifolds and wastegates. Stop at the sump, plenum, damper and flywheel. Leave out the gearbox, intercoolers, radiators and chassis wiring.
- Reconcile bore, stroke, rod length, crank throws, firing order, valve sizes, lift and timing. The cams turn at half crank speed. Model the compressor and turbine blades with their actual curvature and twist.
- Show cast and machined aluminium, forged and ground steel, anodised fittings, heat-coloured exhausts, carbon fibre and braided hose. The designer proposes the support and checks that it leaves room for the sump to drop.

## Who does what

Follow [AGENTS.md](AGENTS.md). The lead owns integration and verification. Use parallel agents where the work is independent and fits the available slots. Give each writer exclusive ownership of its files. Keep one working tree, preserve the existing edits in `apps/web/src/routes/wheel/stage.ts`, and make no commits without instruction.

| Step | Work | GPT model | Effort | Needs |
| --- | --- | --- | --- | --- |
| 0 | Draft the skill, set up verification and capture the wheel | GPT-6.3 Astra | xhigh | — |
| 1a | Extract the shared stage and wheel helpers | GPT-6.3 Astra | high | 0 |
| 1b | Design the engine and its interfaces | GPT-6.3 Astra | xhigh | 0 |
| 2a | Build the moving mock engine and test framing | GPT-6.3 Astra | high | 1a, 1b |
| 2b | Prove the new geometry with one production turbocharger | GPT-6.3 Astra | high | 1a, 1b |
| 2c | Measure the complete workload and set assembly budgets | GPT-6.3 Astra | high | 2a, 2b |
| 3a | Block and sump in `block.ts` | GPT-6.3 Astra | high | 2c |
| 3b | Crank, rods and pistons in `crank.ts` | GPT-6.3 Astra | high | 2c |
| 3c | Heads and valve train in `head.ts` | GPT-6.3 Astra | high | 2c |
| 3d | Cam drive, pumps and front cover in `drive.ts` | GPT-6.2 Sol | high | 2c |
| 3e | Both turbos, manifolds and exhaust in `turbo.ts` | GPT-6.3 Astra | high | 2c |
| 3f | Intake, fuel and ignition in `intake.ts` | GPT-6.2 Sol | high | 2c |
| 3g | Engine page and landing section | GPT-6.2 Sol | medium | 1a, 1b |
| 4 | Finish assembly, camera, sequence and optimisation | GPT-6.3 Astra | high | 3a–3g |
| 5a | Inspect every phase at every tier | GPT-6.1 Terra | high | 4 |
| 5b | Independently review the code, images and measurements | GPT-6.3 Astra | xhigh | 4 |
| 6 | Fix and recheck findings | Original task's model | Original effort | 5a, 5b |
| 7 | Test and refine the reusable skill | GPT-6.3 Astra | xhigh | 6 |

Use **GPT-6 Luna** at **low** effort for bounded lookups and mechanical edits when handing them off saves time. Use **GPT-6.2 Sol** at **medium** effort for routine integration. The lead handles small edits directly. Model choices belong in the role briefs so the workflow can be updated in one place.

## 0. Establish the reference

Write `.agents/skills/build-scene/SKILL.md` with the common standard, the four questions above, sequence, checks and role briefs. Cover design, package work, assembly builders, page, integration, visual inspection and independent review. Each brief names the relevant wheel files, inputs, files it owns, fixed requirements and the assumption most likely to cause rework. Give the builder freedom to replace the proposed method. Keep the one-time wheel extraction in this plan.

Try the brief on a mechanical watch before assigning engine work. If it prescribes six builders, engine-sized clearances or an axle, move those assumptions out of the skill now.

Run `pnpm check` and record any existing failures. Find a browser that actually renders the wheel with WebGPU. Use that browser for comparable captures and timings throughout. Builders without WebGPU can run geometry and motion tests and send exact views and amounts to the lead for capture. Mark missing visual checks as outstanding.

Before touching the wheel, keep a runnable baseline of the current working version, including the cursor zoom changes. Record the adapter, browser, viewport, pixel ratio and level. Keep review captures under the ignored `exploded-view-pairs/` directory.

| Run | What to record |
| --- | --- |
| Fixed level, for example `?level=high@1` | Seed procedural randomness in the capture harness only. Save the assembled, intermediate and fully separated views at matching camera poses in portrait and landscape. Time cold start and playback separately. |
| Automatic tuning, no level parameter | Wait for settling. Exercise pause, idle, wake, reverse, seek, resize, cursor zoom, Follow parts and Reset view. Verify that drawing stops at rest and resumes correctly. A pinned level keeps rendering. |

Use the same sequence of amounts, camera poses and controls for local motion tests and browser captures. A builder without WebGPU can isolate a bad pose and the lead can replay it exactly. After each integrated change, run the relevant tests and `pnpm check`. Replay affected browser checks before dependent work proceeds.

## 1. Extract and design in parallel

### 1a. Keep the wheel working

Move shared code into the Svelte-free TypeScript package. Keep the draw loop intact, including the order of wake, rendering and idle decisions. Isolate the few inputs that vary between scenes. Keep the current wheel fit and lighting until the extraction passes the reference checks. Introduce three-dimensional framing separately in 2a so a visual change has a clear cause.

| Wheel source | Shared code | Wheel keeps |
| --- | --- | --- |
| `playback.ts` | `ease`, `journey`, `frameSpan` | Lock thread and `detailFrame` |
| `parts.ts` and part builders | Pieces, moves, fasteners, turned parts, finishes, lettering, radial copies and reusable forms such as hoses | Wheel parts and timings |
| `wheel.ts` | Placement and bounds of moving pieces | Stations and axle rotation |
| `stage.ts` | Studio, lamps, floor, environment, tuner, effects, draw loop, cursor zoom, playback, reset and wake | Tyre contact shade, camera path and dimensions |
| `+page.svelte` | Curtain, controls, readout and failure state in `apps/web/src/lib` | Title, labels, phases and curtain drawing |
| `apps/web/scripts/wheel.test.ts` | Tests for moved functions in the package's `check` script | Lock and wheel camera tests |

Compare captures and interaction traces against step 0. Resolve any unexplained difference before changing framing.

### 1b. Give builders one design

Research the mechanism and encode the design in `apps/web/src/routes/engine/design.ts`. Give all builders one datum, axes, dimensions, mating surfaces, fastener locations and threads, finishes, markings, part counts by tier, named phases, timing and paths. Assign each shared fastener and interface to one builder. List the missing package helpers and identify the most expensive repeated parts.

Make mismatches hard to introduce. For example, define the head bolt pattern once in bank coordinates. Derive the block holes, gasket openings, head bores and fastener axes from it. Derive bolt rotation from axial travel and thread pitch so the two cannot drift during a seek. Check the resulting geometry against independent constraints such as bore clearance, thread engagement and available tool access.

Test bank symmetry, bore spacing, crank and cam relationships and the order in which assemblies leave. Resolve conflicting dimensions here.

## 2. Prove the scene before detailing it

### 2a. Put the rough engine on the real stage

Use simple solids at the design dimensions. Wire them into the production `engine.ts`, `playback.ts` and `stage.ts` so the final builders can replace them individually. Step 3g can proceed alongside this work. Agree on the page's stage entry point first.

Start with the tightest exit. Can the sump clear its support and the floor while the heads lift and the turbos leave sideways? Try a different support or departure order before raising the entire engine or pulling the camera back. Keep the active parts large enough to inspect.

For a rigid group, compute local bounds once and transform the corners as it moves. Split the group where parts move independently. Use those poses to fit the overview and check lamp depth. Reuse `fitLamps` for the shadow footprint. Compare against actual mesh bounds at phase boundaries and between them, forwards and backwards. Check floor clearance, clipping, fog and shadows. Investigate possible collisions with the actual shapes where boxes are inconclusive.

Test the overview fit at aspect ratios 0.46, 1 and 1.78, as the wheel tests do. Check the close camera separately for continuity and visibility of the active part. Repeat the wheel comparisons after the shared framing change.

### 2b. Finish one turbocharger

Start with one blade and its nearest neighbour inside the housing. Check root, tip and adjacent blade clearance before repeating the pattern. Try concentrating subdivisions where curvature changes fastest. Compare the silhouette and moving highlights against a dense reference at the closest supported view. Keep uniform spacing if it works as well at comparable cost.

Finish one complete turbocharger in `turbo.ts`, including both wheels, the scroll housings and the interfaces to adjacent parts. Reuse it in 3e. Prefer existing helpers such as `revolve`, `sweep`, `drilled`, `sculpt`, `turned`, `milled` and `carbonFibre`. Add only the missing general forms and finishes to the package.

Inspect the blade roots, tips, scroll transitions and surface finishes up close. Test other new forms the turbo does not exercise, such as gear teeth, springs and cast ports, on a representative part before builders depend on them.

### 2c. Measure the workload

Before timing the engine, use the wheel baseline and hardware probe to set targets for startup and playback on the test setup. Record the target, how it was chosen and the spread across repeated runs. Compare changes on the same hardware, tier, resolution and motion sequence. Treat differences inside normal run-to-run variation as inconclusive.

Use the mock engine for movement and the real turbo for calibration. Populate the remaining assemblies with representative meshes, materials, textures, repeated fasteners and moving casters at the design counts. Boxes alone cannot predict the cost of sculpting ports or drawing hundreds of moving parts.

Two details change what to measure. The stage chooses geometry once at construction. The live tuner can change effects and resolution. Also, `mergeCasters` in `packages/webgpu/src/effects.ts` combines geometry for shadows and reflections, so visible instances can still add substantial buffer costs.

| Measure at low, medium, high and ultra | Decision before step 3 |
| --- | --- |
| Cold load to first usable frame, geometry construction, caster merging and shader preparation | Identify which operation dominates the wait and whether its cost grows with the number of copies. |
| Meshes, triangles, draw calls, texture and buffer bytes including casters | Set per-assembly allowances. Label memory estimates and reserve room for the stage and effects. |
| Frame intervals and GPU time where available during a full play, reverse and skip | Compare the busiest phase with the hardware probe's `frameBudget`. Confirm the automatic tuner settles and holds playback. |

**Use the measurements to choose the next experiment.** Stop once the constraint is met and the result holds up to inspection.

- **Repeated parts dominate construction.** Build each distinct shape and finish once. Instance identical parts while keeping their own transforms. Compare one bank with both banks to see which costs still grow per copy.
- **Shadows dominate memory or frame time.** Try the existing `castAs` helper on the costliest repeated shape. Keep the visible mesh intact. Compare merged buffer sizes, frame times, contact shadows and reflections, especially when parts separate. Reject a saving that causes gaps, detached shadows or flicker.
- **Moving a few parts slows the whole frame.** Trace which transforms and bounds are recomputed during that phase. Reuse unchanged results where the wheel already does. Test reverse, direct seek and reset to catch stale poses.
- **Startup quality depends on the previous scene.** The tuner remembers a result under one storage key and uses it to choose geometry on a later visit. Compare fresh loads with wheel → engine and engine → wheel. If one scene biases the other's build tier enough to miss a target, isolate the remembered result by scene and repeat both orders.

Record the measured limits in the builder briefs. Start 3a–3f once the representative scene fits the budgets, the exits and framing work, and the wheel still matches its reference. Record untested hardware explicitly.

## 3–4. Replace one assembly at a time

Each builder reads the closest wheel implementation, imports `design.ts`, returns pieces in the shared format and varies detail through `Quality`. Prove the hardest interface or most expensive repeated feature first. If that changes a shared assumption, tell the affected builders before they repeat the work.

At handoff, give the lead the constraint, the work eliminated or the failure prevented, and the smallest reproducible comparison that demonstrates it. A failing pose and its corrected counterpart can be enough. Use the existing tests, captures or timings. No separate report is needed.

The lead owns the assembly files and swaps in each verified builder separately. Compare the same views, timings and memory estimates before and after each swap. If the change misses a target, keep the last playable assembly available while the builder isolates the cause. If the mock underestimated a repeated cost, revise the estimates for every affected assembly immediately.

The page builder uses the shared shell in `apps/web/src/routes/engine/+page.svelte`, adds the landing entry and draws the engine illustration in `apps/web/src/lib/scenes`.

Finish the close camera and phase transitions. Add engine playback and mechanical tests to the web `check` script. Remove all temporary geometry and timing instrumentation. Repeat the full measurements with the finished engine, including fresh loads of each tier. The final scene must meet the same targets as the representative workload.

## 5–7. Review, fix and reuse

Give the visual inspector matched captures for every phase at every tier. Give a fresh reviewer the complete change set, including new files, the design, captures and measurements. Let each report independently. Check the engine against the standard, the wheel against its baseline, the shared package for scene-specific assumptions and the work against `AGENTS.md`.

Ask the inspector to find where a shortcut becomes visible during motion. Ask the reviewer to challenge the most complicated optimisation by comparing it with the simpler version. Check whether a faster frame moved the cost into startup, memory or another scene. Remove any special case whose benefit does not survive that comparison.

Reproduce findings before fixing them. Repeat affected checks, then run `pnpm check` and verify both routes and the landing page. Report remaining gaps alongside the measurements.

Finally, dry-run `$build-scene mechanical watch` through design and work allocation only. Check that the skill handles a different scale, part hierarchy and motion without assuming an engine layout or six builders. Feed corrections from both runs back into the skill. Leave engine-specific decisions in the engine design.
