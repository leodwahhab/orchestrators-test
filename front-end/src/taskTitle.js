export const MAX_TITLE_LENGTH = 120;

export function validateTitle(raw) {
  const title = raw.trim();
  // Spreading counts code points, as the API does; title.length would count
  // most emoji twice.
  const length = [...title].length;

  if (length === 0) {
    return { title, error: 'Please type a title for the task.' };
  }
  if (length > MAX_TITLE_LENGTH) {
    return {
      title,
      error: `That title is too long: ${length} characters, and the limit is ${MAX_TITLE_LENGTH}.`,
    };
  }
  return { title, error: '' };
}
