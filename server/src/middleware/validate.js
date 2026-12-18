// Zod validation helper: validate(schema, 'body' | 'query' | 'params')
import { badRequest } from '../utils/index.js';

export const validate = (schema, where = 'body') => (req, _res, next) => {
  const result = schema.safeParse(req[where]);
  if (!result.success) {
    const details = result.error.issues.map((i) => ({
      field: i.path.join('.'),
      message: i.message,
    }));
    const first = details[0];
    return next(badRequest(first ? `${first.field || 'input'}: ${first.message}` : 'Invalid input.', details));
  }
  // Express 5 makes req.query a getter, so store parsed values separately.
  req.valid = { ...(req.valid || {}), [where]: result.data };
  next();
};
