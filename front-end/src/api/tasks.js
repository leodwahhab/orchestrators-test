const BASE_URL = process.env.REACT_APP_API_URL || 'http://127.0.0.1:8080';

async function request(path, method = 'GET', body) {
  const options = { method };
  if (body) {
    options.headers = { 'Content-Type': 'application/json' };
    options.body = JSON.stringify(body);
  }

  const response = await fetch(`${BASE_URL}${path}`, options);
  if (!response.ok) {
    // Not every error has a JSON body: a disallowed origin gets plain text.
    const problem = await response.json().catch(() => null);
    const error = new Error(`${method} ${path} failed with ${response.status}`);
    error.status = response.status;
    error.detail = problem?.detail;
    throw error;
  }
  return response.status === 204 ? undefined : response.json();
}

export const listTasks = () => request('/api/tasks');

export const createTask = (title) => request('/api/tasks', 'POST', { title });

export const updateTask = (id, changes) =>
  request(`/api/tasks/${id}`, 'PATCH', changes);

export const deleteTask = (id) => request(`/api/tasks/${id}`, 'DELETE');
