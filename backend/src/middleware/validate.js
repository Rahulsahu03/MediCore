const { validationResult } = require('express-validator');

function validateRequest(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    const err = new Error('Validation failed');
    err.statusCode = 400;
    err.code = 'VALIDATION_ERROR';
    err.details = errors.array().map((e) => ({
      field: e.param,
      message: e.msg,
      value: e.value
    }));
    return next(err);
  }
  next();
}

module.exports = { validateRequest };
