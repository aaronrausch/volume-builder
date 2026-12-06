// The Flash mode's cover: a quick image. The box starts hidden. Flash shows
// it for a few seconds (the teacher's choice), then a cover hides it again,
// so the class works from what they saw. Show and Hide are the teacher's own
// hand on the cover: the box stays up until Hide. *(Added 2026-12-06 as a
// button in Solve; its own mode, with Show and Hide and a choice of time,
// the same day.)*
//
// States: 'off' (no cover: the mode isn't on screen), 'hidden' (covered),
// 'flash' (showing, the time running down) or 'held' (showing until Hide).

const root = document.documentElement;
let current = null; // the Flash that has the stage

// The closed eye on the cover: a click shows the box
document.getElementById('stage-cover')?.addEventListener('click', () => current?.show());

export function createFlash({ flashBtn, showBtn, getMs, onFlash = () => {} }) {
  const bar = flashBtn.querySelector('.flash-bar');
  let timer = 0;
  let drain = null;
  let state = 'off';

  // instant: no fade, so a new box is never glimpsed on its way in
  function set(next, instant = false) {
    clearTimeout(timer);
    state = next;
    if (next !== 'flash') {
      drain?.cancel();
      drain = null;
    }
    const seen = next !== 'hidden';
    showBtn.textContent = seen ? 'Hide' : 'Show';
    showBtn.setAttribute('aria-pressed', String(next === 'held'));
    if (next === 'off') {
      if (current === self) {
        current = null;
        delete root.dataset.flash;
      }
      return;
    }
    current = self;
    if (instant) {
      root.classList.add('flash-now');
      requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('flash-now')));
    }
    root.dataset.flash = next;
  }

  // Show for the chosen time, then hide. Pressed while it shows: hide now.
  function flash() {
    if (state === 'flash') {
      hide();
      return;
    }
    onFlash();
    const ms = getMs();
    set('flash');
    // The button's bar runs down while the box shows
    drain = bar?.animate([{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], { duration: ms, easing: 'linear' }) ?? null;
    timer = setTimeout(() => set('hidden'), ms);
  }

  const show = () => set('held');
  const hide = (instant = false) => set('hidden', instant);
  const toggle = () => (state === 'hidden' ? show() : hide());
  const clear = () => set('off');

  const self = { flash, show, hide, toggle, clear, get state() { return state; } };
  flashBtn.addEventListener('click', flash);
  showBtn.addEventListener('click', toggle);
  return self;
}
