require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') });
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');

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
const aiService = require('./services/ai-service');
const healthRoutes = require('./routes/health');
const fhirRoutes = require('./routes/fhir');
const dashboardRoutes = require('./routes/dashboard');

const app = express();
const PORT = process.env.PORT || 5000;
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
const allowedOrigins = (process.env.CORS_ORIGINS || process.env.CORS_ORIGIN || 'http://localhost:3000')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);
app.use(cors({ origin: allowedOrigins }));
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
app.use(`${API_VERSION}/fhir`, authMiddleware, fhirRoutes);
app.use(`${API_VERSION}/dashboard`, authMiddleware, dashboardRoutes);

// 404
app.use((req, res) => {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Route not found', request_id: req.request_id } });
});

// Global error handler
app.use(errorHandler);

const server = app.listen(PORT, () => {
  logger.info({ port: PORT, version: API_VERSION }, 'MediCore backend started');
});

let aiCleanupPromise = null;
function cleanupExpiredAIConversations() {
  if (aiCleanupPromise) return aiCleanupPromise;
  aiCleanupPromise = aiService.cleanupExpiredConversations()
    .then((deletedCount) => {
      if (deletedCount > 0) logger.info({ deleted_count: deletedCount }, 'Expired AI conversations purged');
    })
    .catch((error) => {
      logger.error({ error }, 'Failed to purge expired AI conversations');
    })
    .finally(() => {
      aiCleanupPromise = null;
    });
  return aiCleanupPromise;
}

const aiCleanupTimer = setInterval(() => {
  cleanupExpiredAIConversations();
}, 60_000);
aiCleanupTimer.unref();
cleanupExpiredAIConversations();

async function shutdown(signal) {
  logger.info(`${signal} received, shutting down gracefully`);
  clearInterval(aiCleanupTimer);
  server.close(async () => {
    try {
      const { pool } = require('./lib/db');
      if (aiCleanupPromise) await aiCleanupPromise;
      await pool.end();
      logger.info('Server and database pool closed');
    } catch (error) {
      logger.error({ error }, 'Error closing database pool');
      process.exitCode = 1;
    }
  });
}

process.on('SIGTERM', () => {
  shutdown('SIGTERM');
});

process.on('SIGINT', () => {
  shutdown('SIGINT');
});

module.exports = app;
