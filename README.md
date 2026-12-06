# Volume Builder

Volume Builder is a projector tool for teaching the volume of boxes (rectangular prisms). It builds a box out of unit cubes, one layer at a time, while the math fills in beside it.

**Use it now:** [aaronrausch.github.io/volume-builder](https://aaronrausch.github.io/volume-builder/)

![Volume Builder: a 6 × 4 × 5 box of cubes, with "Volume 120 cubic units" and the base and layers working on the right](screenshot.jpg)

**The five modes**

- **Build:** set the length, width and height, then watch the box build itself. Random box and Reset pick a new box, and the Chisel takes cubes out.
- **Solve:** the class works out the volume first, then you reveal it. There is an optional timer.
- **Find:** find every box with a given volume (for example, every box that holds 24 cubes).
- **Missing side:** you know the volume and two sides. Find the third.
- **Flash:** quick images. The box starts hidden; Flash shows it for 1 to 10 seconds, Show and Hide keep it up as long as you like, and Reveal builds it with the working.

**Composite**, the switch beside the modes, turns Build, Solve, Missing side and Flash into shapes made of two or three boxes joined together, or a box with a piece cut out.

**Help:** the "?" button at the top right opens a plain help page with every keyboard shortcut. It's also at [aaronrausch.github.io/volume-builder/help.html](https://aaronrausch.github.io/volume-builder/help.html).

---

## Put it online with GitHub Pages

GitHub Pages hosts the app for free, so it opens from a web address on any computer. You only do this once.

1. Go to [github.com](https://github.com) and click **Sign up** to make a free account.
2. Click the **+** at the top right, then **New repository**. (A repository is just a folder of files on GitHub.)
3. Name it `volume-builder`, choose **Public**, and click **Create repository**.
4. On the next page, click the link **uploading an existing file**.
5. On your computer, open the `volume-builder` folder, select everything inside it, and drag it all onto the GitHub page. Folders upload too.
   - On a Mac, press **Command + Shift + .** (period) in Finder first. This shows a hidden file named `.nojekyll`, so it gets uploaded too. If it gets left out, the site still works.
6. Wait for every file to finish loading, then click **Commit changes** at the bottom. (A commit saves your changes.)
7. Click **Settings** at the top of the repository, then **Pages** on the left.
8. Under **Build and deployment**, set **Source** to **Deploy from a branch**. Set the branch to **main** and the folder to **/ (root)**, then click **Save**.
9. Wait a minute or two, then refresh the page. A line at the top says **Your site is live at…** with the address. It looks like `https://your-name.github.io/volume-builder/`.
10. Click **Visit site**, then bookmark it.

## Update it later

1. Open your repository on github.com.
2. Click **Add file**, then **Upload files**.
3. Drag in the changed files. Files with the same name replace the old ones.
   - Keep the folders: to replace `js/config.js`, drag in the whole `js` folder, or open the `js` folder on GitHub first and upload `config.js` there.
4. Click **Commit changes**.

The site updates in a minute or two. If you still see the old version, hold **Shift** and click the browser's reload button.

## Try it on your own computer

Double-clicking `index.html` shows a blank page, because browsers block the app's code when it is opened straight from a file. Run a tiny local web server instead.

**Mac**

1. Open **Terminal** (press Command + Space, type `Terminal`, press Return).
2. Type `cd ` (with a space after it), drag the `volume-builder` folder into the Terminal window, and press Return.
3. Type `python3 -m http.server` and press Return. If your Mac offers to install developer tools, click **Install**, wait for it to finish, and try this step again.
4. In your browser, go to `http://localhost:8000`.
5. When you're done, click the Terminal window and press **Control + C** to stop the server.

**Windows:** install Python from [python.org](https://www.python.org/downloads/) first. Then do the same steps in **Command Prompt**, typing `py -m http.server` in step 3.

This works without the internet, so it is also a backup if the school network blocks GitHub.

## Projecting tips

- **Full screen gives the biggest picture.** Press **F11** on Windows, or **Control + Command + F** on a Mac.
- Everything scales to fit the window. It is designed for 1920 × 1080 and also works at 1280 × 720 and 1024 × 768.
- In a bright room, press **D** for light mode. Press **C** to try other box colors.
- The button with two sliders at the top right opens **Settings**: a background, box colors (some give every layer its own color), the cubes' style (snap cubes, mixed or worn snap cubes, pixel, wood or a pattern per layer; or press **B**), and switches for the timer, the sounds and the side labels (with their numbers, lines only, numbers only once the box turns solid, or none, and thin, medium or thick lines). Grayscale, the last box colors, runs from charcoal at the bottom to white at the top.
- Drag the box to turn it any way, even upside down. Press **U** (or the button beside the views) to stand it upright again.
- Press **P** to pause a build mid-way and talk about it, and **P** again to go on.
- The app remembers your units, speed, sound, colors, cube style, background, light or dark, your Settings choices and the last mode, in this browser on this computer.

## Change the limits

The limits live at the top of `js/config.js`. Open it in any text editor, or on GitHub: click the file, then the pencil icon, edit, and click **Commit changes**.

```js
export const CUBE_LIMIT = 12;   // Up to this many per side, the box is drawn as separate cubes
export const MAX_SIDE = 100;    // Largest side the controls allow
export const HUNT_MAX = 1000;   // Largest Find target volume
```

- `CUBE_LIMIT`: boxes with every side at or under this number are drawn as separate cubes. A box with a bigger side is drawn as a solid with a grid on it. Bigger numbers mean many more cubes to draw, so older laptops may slow down. 12 is the tested value.
- `MAX_SIDE`: the largest number a side can be.
- `HUNT_MAX`: the largest volume Find will accept.

Change only the number, keep the semicolon, and save. If you edited the file on your computer, upload it again (see **Update it later**).

## Keyboard shortcuts

Press **?** in the app to see these on screen.

| Key | What it does |
|---|---|
| Space | Build, or Reveal (Solve, Missing side), or Check (Find) |
| P | Pause or play a build or reveal |
| H | Hide or show, in every mode: Nothing, Answer or All (in Find, how many boxes there are; in Flash, the box) |
| L | Separate or join the layers (Build); Split or Join (Composite) |
| W | Another way: split the same composite shape into other boxes |
| X | Show or hide the hidden cubes (Build) |
| Shift + X | Lock the hidden cubes, so you can turn the box and see them (Build) |
| K | Chisel on or off: click a cube to take it out (Build) |
| Z | Put back the last chisel cut (Build) |
| S | Switch between Auto and Solid drawing (km³ and mi³ are always solid) |
| ← → | Turn the box |
| ↑ ↓ | Tilt the box |
| U | Level: stand the box upright |
| 0 | Start view |
| 1 to 5 | Switch mode |
| J | Composite on or off |
| R | Random box, Random shape or New shape, or New problem (Missing side) |
| T | Start or stop the timer (Solve) |
| A | Reveal (Flash) |
| C | Next box colors (Shift + C goes back) |
| B | Next cube style: snap cubes, pixel, wood… (Shift + B goes back) |
| D | Light or dark |
| M | Mute or unmute |
| ? | Show or hide the shortcut sheet |
| Esc | Close a menu, the shortcut sheet or Settings |

Shortcuts do nothing while you are typing in a number box, so typing a number never sets one off.

## Troubleshooting

- **Blank screen:** if you opened `index.html` by double-clicking, use the web address or a local server instead (see above). Otherwise, update your browser. Chrome, Edge, Safari and Firefox all work.
- **The controls show, but there is no 3D box:** the browser needs graphics acceleration (WebGL), and the stage says what's wrong. In Chrome, go to Settings → System (in Edge, Settings → System and performance), turn on **Use graphics acceleration when available**, and restart the browser. If the small line under the note says a policy turned it off, the school's tech team has to allow WebGL. To see more, open `chrome://gpu` and look at the WebGL and WebGL2 lines.
- **No sound:** check that the speaker button at the top right isn't muted (or press **M**). Click once anywhere on the page, because browsers block sound until you click. Then check the computer's volume.
- **The school network blocks `github.io`:** ask your tech team to allow your site's address, or run it from your laptop (see **Try it on your own computer**).
- **A build seems stuck:** it may be paused. Press **P**, or click the play button beside the views.
- **You changed a file but nothing changed:** wait two minutes, then reload without the saved copy: **Command + Option + R** in Safari, **Command + Shift + R** in Chrome or Edge on a Mac, **Ctrl + Shift + R** on Windows.
- **The page looks half-updated** (odd buttons, old looks): the browser kept some old files. Reload without the saved copy (the keys are just above). If that doesn't do it, open the app in a private window, or in Safari choose **Develop → Empty Caches** (turn on the Develop menu in Safari → Settings → Advanced). Each update now loads its own files, so this only happens with a browser that still has a version from before 5 December 2026.

## What's where

For anyone changing the app later:

```
index.html            the page: top bar, left controls, stage, right column, Settings
help.html             the Help page, with every keyboard shortcut
css/styles.css        every color, size and animation timing on the page
js/config.js          limits, build timings, units, box colors and backgrounds (start here)
js/main.js            starts the app, switches modes, keyboard shortcuts, saved settings
js/scene.js           the 3D stage: camera, side labels, transitions, Level and Pause
js/turn.js            dragging to turn the box, and zooming
js/cubes.js           the separate cubes, how they build, hidden cubes and the chisel's pick
js/solid.js           the solid box with its grid, for big sizes
js/shading.js         box colors, crisp edges and the cube styles
js/block-tiles.js     the little cube-style pictures in Settings
js/color.js           the smooth color steps for the layer colors
js/composite.js       composite shapes: where each box goes, cut-outs, random shapes
js/anim.js            easing, timing and the clock that Pause stops
js/math.js            the math (volume, Find's boxes, missing side), with no drawing
js/ui.js              number boxes, cards and the working on the right
js/sound.js           every sound (made in code, no audio files)
tools/stamp.mjs       run before each update: gives every file a fresh version, so browsers never mix old and new
js/modes/             one file per mode, plus composite.js for the Composite versions
tests/                checks for math.js, color.js and composite.js (run: node --test)
vendor/three/         Three.js, the 3D library, copied in so nothing loads from other sites
fonts/lexend/         the Lexend font
SPEC.md, PLAN.md      the full design and the build plan
LICENSES.md           licenses for Three.js and Lexend
```

The app loads nothing from other websites, so it keeps working on school networks that block them.
