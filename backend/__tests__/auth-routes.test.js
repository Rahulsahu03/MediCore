require('./setup');

const express = require('express');
const request = require('supertest');
const authRoutes = require('../src/routes/auth');

const app = express();
app.use(express.json());
app.use('/api/v1/auth', authRoutes);

describe('Auth route access rules', () => {
  it('rejects public registration of privileged roles', async () => {
    const response = await request(app)
      .post('/api/v1/auth/register')
      .send({
        email: 'admin@example.test',
        password: 'a-secure-password',
        role: 'hospital_administrator',
        first_name: 'Hospital',
        last_name: 'Admin',
      });

    expect(response.status).toBe(400);
  });

  it('requires authentication for the current-user endpoint', async () => {
    const response = await request(app).get('/api/v1/auth/me');
    expect(response.status).toBe(401);
  });

  it('requires date of birth for linked patient registration', async () => {
    const response = await request(app)
      .post('/api/v1/auth/register')
      .send({
        email: 'patient@example.test',
        password: 'a-secure-password',
        role: 'patient',
        first_name: 'Pat',
        last_name: 'Ient',
      });

    expect(response.status).toBe(400);
  });
});
