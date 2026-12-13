# Refactor: closing out the wheel

What is left before `/wheel` is showroom and production ready, in the order to do it. Everything
is judged on the RTX 4060, in the installed Chrome, in a real window.

## Where it stands

- The working tree holds the reworked softbox shade and the tightening that followed it, and what
  was done from this list on 12 December: the liner's look, the coarser shapes for the shadows,
  and the scripts in [e2e/wheel](e2e/wheel). None of it is committed. `pnpm check` passes, and
  `pnpm test:e2e` (77).
- A frame has 16.7 ms. With the wheel moving, pinned at `ultra@1`, the GPU takes 11.6 to 14.4 ms
  in a real window of 2536 by 1296, the more the warmer the machine. On a canvas of 2880 by 1620,
  warm, it takes 16.0 ms, where it took 16.8, and 95 frames in 100 take under 18.4.
- In a ten-second play of about 590 frames, 1 to 7 come late on *Power saver*, and none on
  *Balanced*.
- The pictures each choice of look was made from are in `exploded-view-pairs/look-choices`.

## 1. The look

Each is a change of look, so each is drawn two or three ways, side by side, for the owner to pick.

1. **The tyre's inner liner:** changed, for the owner to confirm (`liner-*.png`). It has
   `mirrors: 0.5` and the roughness of the tyre's outside, and was still pale. So it is darker
   with depth, down to 0.3 of its light from 6 cm inside a bead
   ([tyre.ts](apps/web/src/routes/wheel/tyre.ts), `createLiner`), and its label with it. A grey
   sheen is left just inside the bead, where the liner is seen edge on.
2. **The bearings and their spacers glow white:** not changed, because nothing tried mends it
   (`bearings.png`, `bearings-from-behind.png`, `centre-lock-halo.png`).
   - A roughness of 0.26 or 0.32 spreads the white wider, and a colour of 0.52 takes a twentieth
     off the pixels near white. The metal mirrors the key softbox at about six times white
     whatever its roughness, since the softbox is wider than the highlight.
   - The spacers are whiter than the races, and they are `turned` steel, not `ground`.
   - What keeps a race's form is a smoother steel, 0.12, where the white is a band and the rest
     is dark. With no stretch to the highlight (`brushed`) the form is plainest, and the band
     blooms more. Half the stretch is worse than either.
   - The centre lock is the same case: one pale tone, with a halo at its edge.
   - So this is not the metal's to mend alone. What is left to try is the light on these parts,
     or the bloom's threshold, which every glint shares.
3. **The floor shadow of the small parts:** left as it is. A `SOFTENING` of 0.086 does what was
   hoped: the blobs merge into one faint band, and the tyre's shadow stays crisp where it touches
   (`floor-shadow-*.png`). At 0.13 the whole wheel's shadow is lost too. But 0.086 costs 2 to
   3.5 ms of the GPU in every frame on a canvas of 2880 by 1620, still or moving, since the
   shadow's reads are further apart. It is the owner's to weigh against section 2.
4. **The owner goes round the live wheel:** whole and apart, still and moving, near and far.
   What that turns up is added here. The look is done when the owner says so.

## 2. Smoothness

1. **The late frames are the machine's:** found out, with
   `node e2e/wheel/play.ts ultra@1 --window`, in the same window, one plan after the other.
   - On *Balanced*, four plays of 594 frames each had no late frame. The page takes 5 ms for a
     frame, and 11 ms at most.
   - On *Power saver*, the same plays had 7, 1, 4 and 2 late frames. The page takes 10 ms for a
     frame, and 24 to 44 ms at most: its thread runs at half speed throughout, and slower still
     for a moment at a time.
   - Windows is on *Power saver* again, as it was.
2. **They do not remain, so this waits.** It is worth doing only for a visitor whose machine
   saves power, for whom a frame at half speed would then still fit. Drawing takes 5 ms of the
   page's thread on *Balanced*, and 10 on *Power saver*.
   - `follow` works out every caster's place whether it moved or not: 0.4 ms.
   - The shade's plugin sets the same values for every part, and could set them once a frame:
     0.3 to 0.5 ms.
   - Babylon's snapshot rendering, which does not walk the meshes at all. It has rules about
     what may change between frames, so it is a spike that ends in a go or a no-go.
3. **Coarser shapes for the shadows:** done. The caliper's body and the pads' plates cast their
   shadows as the same solids cut from cubes of the tier's `sculptCell`, as the upright is
   (`sculpt`'s `shadowCell`). What casts a shadow is 850 thousand triangles, where it was 1.28
   million. The nine views differ in under 80 pixels of two million. On a canvas of 2880 by 1620,
   warm and moving, the GPU's mean is 16.0 ms, under the 16.7 a frame has.
4. **Only if the slowest frames matter:** 5 in 100 still take over 18.4 ms there, as they did.
   The tuner would find its level with the wheel still and hold it while the wheel moves,
   whatever that costs. It would need to time a moving frame before it settles.

## 3. Shipping

1. **Commit the working tree,** when the owner says to, as the changes it is made of: the shade,
   the lamps left off bare metal, the wait for a rested GPU, the three helpers moved into the
   kit, the liner, the coarser shapes for the shadows, the scripts, and the docs.
2. **Keep the comparison:** done. [e2e/wheel](e2e/wheel) has `views.ts`, `compare.ts` and
   `play.ts`, on the repo's own Playwright and the installed Chrome. Two captures of one tree are
   the same to the pixel.
3. **Other browsers.** Playwright's Firefox (159) draws the wheel in a window, half a minute
   after the page opens, at `medium`: its adapter names no GPU, and a frame comes every 18 to
   20 ms. One run in four was still tuning after 90 seconds, and was not seen again. Given no
   GPU, it says so. Playwright's WebKit has no WebGPU, and says so. Safari itself and a
   released Firefox are not on this machine, and have not been tried.
4. **For every change above:** the nine views compared before and after, `pnpm check`,
   `pnpm test:e2e`, and the README's WebGPU section kept true.

## Not now

- The loop that draws only a picture that changes, and the lamp at each softbox, stay in the
  wheel's stage ([stage.ts](apps/web/src/routes/wheel/stage.ts)). They go into the kit when a
  second scene shows what the two have in common.
