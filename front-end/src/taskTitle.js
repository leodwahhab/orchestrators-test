export const MAX_TITLE_LENGTH = 120;

/**
 * Trims a title and checks it against the same rules as the API.
 * Returns the trimmed title and an error message, or null if it is valid.
 */
export function checkTitle(raw) {
  const title = raw.trim();
  const length = [...title].length; // code points, not UTF-16 units

  if (length === 0) {
    return { title, error: 'Please write a title for the task.' };
  }
  if (length > MAX_TITLE_LENGTH) {
    return {
      title,
      error: `Titles can have at most ${MAX_TITLE_LENGTH} characters. This one has ${length}.`,
    };
  }
  return { title, error: null };
}
