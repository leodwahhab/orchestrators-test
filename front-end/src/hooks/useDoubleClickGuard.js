import { useRef } from 'react';

// How close two clicks are in time and place to count as one double click. The
// distance is generous for fingers and still shorter than the gap between rows.
export const DOUBLE_CLICK_MS = 500;
export const DOUBLE_CLICK_PX = 40;

// Controls that do something when clicked.
const ACTS_ON_CLICK = 'button, label, input[type="checkbox"]';

function swallow(event) {
  event.preventDefault();
  event.stopPropagation();
}

// A click can swap another control in under the pointer: Cancel turns into
// Delete. So the rest of a double click only counts on the control that the
// first click hit. Returns props for the element that wraps the whole screen.
export function useDoubleClickGuard() {
  const first = useRef(null);
  const blocked = useRef(false);

  function onMouseDownCapture(event) {
    if (event.button !== 0) return;
    const { target, clientX: x, clientY: y } = event;
    const control = target.closest(ACTS_ON_CLICK);
    const time = performance.now();
    const last = first.current;
    // `detail` counts clicks by the computer's own double-click settings. The
    // time and distance cover touch screens, which may not count taps.
    const repeat =
      last !== null &&
      (event.detail > 1 ||
        (time - last.time < DOUBLE_CLICK_MS && Math.hypot(x - last.x, y - last.y) <= DOUBLE_CLICK_PX));
    blocked.current = repeat && control !== null && control !== last.control;
    if (repeat) {
      // Keeps the first control, so a third quick click is judged like the second.
      first.current = { control: last.control, time, x, y };
    } else {
      first.current = control && { control, time, x, y };
    }
    // Also stops the new control from taking the focus.
    if (blocked.current) swallow(event);
  }

  function onClickCapture(event) {
    // A click made with the keyboard has detail 0 and is never blocked.
    if (blocked.current && event.detail > 0) swallow(event);
  }

  return { onMouseDownCapture, onClickCapture };
}
