# Volume Builder: build plan

Drafted 2026-12-04 from `SPEC.md`. `SPEC.md` stays the source of truth; this file tracks how we get there.

## Status

| Phase | State |
|---|---|
| 1. Foundation and layout shell | Done 2026-12-04. Redesigned the same day after your review, and you approved the dark look |
| 2 to 6 | Not started |

**Redesign (2026-12-04).** You found the first layout awful: buttons out of line, huge clunky text, and the picture stuck on the left. It isn't beautiful or elegant. Following your concept art, the 3D picture is now centered, with a narrow column of controls on the left and the equations on the right. Text is small and quiet, and the look is dark and glowing. SPEC §1, §2, §3.4, §4, §5 and §10 now describe this. Dark is the default. The light "paper" version stays behind `?theme=light`.

**Fixed in the spec:** `hiddenCount(4, 3, 3)` is 12, not 6 (24 cubes you can see, 12 hidden).

**Phase 1 notes**

- Layout check (after the redesign): every mode passes at 1920 × 1080, 1280 × 720 and 1024 × 768, with normal and with the largest numbers. Nothing overflows, and the smallest text is 14 px at 1920 × 1080. The long equations stack one step per line. A line that is still too wide, like "= 2,000,000 cubic units", shrinks to fit (`fitWidth` in `ui.js`).
- `?worst` at the end of the address fills every number with its largest value, to check the layout. `?mode=hunt` (or any mode) opens that mode.
- Placement: the units menu sits in the top bar next to mute. Speed (Slow, Normal, Fast) and Auto/Solid are switches at the bottom of the left column. In Hunt, the result line, progress, Found shelf, Show the rest and New hunt live in the right column.
- Until Phase 2, the stage shows a flat SVG drawing of each mode's sample box (`drawStandIn` in `js/scene.js`). It sets the look the Three.js scene has to match: layer-gradient colors, bright edges, a glow behind, A/B labels, and the missing-side arrow.
- Random boxes use sides from 2 up (`DIFFICULTY` in `config.js`), so Predict never deals a 1 × 1 × 1. Big is 13 to 50.
- Three.js 0.187.0 has no minified build, so `vendor/three/` is about 2.1 MB (much smaller when the server compresses it).
- Lexend's file has no arrow glyphs (← → ↑ ↓). The shortcut sheet will draw arrow keys as shapes.
- Node 22 no longer runs a folder passed to `node --test`, so `tests/index.js` loads the tests. `node --test tests/` works on every Node version.

---

## Decisions made while planning (2026-12-04)

| # | Conflict in the spec | Decision |
|---|---|---|
| 1 | Equations must be 56 to 72 px, on one line, in a panel one third wide. Measured in Lexend at 56 px, "V = l × w × h = 100 × 100 × 100 = 1,000,000 cubic units" is 1,463 px wide. The panel is 640 px. Even the 4 × 3 × 3 line is 1,051 px. | First: a full-width strip along the bottom. **Replaced in the redesign:** smaller type, equations stacked one step per line in the right column. |
| 2 | Side controls appear in every mode, but their number fields would give away hidden sides in Predict ("Everything") and Missing side. | A hidden side's field **shows "?"**, and its − and + lock until Reveal. |

Both were written into `SPEC.md` (§2.4, §3.4, §5) in Phase 1. The redesign then rewrote §2.4 and §3.4.

## Assumptions (gaps in the spec, not conflicts)

I'll build these unless you say otherwise.

- **Sizing:** every size in the spec is measured at 1920 × 1080. The whole app scales evenly by one unit, the smaller of width ÷ 1920 and height ÷ 1080. At 4:3 the extra height goes to the stage.
- **H in Predict** switches Hide between "Total only" and "Everything", so it turns the side numbers off and on.
- **Space** always means Build, or Reveal. Enter presses a focused button, so Space never fires twice.
- **Changing a side mid-build** cancels the build and eases to the new, finished box. Pressing Build again restarts the build.
- **Separate layers** is on and the height goes past 24: the layers join and the button hides.
- **Missing side:** before Reveal, the camera frames only the slice. The "?" arrow has a fixed length, so nobody can measure the answer.
- **Difficulty** is one shared menu, shown in both Predict and Missing side.
- **Words:** the Base and layer lines always say "cubes". The V lines use the unit setting. One of something is singular ("1 unit", "1 cubic unit").
- **Hunt with no possible box** (for example 101 or 997, where every box needs a side over 100): one line, "No box fits with sides up to 100."
- **Settings:** speed and Auto/Solid sit at the bottom of the left column. The units menu and mute sit in the top right corner.
- **Hunt shelf pictures** are small flat drawings of each box (crisp at any size), not snapshots of the 3D scene.
- **Libraries:** Three.js 0.187.0 (released 2026-10-30), from the npm registry. Only the module build and OrbitControls go in `vendor/three/`. Lexend is the variable woff2 (covers weights 300 to 700) and `OFL.txt` already used in `treasure-hunt/fonts`.

---

## Phases

Each phase ends with a check that I show you before starting the next one.

### Phase 1: Foundation and layout shell

- Write the two decisions into `SPEC.md`.
- Make the folders and files from §8: `.nojekyll`, `LICENSES.md`, `vendor/three/`, `fonts/lexend/`.
- `js/config.js`: limits, colors, timings and the one easing curve.
- `js/math.js`: all nine functions. `tests/math.test.js` covers every §10 case, plus edge cases (1 × 1 × 1, 100 × 100 × 100, prime volumes, the `maxSide` cut-off).
- `index.html` (import map, font preload) and `css/styles.css` (colors, the scale unit, motion durations).
- A still layout showing worst-case content: every mode's panel, the 1,000,000 equations in the strip, and Composite's six side rows.
- **Check:** `node --test tests/` passes. Screenshots at 1920 × 1080, 1280 × 720 and 1024 × 768 show nothing cut off, and every text item is 24 px or more at 1920 × 1080.

### Phase 2: The 3D stage

- Orthographic camera in the textbook view. Drag to orbit with damping and tilt limits, and wheel or pinch to zoom within limits.
- Auto-fit to about 70% of the stage. View buttons and arrow keys turn the view with eased 0.5 s moves. "Reduce motion" makes moves instant.
- **Cubes:** one instanced mesh with a custom shader. It draws three face colors that lighten from the bottom layer to the top, crisp bright edges that stay smooth at any angle (WebGL can't draw thick lines by itself), 2% gaps, and fades and scales each cube. A soft glow sits behind the box and on the floor, matching the stand-in drawing.
- **Solid:** one box with a grid shader. Lines are antialiased in screen space, step 1 → 5 → 10 with fades, and every 10th line is stronger.
- A 0.4 s crossfade between 12 and 13, the "Solid" tag, and the Auto/Solid switch.
- Dimension lines and labels drawn as a crisp overlay that glides to the nearest edges.
- One animation engine for everything: one easing curve, the spec's durations, and clean cancelling.
- The no-WebGL line.
- **Check:** 12 × 12 × 12 cubes and a 100 × 100 × 100 solid turn at 60 fps with no shimmer. 1 × 1 × 1 and 100 × 1 × 1 both fit the stage.

### Phase 3: Build mode, start to finish

- Side controls: hold to repeat with speed-up, typed values applied on Enter or click-away, and "Use 1 to 100".
- Build animation for cubes and solids, capped at about 8 s, with Slow, Normal and Fast, and clean cancelling.
- Equations in the right column: room saved for every line, numbers that count, commas, unit words, and shrink-to-fit for the widest lines.
- Separate layers and Hidden cubes, with the count line.
- Sounds made with Web Audio (no more than 12 clicks a second, and a rising tone for solids), plus mute.
- Keyboard shortcuts and the "?" sheet, ignored while typing in a field. Saved settings.
- **Check:** Build mode works with only the mouse and with only the keyboard.

### Phase 4: The other four modes

- Predict, Hunt, Composite and Missing side, as in §4 plus the decisions above.
- Each mode keeps its own box, both columns crossfade on mode changes, and keys 1 to 5 switch modes.
- **Check:** each mode works with only the mouse and with only the keyboard.

### Phase 5: Finish

- Go through §10 "Done when" with a small Chrome check script that tests text sizes, layout at three window sizes, network requests, frame rate, build times across many sizes, and side changes during a build. Fix whatever it finds.
- Write `README.md` for the teacher (§9), with a screenshot.
- **Check:** every §10 item is ticked, with proof.

### Phase 6: Put it online (only with your OK)

- Either you follow the README steps, or I create a public `volume-builder` repo on your GitHub account and turn on Pages, the way `treasure-hunt` is set up.

---

## How I'll test

- `node --test tests/` for all the math.
- The in-app browser for screenshots. It reports "reduce motion", so animations look instant there. Motion, timing and frame rate get checked in a separate Chrome run instead.
- This Mac is faster than most classroom laptops, so I'll aim well under the 60 fps budget here. A quick try on the classroom computer is the real test.

## Risks I'm watching

| Risk | How it's handled |
|---|---|
| Composite's controls are tall: six side controls, Attach, buttons and settings | Proven in the Phase 1 layout, before and after the redesign |
| Frame rate with 1,728 cubes plus see-through ghosts in Hidden cubes | Two instanced layers, solid ones drawn first, then measured |
| Grid shimmer on a 100 × 100 × 100 solid while it turns | Screen-space antialiased grid, tested at many zooms and angles |
| Builds running past 8 s at some sizes | Timings worked out from the size, then measured across sizes |

## Git

With your OK, `volume-builder` becomes a local git repo with a commit at the end of each phase. Nothing gets pushed before Phase 6.
