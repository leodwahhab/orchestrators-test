// Dev server only: react-scripts loads this file by name. The dev server lets
// every website read its answers (Access-Control-Allow-*: *) and forwards to a
// back end that has no login, so it must answer its own page and nobody else.
// It adds that header after this guard has run, so it cannot be removed here.
const LOCAL_HOST = /^(localhost|127\.0\.0\.1)(:\d+)?$/i;

// A foreign Host means another name was pointed at this computer (DNS
// rebinding). A foreign Origin means another website or port is calling.
// Browsers send no Origin when the page itself is opened or reads with GET.
function isOwnRequest({ host = '', origin }) {
  return LOCAL_HOST.test(host) && (origin === undefined || origin === `http://${host}`);
}

// Guards every path: an encoded one such as /%61pi/tasks reaches the API too.
module.exports = function setupProxy(app) {
  app.use((req, res, next) => {
    // No saved copies: with that header, another local port could read a cached
    // task list (fetch with cache: 'force-cache') without ever reaching the guard.
    res.setHeader('Cache-Control', 'no-store');
    if (isOwnRequest(req.headers)) {
      next();
      return;
    }
    res.statusCode = 403;
    res.end('Forbidden');
  });
};
