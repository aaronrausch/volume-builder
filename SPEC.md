# SPEC: Volume Builder

A projector app for a 5th grade classroom. Unit cubes stack into rectangular prisms in 3D, so students can see why volume is "one layer, repeated." The teacher drives it from the front of the room. Students never touch it.

Build everything in this spec. If something here is impossible or two parts conflict, stop and ask before you change the design.

---

## 1. Decisions already made

| Topic | Decision |
|---|---|
| Who uses it | The teacher only, on a projector or classroom display |
| Hosting | A free GitHub Pages site (public repo) |
| Tech | Plain HTML, CSS and JavaScript ES modules. No build step, no framework, no npm needed to run it |
| 3D | Three.js. Drag turns the box any way at all, even upside-down, and Level stands it back up (section 3.1) |
| Box size | Each side is 1 to 100. Up to 12 per side, the box is drawn as separate unit cubes. Above 12, it's drawn as one smooth solid with a unit grid on its faces (section 3.2). Both limits live in `js/config.js` |
| Side controls | Big + and − buttons, plus a number field you can type in |
| Equations | Shown step by step: base layer, then layers, then l × w × h, in the column to the right of the 3D picture |
| Modes | Build, Solve, Find and Missing side, plus a Composite switch that works in Build, Solve and Missing side *(changed 2026-12-05: Composite used to be a mode of its own)* |
| Units | Switchable: cubic units; mm³, cm³ or m³; in³, ft³ or yd³; and km³ or mi³, which show the box only as a solid *(all but cm³, in³ and ft³ added 2026-12-05)* |
| Extras | Keyboard shortcuts, a prediction timer, sounds with a mute button, animation speed, a Settings window and a Help page *(the last two added 2026-12-05)* |
| Feel | Sleek, smooth and elegant: dark and glowing, with the 3D picture centered (section 2) |
| Data | Nothing about students is stored. There are no accounts, no analytics and no network calls while the app runs |
| Code ownership | Claude Code builds all of it. The README is written for a tech novice or intermediate user |

---

## 2. Look and feel

*Redesigned 2026-12-04 from the teacher's concept art:* dark and glowing, with the 3D picture centered and small, quiet controls on either side. The things students read (the picture, its side labels and the equations) are the largest and brightest things on screen. The font and motion rules still come from the teacher's "Classroom" design system.

*Readability pass, 2026-12-05,* after the teacher tried it: the right column's numbers were too small to read from the back of the room, and it was too busy for fifth graders to see what to do. Now each question mode opens with one short question, the important numbers sit in boxed cards in large type, the answer card fills with the highlighter, and each side (length, width, height) has its own color everywhere. The teacher can also pick the box's colors and switch between dark and light.

### 2.1 Sleek, smooth, elegant

This is a priority, not polish to add at the end. The app should feel calm and expensive, like a well-made Apple or Linear app, not like a busy classroom website.

- **Nothing jumps.** Every change on screen moves. When a side changes, the box grows or shrinks, and cubes fade and scale in or out (about 0.25 s). Camera moves ease in and out. Numbers in the columns count up or down to their new value. Layers slide apart and back.
- **One motion language.** Use one easing curve for moves (an ease-out such as cubic-bezier(0.22, 1, 0.36, 1)) and keep durations in a small set: 150 ms for UI, 250 ms for small 3D changes, and 400 to 600 ms for camera and layout moves. Drops in the build animation can use a slight settle (one small overshoot), never a bounce.
- **Steady 60 fps** everywhere, including at the largest sizes. Render at the screen's pixel density (cap it at 2). Turn on antialiasing. Grid lines and edges must never shimmer or show moiré while the box turns.
- **Restraint.** Show only the controls for the current mode. Leave generous space around everything. Use quiet hover and press states (a slight tint and a 0.98 press scale). Glow and gradients belong only to the stage (section 2.2). Controls and panels stay flat, with no shadows, gradients or decorative motion.
- **No layout shift.** Save space for equation lines before they appear, so nothing pushes other things around.
- **Crisp type.** Preload the fonts, so text never flashes in a fallback font.
- **Quiet sound.** Sounds are soft and short. They never feel like a game show.

### 2.2 Colors

The app is dark by default. A sun or moon button in the top bar (key D) switches to a light "paper" version (`#F7F4EC` background, `#1B2A41` text) for a bright room where a dark screen washes out. *(Changed 2026-12-05: the light version used to hide behind `?theme=light`.)*

| Token | Hex | Use |
|---|---|---|
| `background` | `#07090F` fading to `#0E1221` | App background, with a faint blue glow behind the stage and a fainter pink one |
| `text` | `#EEF1F8` | Text, at full strength for what students read and softer (about 56%) for labels |
| `line` | `#FFFFFF` at 11% | Control outlines and dividers |
| `highlight` | `#FFD166` | The answer card's fill after a reveal (dark text on it), Find's target number, and Level's cue when the box is off its feet. Never a text color on the background |
| `length` / `width` / `height` | `#FF9A62` / `#5CC8FF` / `#6FE08F` (light: `#C2410C` / `#0369A1` / `#15803D`) | Each side's own color, everywhere it appears: the dot by its control, its label and dimension line on the stage, its numbers in the math, and the missing-side arrow. Students can match "4" in 4 × 3 = 12 to the edge it measures |
| `chip A` / `chip B` | `#5DB6EE` / `#FFD166` | The small "A" and "B" labels |

Each cube face has its own color. The color runs from the bottom layer of the shape to its top layer, so the box glows lighter toward the top. This is not realistic lighting: there are no shadows or reflections, and the top, front and side always stay clearly different, like a textbook drawing. A soft glow in the set's color sits behind each box, and a faint pink glow lies on the floor under it.

| Set | Top (bottom → top layer) | Front | Side | Edges |
|---|---|---|---|---|
| Normal (and Box A) | `#46BFEA` → `#A8F2FF` | `#3540C4` → `#3C8CE4` | `#1D1966` → `#2656B0` | `#D9F4FF` |
| Newest layer and hidden cubes (accent) | `#FF8FC2` → `#FFC9E1` | `#D93C7B` → `#FF5FA2` | `#831C50` → `#BC2F72` | `#FFE3F0` |
| Box B (highlight) | `#FFDB7A` → `#FFF1C4` | `#EFA235` → `#FFD166` | `#9E5C16` → `#D68B28` | `#FFF5DA` |

Color is never the only signal. Box A and Box B also carry "A" and "B" labels, and every side's number sits next to its word or its edge.

**Box colors.** *(Added 2026-12-05.)* A round color button in the top bar opens a menu of palettes, each shown as a gradient dot: Ocean (the colors above, the default), Mint, Grape, Sunset, Berry and Slate, then the layer palettes Rainbow, Sunrise, Sea, Candy and Forest, which give every layer its own color so "one layer, repeated" shows at a glance, then Grayscale (charcoal at the bottom to near white at the top, one gray per layer). *(Changed 2026-12-05: Grayscale took the place of Your own colors, which is gone from the menu and Settings. A saved Your own opens as Grayscale.)* *(Changed 2026-12-05: there was one layer palette, "Layers", now called Rainbow. A layer palette lists a few colors, bottom layer first, and `js/color.js` spreads them over however many layers the box has, in OKLCH so the steps look even.)* Each palette has an accent (the newest layer and the hidden cubes) and a partner color for Box B that stay clearly different from it. Key C goes to the next palette. The menu stays open while the teacher tries colors; Escape or a click outside closes it. Switching palettes, or light and dark, crossfades the whole window in about a quarter second *(added 2026-12-05)*.

**Backgrounds.** *(Added 2026-12-05.)* Settings offers Glow (the default above), Plain, Ocean, Dusk, Forest and Graph paper, each with a dark and a light version. Graph paper's square is a whole number of pixels (36 at 1920 wide), so its strong line every five squares always lands on a fine line. *(Fixed 2026-12-05: at in-between window sizes the browser rounded the two grids differently, and the strong lines drifted across the fine ones. Fixed again 2026-12-05: on a Retina screen the two grids still drifted apart. Now one pattern draws each block of five squares, the strong line and its four fine lines together, so they can't drift.)*

All colors for both versions live in `js/config.js` (palettes and backgrounds), `js/color.js` (layer gradients) and the top of `css/styles.css`. The light version of each palette is worked out from its dark one unless `config.js` spells it out.

### 2.3 Type

- **Font:** Lexend, self-hosted from `/fonts`, weights 300 to 700 (OFL license, include the license file). Fall back to Verdana.
- **Sizes (at a 1920 × 1080 window):** the teacher's controls stay small and quiet: button labels, control labels and the app name are 15 px, and side-length numbers in the fields are 24 px. What the class reads is big enough for the back of the room: the question is 30 px, a line of working is 34 px under a 20 px label, a card's number is 64 px with a 26 px unit, Find's progress is 34 px and its result 30 px, shelf labels are 18 px, the stage's side labels are 30 px, the A and B tags 28 px on a 52 px square, the missing side's "?" 64 px, and the timer's time 44 px. *(Changed 2026-12-04: the first sizes, 24 to 72 px, read as huge and clunky. Changed again 2026-12-05: 20 to 30 px equations were too small to read from far away.)*
- **Scaling:** every size scales with the window by one unit, min(window width ÷ 1920, window height ÷ 1080), so the screen looks the same at 1280 × 720 and 1024 × 768, which are common projector sizes.
- **Numbers:** use tabular figures (`font-variant-numeric: tabular-nums`), so counting numbers don't wobble.

### 2.4 Layout and rules

- The 3D picture is centered on the screen. A column on each side (420 px at 1920 wide, *widened 2026-12-05 from 360 px for the bigger type*) holds the rest. The left column has the current mode's controls, with the speed and Auto/Solid settings at its bottom. The right column has what the class reads: the equations, notes and Find's Found shelf. Both columns are the same width, so the picture stays centered.
- The mode tabs are centered along the top, with the Composite switch beside them. The units menu, the box-color button, the light/dark button, mute, the Settings button (two sliders) and Help ("?") are in the top right. Under the picture sit Pause (only while a build runs), the view buttons and Level. Solve's stopwatch sits in the page's bottom-right corner (section 4.2).
- Everything in a column lines up on the same left and right edges: a control is either the column's full width or one of equal parts side by side.
  - *Decided 2026-12-04:* this replaced the first layout (stage on the left two thirds, panel on the right, equations in a strip along the bottom). The teacher wanted the picture centered with smaller content on each side.
- The app name ("Volume Builder") appears once, small, in the top left. There are no other titles.
- Use very little text. Buttons have short verb labels ("Build", "Reveal", "Check"). Don't add any instructions, tips or "This mode will help…" text on screen. The one exception is the question at the top of the right column in Solve, Find, Missing side and the Composite versions, one short sentence that tells the class what to find (section 3.4).
- Use icons only when they carry meaning, such as a speaker icon for mute. Don't use decorative icons.
- Buttons, menus and number fields are 44 px tall at 1920 wide. Type never shrinks to make things fit, except a math line that is too wide for its column (only the largest numbers do this, section 3.4).
- Projectors wash out dim colors, so text and cube edges stay bright against the dark background. Avoid thin, dim lines except the solid's grid lines (section 3.2) and the side labels' dimension lines.
- If the computer's "reduce motion" setting is on, builds and moves happen instantly.

### 2.5 Settings and Help

*(Added 2026-12-05.)* The Settings button (two sliders) in the top right opens Settings, a window over the app (Escape or a click outside closes it):

- **Look:** light or dark, the background (section 2.2), the box colors, and the cubes' style (section 3.2) *(cube styles added 2026-12-05)*.
- **In class:** Solve's timer Show or Off; side labels on the box as Show, Lines only (the dimension lines without their numbers, so the class measures by counting; a "?" from a mode's Hide still shows), On solids (the lines always, and the numbers fade in at the moment the box turns solid, as Auto does once a side passes 12, so the class counts cubes while it can and reads numbers once it can't; *added 2026-12-05*) or Off; label lines Thin, Medium (the default) or Thick; and sounds. *(Lines only and line thickness added 2026-12-05. Changed 2026-12-06: the side labels' and the timer's Hide is now Off, so Hide means only the modes' Hide. A mode's Hide works on top of the side labels setting: its "?" shows with Show, Lines only and On solids, and nothing shows with Off.)*
- **Reset settings** puts the look and class choices back as they started. The mode stays.
- **Help** *(a "?" button in the top bar, right of Settings, added 2026-12-05; also "Help and shortcuts" in Settings)* opens `help.html` in a new tab, a plain page that reads like a note from one teacher to another, with no names: how it works, the five modes, Composite, turning the box, layers, hidden cubes and the chisel, Settings, every keyboard shortcut, a few tips, and privacy. It uses the same light or dark as the app.

---

## 3. The 3D stage (shared by all modes)

### 3.1 Camera and view

- **Camera:** orthographic, not perspective, so rows line up the way textbook drawings do.
- **Start view:** the textbook angle, showing the top, front and right side. Every new box opens in this view.
- **Rotate:** drag with the mouse or touch, the same two ways the arrow keys turn it. Sideways spins the box on its own up direction, like a turntable, with the side nearest the class following the pointer. Up and down tips it toward or away from the class with no limit, so it can go all the way over and upside-down. A drag never rolls the box onto its side. Upside-down, a sideways drag spins the other way, so the near side still follows the pointer. A flick keeps it turning for a moment. Mouse wheel or pinch zooms, from a fifth of the fitted size to five times it, close enough that the box fills the window behind the columns. The wheel's zoom glides: each notch eases in over about a tenth of a second, and a notch zooms about 1.4×. A pinch follows the fingers exactly. *(Zoom changed 2026-12-05: it stopped at 0.45× to 1.6× and never let the box past the stage, and each wheel notch jumped.)* *(Rotate changed 2026-12-05 from a tilt limit that never went under the box. Changed again the same day: a free "ball in your hand" drag felt sticky and went the wrong way. A sideways drag from the start view tipped the box over, and circles left it rolled.)*
- **Level:** a button to the right of the view buttons (key U) shows a little model of the box's up: an arrow standing on a round floor, seen the way the class sees the box. It tips with the box: tall on a flat floor from the front, shorter over a rounder floor from above, a dot in a circle from straight above, and hanging down when the box is upside-down. *(Changed 2026-12-06: the arrow used to only turn on screen. Since the drag became a turntable the box never rolls, so it could only point straight up or flip to straight down, and stopped following the box as it tipped.)* When the box is upside-down the button lights up, and only then. *(Fixed 2026-12-05: it used to light, or not, depending on how the box got there. Its arrow now turns smoothly.)* Pressing it stands the box upright again in a smooth turn, seen from the same side. The floor glow fades while the box isn't upright.
- **View buttons:** "Start view", "Top", "Front" and "Side", each with a smooth 0.5 s turn. The top view shows the base layer as a clear grid, for talking about base area.
- **Auto-fit:** when the size changes, the camera eases its zoom so the whole shape fills about 70% of the stage. This works for a 1 × 1 × 1 cube, a 100 × 100 × 100 block and a 100 × 1 × 1 rod.
- **Side labels:** dimension lines with small end ticks run along one length edge, one width edge and one height edge. *(Changed 2026-12-05 from arrowheads, to match the approved redesign.)* *(Changed 2026-12-06, after the teacher found them strange in low views:)* each line runs beside its edge a fixed 26 px out (at 1920 wide) and stops short of both corners (a tenth of its length, 10 to 26 px), so two lines never meet at a corner and none strays far from the box; it is a little shorter than the edge on purpose. Its round-ended ticks are square to the line, except near the usual views, where one of the box's floor sides runs nearly square to the line on screen: there the ticks follow that side, like a drawing on the box. *(Before, the line spanned the whole edge and stood off along the floor, which in low views pushed lines far out, slanted the ticks and crowded the corners.)* Each has its length ("4 units", "4 cm" and so on), with the number in the side's color and the unit softer. The labels always face the camera and glide to clear outline edges as the box turns (length and width below, height on the left in the usual views), so they still find room upside-down. *(Fixed 2026-12-05: after a small change to a side, a label could overshoot by about a cube's width and come back. The camera now re-fits in step with the shape, so labels glide straight to their new place.)*
  - *Fixed again 2026-12-05,* after a screen recording from the teacher: a turn of about one degree could make a label jump half its width. Each label snapped between centered and left or right aligned as its line's angle crossed a threshold, and while changing edge it slid across the box and flipped to the other side of its line. Now the number always sits centered beyond the middle of its line, as far out as its own width and height need, so it moves smoothly at every angle. A label changes edge only once the other edge is clearly better (14 px), and then fades out and back in at the new edge. The gap between a line and its number is 22 px at 1920 wide, a little more room than before (`LABEL_PAD` and `LABEL_STICK` in `scene.js`). Checked by turning the box a few pixels at a time: no label moves more than 1.5 px beyond its line's own motion in a step (it was up to 128 px).
- **No WebGL:** show one plain line, "This computer can't show 3D. Try Chrome or Edge.", instead of a blank screen.
  - *Changed 2026-12-06, after the page came up broken and blank on a Windows computer in Chrome:* the stand-in stage had fallen behind the real one, so the page stopped loading halfway. Now any stage call is safe without 3D, and the rest of the page (sides, working, Settings) works around a note on the stage: what's wrong ("3D is turned off in this browser", "This browser's 3D is too old" when only WebGL 1 is there, or "This computer's graphics can't draw the boxes" when a shader won't compile), one thing to do (turn on graphics acceleration in Chrome's or Edge's Settings, or ask IT to allow WebGL when the browser says a policy turned it off), and the browser's own reason in small type, for whoever fixes it. `js/no-3d.js`.

### 3.2 Cubes or solid

The app chooses how to draw the box:

| When | Drawn as |
|---|---|
| Every side is 12 or less (`CUBE_LIMIT` in `config.js`) | **Cubes.** Separate unit cubes, each with crisp edges in its set's edge color on every side, and a thin gap (about 7% of a cube) between them. *(Changed 2026-12-05 from 2%: at 2% the box read as one gridded slab, not separate cubes.)* |
| Any side is more than 12 | **Solid.** One smooth prism with the same face colors and crisp outer edges, plus a unit grid on its faces |
| The teacher picks "Solid" in the left column (any size) | **Solid**, even for small boxes. This bridges counting cubes to using the formula. The choices are "Auto" (default) and "Solid". Cubes can't be forced above the limit |

**The solid's grid:**

- Thin lines in the edge color at about 30% opacity on every face. The outer edges stay at full strength.
- The grid steps for readability. It draws a line every 1 unit while a unit is at least about 8 px on screen. When units get smaller, it draws every 5 units, with every 10th line slightly darker. When those get too small, it draws every 10 units. Each step fades in, never pops.
- The lines must stay crisp and free of moiré at every zoom and angle. A shader grid with screen-space antialiasing (`fwidth`) is the suggested way.

**Crossing the limit:** when a side goes from 12 to 13 (or back), the switch is a smooth 0.4 s crossfade. The cubes fade out as the solid fades in, in exactly the same place. A small quiet tag, "Solid", sits at the top of the stage while the solid is showing.

**Cube styles.** *(Added 2026-12-05.)* Settings → Cubes picks how every unit cube looks, each shown as a small picture of two cubes. Key B goes to the next style (Shift+B goes back). The style is drawn in the shaders (`BLOCK_GLSL` in `shading.js`), so it costs nothing extra and needs no image files:

| Style | Looks like |
|---|---|
| Smooth | The plain colored cubes above (the default) |
| Snap | Classroom snap cubes in the box colors: a round stud on top, a small hole in each other face, a raised rim round each side. *(Changed 2026-12-05:)* the stud is real 3D shape, so it stands up past the box's outline and between separated layers, and the holes and rims have depth that shifts as the box turns, with the hole floors in shadow. *(Fixed 2026-12-06: the solid's studs looked sunk in, like dishes. The solid now draws each stud standing up too, by following the view in the shader, so it matches the cubes.)* |
| Mixed | Snap cubes in a random mix of ten classroom colors (red, orange, yellow, green, light blue, blue, purple, pink, brown, white), the same mix every time for the same box |
| Worn | Mixed snap cubes after years in a tub: faded colors, rubbed edges, a few scuffs and fine scratches |
| Pixel | A blocky pixel-art look of the app's own: eight pixels a side in stepped shades of the box colors, with a beveled ring of pixels round each face. No grass, dirt or other textures from any game |
| Wood | Maple cubes with growth rings and fine grain, each cube cut a little differently |
| Patterns | The box colors with a pattern for each layer (dots, stripes, checks, bands, zigzags, rings), so layers can be told apart without color |

- Snap, Mixed, Worn, Pixel and Wood draw cube edges as a darker shade of the face, like real seams; Smooth and Patterns keep the palette's edge color. See-through cubes (Hidden cubes) keep the palette's light edges.
- The solid draws the same style one unit cell at a time, so the crossfade from cubes to solid keeps each cube's color and grain.
- Mixed colors and natural wood are for the main box only. Composite's Box B and Box C stay in their own colors (one-color snap cubes, stained wood), so the boxes are still easy to tell apart. The newest layer of a build and the hidden cubes still take the accent color, with the style's detail on top.
- *(Softened 2026-12-05, after the teacher found every style "too loud":)* Mixed colors are a little paler and grayer, Worn has fewer and fainter scuffs and scratches, Pixel's bevel and shades are gentler, Wood's rings are lighter, and the patterns are quieter. The pictures in Settings match.
- Fine detail fades out when a cube is small on screen (under about 12 to 30 px across, by detail), so nothing shimmers on a big box or at a steep angle.

**Performance:** in cube mode, the largest box is 12 × 12 × 12 = 1,728 cubes. Use `InstancedMesh` or merged geometry, never 1,728 separate meshes. The solid is a single box with a grid, so it costs almost nothing at any size. *(Fixed 2026-12-06: zoomed in far enough that the box filled the screen, a Retina Mac dropped to about 20 fps in every style. Each pixel copied the box's whole color list before shading, which is slow on the Mac's graphics. Now each pixel reads its colors straight from the list, and the cubes are drawn twice, first only their depth, so the costly styles shade each pixel once. Zoomed in on 4 × 3 × 3, 12 × 12 × 12 and the 20 × 20 × 20 solid, in every style and with Hidden cubes: 16.7 ms a frame.)*

### 3.3 Build animation

When "Build" runs:

**Cube mode**

1. **Base layer.** Cubes drop into place. If the base has 30 cubes or fewer, they come one at a time. If it has more, they come one row at a time. At Normal speed, the base takes about 2 to 4 seconds.
2. **Layers.** Each new layer drops in as a whole, about 0.6 s apart at Normal speed. The newest layer shows in the accent color until the next one lands.
3. **End.** All cubes go back to the normal color. The top layer keeps its accent one beat longer, so the last two layers never change color at the same moment. *(Fixed 2026-12-05. Missing side's last slice does the same.)*

The build follows the layer direction from Separate layers (section 4.1): with Side or Front, the first layer stands against that side and the rest stack across.

**Solid mode**

1. **Base layer.** A slab one unit tall sweeps across the floor, front to back, with its grid showing. It shows in the accent color and takes about 1 s at Normal speed.
2. **Layers.** The solid rises smoothly from the base to full height, with the top face moving up. The layer counter ticks as the top passes each layer line. This step takes about 2 to 4 s at Normal speed, however tall the box is.
3. **End.** The accent fades back to the normal shade.

At every size, a build takes no more than about 8 s at Normal speed. If there are many layers, the time between layers shrinks.

**Speed:** Slow is 2× slower, Normal is as above, and Fast is about 0.4× the Normal time. Changing a side, or pressing Build again, stops the animation and starts over cleanly.

**Pause:** *(Added 2026-12-05.)* While a build or a reveal runs, a pause button appears to the left of the view buttons (key P). Pause freezes everything mid-build, cubes in the air and sounds included, so the teacher can stop and talk. The box can still be turned and zoomed while paused. The button turns into a bright Play; pressing it carries on from the same spot. Changing a side, pressing Build or switching modes ends a paused build as usual.

### 3.4 Equations (shared)

*(Rewritten 2026-12-05 for readability.)* The right column (section 2.4) reads top to bottom:

1. **The question** (Solve, Find, Composite and Missing side): one short sentence, such as "What is the volume?"
2. **The answer card:** a boxed card with a small label ("Volume"), the number in large type and its unit ("36 cubic units"), and a line of working under it ("4 × 3 × 3", each number in its side's color). Before the answer is known the card is dashed and reads "?", with the formula "l × w × h" under it. When the answer arrives, the highlighter fills the card from left to right.
3. **The working:** a few steps, each a small label over one big line of math.

Build and Solve:

| When | Shown (example 4 × 3 × 3) |
|---|---|
| Cubes land during a build | The Volume card counts every cube as it lands: 1, 2, 3 … 12 |
| Base layer finished | Base: 4 × 3 = 12 |
| Each layer lands | Layers: 12 × 2 = 24 → 12 × 3 = 36 (a running count; the card follows) |
| Build finished | The card's working "4 × 3 × 3" replaces "l × w × h", then the highlighter fills the card |

Without an animation (for example, after a side changes), everything updates at once, with numbers counting to their new values. Numbers use commas (1,728 and 1,000,000). Unit words follow the units setting (section 6). Parts that appear later keep their space, so nothing moves. Everything must fit at the largest numbers (100 × 100 × 100 = 1,000,000) without wrapping; a line that is still too wide (such as "10,000 × 100 = 1,000,000") shrinks just enough to fit.

---

## 4. Modes

The mode tabs are Build, Solve, Find, Missing side and Flash *(Flash added 2026-12-06)*. *(Renamed 2026-12-05 from Predict and Hunt, so the tabs say the class is working it out. The code, saved settings and `?mode=predict` / `?mode=hunt` keep the old names.)* Keys 1 to 5 switch between them. The Composite switch beside them (key J) turns Build, Solve, Missing side and Flash into their composite versions (section 4.4). *(Changed 2026-12-05: Composite was the fourth of five tabs.)* Each mode keeps its own box when you switch away and come back. Changing modes crossfades both columns (150 ms) and eases the stage to the new shape.

### 4.1 Build (explore)

- Length, width and height controls start at 4, 3 and 3.
- Buttons: **Random box** and **Reset**, then **Build** (runs the animation), **Separate layers** (on/off, with a small menu beside it), **Hidden cubes** (on/off) and **Chisel** (on/off) with Undo and Put back.
- **Random box** *(added 2026-12-05, key R)*: any box up to 100 × 100 × 100, but mostly small. About 82% of sides are 1 to 10, 15% are 11 to 20 and 3% are 21 or more, so about 1 box in 11 has a side over 20 (`randomBuildBox` in `math.js`).
- **Reset** *(added 2026-12-05)*: back to a single 1 × 1 × 1 cube in the start view.
- **Separate layers:** layers slide apart with a gap of about half a unit, in a smooth 0.4 s move. Pressing it again slides them back. In solid mode, each layer becomes a slab one unit thick. When the layers would number more than 24, this button is hidden, because the slabs would be too thin to read.
  - **Which way the layers go** *(added 2026-12-05)*: the small button beside it opens a menu of three pictures: **Base** (flat layers stacked up, the default), **Side** (layers standing side by side along the length) and **Front** (front to back along the width). The small button shows the current choice. The layers, the layer colors, the build (section 3.3) and the working all follow: with Side on a 4 × 3 × 3 box, the working reads "Base: 3 × 3 = 9" and "Layers: 9 × 4 = 36". Changing it crossfades the colors and slides separated layers closed and open again. It is remembered.
- **Hidden cubes:** the cubes you can't see from where you're looking.
  - *Changed 2026-12-05:* they follow the view. As the box turns, cubes ease into or out of hidden (about 0.25 s) to match the faces in sight. A face counts once it turns at least a little toward the class. From the start view this is (l − 1) × (w − 1) × (h − 1); from straight in front it is every cube behind the front face.
  - In cube mode, the visible cubes become see-through ghosts (about 15% opacity, edges still faint), and the hidden cubes show solid in the accent color. *(Diagonal stripes were added and taken away again 2026-12-05: they made the screen too busy.)*
  - **Lock** *(added 2026-12-05, Shift+X)*: a small padlock button beside Hidden cubes keeps the cubes that are hidden right now hidden, however the box turns, so the class can turn it and see them from another side. The Seen and Hidden cards hold still while it's locked. Turning Hidden cubes off, or leaving Build, unlocks it.
  - In solid mode, the outer shell becomes a ghost and the hidden inner block shows as an accent-colored solid, its faces easing in and out as the view changes.
  - Two small cards appear in the right column: "Seen 24" and "Hidden 12", the hidden count in the accent color like the hidden cubes. They update as the box turns. *(Changed 2026-12-05 from a sentence. Fixed 2026-12-04: for 4 × 3 × 3 the formula gives 3 × 2 × 2 = 12 hidden, leaving 24 you can see.)*
- **Hide** *(added 2026-12-05, key H)*: Nothing (the default), Answer or All, for the class to work it out first (the same three words in every mode; section 4). Answer puts "?" in the Volume card and in the layers' total ("12 × 3 = ?"), keeping the base. All also folds the working away, leaving "l × w × h" under the card, and the side labels on the box read "?", so the class counts from the picture; the side fields stay, since they are the teacher's. While hidden, the card stays dashed and empty, even after a build. H switches between Nothing and the last hiding choice. *(Changed 2026-12-06: Volume is now called Answer, and All hides the side labels too.)*
- **Chisel** *(added 2026-12-05, key K)*: takes cubes out, in cube mode only (it is turned off in solid mode).
  - Click a cube to take it out. Drag from one cube to another to take out the whole block between them; the block lights up in the accent color while you drag. A drag that starts off the box still turns it. The cursor is a crosshair over the stage.
  - At least one cube always stays. Each cut is one step: **Undo** (key Z) puts back the last cut, and **Put back** puts every cube back. Changing a side keeps the cuts that still fit; Build, Reset and Random box clear them.
  - The volume counts what's left: the card's working reads "4 × 3 × 3 − 7" and the card 29. The Base and Layers steps hide while cubes are out, since the layers aren't whole. Hidden cubes counts the cubes still there.

### 4.2 Solve (predict and reveal)

- **Random box** picks a new box. A difficulty menu sets the size: up to 5, up to 8, up to 12, or Big (13 to 50, so it shows as a solid, for estimating and using the formula).
- **Hide** *(key H)*: Nothing (the default), Answer or All. Before Reveal the volume always reads "?" with "l × w × h" under it.
  - *Nothing*: side lengths are shown; Reveal shows the working and the volume.
  - *Answer*: as Nothing, but the volume stays "?" after Reveal too ("10 × 3 = ?"), so the class finishes the multiplication.
  - *All*: the side labels and fields also show "?", and they, the working and the volume stay hidden after Reveal, so students count from the picture (Reveal builds the box for them to count along). Left out for Big boxes.
  - H switches between Nothing and the last hiding choice, so after Reveal it shows what was hidden.
  - *(Changed 2026-12-06 from Total only and Everything, which Reveal always uncovered, so Hide reads and works the same in every mode.)*
- The box appears already built. The teacher can still rotate it.
- The right column asks "What is the volume?" over a dashed Volume card that reads "?" with "l × w × h" under it.
- **Timer:** the choices are 15, 30 or 60 seconds (default 30). A stopwatch sits in the page's bottom-right corner, well below the volume and the working *(moved 2026-12-05 from the stage's top left)*: a crown and side button on top, one segment per second around its face, and the time in the middle as a clock ("0:30"). Segments go out one by one, clockwise from the top. The last 5 seconds turn coral, with a soft tick each second, and a chime plays at zero. The timer doesn't reveal the answer by itself. *(Changed 2026-12-05: a plain ring with "30" in the top right read like a measurement next to the volume. Fixed the same day: each second used to blink white; now each segment fades out over a fixed track.)* Settings can hide the timer.
- **Reveal:** the box rebuilds with the full build animation while the card counts the cubes, the working appears, and the highlighter fills the card.

### 4.3 Find (same-volume hunt)

- The teacher sets a target volume with the + and − buttons or by typing, from 1 to 1,000. Quick picks: 12, 24, 36, 48, 60 and 64. The default is 24.
- Turned boxes count as the same box: 2 × 3 × 4, 4 × 3 × 2 and 3 × 2 × 4 are one box. Compare sorted side lengths.
- The right column asks "Find every box with volume 24.", the target in a highlighter pill.
- The teacher enters a student's box (l, w, h) and presses **Check**. The result shows in a boxed line with an icon, the sides in their colors:
  - **Correct and new:** a green check, "2 × 3 × 4 = 24", and a chime. The box builds on the stage (as cubes or a solid, by the usual rule), then a small picture of it glides onto a "Found" shelf in the right column, three pictures across, with its label, such as 2 × 3 × 4.
  - **Already found:** a dash, "Already found: 2 × 3 × 4", and that box gives a soft pulse on the shelf.
  - **Wrong volume:** a coral cross, "2 × 3 × 5 = 30, not 24", and the box is shown so the class can see why. Nothing joins the shelf. *(Changed 2026-12-05 from "That box holds 30, not 24", so the class sees the multiplication.)*
- **Progress:** "3 of 6 found", in large type above the result. The total counts every box whose sides are all 100 or less, so long boxes like 1 × 1 × 24 count.
- **Show the rest:** adds the missing boxes to the shelf in outline only, so they read as not found by the class.
- Clicking a box on the shelf shows it large on the stage.
- **Start over** *(was "New hunt")* clears the shelf.
- **Hide** *(added 2026-12-05, key H)*: Nothing or How many. How many shows "3 of ? found", so the class doesn't know how many boxes are left to find.
- If the shelf has more boxes than fit, it scrolls up and down smoothly. It never shrinks the pictures.

### 4.4 Composite (boxes joined or cut out)

*Rewritten 2026-12-05.* Composite is a switch beside the mode tabs (key J), not a mode. It works in Build, Solve and Missing side (Find has no composite version). Each keeps its own composite shape. The shape logic (placing, checking, random shapes) is in `js/composite.js`; the panels are in `js/modes/composite.js`.

**Shapes**

- A shape is Box A plus up to two more boxes, B and C. Each extra box either **joins** a box already there or is **cut out** of A.
- **Join:** the box sits against the **Right, Left, Back, Front or Top** of A (or of B, for C), and **slides** to the front, middle or back of that side (or the matching ends for the other sides). Choices that would make boxes overlap are turned off. A box on Top can't be longer or wider than the box below it, so nothing hangs over. Nothing joins a cut-out.
- **Cut out:** the box is taken out of A, flush with the side it's on and with A's top, so the notch shows from above. The space in front of a notch stays clear, so no other box covers it up. The working subtracts it: [A] 6 × 4 × 3 = 72, [B] − 2 × 2 × 3 = 12, total 60. A cut-out can match A along one side at most, so it always leaves a real notch, not a smaller plain box. The piece taken away shows as a see-through ghost in its notch.
- Sides are 1 to 100. If any side of any box is more than 12, every box is drawn as a solid, so they always match.
- Box A uses the box colors, B the partner colors and C the third colors, each with a large A, B or C tag on the stage.
- **Split / Join** (key L): B and C slide away from A along the side they join, or a cut-out lifts out of its notch, and back, in a smooth 0.5 s move. *(Changed 2026-12-05: in Build, Solve and Missing side alike. Reveal joins the shape first.)*
- **Another way** *(added 2026-12-06, key W)*, in Composite Build and Solve: the same shape split into other boxes, at most three, all joined (a shape with a cut-out becomes boxes added up). The boxes ease to their new sizes, the A, B and C tags follow, and the working shows the new boxes with the same total: 4 × 3 × 2 + 2 × 3 × 4 = 48 becomes 6 × 3 × 2 + 2 × 3 × 2 = 48. Split, Build and Reveal work with the boxes on show. Changing the shape, or a new shape, goes back to the boxes it was made of. The button is greyed out when any other split would need four boxes or more (a small box on the middle of a top, say). In Solve it works before Reveal (the class finds the total a second way) or after (the other working shows at once). The search is `otherSplit` in `composite.js`: every box's edges make a grid, and boxes grow block by block in every order; fewest boxes first, then ones the class can see.
- **Right column:** the question "What is the total volume?", then a Total card ("48 cubic units", with "24 + 24" or "72 − 12" under it), then one line per box with its chip. A build shows each line as its box lands, then fills the Total card.

**Composite Build**

- Tabs for A, B and C pick the box to edit; "+ C" adds a third box and Remove C takes it away. Under the tabs: the box's sides, Join or Cut out, which box it joins, the side, and where along the side.
- **Random shape** (key R) deals a random shape; **Reset** goes back to A = 4 × 3 × 2 and B = 2 × 3 × 4 on A's right.
- **Build** builds A, then each joined box as the one before lands, then each cut-out: its cubes take its own color, then turn to a ghost, taken away.
- **Hide** *(added 2026-12-05, key H)*: Nothing, Answer or All. Answer puts "?" in the Total card; All also folds every box's line and the sum away, leaving the question and the "?" total, so the class counts from the picture. *(Changed 2026-12-06: Total is now Answer, and All folds the lines away, as in Solve, instead of leaving the sides.)*

**Composite Solve and Missing side**

- **New shape** (key R) deals a random shape: 2 boxes, 3 boxes, Cut out, or Mix. Difficulty is up to 5, up to 8, up to 12 or Big, as in Solve. A new difficulty deals a new shape when you come back.
- Random shapes never hide a box: from the start view, each box (and each notch) must show at least 35% of its top, front and right faces, weighted by area. This is checked by stepping a ray from points on each face toward the camera (`visibleShares` and `clearView` in `composite.js`).
- **Solve** works as in section 4.2, with the timer: Reveal builds the shape and fills in the lines.
  - **Hide** *(added 2026-12-05, key H)*: Nothing, Answer or All, as in Solve. Before Reveal the boxes' lines show their sides and every volume reads "?". Answer keeps the total "?" after Reveal. All folds the boxes' lines away (composite shapes have no side labels, so the lines gave the sides away), and they stay folded after Reveal, so the class counts from the picture. *(Changed 2026-12-06 from Total only and Everything.)*
- **Missing side:** the total and every side but one are given; the missing side shows "?" in its box's line. Reveal builds that box again, works out its volume from the total, then the side from its volume.
  - **Hide** *(added 2026-12-05, key H)*: Nothing, Answer or All. Answer shows the working but keeps "?" for the side; All keeps the working folded away too.

### 4.5 Missing side

- The app shows a volume and two side lengths. The third side is "?".
- **Which side is missing:** Length, Width, Height or Random. The default is Height.
- **New problem** makes a random problem using the Solve difficulty setting. The teacher can also set a problem by hand by setting all three sides, then hiding one.
- **Before the reveal,** the stage shows one slice, the face made by the two known sides (for a missing height, that's the base layer). An arrow with a "?" points along the missing direction. It always runs from the slice past the outline of the box on screen, at least 110 px beyond it, with the "?" beside the part outside, so the box never hides it, even seen from nearly straight above. It fades out only within about 3° of pointing straight at the class, where it can't show a direction. *(Changed 2026-12-05: it had a fixed length, so from above it lay on top of the slice.)* No outline of the full box is shown, so students can't count to the answer.
- **Reveal:** slices stack along the missing direction while a counter climbs (12, 24, 36) until it reaches the volume. In solid mode, the shape grows smoothly and the counter ticks at each unit line.
- **Right column** *(rewritten 2026-12-05)*: the question names the missing side in its color ("What is the height?"), then a Volume card ("36 cubic units", the given), then the answer card ("Height", reading "?" until the reveal ends). The working appears during the reveal: "Base: 4 × 3 = 12" ("One layer" when the missing side is the length or width), "Skip count: 12, 24, 36" (past five numbers, "12, 24, 36, … 96"), then "Divide: 36 ÷ 12 = 3", and the answer card fills with "3 units". The "?" arrow on the stage takes the missing side's color. Picking the chosen side again hides it again, for another try.
- **Hide** *(added 2026-12-05, key H)*: Nothing, Answer or All. Answer runs the reveal and the working but leaves the answer card at "?" (and the side's label on the stage), so the class finishes the division; All also keeps the working folded away. H switches between Nothing and the last hiding choice.


### 4.6 Flash (quick images)

*Added 2026-12-06.* A short look, then the class works from what they saw: how many cubes, and how they counted them. *(It began the same day as a Flash button in Solve, which made the teacher set up a box in full view, then hide it, then show it. Now it is a mode of its own and the box starts hidden.)*

- **The box starts hidden.** A closed eye sits where it would be, so the class never sees it set up. **New box** (key R; **New shape** with Composite on) deals another at the difficulty chosen (as in Solve) and hides it at once, even if the box was showing. There are no side fields: on the projector they would give the box away.
- **Flash** (Space), the main button: the box shows for the time chosen, then hides. A bar along the button's foot runs down meanwhile. Pressed while the box shows, it hides at once. Flash again for a second look.
- **Show / Hide** (key H), beside it: the teacher's own hand. Show keeps the box up until Hide; the button reads Hide while the box is up. A click on the closed eye shows it too.
- **Show for:** 1, 2, 3, 5 or 10 seconds (3 to start), remembered with the settings.
- While it is a picture to count from, the box has no side labels.
- **Reveal** (key A): the box shows and builds again with its side labels, while the Volume card counts and the working appears, as in Solve. Flash after Reveal makes it a picture again, the answer hidden.
- **Right column:** "How many cubes?" over a dashed Volume card that reads "?" until Reveal.
- **With Composite on:** 2 boxes, 3 boxes, Cut out or Mix, as in Solve. While it is a picture, the whole shape is in A's colors with no A, B or C tags and no ghost of a cut-out, so the class decides for itself how to split it; the lines stay folded away. Reveal builds it in its boxes' colors with the working. Then **Split** and **Another way** (keys L and W) show other ways to see it; both wait for Reveal.
- Code: `js/modes/flash.js`, `createCompositeFlash` in `js/modes/composite.js`, and the cover in `js/flash.js`.
---

## 5. Side controls (all modes)

- Each side has a row: a label (Length, Width or Height), a − button, a number field and a + button.
- Typing changes the box when you press Enter or click away from the field. Values must be whole numbers from 1 to 100. Anything else shows a short line under the field, "Use 1 to 100," and the box keeps its old value until a valid number is entered.
- Holding a + or − button repeats it after a short delay, then speeds up, so getting from 12 to 60 is quick.
- The −, number and + sit together in one rounded control, 44 px tall with 24 px numbers at 1920 px wide. It fits three digits. *(Changed 2026-12-04 from 64 px tall with 40 px numbers, in the redesign, and 2026-12-05 from 21 px.)* A small dot in the side's color sits before each label.
- When a side is hidden (Solve with Hide set to *All*, or the missing side in Missing side), its field shows "?" and its − and + buttons are locked until it is shown. *(Decided 2026-12-04, so the fields can't give the answer away.)*

---

## 6. Units

A menu offers cubic units (the default), then Metric (mm³, cm³, m³), Customary (in³, ft³, yd³) and Solid only (km³, mi³). *(mm³, m³, yd³, km³ and mi³ added 2026-12-05.)*

| Setting | Side label | Volume label |
|---|---|---|
| Cubic units | 4 units | 36 cubic units |
| mm³, cm³, m³ | 4 mm, 4 cm, 4 m | 36 mm³, 36 cm³, 36 m³ |
| in³, ft³, yd³ | 4 in, 4 ft, 4 yd | 36 in³, 36 ft³, 36 yd³ |
| km³, mi³ | 4 km, 4 mi | 36 km³, 36 mi³ |

One cube always equals one cubic unit of the chosen kind. The setting applies to every mode.

**Solid only.** A cubic kilometer or mile isn't something to count out in cubes, so km³ and mi³ always show the box as a solid: Solid is on, Auto is greyed out, and S does nothing. The teacher's own Auto or Solid choice is kept, and comes back on switching to any other unit. (`solidOnly` in `UNITS`, `config.js`.)

---

## 7. Extras

### Keyboard shortcuts

| Key | Action |
|---|---|
| Space | Build, or Reveal in Solve and Missing side, or Check in Find, or Flash in Flash *(Check added 2026-12-05; Flash 2026-12-06)* |
| P | Pause or play a running build or reveal |
| H | Hide or show, in every mode: Nothing or the last of Answer and All (in Find, How many; in Flash, the box itself) *(every mode by 2026-12-05; the same three choices everywhere 2026-12-06)* |
| L | Separate or join layers (Build); Split or Join (Composite, in Build, Solve and Missing side) |
| W | Another way: the same composite shape split into other boxes (Composite Build and Solve) *(added 2026-12-06)* |
| X | Hidden cubes on or off (Build) |
| Shift+X | Lock the hidden cubes while the box turns (Build) *(added 2026-12-05)* |
| K | Chisel on or off (Build) *(added 2026-12-05)* |
| Z | Undo the last chisel cut (Build) *(added 2026-12-05)* |
| S | Switch between Auto and Solid drawing (not in km³ or mi³, which are always solid) |
| ← → | Turn the view 15° |
| ↑ ↓ | Tilt the view 10° |
| U | Level: stand the box upright |
| 0 | Start view |
| 1 to 5 | Switch mode *(was 1 to 5 until Composite became a switch, 2026-12-05; 1 to 5 again with Flash, 2026-12-06)* |
| J | Composite on or off *(added 2026-12-05)* |
| R | Random box (Build and Solve), Random shape or New shape (Composite), or New problem (Missing side) |
| T | Start or stop the timer (Solve) |
| A | Reveal (Flash) *(added 2026-12-06)* |
| C | Next box colors (Shift+C goes back) |
| B | Next cube style: Smooth, Snap, Mixed, Worn, Pixel, Wood, Patterns (Shift+B goes back) *(added 2026-12-05)* |
| D | Light or dark |
| M | Mute or unmute |
| ? | Show or hide a shortcut sheet |
| Esc | Close a menu, the shortcut sheet or Settings |

Shortcuts do nothing while a number field has the focus, so typing a number never triggers them. Key-driven view turns ease, just like the buttons. ↑ and ↓ tilt with no limit, so the box can go all the way over. P, U, C and D were added 2026-12-05; the shortcut sheet lists classroom actions on the left and view and look on the right. The Help page (section 2.5) lists every shortcut too.

### Sounds

- Make every sound with the Web Audio API, so the app has no audio files.
- Sounds include a soft click as cubes land, a soft thump when a whole layer drops, a gentle chime on a reveal and on a correct Find answer, a soft low tone on a wrong Find answer, and ticks in the last 5 seconds of the timer.
- In solid mode, a gentle rising tone plays while the solid grows, in place of clicks.
- The chisel makes a soft click when it takes cubes out, and the soft low tone when it can't (the last cube always stays).
- Limit clicks to about 12 per second, so building never sounds like a buzz.
- A mute button with a speaker icon sits in the top right corner, and Settings has the same switch. Sound is on by default.

### Animation speed

A Slow, Normal or Fast setting at the bottom of the left column, as described in section 3.3.

### Remembered settings

Save units, speed, mute, Auto or Solid, light or dark, the background, the box colors, the cube style *(added 2026-12-05)*, whether the timer shows, the side labels (Show, Lines only, On solids or Hide) and their line thickness, which way the layers go, the last mode and whether Composite is on, in `localStorage`. Nothing else is stored. *(The background, timer, labels, line thickness, layer direction and Composite were added 2026-12-05. An old saved "composite" mode opens as Build with Composite on.)*

---

## 8. Files

```
volume-builder/
  index.html            page shell, import map, font preload
  help.html             the Help page: how it works and every shortcut (added 2026-12-05)
  .nojekyll             empty file, so GitHub Pages serves every folder as is
  css/styles.css
  js/config.js          CUBE_LIMIT = 12, MAX_SIDE = 100, HUNT_MAX = 1000, timings and colors
  js/main.js            starts the app, switches modes, saves settings
  js/scene.js           Three.js scene, camera, drawing the labels, transitions, Level and Pause
  js/no-3d.js           without 3D: the note on the stage and a stage that does nothing (added 2026-12-06)
  js/side-labels.js     side labels: each dimension line's edge, place, ticks and number, pure geometry (moved out of scene.js 2026-12-06)
  js/flash.js           the Flash mode's cover: a timed flash, Show and Hide (added 2026-12-06)
  js/modes/flash.js     the Flash mode, one box (added 2026-12-06)
  js/turn.js            drag to turn any way, flick inertia, wheel and pinch zoom
  js/anim.js            the one animation engine: easing, tweens, frame loop, and the playback clock Pause stops
  js/shading.js         palettes, face colors, crisp edge lines and cube styles, shared by cubes and solid
  js/block-tiles.js     the small cube-style pictures in Settings (added 2026-12-05)
  js/color.js           layer gradients in OKLCH, for the layer palettes (added 2026-12-05)
  js/composite.js       composite shapes: placing, checking, cut-outs, random shapes, what the class can see (added 2026-12-05), another way to split (added 2026-12-06)
  js/cubes.js           instanced cube rendering and cube build animation, hidden cubes, picking a cube for the chisel
  js/solid.js           solid prism, grid shader, solid build animation
  js/math.js            pure functions only (see below)
  js/ui.js              side controls, panel, equations, number tweening, keyboard
  js/sound.js           Web Audio sounds and mute
  js/modes/build.js
  js/modes/predict.js
  js/modes/hunt.js
  js/modes/composite.js the composite panels for Build, Solve and Missing side
  js/modes/missing.js
  tools/stamp.mjs       run before every push: stamps ?v=<time> on the CSS, main.js and every module in the import map, so a browser never mixes a new page with old cached files (GitHub Pages caches for 10 minutes). Added 2026-12-05 after the teacher saw a half-updated page
  vendor/three/         one pinned Three.js release, loaded through an import map (the app's own `turn.js` replaced OrbitControls 2026-12-05, so no addons are needed)
  fonts/lexend/         woff2 files, weights 300 to 700, plus OFL.txt
  tests/math.test.js    run with: node --test
  tests/color.test.js
  tests/composite.test.js
  tests/side-labels.test.js
  tests/index.js        loads every test file, for any Node version
  LICENSES.md           Three.js (MIT) and Lexend (OFL)
  README.md
  screenshot.jpg        the README's picture
```

Copy every library and font into the repo. The app must make no requests to other sites, because school networks often block CDNs.

`math.js` holds the logic, so it can be tested without a browser:

- `volume(l, w, h)`
- `hiddenCount(l, w, h)`, which is (l − 1)(w − 1)(h − 1)
- `renderStyle(sides, cubeLimit, forceSolid)`, which returns `"cubes"` or `"solid"`
- `boxesWithVolume(n, maxSide = 100)`, which returns sorted triples a ≤ b ≤ c
- `sameBox(a, b)`, which compares sorted sides
- `randomBox(minSide, maxSide)`
- `missingSide(volume, side1, side2)`
- `gridStep(unitPixels)`, which returns 1, 5 or 10
- `formatNumber(n)`, which adds commas
- `levelView(toward, up)` and `upOnScreen(up)`, for Level
- `randomBuildSide()` and `randomBuildBox()`, for Build's Random box

For checks, `?mode=`, `?composite=1` (or `0`), `?box=4,3,3`, `?view=top`, `?theme=`, `?bg=`, `?palette=` and `?worst` set up the page, and `?debug` exposes the stage as `window.stage`. *(`?composite` and `?debug` added 2026-12-05.)*

---

## 9. README.md (for the teacher)

Write it in plain language for a tech novice or intermediate user. Use short numbered steps and no jargon without a one-line explanation. Include:

1. **What it is:** one sentence, plus a screenshot.
2. **Put it online with GitHub Pages:** step by step. Make a free GitHub account, make a public repository, upload the folder (drag and drop in the browser is fine), then go to Settings → Pages → Deploy from a branch → `main` / root. Wait a minute or two, then find and bookmark the site address.
3. **Update it later:** replace files by uploading again. Changes go live in a minute or two.
4. **Try it on your own computer:** opening `index.html` by double-clicking won't work, because the browser blocks modules from files. Run `python3 -m http.server` in the folder, then go to `http://localhost:8000`.
5. **Change the limits:** how to edit `CUBE_LIMIT` and `MAX_SIDE` in `config.js`.
6. **Keyboard shortcuts:** the table from section 7, and a pointer to the Help page.
7. **Troubleshooting:** a blank screen, no 3D, no sound (unmute, and click once on the page first, because browsers block sound until you click), and the school network blocking `github.io`.
8. **What's where:** a short map of the files, so a future change starts in the right place.

---

## 10. Done when

*Checked 2026-12-05 (Phase 5) in headless Chrome on the GPU, unless noted, and checked again 2026-12-05 after the Settings, Composite and Chisel round, with the composite versions of Build, Solve and Missing side added to every check. PLAN.md has the numbers.*

- [x] All five modes and the four composite versions work, using only the mouse and only the keyboard. *(Flash added 2026-12-06.)*
- [x] `node --test tests/` passes, including:
  - `boxesWithVolume(24)` returns exactly 6 boxes: 1×1×24, 1×2×12, 1×3×8, 1×4×6, 2×2×6, 2×3×4.
  - `boxesWithVolume(36)` returns exactly 8: 1×1×36, 1×2×18, 1×3×12, 1×4×9, 1×6×6, 2×2×9, 2×3×6, 3×3×4.
  - `boxesWithVolume(24, 12)` returns 5 (1×1×24 is left out).
  - `renderStyle([12, 12, 12], 12, false)` is `"cubes"`, `renderStyle([13, 2, 2], 12, false)` is `"solid"`, and `renderStyle([4, 3, 3], 12, true)` is `"solid"`.
  - `hiddenCount(4, 3, 3)` is 12, and `hiddenCount(5, 1, 7)` is 0.
  - `missingSide(36, 4, 3)` is 3.
  - `sameBox([2,3,4], [4,3,2])` is true.
  - `formatNumber(1000000)` is `"1,000,000"`.
- [x] A 12 × 12 × 12 cube box and a 100 × 100 × 100 solid both rotate at a steady 60 fps on an ordinary laptop, with every cube edge visible and no grid shimmer.
- [x] Going from 12 to 13 and back crossfades smoothly, with no flicker, pop or camera jump.
- [x] No build takes longer than about 8 s at Normal speed, at any size.
- [x] Text sizes match section 2.3 in a 1920 × 1080 window (nothing under 14 px), and the layout holds at 1280 × 720 and 1024 × 768 with nothing cut off, including the 1,000,000 equations. *(Measured with the page itself 1920 × 1080, as in full screen. With the browser's tabs and address bar showing, everything is about 8% smaller.)*
- [x] Nothing on screen changes without a transition, except under "reduce motion".
- [x] The browser's network tab shows no requests to other sites after the page loads.
- [x] Typing in a number field never fires a shortcut.
- [x] Changing a side in the middle of a build stops the old animation cleanly, with no leftover cubes.
- [ ] The README steps work on a fresh GitHub account. *(Needs a person: Claude can't make a GitHub account. Checked against GitHub's current screens as far as possible.)*

---

## 11. Not in this version

- Student devices, accounts, saving class results, or any AI features
- Free building cube by cube (the chisel only takes cubes away)
- Shapes with more than three boxes, or a cut-out from B or C
- Composite Find
- Languages other than English
