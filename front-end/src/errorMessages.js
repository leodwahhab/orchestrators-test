const TASK_GONE =
  'This task no longer exists, so it was removed from the list.';

const MAX_QUOTED_LENGTH = 20;

// Keeps messages short: they stay on screen, above the list.
export function quoteTitle(title) {
  // Segments keep joined emoji whole. Older browsers cut by code point.
  const characters = Intl.Segmenter
    ? Array.from(new Intl.Segmenter().segment(title), ({ segment }) => segment)
    : [...title];
  if (characters.length <= MAX_QUOTED_LENGTH) {
    return `"${title}"`;
  }
  const start = characters.slice(0, MAX_QUOTED_LENGTH).join('').trimEnd();
  return `"${start}…"`;
}

export const isTaskGone = (error) => error.status === 404;

export function describeFailure(error, action) {
  if (isTaskGone(error)) {
    return TASK_GONE;
  }
  const reason =
    error.status === undefined
      ? "The server can't be reached."
      : 'Something went wrong on the server.';
  return `We couldn't ${action}. ${reason} Please try again.`;
}
