export const UNREACHABLE_MESSAGE = 'Could not reach the server. Please try again.';

export class ApiError extends Error {
  constructor(message = UNREACHABLE_MESSAGE, status) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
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

async function request(path, method = 'GET', body) {
  const options = { method };
  if (body) {
    options.headers = { 'Content-Type': 'application/json' };
    options.body = JSON.stringify(body);
  }
  let response;
  try {
    response = await fetch(path, options);
  } catch {
    throw new ApiError();
  }
  if (!response.ok) {
    throw await toError(response);
  }
  return response;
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

export async function fetchTasks() {
  const response = await request('/api/tasks');
  return readJson(response, (data) => Array.isArray(data) && data.every(isTask));
}

export async function createTask(title) {
  const response = await request('/api/tasks', 'POST', { title });
  return readJson(response, isTask);
}

// `changes` holds only what the user changed, { title } or { done }, so an
// out-of-date screen cannot overwrite the other field.
export async function updateTask(id, changes) {
  const response = await request(`/api/tasks/${id}`, 'PATCH', changes);
  return readJson(response, isTask);
}

export async function deleteTask(id) {
  await request(`/api/tasks/${id}`, 'DELETE');
}
