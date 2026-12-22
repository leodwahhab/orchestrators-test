const TASK_GONE =
  'This task no longer exists, so it was removed from the list.';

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
