require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { v4: uuidv4 } = require('uuid');

const logger = require('./lib/logger');
const { requestIdMiddleware } = require('./middleware/request-id');
const { errorHandler } = require('./middleware/error-handler');
const { authMiddleware } = require('./middleware/auth');

const authRoutes = require('./routes/auth');
const patientRoutes = require('./routes/patients');
const providerRoutes = require('./routes/providers');
const departmentRoutes = require('./routes/departments');
const appointmentRoutes = require('./routes/appointments');
const encounterRoutes = require('./routes/encounters');
const diagnosisRoutes = require('./routes/diagnoses');
const prescriptionRoutes = require('./routes/prescriptions');
const labOrderRoutes = require('./routes/lab-orders');
const labResultRoutes = require('./routes/lab-results');
const billingRoutes = require('./routes/billing');
const consentRoutes = require('./routes/consents');
const auditRoutes = require('./routes/audit');
const aiRoutes = require('./routes/ai');
const healthRoutes = require('./routes/health');

const app = express();
const PORT = process.env.PORT || 3001;
const API_VERSION = '/api/v1';

// Request ID middleware (must be early)
app.use(requestIdMiddleware);

// Structured logging
app.use((req, res, next) => {
  logger.info({ req }, 'incoming request');
  res.on('finish', () => {
    logger.info({ req, res }, 'request completed');
  });
  next();
});

// Security & parsing
app.use(helmet());
app.use(cors({ origin: process.env.CORS_ORIGIN || '*' }));
app.use(express.json({ limit: '1mb' }));

// Health (no auth)
app.use('/health', healthRoutes);

// Public auth routes
app.use(`${API_VERSION}/auth`, authRoutes);

// Versioned API (auth required)
app.use(`${API_VERSION}/patients`, authMiddleware, patientRoutes);
app.use(`${API_VERSION}/providers`, authMiddleware, providerRoutes);
app.use(`${API_VERSION}/departments`, authMiddleware, departmentRoutes);
app.use(`${API_VERSION}/appointments`, authMiddleware, appointmentRoutes);
app.use(`${API_VERSION}/encounters`, authMiddleware, encounterRoutes);
app.use(`${API_VERSION}/diagnoses`, authMiddleware, diagnosisRoutes);
app.use(`${API_VERSION}/prescriptions`, authMiddleware, prescriptionRoutes);
app.use(`${API_VERSION}/lab-orders`, authMiddleware, labOrderRoutes);
app.use(`${API_VERSION}/lab-results`, authMiddleware, labResultRoutes);
app.use(`${API_VERSION}/billing`, authMiddleware, billingRoutes);
app.use(`${API_VERSION}/consents`, authMiddleware, consentRoutes);
app.use(`${API_VERSION}/audit`, authMiddleware, auditRoutes);
app.use(`${API_VERSION}/ai`, authMiddleware, aiRoutes);

// 404
app.use((req, res) => {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Route not found', request_id: req.request_id } });
});

// Global error handler
app.use(errorHandler);

const server = app.listen(PORT, () => {
  logger.info({ port: PORT, version: API_VERSION }, 'MediCore backend started');
});

process.on('SIGTERM', () => {
  logger.info('SIGTERM received, shutting down gracefully');
  server.close(() => logger.info('Server closed'));
});

process.on('SIGINT', () => {
  logger.info('SIGINT received, shutting down gracefully');
  server.close(() => logger.info('Server closed'));
});

module.exports = app;
