import {
  TIMEOUT_MESSAGE,
  TIMEOUT_MS,
  UNREACHABLE_MESSAGE,
  UNSURE_MESSAGE,
  createTask,
  deleteTask,
  fetchTasks,
  updateTask,
} from './tasks';

const originalFetch = global.fetch;

beforeEach(() => {
  global.fetch = jest.fn();
});

afterAll(() => {
  global.fetch = originalFetch;
});

const task = { id: 1, title: 'Buy milk', done: false };

const reply = (status, body, type = 'application/json') => ({
  ok: status >= 200 && status < 300,
  status,
  headers: { get: () => type },
  json: async () => {
    if (body === undefined) throw new SyntaxError('not JSON');
    return body;
  },
});

const problem = (status, detail) =>
  reply(status, { status, detail }, 'application/problem+json');

test('sends each request as the contract says', async () => {
  const json = { 'Content-Type': 'application/json' };
  const signal = expect.any(AbortSignal);
  fetch
    .mockResolvedValueOnce(reply(200, [task]))
    .mockResolvedValueOnce(reply(201, task))
    .mockResolvedValueOnce(reply(200, task))
    .mockResolvedValueOnce(reply(200, task))
    .mockResolvedValueOnce(reply(204));

  await expect(fetchTasks()).resolves.toEqual([task]);
  await expect(createTask('Buy milk')).resolves.toEqual(task);
  await expect(updateTask(1, { done: true })).resolves.toEqual(task);
  await expect(updateTask(1, { title: 'Buy oat milk' })).resolves.toEqual(task);
  await expect(deleteTask(1)).resolves.toBeUndefined();

  expect(fetch.mock.calls).toEqual([
    ['/api/tasks', { method: 'GET', signal }],
    ['/api/tasks', { method: 'POST', signal, headers: json, body: '{"title":"Buy milk"}' }],
    ['/api/tasks/1', { method: 'PATCH', signal, headers: json, body: '{"done":true}' }],
    ['/api/tasks/1', { method: 'PATCH', signal, headers: json, body: '{"title":"Buy oat milk"}' }],
    ['/api/tasks/1', { method: 'DELETE', signal }],
  ]);
});

test.each([
  [400, 'Title is required'],
  [404, 'Task not found'],
])('uses the detail of a %i problem', async (status, detail) => {
  fetch.mockResolvedValueOnce(problem(status, detail));

  await expect(updateTask(1, { done: true })).rejects.toMatchObject({ message: detail, status });
});

test.each([
  ['a plain-text 500 from the proxy', reply(500, undefined, 'text/plain')],
  ['a 500 problem', problem(500, 'java.lang.IllegalStateException')],
  ['a 404 without a problem body', reply(404, undefined, 'text/html')],
  ['a broken problem body', reply(400, undefined, 'application/problem+json')],
])('gives the general message for %s', async (name, response) => {
  fetch.mockResolvedValueOnce(response);

  await expect(createTask('x')).rejects.toMatchObject({
    message: UNREACHABLE_MESSAGE,
    status: response.status,
  });
});

test('gives the general message when the network fails', async () => {
  fetch.mockRejectedValueOnce(new TypeError('Failed to fetch'));

  await expect(fetchTasks()).rejects.toThrow(UNREACHABLE_MESSAGE);
});

test.each([
  ['HTML', reply(200, undefined, 'text/html')],
  ['an object instead of a list', reply(200, {})],
])('does not accept %s as the task list', async (name, response) => {
  fetch.mockResolvedValueOnce(response);

  await expect(fetchTasks()).rejects.toThrow(UNREACHABLE_MESSAGE);
});

describe('a server that does not answer', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  // Settles only when the request is aborted, as a real fetch does.
  const never = (signal) =>
    new Promise((resolve, reject) => {
      signal.addEventListener('abort', () => reject(new Error('aborted')));
    });
  const hang = (path, { signal }) => never(signal);

  const calls = [
    ['loading', () => fetchTasks(), TIMEOUT_MESSAGE, false],
    ['adding', () => createTask('x'), UNSURE_MESSAGE, true],
    ['updating', () => updateTask(1, { done: true }), UNSURE_MESSAGE, true],
    ['deleting', () => deleteTask(1), UNSURE_MESSAGE, true],
  ];

  test.each(calls)('%s gives up after the time limit', async (_name, call, message, unsure) => {
    fetch.mockImplementation(hang);
    const failed = jest.fn();
    const done = call().catch(failed);

    jest.advanceTimersByTime(TIMEOUT_MS - 1);
    await Promise.resolve();
    expect(failed).not.toHaveBeenCalled();

    jest.advanceTimersByTime(1);
    await done;
    expect(failed).toHaveBeenCalledWith(expect.objectContaining({ message, unsure }));
  });

  test('gives up when the answer starts but its body never ends', async () => {
    fetch.mockImplementation(async (path, { signal }) => ({
      ...reply(200, []),
      json: () => never(signal),
    }));
    const result = fetchTasks().catch((error) => error);

    await Promise.resolve();
    jest.advanceTimersByTime(TIMEOUT_MS);

    await expect(result).resolves.toMatchObject({ message: TIMEOUT_MESSAGE });
  });

  test('leaves no timer behind after an answer', async () => {
    fetch.mockResolvedValueOnce(reply(204));

    await deleteTask(1);

    expect(jest.getTimerCount()).toBe(0);
  });
});
