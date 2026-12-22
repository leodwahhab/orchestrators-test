const BASE_PATH = '/api/tasks';

export class ApiError extends Error {
  /**
   * @param {number} status HTTP status, or 0 if there was no response
   * @param {string|null} detail explanation sent by the API, if any
   */
  constructor(status, detail = null) {
    super(detail ?? `Request failed with status ${status}`);
    this.name = 'ApiError';
    this.status = status;
    this.detail = detail;
  }
}

export function listTasks() {
  return request('GET', BASE_PATH);
}

export function createTask(title) {
  return request('POST', BASE_PATH, { title });
}

export function updateTask(id, changes) {
  return request('PATCH', `${BASE_PATH}/${id}`, changes);
}

export function deleteTask(id) {
  return request('DELETE', `${BASE_PATH}/${id}`);
}

async function request(method, path, body) {
  const options = { method };
  if (body !== undefined) {
    options.headers = { 'Content-Type': 'application/json' };
    options.body = JSON.stringify(body);
  }

  let response;
  try {
    response = await fetch(path, options);
  } catch {
    throw new ApiError(0);
  }

  if (!response.ok) {
    throw new ApiError(response.status, await readDetail(response));
  }
  if (response.status === 204) {
    return null;
  }
  try {
    return await response.json();
  } catch {
    throw new ApiError(response.status);
  }
}

// The dev proxy answers in plain text when the API is down.
async function readDetail(response) {
  try {
    const { detail } = await response.json();
    return typeof detail === 'string' ? detail : null;
  } catch {
    return null;
  }
}
