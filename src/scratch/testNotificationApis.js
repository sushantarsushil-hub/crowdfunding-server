const dotenv = require('dotenv');
dotenv.config();

const connectDB = require('../config/db');
const NotificationService = require('../services/notificationService');
const authService = require('../services/authService');
const User = require('../models/User');
const Notification = require('../models/Notification');

async function testNotificationApis() {
  console.log('🧪 Starting Notification System & Trigger Events Test...');
  await connectDB();

  // Clean test data
  await User.deleteMany({ email: { $in: ['notif_sup@example.com', 'notif_cre@example.com'] } });

  // 1. Create Supporter & Creator
  const { user: supporter } = await authService.registerUser({
    name: 'Notif Supporter',
    email: 'notif_sup@example.com',
    password: 'Password123!',
    role: 'supporter',
  });

  const { user: creator } = await authService.registerUser({
    name: 'Notif Creator',
    email: 'notif_cre@example.com',
    password: 'Password123!',
    role: 'creator',
  });

  // 2. Trigger Event 1: Supporter creates contribution → Creator notified
  await NotificationService.notifyContributionPlaced({
    creatorId: creator.id,
    creatorEmail: creator.email,
    supporterName: supporter.name,
    contributionAmount: 50,
    campaignTitle: 'Water Filter Drive',
  });

  // 3. Trigger Event 2: Creator approves contribution → Supporter notified
  await NotificationService.notifyContributionApproved({
    supporterId: supporter.id,
    supporterEmail: supporter.email,
    contributionAmount: 50,
    campaignTitle: 'Water Filter Drive',
    creatorName: creator.name,
    campaignId: 'camp_123',
  });

  // 4. Trigger Event 3: Creator rejects contribution → Supporter notified
  await NotificationService.notifyContributionRejected({
    supporterId: supporter.id,
    supporterEmail: supporter.email,
    contributionAmount: 20,
    campaignTitle: 'Solar Panel Project',
    creatorName: creator.name,
  }, 'Reward out of stock');

  // 5. Trigger Event 4: Admin approves campaign → Creator notified
  await NotificationService.notifyCampaignApproved({
    _id: 'camp_123',
    creatorId: creator.id,
    creatorEmail: creator.email,
    title: 'Water Filter Drive',
  });

  // 6. Trigger Event 5: Admin rejects campaign → Creator notified
  await NotificationService.notifyCampaignRejected({
    _id: 'camp_456',
    creatorId: creator.id,
    creatorEmail: creator.email,
    title: 'Unrealistic Goal Campaign',
  }, 'Policy violation');

  // 7. Trigger Event 6: Admin approves withdrawal → Creator notified
  await NotificationService.notifyWithdrawalApproved({
    creatorId: creator.id,
    creatorEmail: creator.email,
    withdrawalCredits: 200,
    withdrawalAmount: 10,
  });

  // 8. Trigger Event 7: Admin rejects withdrawal → Creator notified
  await NotificationService.notifyWithdrawalRejected({
    creatorId: creator.id,
    creatorEmail: creator.email,
    withdrawalCredits: 500,
  }, 'Invalid bank account number');

  // 9. Verify Creator Notifications List (User Isolation + Newest First Sort)
  const creatorNotifs = await NotificationService.getUserNotifications(creator.id, { page: 1, limit: 10 });
  console.log('✅ Creator Notification Count (Expected 5):', creatorNotifs.notifications.length);
  console.log('✅ Newest Notification Type:', creatorNotifs.notifications[0].type); // WITHDRAWAL_REJECTED
  console.log('✅ Creator Notification Payload Sample:', {
    user_id: creatorNotifs.notifications[0].user_id,
    toEmail: creatorNotifs.notifications[0].toEmail,
    message: creatorNotifs.notifications[0].message,
    read: creatorNotifs.notifications[0].read,
    time: creatorNotifs.notifications[0].time,
  });

  if (creatorNotifs.notifications.length !== 5) {
    throw new Error('Creator notification count mismatch!');
  }

  // 10. Verify Supporter Notifications List (User Isolation)
  const supporterNotifs = await NotificationService.getUserNotifications(supporter.id, { page: 1, limit: 10 });
  console.log('✅ Supporter Notification Count (Expected 2):', supporterNotifs.notifications.length);
  if (supporterNotifs.notifications.length !== 2) {
    throw new Error('Supporter notification isolation mismatch!');
  }

  // 11. Test Mark Single Notification as Read
  const targetId = creatorNotifs.notifications[0].id;
  const readResult = await NotificationService.markAsRead(targetId, creator.id);
  console.log('✅ Single Mark as Read Success:', readResult.read);

  // 12. Test Mark All Notifications as Read
  await NotificationService.markAllAsRead(creator.id);
  const afterReadAll = await NotificationService.getUserNotifications(creator.id, { page: 1, limit: 10 });
  console.log('✅ Unread Count After markAllAsRead:', afterReadAll.pagination.unreadCount);
  if (afterReadAll.pagination.unreadCount !== 0) {
    throw new Error('markAllAsRead failed to set unreadCount to 0!');
  }

  console.log('🎉 Notification System & 7 Trigger Events Verification Completed Successfully!');
  process.exit(0);
}

testNotificationApis().catch((err) => {
  console.error('💥 Notification APIs Test Error:', err);
  process.exit(1);
});
