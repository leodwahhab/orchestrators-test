import { deferred, jsonResponse, problem, proxyError } from '../testApi';
import { ApiError, createTask, deleteTask, listTasks, updateTask } from './tasks';

const milk = { id: 7, title: 'Buy milk', completed: false };
const jsonHeaders = { 'Content-Type': 'application/json' };

beforeEach(() => {
  global.fetch = jest.fn();
});

test('lists tasks', async () => {
  fetch.mockResolvedValue(jsonResponse(200, [milk]));
  await expect(listTasks()).resolves.toEqual([milk]);
  expect(fetch).toHaveBeenCalledWith('/api/tasks', { method: 'GET' });
});

test('creates a task', async () => {
  fetch.mockResolvedValue(jsonResponse(201, milk));
  await expect(createTask('Buy milk')).resolves.toEqual(milk);
  expect(fetch).toHaveBeenCalledWith('/api/tasks', {
    method: 'POST',
    headers: jsonHeaders,
    body: '{"title":"Buy milk"}',
  });
});

test('updates only the given fields', async () => {
  fetch.mockResolvedValue(jsonResponse(200, { ...milk, completed: true }));
  await expect(updateTask(7, { completed: true })).resolves.toEqual({ ...milk, completed: true });
  expect(fetch).toHaveBeenCalledWith('/api/tasks/7', {
    method: 'PATCH',
    headers: jsonHeaders,
    body: '{"completed":true}',
  });
});

test('deletes a task, whose response has no body', async () => {
  fetch.mockResolvedValue({ ok: true, status: 204, json: () => deferred().promise });
  await expect(deleteTask(7)).resolves.toBeNull();
  expect(fetch).toHaveBeenCalledWith('/api/tasks/7', { method: 'DELETE' });
});

test('reports the status and detail of a rejected request', async () => {
  fetch.mockResolvedValue(problem(400, 'Title must not be empty.'));
  const error = await createTask('').catch((failure) => failure);
  expect(error).toBeInstanceOf(ApiError);
  expect(error).toMatchObject({ status: 400, detail: 'Title must not be empty.' });
});

test('copes with an error body that is not JSON', async () => {
  fetch.mockResolvedValue(proxyError());
  await expect(listTasks()).rejects.toMatchObject({ status: 504, detail: null });
});

test('reports status 0 when there is no response', async () => {
  fetch.mockRejectedValue(new TypeError('Failed to fetch'));
  await expect(listTasks()).rejects.toMatchObject({ status: 0, detail: null });
});
