const { v4: uuidv4 } = require('uuid');

function requestIdMiddleware(req, res, next) {
  req.request_id = req.headers['x-request-id'] || uuidv4();
  res.setHeader('X-Request-Id', req.request_id);
  next();
}

module.exports = { requestIdMiddleware };
