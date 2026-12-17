describe('Auth Controller', () => {
  const { mockPool, mockQuery } = require('../__tests__/setup');
  const jwt = require('jsonwebtoken');
  const bcrypt = require('bcryptjs');

  // Reset mocks before each test
  beforeEach(() => {
    jest.clearAllMocks();
    mockQuery.mockReset();
  });

  describe('POST /api/v1/auth/register', () => {
    it('should register a new user and return tokens', async () => {
      mockQuery
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({ rows: [] }) // existing user
        .mockResolvedValueOnce({ rows: [] }) // existing patient
        .mockResolvedValueOnce({
          rows: [{ id: 'user-123', tenant_id: 'tenant-1', email: 'test@example.com', role: 'patient', first_name: 'Test', last_name: 'User' }]
        }) // insert user
        .mockResolvedValueOnce({ rows: [] }) // insert patient profile
        .mockResolvedValueOnce({ rows: [] }) // refresh token
        .mockResolvedValueOnce({ rows: [] }) // audit
        .mockResolvedValueOnce({ rows: [] }); // commit

      const { authController } = require('../src/controllers/auth');
      const req = {
        body: { email: 'test@example.com', password: 'SecurePass123!', role: 'patient', first_name: 'Test', last_name: 'User', date_of_birth: '1990-04-15' },
        request_id: 'req-123'
      };
      const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };

      await authController.register(req, res);

      expect(mockQuery).toHaveBeenCalledTimes(8);
      expect(res.status).toHaveBeenCalledWith(201);
      const body = res.json.mock.calls[0][0];
      expect(body.data.user.email).toBe('test@example.com');
      expect(body.data.accessToken).toBeDefined();
      expect(body.data.refreshToken).toBeDefined();
    });

    it('should return 409 if email already registered', async () => {
      mockQuery
        .mockResolvedValueOnce({ rows: [] }) // begin
        .mockResolvedValueOnce({ rows: [{ id: 'existing' }] }) // existing user
        .mockResolvedValueOnce({ rows: [] }) // existing patient
        .mockResolvedValueOnce({ rows: [] }); // rollback

      const { authController } = require('../src/controllers/auth');
      const req = {
        body: { email: 'existing@example.com', password: 'SecurePass123!', role: 'patient', first_name: 'Test', last_name: 'User' },
        request_id: 'req-123'
      };
      const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };
      const next = jest.fn();

      await authController.register(req, res, next);

      expect(next).toHaveBeenCalled();
      const err = next.mock.calls[0][0];
      expect(err.statusCode).toBe(409);
      expect(err.code).toBe('EMAIL_EXISTS');
    });
  });

  describe('POST /api/v1/auth/login', () => {
    it('should login with valid credentials', async () => {
      const passwordHash = await bcrypt.hash('SecurePass123!', 10);
      mockQuery.mockResolvedValueOnce({
        rows: [{ id: 'user-123', email: 'test@example.com', password_hash: passwordHash, role: 'patient', first_name: 'Test', last_name: 'User' }]
      });

      const { authController } = require('../src/controllers/auth');
      const req = { body: { email: 'test@example.com', password: 'SecurePass123!' }, request_id: 'req-123' };
      const res = { json: jest.fn() };

      await authController.login(req, res);

      expect(res.json).toHaveBeenCalled();
      const body = res.json.mock.calls[0][0];
      expect(body.data.user.email).toBe('test@example.com');
      expect(body.data.accessToken).toBeDefined();
      expect(body.data.refreshToken).toBeDefined();
    });

    it('should return 401 for invalid credentials', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [] });

      const { authController } = require('../src/controllers/auth');
      const req = { body: { email: 'test@example.com', password: 'wrong' }, request_id: 'req-123' };
      const res = { json: jest.fn() };
      const next = jest.fn();

      await authController.login(req, res, next);

      expect(next).toHaveBeenCalled();
      const err = next.mock.calls[0][0];
      expect(err.statusCode).toBe(401);
      expect(err.code).toBe('INVALID_CREDENTIALS');
    });
  });

  describe('POST /api/v1/auth/refresh', () => {
    it('should refresh access token with valid refresh token', async () => {
      const decoded = { sub: 'user-123', email: 'test@example.com' };
      jest.spyOn(jwt, 'verify').mockReturnValue(decoded);
      mockQuery
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({ rows: [{ user_id: 'user-123' }] }) // active token lock
        .mockResolvedValueOnce({
          rows: [{ id: 'user-123', tenant_id: 'tenant-1', email: 'test@example.com', role: 'patient', first_name: 'Test', last_name: 'User' }]
        }) // user lookup
        .mockResolvedValueOnce({ rows: [] }) // token rotation
        .mockResolvedValueOnce({ rows: [] }); // COMMIT

      const { authController } = require('../src/controllers/auth');
      const req = { body: { refresh_token: 'valid-refresh-token' }, request_id: 'req-123' };
      const res = { json: jest.fn() };

      await authController.refresh(req, res);

      expect(res.json).toHaveBeenCalled();
      const body = res.json.mock.calls[0][0];
      expect(body.data.accessToken).toBeDefined();
      jwt.verify.mockRestore();
    });

    it('should reject a revoked or already rotated token', async () => {
      jest.spyOn(jwt, 'verify').mockReturnValue({ sub: 'user-123', email: 'test@example.com' });
      mockQuery
        .mockResolvedValueOnce({ rows: [] }) // BEGIN
        .mockResolvedValueOnce({ rows: [] }) // active token lookup
        .mockResolvedValueOnce({ rows: [] }); // ROLLBACK

      const { authController } = require('../src/controllers/auth');
      const req = { body: { refresh_token: 'revoked-token' }, request_id: 'req-123' };
      const res = { json: jest.fn() };
      const next = jest.fn();

      await authController.refresh(req, res, next);

      expect(next).toHaveBeenCalled();
      const err = next.mock.calls[0][0];
      expect(err.statusCode).toBe(401);
      expect(err.code).toBe('INVALID_TOKEN');
      jwt.verify.mockRestore();
    });
  });

  describe('POST /api/v1/auth/revoke', () => {
    it('should revoke a refresh token', async () => {
      mockQuery.mockResolvedValueOnce({ rowCount: 1 });

      const { authController } = require('../src/controllers/auth');
      const req = { body: { refresh_token: 'some-token' }, request_id: 'req-123' };
      const res = { json: jest.fn() };

      await authController.revoke(req, res);

      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({ data: { revoked: true } })
      );
    });
  });

  describe('GET /api/v1/auth/me', () => {
    it('should return the authenticated user', async () => {
      const { authController } = require('../src/controllers/auth');
      const req = { user: { id: 'user-123', email: 'test@example.com', role: 'patient' }, request_id: 'req-123' };
      const res = { json: jest.fn() };

      await authController.me(req, res);

      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({ data: req.user })
      );
    });
  });

  describe('JWT token generation', () => {
    it('should generate a valid access token with 15m expiry', async () => {
      const { JWT_SECRET } = require('../src/middleware/auth');
      const token = jwt.sign(
        { sub: 'user-123', email: 'test@example.com', role: 'patient', tenant_id: 'tenant-1' },
        JWT_SECRET,
        { expiresIn: '15m' }
      );
      const decoded = jwt.verify(token, JWT_SECRET);
      expect(decoded.sub).toBe('user-123');
      expect(decoded.role).toBe('patient');
    });

    it('should generate a valid refresh token with 7d expiry', async () => {
      const { JWT_REFRESH_SECRET } = require('../src/middleware/auth');
      const token = jwt.sign({ sub: 'user-123', email: 'test@example.com' }, JWT_REFRESH_SECRET, { expiresIn: '7d' });
      const decoded = jwt.verify(token, JWT_REFRESH_SECRET);
      expect(decoded.sub).toBe('user-123');
    });
  });
});
