// The browser moves focus to <body> when the focused element is removed. In
// any other case the user is somewhere on purpose and must not be moved.
export const isFocusLost = () =>
  !document.activeElement || document.activeElement === document.body;
