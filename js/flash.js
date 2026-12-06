// Flash: a quick image. The box shows for a few seconds, then a cover hides
// it, so the class works from what they saw. Flash again shows it again (or,
// pressed while it shows, covers it at once). Reveal, the eye on the cover or
// leaving the mode takes the cover away. A new box stays covered until the
// next Flash. *(Added 2026-12-06.)*

import { FLASH_MS } from './config.js';

const root = document.documentElement;
let current = null; // the Flash that has the stage showing or covered

// The closed eye on the cover: a click shows the box again, for good
document.getElementById('stage-cover')?.addEventListener('click', () => current?.clear());

export function createFlash(button, { onShow = () => {} } = {}) {
  const bar = button.querySelector('.flash-bar');
  let timer = 0;
  let drain = null;
  let state = 'off'; // 'off', 'show' (counting down) or 'hidden'

  function set(next) {
    state = next;
    if (next !== 'show') {
      drain?.cancel();
      drain = null;
    }
    if (next === 'off') {
      if (current !== self) return;
      current = null;
      delete root.dataset.flash;
      return;
    }
    if (current && current !== self) current.clear();
    current = self;
    root.dataset.flash = next;
  }

  function show() {
    if (state === 'show') {
      hide();
      return;
    }
    clearTimeout(timer);
    onShow();
    set('show');
    // The button's bar runs down while the box shows
    drain = bar?.animate([{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], { duration: FLASH_MS, easing: 'linear' }) ?? null;
    timer = setTimeout(hide, FLASH_MS);
  }

  function hide() {
    clearTimeout(timer);
    set('hidden');
  }

  function clear() {
    clearTimeout(timer);
    set('off');
  }

  const self = { show, hide, clear, get state() { return state; } };
  button.addEventListener('click', show);
  return self;
}
