// Express 4 does not catch errors thrown (or promises rejected) inside async route handlers:
// the request hangs and, on modern Node, the unhandled rejection can crash the process.
// This forwards those errors to the global error handler instead. No extra dependency needed.
const Layer = require('express/lib/router/layer');

Layer.prototype.handle_request = function handle(req, res, next) {
  const fn = this.handle;
  if (fn.length > 3) return next(); // error-handling middleware: not a request handler
  try {
    const result = fn(req, res, next);
    if (result && typeof result.catch === 'function') result.catch(next);
  } catch (err) {
    next(err);
  }
};
