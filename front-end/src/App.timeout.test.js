// The whole screen with the real API module and a server that stops answering.
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './App';
import { TIMEOUT_MESSAGE, TIMEOUT_MS, UNSURE_MESSAGE } from './api/tasks';

const originalFetch = global.fetch;

beforeEach(() => {
  jest.useFakeTimers();
  global.fetch = jest.fn();
});

afterEach(() => jest.useRealTimers());

afterAll(() => {
  global.fetch = originalFetch;
});

const milk = { id: 1, title: 'Buy milk', done: false };
const bread = { id: 2, title: 'Buy bread', done: false };

const hang = (path, { signal }) =>
  new Promise((resolve, reject) => {
    signal.addEventListener('abort', () => reject(new Error('aborted')));
  });
const answer = (body) => async () => ({
  ok: true,
  status: 200,
  headers: { get: () => 'application/json' },
  json: async () => body,
});

const wait = (ms) =>
  act(async () => {
    jest.advanceTimersByTime(ms);
  });

test('a load with no answer ends in an error with Retry, not the empty state', async () => {
  fetch.mockImplementationOnce(hang).mockImplementationOnce(answer([milk]));
  render(<App />);

  await wait(TIMEOUT_MS);

  expect(screen.getByRole('alert')).toHaveTextContent(TIMEOUT_MESSAGE);
  expect(screen.queryByText(/loading your tasks/i)).not.toBeInTheDocument();
  expect(screen.queryByText(/no tasks yet/i)).not.toBeInTheDocument();

  userEvent.click(screen.getByRole('button', { name: 'Retry' }));
  await wait(0);

  expect(screen.getByRole('checkbox', { name: 'Buy milk' })).toBeInTheDocument();
});

test('an add with no answer keeps the text, warns, and shows what was saved', async () => {
  fetch
    .mockImplementationOnce(answer([milk]))
    .mockImplementationOnce(hang)
    .mockImplementationOnce(answer([milk, bread]));
  render(<App />);
  await wait(0);

  userEvent.type(screen.getByLabelText('New task'), 'Buy bread');
  userEvent.click(screen.getByRole('button', { name: 'Add task' }));
  await wait(TIMEOUT_MS);

  expect(screen.getByRole('alert')).toHaveTextContent(UNSURE_MESSAGE);
  expect(screen.getByLabelText('New task')).toHaveValue('Buy bread');
  expect(screen.getByRole('button', { name: 'Add task' })).toBeEnabled();
  expect(screen.getByRole('checkbox', { name: 'Buy bread' })).toBeInTheDocument();
  // One load, one POST, one reload: the add is never sent again by itself.
  expect(fetch.mock.calls.map(([, { method }]) => method)).toEqual(['GET', 'POST', 'GET']);
});

test.each([
  ['a tick', () => userEvent.click(screen.getByRole('checkbox', { name: 'Buy milk' }))],
  ['a delete', () => userEvent.click(screen.getByRole('button', { name: 'Delete Buy milk' }))],
])('%s with no answer frees the row; a failed re-check offers Retry', async (_name, change) => {
  fetch.mockImplementationOnce(answer([milk])).mockImplementation(hang);
  render(<App />);
  await wait(0);

  change();
  await wait(TIMEOUT_MS);

  expect(screen.getByRole('button', { name: 'Delete Buy milk' })).toBeEnabled();
  expect(screen.getByRole('alert')).toHaveTextContent(UNSURE_MESSAGE);

  await wait(TIMEOUT_MS);

  expect(screen.getAllByRole('alert').map((alert) => alert.textContent)).toContain(TIMEOUT_MESSAGE);
  expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  expect(screen.getByRole('checkbox', { name: 'Buy milk' })).not.toBeChecked();
});
