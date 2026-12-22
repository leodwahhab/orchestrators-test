/** Builds the parts of a fetch Response that the app uses. */
export function jsonResponse(status, body) {
  return { ok: status < 400, status, json: async () => body };
}

export function problem(status, detail) {
  return jsonResponse(status, { title: 'Error', status, detail });
}

/** What the dev proxy answers when the API is down. */
export function proxyError() {
  return {
    ok: false,
    status: 504,
    json: async () => {
      throw new SyntaxError('Unexpected token E in JSON');
    },
  };
}

/** A response that arrives only when the test calls `resolve`. */
export function deferred() {
  let resolve;
  const promise = new Promise((resolvePromise) => {
    resolve = resolvePromise;
  });
  return { promise, resolve };
}
