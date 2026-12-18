// Central error handling: every error becomes { error, details? } JSON.
import { config } from '../config.js';

export function notFoundHandler(req, res) {
  res.status(404).json({ error: `No route for ${req.method} ${req.originalUrl}` });
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, _next) {
  let status = err.status || err.statusCode || 500;
  let message = err.message || 'Something went wrong.';

  if (err.code === 'LIMIT_FILE_SIZE') { status = 413; message = 'That file is too large (photos up to 5 MB, product images up to 3 MB, audio up to 10 MB).'; }
  if (err.code === 'SQLITE_CONSTRAINT_UNIQUE') { status = 409; message = 'That record already exists.'; }
  if (err.type === 'entity.parse.failed') { status = 400; message = 'Request body is not valid JSON.'; }

  if (status >= 500) {
    console.error(`[error] ${req.method} ${req.originalUrl}`, err);
    if (config.isProd) message = 'Something went wrong on our side. Please try again.';
  }
  res.status(status).json({ error: message, ...(err.details ? { details: err.details } : {}) });
}
