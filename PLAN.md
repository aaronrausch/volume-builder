# Volume Builder: build plan

Drafted 2026-12-04 from `SPEC.md`. `SPEC.md` stays the source of truth; this file tracks how we get there.

## Status

| Phase | State |
|---|---|
| 1. Foundation and layout shell | Done 2026-12-04. Redesigned the same day after your review, and you approved the dark look |
| 2. The 3D stage | Done 2026-12-05 |
| 3. Build mode | Done 2026-12-05 |
| 4. The other four modes | Done 2026-12-05 |
| Readability redesign | Done 2026-12-05, after you tried Phase 4 |
| 5. Finish | Done 2026-12-05 |
| 6. Put it online | Done 2026-12-05: [aaronrausch.github.io/volume-builder](https://aaronrausch.github.io/volume-builder/) |
| 7. Your list after trying it online | Done 2026-12-05, online |
| 8. Labels, Hide, lock, zoom | Done 2026-12-05 (local; goes online with your OK). Notes at the end |

**Redesign (2026-12-04).** You found the first layout awful: buttons out of line, huge clunky text, and the picture stuck on the left. It isn't beautiful or elegant. Following your concept art, the 3D picture is now centered, with a narrow column of controls on the left and the equations on the right. Text is small and quiet, and the look is dark and glowing. SPEC §1, §2, §3.4, §4, §5 and §10 now describe this. Dark is the default. The light "paper" version stays behind `?theme=light`.

**Fixed in the spec:** `hiddenCount(4, 3, 3)` is 12, not 6 (24 cubes you can see, 12 hidden).

**Phase 1 notes**

- Layout check (after the redesign): every mode passes at 1920 × 1080, 1280 × 720 and 1024 × 768, with normal and with the largest numbers. Nothing overflows, and the smallest text is 14 px at 1920 × 1080. The long equations stack one step per line. A line that is still too wide, like "= 2,000,000 cubic units", shrinks to fit (`fitWidth` in `ui.js`).
- `?worst` at the end of the address fills every number with its largest value, to check the layout. `?mode=hunt` (or any mode) opens that mode.
- Placement: the units menu sits in the top bar next to mute. Speed (Slow, Normal, Fast) and Auto/Solid are switches at the bottom of the left column. In Hunt, the result line, progress, Found shelf, Show the rest and New hunt live in the right column.
- Until Phase 2, the stage showed a flat SVG drawing of each mode's sample box. It set the look the Three.js scene had to match: layer-gradient colors, bright edges, a glow behind, A/B labels, and the missing-side arrow.
- Random boxes use sides from 2 up (`DIFFICULTY` in `config.js`), so Predict never deals a 1 × 1 × 1. Big is 13 to 50.
- Three.js 0.187.0 has no minified build, so `vendor/three/` is about 2.1 MB (much smaller when the server compresses it).
- Lexend's file has no arrow glyphs (← → ↑ ↓). The shortcut sheet will draw arrow keys as shapes.
- Node 22 no longer runs a folder passed to `node --test`, so `tests/index.js` loads the tests. `node --test tests/` works on every Node version.

**Phase 2 notes**

- New files: `js/anim.js` (the one animation engine: easing curve, tweens, frame loop), `js/shading.js` (face colors and crisp edge lines shared by cubes and solid), `js/cubes.js` and `js/solid.js`. `js/scene.js` is now the Three.js stage. SPEC §8 lists the two new files.
- Cube gap is 7%, not 2%. At 2% the box read as one gridded slab. 7% matches the stand-in you approved. Dimension lines end in small ticks, not arrowheads, also as in the stand-in. SPEC §3.1 and §3.2 now say so.
- Fit: the box fills 60% of the stage width or 56% of its height, whichever comes first, centered a little above the middle so the labels have room (`FIT` in `config.js`). Zoom stays between 0.45× and 1.6× of that fit (`ZOOM`).
- Glow: each box has its own glow behind it and on the floor. It shrinks to the area the shape really covers, so a 100 × 1 × 1 rod gets a small glow, not a big oval. The light version has no glow.
- Solid grid: a level is fully drawn while its lines are at least 8 px apart and fades just below that, as `gridStep` says. The every-10 lines stay until a face is almost edge-on, so no face loses its grid. In the dark version the lit top face draws its grid in the darker side color so it shows.
- Labels: a side whose edge is shorter than about 18 px on screen hides its label (for example the 1-unit sides of a 100 × 1 × 1 rod).
- Speed, measured on this Mac (M1 Pro) at 3840 × 2160 pixels: 12 × 12 × 12 cubes take 3.1 ms to draw, the 100 × 100 × 100 solid 2.6 ms. 60 fps allows 16.7 ms. Not yet tried on a school laptop or Chromebook.
- No shimmer: the grid was checked at the start view, near the top, at eye level and turned, in a small window and at 1920 × 1080. With an orthographic camera every line on a face has the same spacing, so a level fades evenly across the whole face.
- Not wired yet in Phase 2: the equations following the side numbers, hold-to-repeat and typing (all done in Phase 3), and the mode behaviors (Phase 4). Composite and Missing side already draw their shapes.
- Dev addresses: `?box=13,12,12` sets the sides, `?view=top` (or `front`, `side`) turns the view, `?theme=light` shows the light version.
- How it was checked: screenshots from headless Chrome with software WebGL (`--use-angle=swiftshader --enable-unsafe-swiftshader --force-prefers-reduced-motion`), one at a time, since parallel runs time out. The in-app browser has reduce motion on, so the animations (crossfade, cubes growing in, view turns) were checked in headless Chrome on the GPU (`--use-angle=metal`) by grabbing the 3D canvas from inside the page on each frame. It held 17 ms frames throughout.

**Phase 3 notes**

- New files: `js/modes/build.js` (Build mode: buttons, equation lines, sounds in step with the build) and `js/sound.js` (every sound, made with Web Audio). `buildTimeline` in `math.js` plans each build as plain numbers, so the tests check that no build runs past 8 s.
- Build timing at Normal speed (`BUILD` in `config.js`): cubes start ¼ s after you press Build. The base takes 3 s spread over its cubes (or rows), each one dropping in 0.4 s with a slight settle. Layers then land 0.6 s apart, or closer when that would pass 8 s. A 4 × 3 × 3 build takes 5 s; 12 × 12 × 12 takes 8 s. A solid sinks into the floor, the pink base slab sweeps front to back in 1 s, then the solid rises for 2 to 4 s.
- The final lines come in one after another after the build (0.17 s apart), then the highlighter sweeps across the answer.
- Changing a side during a build stops it, and the box eases straight to its new finished size. Pressing Build again starts over. Leaving Build mode mid-build finishes it at once.
- Build turns Hidden cubes off first, so the class watches the cubes drop. Separate layers stays on if it was on, and the layers drop in apart.
- When the height goes past 24, the layers join and the Separate layers button folds away, with Hidden cubes easing out to fill the row.
- Holding + or − steps once, waits 0.42 s, then repeats faster and faster (150 ms down to 28 ms between steps). 12 to 60 takes about 2.3 s. In a field, ↑ and ↓ step, Enter applies, Escape puts the old number back, and a bad number shows "Use 1 to 100" for 2.5 s.
- Sounds: a soft click per landing (at most 12 a second), a low thump per layer, and a gentle rising tone while a solid grows. Browsers only allow sound after the first click or key press, so the audio starts then. Reduce motion skips the build, so it skips these sounds too.
- After closing the shortcut sheet, keys work right away, even while the sheet is still fading out.
- How it was checked: in the app's browser (typing, Enter, Escape, ↑ ↓, every shortcut, the sheet, mute and settings saved across a reload) and in headless Chrome on the GPU (full-page screenshots through the build, pressing Build twice, a side change mid-build, Fast speed, height 24 to 25 with layers apart). A 12 × 12 × 12 build held 60 fps (worst frame 16.8 ms). Not yet heard on a classroom projector's speakers.

**Phase 4 notes**

- New files: `js/modes/predict.js`, `js/modes/composite.js` and `js/modes/missing.js`; `js/modes/hunt.js` was rewritten. The right-column pieces every mode shares now live in `ui.js`: numbers that count up or down, lines that fade in step with a build, "?" in place of numbers, and the highlighter mark. `growTimeline`, `skipCount` and `boxText` in `math.js` have tests (20 pass).
- Keys: Space is Build, Reveal or Check (Check in Hunt is new, and SPEC §7 says so). Tab goes from field to field; − and + aren't Tab stops, since ↑ and ↓ in a field do the same. Every control can be reached with Tab and shows a focus ring, and a hidden mode's controls are never reached.
- Predict:
  - A new difficulty deals a new box at once. A side typed by hand is a new box to predict, so the numbers hide again.
  - "Everything" is greyed out while any side is over 12 (drawn as a solid), which covers Big and boxes typed by hand.
  - Changing Hide covers the answer again, even after Reveal.
  - The timer stops and refills on Reveal, Random box and a mode change, and Stop refills it too. With reduce motion the ring steps once a second.
- Hunt:
  - The stage always shows the box in the fields, starting at 1 × 1 × 1. Picking a box on the shelf also puts its sides in the fields.
  - After the build, a copy of the box's picture glides from the stage to its place on the shelf (0.7 s), and the count goes up as it lands. Finding a box shown in outline (after Show the rest) moves it into the found group.
  - A target no box fits, like 997, says "No box fits with sides up to 100."
- Composite:
  - B starts as A's last layer lands. When both builds together would pass 8 s, they speed up to fit.
  - The A and B tags stay off the other box: each tries above, left, right, then below, and eases to its new spot when the shape changes.
  - On Top, B's length and width stop at A's, and the line under the field says so ("Use 1 to 4").
- Missing side:
  - The volume shows from the start. Reveal adds "Base: 4 × 3 = 12 cubes" (or "Layer"), the running count "12, 24, 36", then "36 ÷ 12 = 3" and "Missing side: 3 units" with the highlighter. SPEC §4.5 now lists these lines.
  - The first slice lights up for 0.6 s before the stack grows, so the class sees the 12 first. Slices of cubes land 0.6 s apart (closer if that would pass 8 s); a solid grows in 2 to 4 s.
- Fixes along the way: during the highlighter sweep, text not yet marked went dark on the dark background; the text color now sweeps with the mark. Lines that shrink to fit didn't fade out with the others; now they do.
- How it was checked: real keyboard input, then mouse clicks only, sent to headless Chrome on the GPU, mode by mode (Tab order, every shortcut, typing, Enter on buttons, every button), plus the app's browser. Layout at 1920 × 1080, 1280 × 720 and 1024 × 768 with the largest numbers (`?worst`), and the light theme. Builds recorded frame by frame for Missing side (height, length, a 100 × 100 × 100 solid), Composite, and Hunt's glide.

**Readability redesign (2026-12-05)**

You tried the app after Phase 4. The right column's numbers were too small to read from far away, it was too busy for fifth graders, it wasn't clear what students should do, and the most important number (Missing side's volume) was tiny. You also asked for color choices with light and dark, free rotation with a level cue, Pause, and then a clearer timer. SPEC §1 to §8 now describe all of it.

- Right column (`ui.js` and every mode): a one-sentence question, then the answer card (a big number in a box that the highlighter fills), then the working as a small label over a big line of math. V = B × h and the long "V = l × w × h" stack are gone; the card shows "l × w × h" until the numbers arrive. In Build and Predict the card counts every cube as it lands. Columns are 420 px at 1920, and the type is 30 to 64 px for what the class reads.
- Side colors: length orange, width sky, height green, on the control dots, the stage labels and arrow, and the numbers in the math.
- Box colors (`PALETTES` in `config.js`, menu in the top bar, key C): Ocean, Mint, Grape, Sunset, Berry and Layers. The cubes and solid now color each face from five stops up the shape; Layers gives each layer its own band. Light and dark switch live (key D), and both are remembered.
- Free rotation (`turn.js`, new): the camera is a quaternion, so the box turns any way (the drag became turntable-style in Phase 6, see below). ↑ ↓ tilt with no limit. Level (key U) has an arrow that points the box's way up and lights up when it's off its feet. Labels pick clear outline edges in any view; the floor glow fades when the box isn't upright.
- Pause (key P): builds and reveals run on a playback clock in `anim.js`. Pause stops that clock, so cubes hang in mid-air, and suspends the audio. The camera stays free.
- Timer: now a stopwatch in the stage's top left (crown, one segment per second, "0:30", coral for the last 5 seconds), away from the volume.
- `vendor/three/addons/` is gone: `turn.js` replaced OrbitControls.
- How it was checked: `node --test tests/` (24 pass, 4 new for Level). Headless Chrome on the GPU: every mode at 1920 × 1080, 1280 × 720 with the largest numbers and 1024 × 768 in light; a Predict reveal frame by frame; Pause (frames 2.5 s apart identical, then play finishes at 36); a real mouse drag upside-down then Level; the color menu by mouse and keyboard (arrows, Space, Enter, Escape, click outside); P, U, C, D; and the earlier keyboard and mouse runs for every mode, with no errors.

**Phase 5 notes (2026-12-05)**

Every §10 item was checked with a Chrome script (real mouse and keyboard input, the GPU on, the page exactly 1920 × 1080, 1280 × 720 or 1024 × 768):

- Text: the smallest text at 1920 × 1080 is 14 px (the A and B chips and small notes); controls are 15 px. With the browser's tabs and address bar showing, the page is about 994 px tall, so everything is about 8% smaller (controls 13.8 px). Full screen gives the full size, and the README says so.
- Layout: every mode with the largest numbers (`?worst`), after its build or reveal, at all three sizes. Nothing leaves the screen or its column, nothing is clipped and nothing overlaps. (Hunt's shelf reaches 8 px into the page margin on purpose, so a found box's hover highlight lines up with the column edge.)
- Network: 21 requests through every mode, light and dark and a palette change, all to the app's own address.
- Frame rate while dragging the box round and round for 5 s: 12 × 12 × 12 cubes and the 100 × 100 × 100 solid both hold 60 fps (median 16.7 ms, no frame over 20 ms; with a normal browser window, one 33 ms frame in 300 on the solid). Every edge shows after turning.
- Build times at Normal: 1 × 1 × 1 1.2 s; 1 × 1 × 12 7.7 s; 12 × 12 × 12, 11 × 12 × 12 and 5 × 6 × 12 8.05 s; 100 × 100 × 100 5.7 s; Composite 8.05 s (largest too); Missing side 1.9 s (largest 5.3 s); Predict 5.0 s (largest 5.7 s).
- Typing: every key shortcut (P C D U M H L X S R T 0 to 5 and ?) typed into every number field in every mode changes nothing but the field; Space in a field starts no build.
- Side changed mid-build (shrinking during the base, shrinking and growing during the layers, 12 to 13 during a build, and 13 back to 5 during a solid build): the old build stops, the box ends at the new size with no extra or missing cubes, nothing still falling or in the accent color, and the right numbers.
- 12 ↔ 13: frame by frame, cubes and solid crossfade with no flicker, pop or camera jump.
- Fixed: switching light and dark or box colors used to change the window in one frame. It now crossfades (a view transition, 260 ms; instant under reduce motion).
- README: written for the teacher (GitHub Pages steps, updating, running it locally, projecting tips, limits, shortcuts, troubleshooting, a file map), with `screenshot.jpg`. Whether the GitHub steps work on a fresh account needs a person to try them.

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
- **Libraries:** Three.js 0.187.0 (released 2026-10-30), from the npm registry. Only the module build goes in `vendor/three/` (OrbitControls was there until 2026-12-05, when `turn.js` replaced it). Lexend is the variable woff2 (covers weights 300 to 700) and `OFL.txt` already used in `treasure-hunt/fonts`.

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
- **Cubes:** one instanced mesh with a custom shader. It draws three face colors that lighten from the bottom layer to the top, crisp bright edges that stay smooth at any angle (WebGL can't draw thick lines by itself), 7% gaps, and fades and scales each cube. A soft glow sits behind the box and on the floor, matching the stand-in drawing.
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

**Phase 6 notes (2026-12-05)**

- The repo is public with Pages on, set up like `treasure-hunt` (deploy from `main`, root). The first build took 25 s. On the live site every mode builds or reveals, Lexend loads, nothing fails to load, and all requests stay on `aaronrausch.github.io`.
- Before pushing, the 7 local commits were re-signed from your personal email to `Claude <noreply@anthropic.com>` (same files and dates), so your email isn't in the public history.
- Fixed: at Fast speed, Predict's reveal ended on 29 instead of 30 (for 5 × 2 × 3). The build's last step cancelled the final count tween in the same frame the tween was about to draw, so it drew once more at 29.6 and stopped. A cancelled tween now never draws again (`anim.js`).
- Fixed after you tried the drag: it felt sticky and went the wrong way. The free trackball turned about the screen's axes, so a sideways drag from the start view tipped the box over (one 600 px drag: tipped 15° and swung under the box), and circles left it rolled 28°. Now dragging works like the arrow keys: sideways spins the box on its own up direction, up and down tips it over with no limit (upside-down still works), and it never rolls. Checked with real mouse drags: the near side follows the pointer, also upside-down; no tip or roll after long drags and circles; 60 fps.

Since Phase 6 the repo is public at [github.com/aaronrausch/volume-builder](https://github.com/aaronrausch/volume-builder). Like `treasure-hunt`, its commits are signed `Claude <noreply@anthropic.com>`, so no personal email appears in the public history.

## Phase 7: your list after trying it online (2026-12-05)

What you asked for, and what changed (SPEC has the details, each with a dated note):

1. **Timer flash:** each second's segment fades out over a fixed track; no white blink. The stopwatch moved to the page's bottom-right corner.
2. **Level light:** lights only when the box is upside-down, and its arrow turns smoothly.
3. **Help page:** `help.html`, plain words and no names, with every keyboard shortcut. Linked from Settings.
4. **Two layers changing color at once:** the top layer keeps its accent one beat longer (Missing side's last slice too).
5. **Colors:** layer palettes (Rainbow, Sunrise, Sea, Candy, Forest) and Slate, plus Your own: pick a color for any of 12 layers and `color.js` fills the rest with an even OKLCH gradient.
6. **Backgrounds:** Glow, Plain, Ocean, Dusk, Forest and Graph paper, each dark and light.
7. **Composite:** a switch beside the tabs (key J) for Build, Predict and Missing side. Up to three boxes, any side (right, left, back, front, top) slid to either end or the middle, cut-outs that leave a notch, and random shapes (2 boxes, 3 boxes, cut out or mix) at the Predict difficulties. Random shapes never hide a box from the start view (each must show 35% of its faces).
8. **Settings:** a sliders button at the top right: look, in-class switches (timer, side labels, sound), your own colors, Reset settings and Help.
9. **Jumping labels:** the camera now re-fits in step with a shape change, so labels glide straight to their new spot.
10. **Build Random box and Reset:** Random is mostly 1 to 10, rarely over 20, up to 100. Reset is 1 × 1 × 1.
11. **Chisel (K):** click a cube to take it out, or drag across a block; Undo (Z) and Put back. The card reads "4 × 3 × 3 − 7" and the counts follow.
12. **Hidden cubes follow the view:** cubes ease in and out of hidden as the box turns, drawn with soft stripes; Seen and Hidden update live.
13. **Which way the layers go:** a small menu beside Separate layers picks Base (default), Side or Front. Layers, colors, the build and the working all follow.

**How it was checked**

- `node --test`: 45 pass (new: color gradients, composite placing, soundness, cut-outs, visibility and random shapes).
- The Chrome check script, updated for the Composite switch (the composite versions of Build, Predict and Missing side are in every check):
  - Text: smallest 14 px at 1920 × 1080 in every mode, the shortcut sheet and the color menu.
  - Layout: every mode and composite version with the largest numbers, at all three sizes: nothing off screen, clipped or overlapping (Hunt's shelf still reaches 8 px into the margin on purpose, as in Phase 5).
  - Network: 30 requests, none to other sites.
  - Frame rate while turning: 12 × 12 × 12 and 100 × 100 × 100 both a steady 16.7 ms (no frame over 20 ms).
  - Build times at Normal: unchanged from Phase 5 (longest 8.07 s); composite Build 8.06 s.
  - Typing every shortcut, J, K and Z included, into every field changes nothing but the field; Space in a field starts nothing.
  - Labels: no step at all while sides change by one; layers fade back one at a time; drag and Level as in Phase 6; a side changed mid-build ends clean.
- By hand in headless Chrome, with screenshots: the composer (tabs, + C, cut-outs, Split, Remove C, Random shape), composite Predict and Missing side with cut-outs and Big, the layer menu (Side reads "Base: 3 × 3 = 9", "Layers: 9 × 4"), the chisel (single clicks, block drags, undo, put back; "4 × 3 × 3 − 7 = 29", Seen 21 / Hidden 8), live hidden cubes from Front (Seen 12 / Hidden 24) and after turning, stripes in light, and the Help page in dark and light.
- `?debug` exposes the stage as `window.stage` for these checks.

## Phase 8: labels, Hide, the hidden-cube lock and zoom (2026-12-05)

1. **Jumping side labels:** a one-degree turn could make a label jump half its width (it snapped between centered and left or right aligned), and while changing edge it slid across the box and flipped sides of its line (up to 128 px in one frame). Now the number sits centered beyond its line, as far out as its size needs, and changes edge only when the other is clearly better, with a quick fade. More room between line and number (22 px at 1920).
2. **Lines only and line thickness** in Settings (In class).
3. **Hidden cubes:** a lock (padlock button, Shift+X) keeps the hidden cubes while the box turns. The stripes are gone.
4. **Hide in Build** (Nothing, Volume, All; key H) and **Hide in Composite Predict** (Total only, Everything; key H). A hidden answer card stays dashed.
5. **Missing side's arrow** always runs past the box's outline, and fades only when it points straight at the class.
6. **Graph paper:** the square is a whole number of pixels, so the two grids never drift apart.
7. **Zoom:** 0.2× to 5× of the fitted size (into the columns), about 1.4× a wheel notch, eased; a pinch follows the fingers.

**How it was checked** (one short pass this time, about a minute in all, as you asked):
- Turning the box a few pixels at a time: the largest extra label move in a step is 1.5 px (it was 128). Labels on a side change glide with no overshoot.
- Lock: Seen 24 / Hidden 12 stay put through a long drag; turning Hidden cubes off unlocks and disables it.
- Hide: Volume shows "?" in the card and "12 × 3 = ?"; All after a Fast build leaves the card "?" with "l × w × h"; H brings back 36. Composite Predict's Everything leaves only the "?" total.
- Graph paper at 1366 × 768: squares of 26 and 130 px.
- Zoom: one wheel notch eases from 103 to 139 over about six frames; the limits reach 514 and 21 (from 103).
- Arrow seen from nearly above: it leaves the slice and the box; fully shown.
- `node --test`: 45 pass. Screenshots of each at 1920 × 1080; no console errors.

## Phase 9: more units and cube styles (2026-12-05)

1. **Units:** mm³, m³ and yd³ join cm³, in³ and ft³, grouped Metric and Customary. km³ and mi³ sit under Solid only: they turn Solid on and grey out Auto (S does nothing), and the teacher's own Auto or Solid comes back on any other unit.
2. **Cube styles** (Settings → Cubes, key B): Smooth, Snap (snap cubes in the box colors), Mixed (ten classroom colors), Worn (faded, rubbed and scratched), Pixel (a pixel-art look of our own), Wood and Patterns (one pattern per layer). All drawn in the shaders, on the cubes and the solid alike. Composite's B and C keep their colors.

**How it was checked** (one short pass, about 20 seconds of headless Chrome):
- Every style by key B, saved each time; solid in Snap, Wood and Pixel; Composite with Mixed (Box B stays gold); Worn in light. Screenshots of each; no shader or console errors.
- km and mi: Solid on, Auto disabled, labels "4 km" and "4 mi"; S changes nothing; back to cm returns to Auto.
- Settings at 1920 × 1080: the seven Cubes pictures fit on one row.

**After going live:** the teacher's browser showed the new page with old cached styles and code (stripes back, a solid padlock, a crowded Settings, Hide and the cube styles doing nothing). GitHub Pages lets browsers keep files for 10 minutes, so a page could load new HTML with old CSS and JS. `tools/stamp.mjs` now gives every CSS and JS address a version (`?v=…`), including each module through the import map, so a new page always loads its own files. Run it before every push. Checked: all 20 files load with the version, Hide's three choices work, and the live site (in a clean browser) already worked.

## Phase 10: depth, softer styles, Hide everywhere, new names (2026-12-05)

1. **Snap cubes with depth:** the stud is real 3D shape (merged into each cube's shape, drawn only for the snap styles), so it stands past the outline and between separated layers. The holes and rims are traced in the shader with a little parallax, four samples a pixel, so they shift as the box turns.
2. **Softer styles:** Pixel's bevel and shades, Mixed's colors, Worn's scuffs and scratches, Wood's rings and the patterns all toned down; the Settings pictures match.
3. **Hide in every mode** (key H): Find (How many), Missing side and Composite Missing side (Answer, All), Composite Build (Total, All), alongside Build, Solve and Composite Solve.
4. **Split in every Composite mode:** Composite Solve and Missing side have Split next to Reveal (key L); Reveal joins the shape first.
5. **Side label ticks** lie on the box, along the edge that meets each end of the line, easing back to square only when that edge points nearly at the class.
6. **Graph paper** is one pattern per block of five squares, so the strong and fine lines can't drift apart on a Retina screen.
7. **Side labels "On solids"** (Settings): the lines always, the numbers fade in when the box turns solid.
8. **Grayscale** (charcoal to near white) replaces Your own colors, which is gone from the menu, Settings and saved settings (a saved Your own opens as Grayscale). Settings is now two columns, Look and In class, and fits without scrolling.
9. **Help button** ("?") in the top bar opens the help page.
10. **New names:** Predict is now **Solve** and Hunt is **Find** ("New hunt" is "Start over"). The code, saved settings and `?mode=` addresses keep the old names.
11. `tests/index.js` now loads the color and composite tests too (45 pass; one new Grayscale test).

**How it was checked** (a short headless pass, about two minutes): side labels On solids (numbers at opacity 0 on cubes, 1 after S, 0 back in Auto; nine lines throughout); Grayscale on the box and a saved "custom" loading as gray; Hide in Missing side, Composite Missing side (after the full reveal), Find, Composite Build and Solve, each before and after H; Split by L in all three Composite modes (B moves 1.5 units out); graph paper at 1000 × 594 at 2×; the tabs, the Help link and Settings at 1920 × 1080 with no clipped buttons. One error found and fixed (opening Settings still called the old own-colors code); no other console errors.

**After going live (2026-12-06):** the teacher saw the solid's snap studs as dishes: the solid painted a flat stud whose shading read as sunk in. The solid now traces a raised stud (top, side and shadow, four looks a pixel) the same size as the cubes' real one, kept inside its own square even when seen low. Checked in light at the start view, turned and tilted, beside the cubes.

**Side label lines (2026-12-06):** the teacher found them strange in a low view (full-length lines meeting at the front corner, slanted ticks, a height line far above the box). Each line now sits a fixed distance straight out from its edge and stops short of both corners; ticks are square to the line except near the usual views, where they follow the box's floor sides. Checked at the start view, two low tilts, turned, Top, Front and a high tilt.

**Zoomed in, slow (2026-12-06):** the teacher found the frame rate cratered when zoomed in far. At 2× pixels and 4× antialiasing a box filling the screen ran at about 20 fps in every style. The cause: the shaders passed the 37-color list into a function by value, and on the Mac's graphics (ANGLE on Metal) that copies the whole list for every pixel. The color functions now read the list directly (`faceFns` in `shading.js`), and the cubes draw a depth-only pass first, so each pixel is shaded once (`uDepthOnly` in `cubes.js`; Hidden cubes does the same for its ghosts). Checked with real wheel zoom at 1920 × 1080 at 2×: smooth and snap 4 × 3 × 3, snap 12³, worn, wood, pixel, pattern, Hidden cubes, and the 20³ and 30 × 8 × 10 solids, all a 16.7 ms median, at most 1 frame in 150 over 20 ms. The look is unchanged.

**Level button (2026-12-06):** the teacher found it no longer matched the box. Since the turntable drag, the box never rolls, so its up always points straight up or straight down on screen, and the arrow could only flip. The button now draws a little model of the box's up, an arrow on a round floor that tips and shortens with the box (`levelGlyph` in `math.js`, with a test), drawn as plain SVG shapes rather than a CSS turn. Checked at the start view, tipped back, from straight above, tipped over, upside-down (lit) and from the front.

## Phase 11: teaching additions, one Hide, tidier code (2026-12-06)

1. **Flash** in Solve and Composite Solve (key F): the box shows for 3 seconds, then a cover hides it (a closed eye where it was). `js/flash.js`; `FLASH_MS` in `config.js`. Checked headless: F shows, covered after 3 s, R keeps the cover, F during a show covers at once, the eye uncovers, Space reveals and uncovers, F after a Reveal starts over, leaving the mode uncovers, in Composite Solve too.
2. **Another way** in Composite Build and Solve (key W): `otherSplit` in `composite.js` finds the same cubes as at most three other boxes, all joined; boxes with their own place (`at`) go through `placeParts`, so the stage, Split, Build, Reveal and the working all take them as they are. Four new tests (an L, a cut-out, two boxes that make one, and 300 random shapes: same cubes, no overlaps, three boxes at most). About two shapes in three have another way; the rest would need four boxes, and the button is greyed out. Build, Split and Another way share one row in Composite Build so the panel still fits. Checked headless: W on and off, Split on the other boxes, Build of the other boxes, W before and after Reveal in Solve, R going back to the shape's own boxes.
3. **One Hide:** every Hide reads Nothing / Answer / All (Find: Nothing / How many), with one meaning: Answer is a "?" for the answer, so the class works it out from the numbers; All also hides the numbers that lead to it, so the class counts from the picture. Hide says what stays hidden; Reveal never overrides it, and H shows it. So Solve gains Nothing (the old Total only) and Answer (the volume stays "?" after Reveal, like Missing side); Build's Volume and Composite Build's Total are now Answer; Build's All also puts "?" on the side labels; Composite Build's All folds the boxes' lines away, as Composite Solve's does. Settings' side labels and timer say Off instead of Hide, so Hide means one thing; a mode's "?" shows with Show, Lines only and On solids, and nothing with Off. Changing Hide in the middle of a reveal now shows every line that should show at the end. Checked headless in Build, Solve, Composite Solve and Composite Build: each choice before and after Reveal, H, and Answer picked mid-reveal.
4. **Tidier code:** the side labels' geometry (which edge, the line's place and length, the ticks, where the number goes, the fade on short edges) moved from `scene.js` into `js/side-labels.js`, as pure functions with seven tests (57 in all). `scene.js` keeps the projecting, the fade between edges and the drawing, and is 1,594 lines (was 1,650). Checked: screenshots in eight views (start, front, top, a high tilt, two low tilts, turned, after Reset) match the ones from before pixel for pixel, except the Build Hide button's new word.

**Flash, its own mode (2026-12-06):** the teacher found Flash in Solve awkward: set up the box in full view, hide it, then flash it. Flash is now the fifth tab (key 5), built as a quick-images routine: the box starts hidden, New box deals another hidden at once, Flash (Space) shows it for 1, 2, 3, 5 or 10 seconds (remembered), Show and Hide (H) are the teacher's own hand on the cover, and Reveal (A) builds it with the working. No side fields or side labels while it is a picture. With Composite on, the flashed shape is all A's colors with no tags or cut-out ghosts, so the class splits it themselves; Reveal shows the boxes, then Split and Another way. Solve and Composite Solve lost their Flash button (Composite Solve's Reveal, Split and Another way share one row). The cover now fades in 120 ms and out in 180 ms, so the time shown is the time chosen, and a new box is hidden with no fade at all. Checked headless: hidden on entry, Space then hidden after 3 s, 1 s then hidden by 1.3 s, H holds it up and hides it, R deals a new box still hidden, A reveals with labels and a counted volume, Space after Reveal takes the labels and answer away, Composite's one-color picture and its reveal in A and B colors, leaving for Solve takes the cover away, the time choice saved; no console errors.

**Without 3D (2026-12-06):** on a Windows computer in Chrome the page came up broken and blank. Turning WebGL off in headless Chrome showed why: the stand-in stage for computers without 3D had fallen behind the real one (no `setGrab`, `dragArea` or `cubeLimit`), so Build mode threw and the page stopped loading halfway. The stand-in is now a stage where any call does nothing (`stubStage` in `js/no-3d.js`), and the note says what's wrong, one thing to do and the browser's reason. A shader that won't compile on a computer's graphics now shows a note too. Checked headless with WebGL off, WebGL 2 off, and the GPU off: the note shows, and about 1,370 clicks and keys across all five modes, with Composite on and off, throw nothing. A shader broken on purpose shows the graphics note. With 3D on, nothing changed; 57 tests pass.

**The work computer's note (2026-12-06):** on the teacher's Windows computer (Chrome, graphics driver on Chrome's blocklist, so Chrome draws 3D in software), the note said the graphics can't draw the boxes: a shader didn't compile there. Chrome's software 3D on this Mac (SwiftShader) compiles every shader, so the difference is Windows' DirectX compiler, which can't be run here. The note now shows the first line of the log that is an error, not a warning (Windows logs often start with warnings), and a Copy details button copies the whole log with the graphics and browser names, to paste into a message. The half-drawn picture behind the note is hidden. Checked with a shader broken on purpose: the error line shows, the button can be clicked, and the normal page and Chrome's software 3D are unchanged.
