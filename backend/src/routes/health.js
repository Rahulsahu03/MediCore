const express = require('express');
const router = express.Router();
const { query } = require('express-validator');
const { validateRequest } = require('../middleware/validate');
const { pool } = require('../middleware/auth');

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
      res.status(503).json({ status: 'not ready', database: 'disconnected', error: err.message, timestamp: new Date().toISOString() });
    }
  }
);

module.exports = router;
