const setupProxy = require('./setupProxy');

function send(headers) {
  const app = { use: jest.fn() };
  setupProxy(app);
  // Mounted with no path, so it covers every request.
  expect(app.use.mock.calls).toEqual([[expect.any(Function)]]);
  const [[guard]] = app.use.mock.calls;
  const res = { statusCode: 200, end: jest.fn(), setHeader: jest.fn() };
  const next = jest.fn();
  guard({ headers }, res, next);
  return {
    passed: next.mock.calls.length === 1,
    status: res.statusCode,
    ended: res.end.mock.calls.length,
    headers: res.setHeader.mock.calls,
  };
}

const NO_STORE = [['Cache-Control', 'no-store']];

test.each([
  ['the own page on localhost', { host: 'localhost:3000', origin: 'http://localhost:3000' }],
  ['the own page on 127.0.0.1', { host: '127.0.0.1:3000', origin: 'http://127.0.0.1:3000' }],
  ['a request with no Origin (opening the page)', { host: 'localhost:3000' }],
])('lets through %s', (_name, headers) => {
  // no-store: a saved copy could be read by another local port from the cache.
  expect(send(headers)).toEqual({ passed: true, status: 200, ended: 0, headers: NO_STORE });
});

test.each([
  ['another website', { host: '127.0.0.1:3000', origin: 'https://example.com' }],
  ['another local port', { host: '127.0.0.1:3000', origin: 'http://127.0.0.1:4000' }],
  ['the other local name', { host: '127.0.0.1:3000', origin: 'http://localhost:3000' }],
  ['Origin: null', { host: '127.0.0.1:3000', origin: 'null' }],
  ['a foreign Host', { host: 'evil.example' }],
  ['a foreign Host with a matching Origin', { host: 'evil.example', origin: 'http://evil.example' }],
  ['a look-alike Host', { host: 'localhost.evil.example:3000' }],
  ['no Host', {}],
])('refuses %s', (_name, headers) => {
  expect(send(headers)).toEqual({ passed: false, status: 403, ended: 1, headers: NO_STORE });
});
