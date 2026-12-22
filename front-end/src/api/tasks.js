export const UNREACHABLE_MESSAGE = 'Could not reach the server. Please try again.';

export const TIMEOUT_MS = 10000;
export const TIMEOUT_MESSAGE = 'The server did not answer in time. Please try again.';
// A change can be saved even though no answer came back, so do not just say
// "try again": that would invite a duplicate.
export const UNSURE_MESSAGE =
  'The server did not answer in time. The change may still go through, so check the list before trying again.';

export class ApiError extends Error {
  // unsure: a change was sent and it is not known whether the server saved it.
  constructor(message = UNREACHABLE_MESSAGE, status, unsure = false) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.unsure = unsure;
  }
}

// Only 400 and 404 problem responses carry a message meant for the user.
async function toError(response) {
  const type = response.headers.get('content-type') || '';
  if ([400, 404].includes(response.status) && type.includes('application/problem+json')) {
    const problem = await response.json().catch(() => null);
    if (problem?.detail) {
      return new ApiError(problem.detail, response.status);
    }
  }
  return new ApiError(UNREACHABLE_MESSAGE, response.status);
}

// Gives up after TIMEOUT_MS, both on waiting for the answer and on reading it.
async function request(path, { method = 'GET', body, read = () => {} } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  const options = { method, signal: controller.signal };
  if (body) {
    options.headers = { 'Content-Type': 'application/json' };
    options.body = JSON.stringify(body);
  }
  try {
    const response = await fetch(path, options);
    if (!response.ok) {
      throw await toError(response);
    }
    return await read(response);
  } catch (error) {
    if (controller.signal.aborted) {
      throw method === 'GET'
        ? new ApiError(TIMEOUT_MESSAGE)
        : new ApiError(UNSURE_MESSAGE, undefined, true);
    }
    throw error instanceof ApiError ? error : new ApiError();
  } finally {
    clearTimeout(timer);
  }
}

// A success status with an unexpected body must not reach the screen.
async function readJson(response, isExpected) {
  const data = await response.json().catch(() => null);
  if (!isExpected(data)) {
    throw new ApiError();
  }
  return data;
}

const isTask = (data) => typeof data?.id === 'number' && typeof data.title === 'string';

export function fetchTasks() {
  const isList = (data) => Array.isArray(data) && data.every(isTask);
  return request('/api/tasks', { read: (response) => readJson(response, isList) });
}

const readTask = (response) => readJson(response, isTask);

export function createTask(title) {
  return request('/api/tasks', { method: 'POST', body: { title }, read: readTask });
}

// `changes` holds only what the user changed, { title } or { done }, so an
// out-of-date screen cannot overwrite the other field.
export function updateTask(id, changes) {
  return request(`/api/tasks/${id}`, { method: 'PATCH', body: changes, read: readTask });
}

export async function deleteTask(id) {
  await request(`/api/tasks/${id}`, { method: 'DELETE' });
}
