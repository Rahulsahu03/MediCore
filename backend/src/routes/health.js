const express = require('express');
const router = express.Router();
const { pool } = require('../lib/db');
const logger = require('../lib/logger');

router.get(
  '/',
  async (req, res) => {
    res.json({ status: 'ok', service: 'medicore-backend', version: '1.0.0', timestamp: new Date().toISOString() });
  }
);

router.get(
  '/ready',
  async (req, res) => {
    try {
      await pool.query('SELECT 1');
      res.json({ status: 'ready', database: 'connected', timestamp: new Date().toISOString() });
    } catch (err) {
      logger.warn({ error: err.message }, 'Database readiness check failed');
      res.status(503).json({ status: 'not ready', database: 'disconnected', timestamp: new Date().toISOString() });
    }
  }
);

module.exports = router;
