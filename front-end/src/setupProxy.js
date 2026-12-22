const { createProxyMiddleware } = require('http-proxy-middleware');

// Used instead of the `proxy` field in package.json, which stops the dev server
// from starting when HOST is 127.0.0.1.
module.exports = (app) =>
  app.use(createProxyMiddleware('/api', { target: process.env.API_TARGET || 'http://127.0.0.1:8080' }));
