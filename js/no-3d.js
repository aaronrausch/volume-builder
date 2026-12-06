// When the browser won't draw 3D. The stage shows a note saying why and what
// to do, and stands in a stage that does nothing, so the sides, the working
// and Settings still load around it. *(Added 2026-12-06: on a Windows
// computer with 3D off, the old stand-in was missing a newer stage call, so
// the page stopped loading halfway and looked broken.)*

// Why there's no 3D: 'off' (no WebGL at all) or 'old' (WebGL 1 only, and
// Three.js needs WebGL 2), with the browser's own reason when it gives one
// (Chrome says, for example, "disabled by enterprise policy").
export function why3D() {
  const canvas = document.createElement('canvas');
  let reason = '';
  canvas.addEventListener('webglcontextcreationerror', (e) => { reason = reason || e.statusMessage || ''; });
  if (canvas.getContext('webgl2')) return { what: 'failed', reason };
  const old = Boolean(document.createElement('canvas').getContext('webgl'));
  return { what: old ? 'old' : 'off', reason };
}

const BROWSER_SETTINGS = { Chrome: 'Settings › System', Edge: 'Settings › System and performance' };

// The note: what's wrong, one thing to do, and the browser's reason in small
// type (for whoever fixes it). what is 'off', 'old', 'failed' or 'shader'.
export function showNo3D(stage, { what, reason = '' }) {
  if (stage.querySelector('.no-webgl')) return;
  const ua = navigator.userAgent;
  const browser = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : '';
  const settings = BROWSER_SETTINGS[browser];
  const title = {
    off: '3D is turned off in this browser',
    old: "This browser's 3D is too old",
    failed: "3D couldn't start in this browser",
    shader: "This computer's graphics can't draw the boxes",
  }[what];
  let todo;
  if (/policy/i.test(reason)) todo = `Ask IT to allow WebGL in ${browser || 'this browser'}.`;
  else if (what === 'off' && settings) todo = `Turn on “Use graphics acceleration when available” in ${settings}, then relaunch ${browser}.`;
  else if (what === 'off') todo = "Turn on hardware acceleration in this browser's settings, or try Chrome.";
  else todo = `Update ${browser || 'this browser'} and the computer's graphics driver, or ask IT for help.`;

  const note = document.createElement('div');
  note.className = 'no-webgl';
  note.setAttribute('role', 'alert');
  const line = (cls, text) => {
    const p = document.createElement('p');
    p.className = cls;
    p.textContent = text;
    note.append(p);
  };
  line('no-webgl-title', title);
  line('no-webgl-todo', todo);
  const detail = reason.split(/, VENDOR =/)[0].replace(/\s+/g, ' ').trim(); // Chrome's driver details aren't for reading
  if (detail) line('no-webgl-why', `${browser || 'Browser'}: ${detail.length > 160 ? `${detail.slice(0, 157)}…` : detail}`);
  stage.append(note);
}

// A stage that does nothing: any call is ignored. A few return values the
// modes read are filled in. Not thenable, so it can be returned from async code.
export function stubStage({ dragArea, cubeLimit }) {
  const known = {
    ok: false, style: 'cubes', building: false, paused: false, dragArea, cubeLimit, debug: {},
    build: () => null, grow: () => null, screenBox: () => null, pickCube: () => null, hiddenCounts: () => ({ present: 0, hidden: 0 }),
  };
  const nothing = () => {};
  return new Proxy(known, {
    get: (target, key) => (key in target ? target[key] : typeof key === 'symbol' || key === 'then' ? undefined : nothing),
  });
}
