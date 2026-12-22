import { checkTitle } from './taskTitle';

test('trims leading and trailing whitespace, keeping the rest', () => {
  expect(checkTitle(' \t\u00a0Buy  milk\ufeff\n')).toEqual({ title: 'Buy  milk', error: null });
});

test.each(['', '   ', '\u00a0', '\t\n'])('rejects the blank title %j', (raw) => {
  expect(checkTitle(raw).error).toMatch(/write a title/i);
});

test('accepts 120 characters after trimming', () => {
  expect(checkTitle(` ${'a'.repeat(120)} `).error).toBeNull();
});

test('rejects 121 characters, naming the limit and the length', () => {
  const { title, error } = checkTitle('a'.repeat(121));
  expect(error).toMatch(/at most 120 characters.*121/);
  expect(title).toHaveLength(121);
});

test('counts a simple emoji as one character', () => {
  expect(checkTitle('🎉'.repeat(120)).error).toBeNull();
  expect(checkTitle('🎉'.repeat(121)).error).not.toBeNull();
});
