import { useRef } from 'react';

export const DOUBLE_CLICK_MS = 500;
const POINTER_SLOP_PX = 8;

/**
 * Most actions replace or move controls at once, so the second click of a
 * double click can land on a different control that took the first one's place.
 * This ignores such a click. Repeated clicks on the same control, clicks
 * elsewhere, and keyboard or assistive-technology activation (`detail` is 0)
 * are left alone.
 *
 * Returns the props for the element that contains the controls.
 */
export function useStrayClickGuard() {
  const lastClickRef = useRef(null);
  const isStrayPressRef = useRef(false);

  function onMouseDownCapture(event) {
    const last = lastClickRef.current;
    isStrayPressRef.current =
      last !== null &&
      (event.detail > 1 || event.timeStamp - last.time < DOUBLE_CLICK_MS) &&
      isNear(event, last.area) &&
      findControl(event.target) !== last.control;
    // Also keeps the focus that the first click set.
    if (isStrayPressRef.current) event.preventDefault();
  }

  function onClickCapture(event) {
    if (event.detail === 0) return;
    if (isStrayPressRef.current) {
      isStrayPressRef.current = false;
      lastClickRef.current.time = event.timeStamp;
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    const control = findControl(event.target);
    lastClickRef.current = control && {
      control,
      area: control.getBoundingClientRect(),
      time: event.timeStamp,
    };
  }

  return { onMouseDownCapture, onClickCapture };
}

// A checkbox and its label count as one control.
function findControl(target) {
  return target.closest('label') ?? target.closest('button, input');
}

function isNear({ clientX, clientY }, area) {
  return (
    clientX >= area.left - POINTER_SLOP_PX &&
    clientX <= area.right + POINTER_SLOP_PX &&
    clientY >= area.top - POINTER_SLOP_PX &&
    clientY <= area.bottom + POINTER_SLOP_PX
  );
}
