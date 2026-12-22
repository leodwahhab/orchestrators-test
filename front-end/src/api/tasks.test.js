import { createTask, deleteTask, listTasks, updateTask } from './tasks';

const TASK = { id: 7, title: 'Buy milk', completed: false };
const originalFetch = global.fetch;

beforeEach(() => {
  global.fetch = jest.fn();
});

afterEach(() => {
  global.fetch = originalFetch;
});

function reply(status, body) {
  global.fetch.mockResolvedValue({
    ok: status < 400,
    status,
    json: async () => JSON.parse(body),
  });
}

test('lists tasks', async () => {
  reply(200, JSON.stringify([TASK]));

  expect(await listTasks()).toEqual([TASK]);
  expect(global.fetch).toHaveBeenCalledWith('http://127.0.0.1:8080/api/tasks', {
    method: 'GET',
  });
});

test('creates a task', async () => {
  reply(201, JSON.stringify(TASK));

  expect(await createTask('Buy milk')).toEqual(TASK);
  expect(global.fetch).toHaveBeenCalledWith('http://127.0.0.1:8080/api/tasks', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{"title":"Buy milk"}',
  });
});

test('sends only the changed field', async () => {
  reply(200, JSON.stringify({ ...TASK, completed: true }));

  expect(await updateTask(7, { completed: true })).toEqual({
    ...TASK,
    completed: true,
  });
  expect(global.fetch).toHaveBeenCalledWith(
    'http://127.0.0.1:8080/api/tasks/7',
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: '{"completed":true}',
    }
  );
});

test('deletes a task without reading a body', async () => {
  reply(204, '');

  expect(await deleteTask(7)).toBeUndefined();
  expect(global.fetch).toHaveBeenCalledWith(
    'http://127.0.0.1:8080/api/tasks/7',
    { method: 'DELETE' }
  );
});

test('reports the status and detail of an API error', async () => {
  reply(404, '{"status":404,"title":"Not Found","detail":"Task not found."}');

  await expect(deleteTask(7)).rejects.toMatchObject({
    status: 404,
    detail: 'Task not found.',
  });
});

test('reports the status when the error is not JSON', async () => {
  reply(403, 'Invalid CORS request');

  await expect(listTasks()).rejects.toMatchObject({
    status: 403,
    detail: undefined,
  });
});

test('leaves the status undefined on a network failure', async () => {
  global.fetch.mockRejectedValue(new TypeError('Failed to fetch'));

  const error = await listTasks().catch((caught) => caught);

  expect(error).toBeInstanceOf(TypeError);
  expect(error.status).toBeUndefined();
});
