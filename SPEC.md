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
| Modes | Build, Predict, Hunt, Composite and Missing side |
| Units | Switchable: cubic units, cm³, in³ or ft³ |
| Extras | Keyboard shortcuts, a prediction timer, sounds with a mute button, and animation speed |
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
| `highlight` | `#FFD166` | The answer card's fill after a reveal (dark text on it), Hunt's target number, and Level's cue when the box is off its feet. Never a text color on the background |
| `length` / `width` / `height` | `#FF9A62` / `#5CC8FF` / `#6FE08F` (light: `#C2410C` / `#0369A1` / `#15803D`) | Each side's own color, everywhere it appears: the dot by its control, its label and dimension line on the stage, its numbers in the math, and the missing-side arrow. Students can match "4" in 4 × 3 = 12 to the edge it measures |
| `chip A` / `chip B` | `#5DB6EE` / `#FFD166` | The small "A" and "B" labels |

Each cube face has its own color. The color runs from the bottom layer of the shape to its top layer, so the box glows lighter toward the top. This is not realistic lighting: there are no shadows or reflections, and the top, front and side always stay clearly different, like a textbook drawing. A soft glow in the set's color sits behind each box, and a faint pink glow lies on the floor under it.

| Set | Top (bottom → top layer) | Front | Side | Edges |
|---|---|---|---|---|
| Normal (and Box A) | `#46BFEA` → `#A8F2FF` | `#3540C4` → `#3C8CE4` | `#1D1966` → `#2656B0` | `#D9F4FF` |
| Newest layer and hidden cubes (accent) | `#FF8FC2` → `#FFC9E1` | `#D93C7B` → `#FF5FA2` | `#831C50` → `#BC2F72` | `#FFE3F0` |
| Box B (highlight) | `#FFDB7A` → `#FFF1C4` | `#EFA235` → `#FFD166` | `#9E5C16` → `#D68B28` | `#FFF5DA` |

Color is never the only signal. Box A and Box B also carry "A" and "B" labels, and every side's number sits next to its word or its edge.

**Box colors.** *(Added 2026-12-05.)* A round color button in the top bar opens a menu of six palettes, each shown as a gradient dot: Ocean (the colors above, the default), Mint, Grape, Sunset, Berry and Layers. Layers paints every layer its own color (red, orange, green, blue, violet, from the bottom up), so "one layer, repeated" shows at a glance. Each palette has an accent (the newest layer and the hidden cubes) and a partner color for Box B that stay clearly different from it. Key C goes to the next palette. The menu stays open while the teacher tries colors; Escape or a click outside closes it. Switching palettes, or light and dark, crossfades the whole window in about a quarter second *(added 2026-12-05)*.

All colors for both versions live in `js/config.js` (the palettes) and the top of `css/styles.css`. The light version of each palette is worked out from its dark one unless `config.js` spells it out.

### 2.3 Type

- **Font:** Lexend, self-hosted from `/fonts`, weights 300 to 700 (OFL license, include the license file). Fall back to Verdana.
- **Sizes (at a 1920 × 1080 window):** the teacher's controls stay small and quiet: button labels, control labels and the app name are 15 px, and side-length numbers in the fields are 24 px. What the class reads is big enough for the back of the room: the question is 30 px, a line of working is 34 px under a 20 px label, a card's number is 64 px with a 26 px unit, Hunt's progress is 34 px and its result 30 px, shelf labels are 18 px, the stage's side labels are 30 px, the A and B tags 28 px on a 52 px square, the missing side's "?" 64 px, and the timer's time 44 px. *(Changed 2026-12-04: the first sizes, 24 to 72 px, read as huge and clunky. Changed again 2026-12-05: 20 to 30 px equations were too small to read from far away.)*
- **Scaling:** every size scales with the window by one unit, min(window width ÷ 1920, window height ÷ 1080), so the screen looks the same at 1280 × 720 and 1024 × 768, which are common projector sizes.
- **Numbers:** use tabular figures (`font-variant-numeric: tabular-nums`), so counting numbers don't wobble.

### 2.4 Layout and rules

- The 3D picture is centered on the screen. A column on each side (420 px at 1920 wide, *widened 2026-12-05 from 360 px for the bigger type*) holds the rest. The left column has the current mode's controls, with the speed and Auto/Solid settings at its bottom. The right column has what the class reads: the equations, notes and Hunt's Found shelf. Both columns are the same width, so the picture stays centered.
- The mode tabs are centered along the top. The units menu, the box-color button, the light/dark button and mute are in the top right. Under the picture sit Pause (only while a build runs), the view buttons and Level.
- Everything in a column lines up on the same left and right edges: a control is either the column's full width or one of equal parts side by side.
  - *Decided 2026-12-04:* this replaced the first layout (stage on the left two thirds, panel on the right, equations in a strip along the bottom). The teacher wanted the picture centered with smaller content on each side.
- The app name ("Volume Builder") appears once, small, in the top left. There are no other titles.
- Use very little text. Buttons have short verb labels ("Build", "Reveal", "Check"). Don't add any instructions, tips or "This mode will help…" text on screen. The one exception is the question at the top of the right column in Predict, Hunt, Composite and Missing side, one short sentence that tells the class what to find (section 3.4).
- Use icons only when they carry meaning, such as a speaker icon for mute. Don't use decorative icons.
- Buttons, menus and number fields are 44 px tall at 1920 wide. Type never shrinks to make things fit, except a math line that is too wide for its column (only the largest numbers do this, section 3.4).
- Projectors wash out dim colors, so text and cube edges stay bright against the dark background. Avoid thin, dim lines except the solid's grid lines (section 3.2) and the side labels' dimension lines.
- If the computer's "reduce motion" setting is on, builds and moves happen instantly.

---

## 3. The 3D stage (shared by all modes)

### 3.1 Camera and view

- **Camera:** orthographic, not perspective, so rows line up the way textbook drawings do.
- **Start view:** the textbook angle, showing the top, front and right side. Every new box opens in this view.
- **Rotate:** drag with the mouse or touch, the same two ways the arrow keys turn it. Sideways spins the box on its own up direction, like a turntable, with the side nearest the class following the pointer. Up and down tips it toward or away from the class with no limit, so it can go all the way over and upside-down. A drag never rolls the box onto its side. Upside-down, a sideways drag spins the other way, so the near side still follows the pointer. A flick keeps it turning for a moment. Mouse wheel or pinch zooms, within limits that keep the whole shape on screen. *(Changed 2026-12-05 from a tilt limit that never went under the box. Changed again the same day: a free "ball in your hand" drag felt sticky and went the wrong way. A sideways drag from the start view tipped the box over, and circles left it rolled.)*
- **Level:** a button to the right of the view buttons (key U) shows an arrow that always points the way the box's top faces on screen. When the box is off its feet (upside-down) the button lights up. Pressing it stands the box upright again in a smooth turn, seen from the same side. The floor glow fades while the box isn't upright.
- **View buttons:** "Start view", "Top", "Front" and "Side", each with a smooth 0.5 s turn. The top view shows the base layer as a clear grid, for talking about base area.
- **Auto-fit:** when the size changes, the camera eases its zoom so the whole shape fills about 70% of the stage. This works for a 1 × 1 × 1 cube, a 100 × 100 × 100 block and a 100 × 1 × 1 rod.
- **Side labels:** dimension lines with small end ticks run along one length edge, one width edge and one height edge. *(Changed 2026-12-05 from arrowheads, to match the approved redesign.)* Each has its length ("4 units", "4 cm" and so on), with the number in the side's color and the unit softer. The labels always face the camera and glide to clear outline edges as the box turns (length and width below, height on the left in the usual views), so they still find room upside-down.
- **No WebGL:** show one plain line, "This computer can't show 3D. Try Chrome or Edge.", instead of a blank screen.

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

**Performance:** in cube mode, the largest box is 12 × 12 × 12 = 1,728 cubes. Use `InstancedMesh` or merged geometry, never 1,728 separate meshes. The solid is a single box with a grid, so it costs almost nothing at any size.

### 3.3 Build animation

When "Build" runs:

**Cube mode**

1. **Base layer.** Cubes drop into place. If the base has 30 cubes or fewer, they come one at a time. If it has more, they come one row at a time. At Normal speed, the base takes about 2 to 4 seconds.
2. **Layers.** Each new layer drops in as a whole, about 0.6 s apart at Normal speed. The newest layer shows in the accent color until the next one lands.
3. **End.** All cubes go back to the normal color.

**Solid mode**

1. **Base layer.** A slab one unit tall sweeps across the floor, front to back, with its grid showing. It shows in the accent color and takes about 1 s at Normal speed.
2. **Layers.** The solid rises smoothly from the base to full height, with the top face moving up. The layer counter ticks as the top passes each layer line. This step takes about 2 to 4 s at Normal speed, however tall the box is.
3. **End.** The accent fades back to the normal shade.

At every size, a build takes no more than about 8 s at Normal speed. If there are many layers, the time between layers shrinks.

**Speed:** Slow is 2× slower, Normal is as above, and Fast is about 0.4× the Normal time. Changing a side, or pressing Build again, stops the animation and starts over cleanly.

**Pause:** *(Added 2026-12-05.)* While a build or a reveal runs, a pause button appears to the left of the view buttons (key P). Pause freezes everything mid-build, cubes in the air and sounds included, so the teacher can stop and talk. The box can still be turned and zoomed while paused. The button turns into a bright Play; pressing it carries on from the same spot. Changing a side, pressing Build or switching modes ends a paused build as usual.

### 3.4 Equations (shared)

*(Rewritten 2026-12-05 for readability.)* The right column (section 2.4) reads top to bottom:

1. **The question** (Predict, Hunt, Composite and Missing side): one short sentence, such as "What is the volume?"
2. **The answer card:** a boxed card with a small label ("Volume"), the number in large type and its unit ("36 cubic units"), and a line of working under it ("4 × 3 × 3", each number in its side's color). Before the answer is known the card is dashed and reads "?", with the formula "l × w × h" under it. When the answer arrives, the highlighter fills the card from left to right.
3. **The working:** a few steps, each a small label over one big line of math.

Build and Predict:

| When | Shown (example 4 × 3 × 3) |
|---|---|
| Cubes land during a build | The Volume card counts every cube as it lands: 1, 2, 3 … 12 |
| Base layer finished | Base: 4 × 3 = 12 |
| Each layer lands | Layers: 12 × 2 = 24 → 12 × 3 = 36 (a running count; the card follows) |
| Build finished | The card's working "4 × 3 × 3" replaces "l × w × h", then the highlighter fills the card |

Without an animation (for example, after a side changes), everything updates at once, with numbers counting to their new values. Numbers use commas (1,728 and 1,000,000). Unit words follow the units setting (section 6). Parts that appear later keep their space, so nothing moves. Everything must fit at the largest numbers (100 × 100 × 100 = 1,000,000) without wrapping; a line that is still too wide (such as "10,000 × 100 = 1,000,000") shrinks just enough to fit.

---

## 4. Modes

The mode tabs are Build, Predict, Hunt, Composite and Missing side. Keys 1 to 5 switch between them. Each mode keeps its own box when you switch away and come back. Changing modes crossfades both columns (150 ms) and eases the stage to the new shape.

### 4.1 Build (explore)

- Length, width and height controls start at 4, 3 and 3.
- Buttons: **Build** (runs the animation), **Separate layers** (on/off) and **Hidden cubes** (on/off).
- **Separate layers:** layers slide apart vertically with a gap of about half a unit, in a smooth 0.4 s move. Pressing it again slides them back. In solid mode, each layer becomes a slab one unit tall. When the height is more than 24, this button is hidden, because the slabs would be too thin to read.
- **Hidden cubes:** these are the cubes that can't be seen from the start view: (l − 1) × (w − 1) × (h − 1).
  - In cube mode, the visible cubes become see-through ghosts (about 15% opacity, edges still faint), and the hidden cubes show solid in the accent color.
  - In solid mode, the outer shell becomes a ghost and the hidden inner block, (l − 1) × (w − 1) × (h − 1), shows as an accent-colored solid.
  - Two small cards appear in the right column: "Seen 24" and "Hidden 12", the hidden count in the accent color like the hidden cubes. *(Changed 2026-12-05 from a sentence. Fixed 2026-12-04: for 4 × 3 × 3 the formula gives 3 × 2 × 2 = 12 hidden, leaving 24 you can see.)*

### 4.2 Predict (predict and reveal)

- **Random box** picks a new box. A difficulty menu sets the size: up to 5, up to 8, up to 12, or Big (13 to 50, so it shows as a solid, for estimating and using the formula).
- **Hide** has two settings:
  - *Total only* (default): side lengths are shown, and the equations and volume show "?".
  - *Everything*: the side labels also show "?", so students count from the picture. Leave this out for Big boxes.
- The box appears already built. The teacher can still rotate it.
- The right column asks "What is the volume?" over a dashed Volume card that reads "?" with "l × w × h" under it.
- **Timer:** the choices are 15, 30 or 60 seconds (default 30). A stopwatch sits in the stage's top left corner, near its controls and away from the volume: a crown and side button on top, one segment per second around its face, and the time in the middle as a clock ("0:30"). Segments go out one by one, clockwise from the top. The last 5 seconds turn coral, with a soft tick each second, and a chime plays at zero. The timer doesn't reveal the answer by itself. *(Changed 2026-12-05: a plain ring with "30" in the top right read like a measurement next to the volume.)*
- **Reveal:** the box rebuilds with the full build animation while the card counts the cubes, the working appears, and the highlighter fills the card.

### 4.3 Hunt (same-volume hunt)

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
- **New hunt** clears the shelf.
- If the shelf has more boxes than fit, it scrolls up and down smoothly. It never shrinks the pictures.

### 4.4 Composite (two boxes joined)

- There are two sets of side controls, **Box A** and **Box B**, each limited to 1 to 100. The defaults are A = 4 × 3 × 2 and B = 2 × 3 × 4.
- If any side of either box is more than 12, both boxes are drawn as solids, so they always match.
- **Attach B to:** Right, Back or Top.
  - **Right:** B sits on the floor against A's right face, lined up with A's front edge. This makes an L or step shape.
  - **Back:** B sits on the floor against A's back face, lined up with A's left edge.
  - **Top:** B sits on top of A, lined up with A's back-left corner. B's length and width can't be larger than A's, so nothing hangs over the edge. The controls stop at A's size, and if A shrinks, B shrinks to fit.
- Box A uses the normal colors and Box B uses the highlight colors. Each box has a large "A" or "B" label.
- **Split / Join:** B slides away from A (1.5 units, or more for big boxes so the gap is clear) or back, in a smooth 0.5 s move.
- **Build:** builds A, then B.
- **Right column:** the question "What is the total volume?", then a Total card ("48 cubic units", with "24 + 24" under it), then one line per box with its chip: [A] 4 × 3 × 2 = 24 and [B] 2 × 3 × 4 = 24. A build shows A's line, then B's, then fills the Total card.

### 4.5 Missing side

- The app shows a volume and two side lengths. The third side is "?".
- **Which side is missing:** Length, Width, Height or Random. The default is Height.
- **New problem** makes a random problem using the Predict difficulty setting. The teacher can also set a problem by hand by setting all three sides, then hiding one.
- **Before the reveal,** the stage shows one slice, the face made by the two known sides (for a missing height, that's the base layer). An arrow with a "?" points along the missing direction. No outline of the full box is shown, so students can't count to the answer.
- **Reveal:** slices stack along the missing direction while a counter climbs (12, 24, 36) until it reaches the volume. In solid mode, the shape grows smoothly and the counter ticks at each unit line.
- **Right column** *(rewritten 2026-12-05)*: the question names the missing side in its color ("What is the height?"), then a Volume card ("36 cubic units", the given), then the answer card ("Height", reading "?" until the reveal ends). The working appears during the reveal: "Base: 4 × 3 = 12" ("One layer" when the missing side is the length or width), "Skip count: 12, 24, 36" (past five numbers, "12, 24, 36, … 96"), then "Divide: 36 ÷ 12 = 3", and the answer card fills with "3 units". The "?" arrow on the stage takes the missing side's color. Picking the chosen side again hides it again, for another try.

---

## 5. Side controls (all modes)

- Each side has a row: a label (Length, Width or Height), a − button, a number field and a + button.
- Typing changes the box when you press Enter or click away from the field. Values must be whole numbers from 1 to 100. Anything else shows a short line under the field, "Use 1 to 100," and the box keeps its old value until a valid number is entered.
- Holding a + or − button repeats it after a short delay, then speeds up, so getting from 12 to 60 is quick.
- The −, number and + sit together in one rounded control, 44 px tall with 24 px numbers at 1920 px wide. It fits three digits. *(Changed 2026-12-04 from 64 px tall with 40 px numbers, in the redesign, and 2026-12-05 from 21 px.)* A small dot in the side's color sits before each label.
- When a side is hidden (Predict with Hide set to *Everything*, or the missing side in Missing side), its field shows "?" and its − and + buttons are locked until Reveal. *(Decided 2026-12-04, so the fields can't give the answer away.)*

---

## 6. Units

A menu offers: cubic units (default), cm³, in³ and ft³.

| Setting | Side label | Volume label |
|---|---|---|
| Cubic units | 4 units | 36 cubic units |
| cm³ | 4 cm | 36 cm³ |
| in³ | 4 in | 36 in³ |
| ft³ | 4 ft | 36 ft³ |

One cube always equals one cubic unit of the chosen kind. The setting applies to every mode.

---

## 7. Extras

### Keyboard shortcuts

| Key | Action |
|---|---|
| Space | Build, or Reveal in Predict and Missing side, or Check in Hunt *(Check added 2026-12-05)* |
| P | Pause or play a running build or reveal |
| H | Hide or show numbers (Predict) |
| L | Separate or join layers (Build); Split or Join (Composite) |
| X | Hidden cubes on or off (Build) |
| S | Switch between Auto and Solid drawing |
| ← → | Turn the view 15° |
| ↑ ↓ | Tilt the view 10° |
| U | Level: stand the box upright |
| 0 | Start view |
| 1 to 5 | Switch mode |
| R | Random box (Predict) or New problem (Missing side) |
| T | Start or stop the timer (Predict) |
| C | Next box colors (Shift+C goes back) |
| D | Light or dark |
| M | Mute or unmute |
| ? | Show or hide a shortcut sheet |

Shortcuts do nothing while a number field has the focus, so typing a number never triggers them. Key-driven view turns ease, just like the buttons. ↑ and ↓ tilt with no limit, so the box can go all the way over. P, U, C and D were added 2026-12-05; the shortcut sheet lists classroom actions on the left and view and look on the right.

### Sounds

- Make every sound with the Web Audio API, so the app has no audio files.
- Sounds include a soft click as cubes land, a soft thump when a whole layer drops, a gentle chime on a reveal and on a correct Hunt answer, a soft low tone on a wrong Hunt answer, and ticks in the last 5 seconds of the timer.
- In solid mode, a gentle rising tone plays while the solid grows, in place of clicks.
- Limit clicks to about 12 per second, so building never sounds like a buzz.
- A mute button with a speaker icon sits in the top right corner. Sound is on by default.

### Animation speed

A Slow, Normal or Fast setting at the bottom of the left column, as described in section 3.3.

### Remembered settings

Save units, speed, mute, Auto or Solid, light or dark, the box colors, and the last mode in `localStorage`. Nothing else is stored.

---

## 8. Files

```
volume-builder/
  index.html            page shell, import map, font preload
  .nojekyll             empty file, so GitHub Pages serves every folder as is
  css/styles.css
  js/config.js          CUBE_LIMIT = 12, MAX_SIDE = 100, HUNT_MAX = 1000, timings and colors
  js/main.js            starts the app, switches modes, saves settings
  js/scene.js           Three.js scene, camera, labels, transitions, Level and Pause
  js/turn.js            drag to turn any way, flick inertia, wheel and pinch zoom
  js/anim.js            the one animation engine: easing, tweens, frame loop, and the playback clock Pause stops
  js/shading.js         palettes, face colors and crisp edge lines shared by cubes and solid
  js/cubes.js           instanced cube rendering and cube build animation
  js/solid.js           solid prism, grid shader, solid build animation
  js/math.js            pure functions only (see below)
  js/ui.js              side controls, panel, equations, number tweening, keyboard
  js/sound.js           Web Audio sounds and mute
  js/modes/build.js
  js/modes/predict.js
  js/modes/hunt.js
  js/modes/composite.js
  js/modes/missing.js
  vendor/three/         one pinned Three.js release, loaded through an import map (the app's own `turn.js` replaced OrbitControls 2026-12-05, so no addons are needed)
  fonts/lexend/         woff2 files, weights 300 to 700, plus OFL.txt
  tests/math.test.js    run with: node --test tests/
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

---

## 9. README.md (for the teacher)

Write it in plain language for a tech novice or intermediate user. Use short numbered steps and no jargon without a one-line explanation. Include:

1. **What it is:** one sentence, plus a screenshot.
2. **Put it online with GitHub Pages:** step by step. Make a free GitHub account, make a public repository, upload the folder (drag and drop in the browser is fine), then go to Settings → Pages → Deploy from a branch → `main` / root. Wait a minute or two, then find and bookmark the site address.
3. **Update it later:** replace files by uploading again. Changes go live in a minute or two.
4. **Try it on your own computer:** opening `index.html` by double-clicking won't work, because the browser blocks modules from files. Run `python3 -m http.server` in the folder, then go to `http://localhost:8000`.
5. **Change the limits:** how to edit `CUBE_LIMIT` and `MAX_SIDE` in `config.js`.
6. **Keyboard shortcuts:** the table from section 7.
7. **Troubleshooting:** a blank screen, no 3D, no sound (unmute, and click once on the page first, because browsers block sound until you click), and the school network blocking `github.io`.
8. **What's where:** a short map of the files, so a future change starts in the right place.

---

## 10. Done when

*Checked 2026-12-05 (Phase 5) in headless Chrome on the GPU, unless noted. PLAN.md has the numbers.*

- [x] All five modes work, using only the mouse and only the keyboard.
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
- Free building cube by cube
- Shapes with more than two boxes
- Showing a second way to split the same composite shape (a good idea for later)
- Languages other than English
