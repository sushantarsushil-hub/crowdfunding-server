const express = require('express');
const { createReport } = require('../controllers/reportController');
const { createReportValidator } = require('../validators/reportValidator');
const validate = require('../middlewares/validationMiddleware');
const { protect, requireRole } = require('../middlewares/authMiddleware');

const router = express.Router();

/**
 * @route   POST /api/v1/reports
 * @desc    Submit a report against an approved campaign (Requires Supporter authentication)
 * @access  Private (Supporter)
 */
router.post('/', protect, requireRole('supporter'), createReportValidator, validate, createReport);

module.exports = router;
