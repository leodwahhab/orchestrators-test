/**
 * True if focus is inside the element, or nowhere at all: some browsers do not
 * focus a button when it is clicked. Used to avoid taking focus away from a
 * user who has moved on while a request was pending.
 */
export function holdsFocus(element) {
  const focused = document.activeElement;
  return focused === document.body || element.contains(focused);
}

/** Focuses a clicked button in WebKit, which otherwise leaves focus nowhere. */
export function focusIfLost(element) {
  if (document.activeElement === document.body) element?.focus();
}
