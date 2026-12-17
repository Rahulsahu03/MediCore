const jwt = require('jsonwebtoken');
const { pool } = require('../lib/db');

const JWT_SECRET = process.env.JWT_ACCESS_SECRET || process.env.JWT_SECRET || 'dev-secret-change-me';
const JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'dev-refresh-secret-change-me';

if (process.env.NODE_ENV === 'production' &&
    (JWT_SECRET.length < 32 || JWT_REFRESH_SECRET.length < 32 ||
      /change|replace|example|dev-secret/i.test(JWT_SECRET) ||
      /change|replace|example|dev-secret/i.test(JWT_REFRESH_SECRET))) {
  throw new Error('Set unique JWT_ACCESS_SECRET and JWT_REFRESH_SECRET values of at least 32 characters in production.');
}

async function authMiddleware(req, res, next) {
  const authHeader = req.headers['authorization'];
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    const err = new Error('Missing or invalid authorization header');
    err.statusCode = 401;
    err.code = 'UNAUTHORIZED';
    return next(err);
  }

  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = {
      id: decoded.sub,
      email: decoded.email,
      role: decoded.role,
      tenant_id: decoded.tenant_id
    };
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      const e = new Error('Token expired');
      e.statusCode = 401;
      e.code = 'TOKEN_EXPIRED';
      return next(e);
    }
    const e = new Error('Invalid token');
    e.statusCode = 401;
    e.code = 'INVALID_TOKEN';
    return next(e);
  }
}

function authorizeRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      const err = new Error('Authentication required');
      err.statusCode = 401;
      err.code = 'UNAUTHORIZED';
      return next(err);
    }
    if (!allowedRoles.includes(req.user.role)) {
      const err = new Error('Insufficient permissions');
      err.statusCode = 403;
      err.code = 'FORBIDDEN';
      return next(err);
    }
    next();
  };
}

module.exports = { authMiddleware, authorizeRoles, JWT_SECRET, JWT_REFRESH_SECRET, pool };
