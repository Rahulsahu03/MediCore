const jwt = require('jsonwebtoken');
const { pool, transaction } = require('../lib/db');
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

async function storeRefreshToken(userId, token, db = pool) {
  await db.query(
    `INSERT INTO refresh_tokens (user_id, token, expires_at, created_at)
     VALUES ($1, $2, NOW() + interval '7 days', NOW())
     ON CONFLICT (user_id) DO UPDATE SET token = $2, revoked = false,
       expires_at = NOW() + interval '7 days', created_at = NOW()`,
    [userId, token]
  );
}

async function findActiveRefreshToken(client, token, userId) {
  const result = await client.query(
    `SELECT user_id FROM refresh_tokens
     WHERE token = $1 AND user_id = $2 AND revoked = false AND expires_at > NOW()
     FOR UPDATE`,
    [token, userId]
  );
  return result.rows.length > 0;
}

const authController = {
  register: asyncHandler(async (req, res) => {
    const { email, password, first_name, last_name, date_of_birth, phone, gender } = req.body;
    const passwordHash = await bcrypt.hash(password, 10);
    const registered = await transaction(async (client) => {
      const existingUser = await client.query('SELECT id FROM users WHERE email = $1 LIMIT 1', [email]);
      const existingPatient = await client.query('SELECT id FROM patients WHERE email = $1 LIMIT 1', [email]);
      if (existingUser.rows.length || existingPatient.rows.length) {
        const err = new Error('Email already registered. Contact your hospital to link an existing patient record.');
        err.statusCode = 409;
        err.code = 'EMAIL_EXISTS';
        throw err;
      }

      const userResult = await client.query(
        `INSERT INTO users (tenant_id, email, password_hash, role, first_name, last_name, created_at)
         VALUES ((SELECT id FROM tenants WHERE slug = 'medicore-demo'), $1, $2, 'patient', $3, $4, NOW())
         RETURNING id, tenant_id, email, role, first_name, last_name`,
        [email, passwordHash, first_name, last_name]
      );
      if (!userResult.rows.length || !userResult.rows[0].tenant_id) {
        const err = new Error('Patient registration is temporarily unavailable.');
        err.statusCode = 503;
        err.code = 'REGISTRATION_UNAVAILABLE';
        throw err;
      }
      const user = userResult.rows[0];
      await client.query(
        `INSERT INTO patients (tenant_id, user_id, first_name, last_name, email, phone, date_of_birth, gender, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $2)`,
        [user.tenant_id, user.id, first_name, last_name, email, phone || null, date_of_birth, gender || null]
      );
      const tokens = generateTokens(user);
      await storeRefreshToken(user.id, tokens.refreshToken, client);
      await auditLog(client, {
        user_id: user.id,
        action: 'REGISTER',
        resource_type: 'user',
        resource_id: user.id,
        metadata: { request_id: req.request_id }
      });
      return { user, ...tokens };
    });
    res.status(201).json({ data: registered, request_id: req.request_id });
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
    let decoded;
    try {
      decoded = jwt.verify(refresh_token, JWT_REFRESH_SECRET);
    } catch (err) {
      const e = new Error('Invalid refresh token');
      e.statusCode = 401;
      e.code = 'INVALID_TOKEN';
      throw e;
    }
    const refreshed = await transaction(async (client) => {
      if (!(await findActiveRefreshToken(client, refresh_token, decoded.sub))) {
        const err = new Error('Refresh token is expired, revoked, or already rotated.');
        err.statusCode = 401;
        err.code = 'INVALID_TOKEN';
        throw err;
      }
      const userResult = await client.query(
        'SELECT id, tenant_id, email, role, first_name, last_name FROM users WHERE id = $1',
        [decoded.sub]
      );
      if (userResult.rows.length === 0) {
        const err = new Error('User not found');
        err.statusCode = 404;
        err.code = 'NOT_FOUND';
        throw err;
      }
      const user = userResult.rows[0];
      const tokens = generateTokens(user);
      await storeRefreshToken(user.id, tokens.refreshToken, client);
      return { user, ...tokens };
    });
    res.json({ data: refreshed, request_id: req.request_id });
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
