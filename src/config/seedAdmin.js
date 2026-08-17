const User = require('../models/User');

/**
 * Seeds default Admin user if no Admin exists in database.
 */
const seedAdminUser = async () => {
  try {
    const adminEmail = process.env.ADMIN_EMAIL || 'admin@crowdfunding.com';
    const adminPassword = process.env.ADMIN_PASSWORD || 'AdminPass123!';

    const existingAdmin = await User.findOne({ role: 'admin' });
    if (existingAdmin) {
      console.log(`🛡️ Admin user already exists (${existingAdmin.email})`);
      return;
    }

    const admin = new User({
      name: 'System Admin',
      email: adminEmail,
      passwordHash: adminPassword,
      role: 'admin',
      credits: 0,
      raisedCredits: 0,
      authenticationProvider: 'email',
      hasReceivedBonus: false,
    });

    await admin.save();
    console.log(`🛡️ Admin user provisioned successfully (${adminEmail})`);
  } catch (error) {
    console.error(`❌ Admin provisioning error: ${error.message}`);
  }
};

module.exports = seedAdminUser;
