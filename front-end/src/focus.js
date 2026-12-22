// A focused control that gets disabled or removed leaves focus on the page body.
export const isFocusLost = () =>
  !document.activeElement || document.activeElement === document.body;
