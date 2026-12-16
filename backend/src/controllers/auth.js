const jwt = require('jsonwebtoken');
const { pool } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/async-handler');
const { JWT_SECRET, JWT_REFRESH_SECRET } = require('../middleware/auth');
const { auditLog } = require('../services/audit-service');
const bcrypt = require('bcryptjs');

function generateTokens(user) {
  const accessToken = jwt.sign(
    { sub: user.id, email: user.email, role: user.role, tenant_id: user.tenant_id },
    JWT_SECRET,
    { expiresIn: '15m' }
  );
  const refreshToken = jwt.sign(
    { sub: user.id, email: user.email },
    JWT_REFRESH_SECRET,
    { expiresIn: '7d' }
  );
  return { accessToken, refreshToken };
}

async function storeRefreshToken(userId, token) {
  await pool.query(
    `INSERT INTO refresh_tokens (user_id, token, expires_at, created_at)
     VALUES ($1, $2, NOW() + interval '7 days', NOW())
     ON CONFLICT (user_id) DO UPDATE SET token = $2, expires_at = NOW() + interval '7 days', created_at = NOW()`,
    [userId, token]
  );
}

async function isRevoked(token) {
  const result = await pool.query('SELECT 1 FROM refresh_tokens WHERE token = $1 AND revoked = true LIMIT 1', [token]);
  return result.rows.length > 0;
}

const authController = {
  register: asyncHandler(async (req, res) => {
    const { email, password, role, first_name, last_name } = req.body;
    const existing = await pool.query('SELECT id FROM users WHERE email = $1', [email]);
    if (existing.rows.length > 0) {
      const err = new Error('Email already registered');
      err.statusCode = 409;
      err.code = 'EMAIL_EXISTS';
      throw err;
    }
    const passwordHash = await bcrypt.hash(password, 10);
    const result = await pool.query(
      `INSERT INTO users (email, password_hash, role, first_name, last_name, created_at)
       VALUES ($1, $2, $3, $4, $5, NOW())
       RETURNING id, email, role, first_name, last_name`,
      [email, passwordHash, role, first_name, last_name]
    );
    const tokens = generateTokens(result.rows[0]);
    await storeRefreshToken(result.rows[0].id, tokens.refreshToken);
    await auditLog(pool, {
      user_id: result.rows[0].id,
      action: 'REGISTER',
      resource_type: 'user',
      resource_id: result.rows[0].id,
      metadata: { request_id: req.request_id }
    });
    res.status(201).json({ data: { user: result.rows[0], ...tokens }, request_id: req.request_id });
  }),

  login: asyncHandler(async (req, res) => {
    const { email, password } = req.body;
    const result = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
    if (result.rows.length === 0) {
      const err = new Error('Invalid credentials');
      err.statusCode = 401;
      err.code = 'INVALID_CREDENTIALS';
      throw err;
    }
    const user = result.rows[0];
    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      const err = new Error('Invalid credentials');
      err.statusCode = 401;
      err.code = 'INVALID_CREDENTIALS';
      throw err;
    }
    const tokens = generateTokens(user);
    await storeRefreshToken(user.id, tokens.refreshToken);
    await auditLog(pool, {
      user_id: user.id,
      action: 'LOGIN',
      resource_type: 'user',
      resource_id: user.id,
      metadata: { request_id: req.request_id }
    });
    res.json({ data: { user: { id: user.id, email: user.email, role: user.role, first_name: user.first_name, last_name: user.last_name }, ...tokens }, request_id: req.request_id });
  }),

  refresh: asyncHandler(async (req, res) => {
    const { refresh_token } = req.body;
    if (!refresh_token) {
      const err = new Error('Refresh token required');
      err.statusCode = 400;
      err.code = 'VALIDATION_ERROR';
      throw err;
    }
    if (await isRevoked(refresh_token)) {
      const err = new Error('Token revoked');
      err.statusCode = 401;
      err.code = 'TOKEN_REVOKED';
      throw err;
    }
    let decoded;
    try {
      decoded = jwt.verify(refresh_token, JWT_REFRESH_SECRET);
    } catch (err) {
      const e = new Error('Invalid refresh token');
      e.statusCode = 401;
      e.code = 'INVALID_TOKEN';
      throw e;
    }
    const userResult = await pool.query('SELECT id, email, role, first_name, last_name FROM users WHERE id = $1', [decoded.sub]);
    if (userResult.rows.length === 0) {
      const err = new Error('User not found');
      err.statusCode = 404;
      err.code = 'NOT_FOUND';
      throw err;
    }
    const user = userResult.rows[0];
    const tokens = generateTokens(user);
    await storeRefreshToken(user.id, tokens.refreshToken);
    res.json({ data: { user, ...tokens }, request_id: req.request_id });
  }),

  revoke: asyncHandler(async (req, res) => {
    const { refresh_token } = req.body;
    if (refresh_token) {
      await pool.query('UPDATE refresh_tokens SET revoked = true WHERE token = $1', [refresh_token]);
    }
    res.json({ data: { revoked: true }, request_id: req.request_id });
  }),

  me: asyncHandler(async (req, res) => {
    res.json({ data: req.user, request_id: req.request_id });
  })
};

module.exports = authController;
module.exports.authController = authController;
