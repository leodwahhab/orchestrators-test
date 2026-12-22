import { validateTitle } from './taskTitle';

test.each([
  ['one character', 'a'],
  ['120 characters', 'a'.repeat(120)],
  ['120 emoji', '😀'.repeat(120)],
  ['markup', '<b>hi</b>'],
])('accepts %s', (_, raw) => {
  expect(validateTitle(raw)).toEqual({ title: raw, error: '' });
});

test.each([
  ['nothing', ''],
  ['only spaces', '   '],
  ['only a non-breaking space', '\u00a0'],
])('rejects %s', (_, raw) => {
  expect(validateTitle(raw).error).toMatch(/type a title/i);
});

test.each([
  ['121 characters', 'a'.repeat(121)],
  ['121 emoji', '😀'.repeat(121)],
])('rejects %s', (_, raw) => {
  expect(validateTitle(raw).error).toMatch(/121 characters.*limit is 120/i);
});

test('trims the ends, keeps inner spaces, and counts after trimming', () => {
  expect(validateTitle(' \u00a0 a  b \n').title).toBe('a  b');
  expect(validateTitle(` ${'a'.repeat(120)} `).error).toBe('');
});
