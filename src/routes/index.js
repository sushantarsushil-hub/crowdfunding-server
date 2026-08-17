const express = require('express');
const healthRoutes = require('./healthRoutes');
const authRoutes = require('./authRoutes');
const userRoutes = require('./userRoutes');
const campaignRoutes = require('./campaignRoutes');
const adminRoutes = require('./adminRoutes');
const contributionRoutes = require('./contributionRoutes');
const creatorRoutes = require('./creatorRoutes');
const paymentRoutes = require('./paymentRoutes');
const withdrawalRoutes = require('./withdrawalRoutes');
const notificationRoutes = require('./notificationRoutes');
const reportRoutes = require('./reportRoutes');

const router = express.Router();

// Mount API submodule routes
router.use('/', healthRoutes);
router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/campaigns', campaignRoutes);
router.use('/admin', adminRoutes);
router.use('/contributions', contributionRoutes);
router.use('/creator', creatorRoutes);
router.use('/payments', paymentRoutes);
router.use('/withdrawals', withdrawalRoutes);
router.use('/notifications', notificationRoutes);
router.use('/reports', reportRoutes);

module.exports = router;
