const dotenv = require('dotenv');
dotenv.config();

const connectDB = require('../config/db');
const campaignService = require('../services/campaignService');
const authService = require('../services/authService');
const User = require('../models/User');
const Campaign = require('../models/Campaign');

async function testSearchApis() {
  console.log('🧪 Starting Scalable Campaign Search & Filtering Test...');
  await connectDB();

  // Clean test data
  await User.deleteMany({ email: 'search_creator@example.com' });
  await Campaign.deleteMany({ title: /Solar|Community School/i });

  // 1. Create Creator
  const { user: creator } = await authService.registerUser({
    name: 'Search Creator',
    email: 'search_creator@example.com',
    password: 'Password123!',
    role: 'creator',
  });

  const futureDeadline = new Date(Date.now() + 86400000 * 30);
  const pastDeadline = new Date(Date.now() - 86400000 * 5);

  // 2. Create Test Campaigns
  const c1 = await Campaign.create({
    title: 'Solar Water Pump for Village',
    story: 'Clean water powered by solar energy.',
    category: 'Technology',
    fundingGoal: 500,
    amountRaised: 300,
    deadline: futureDeadline,
    imageUrl: 'https://images.unsplash.com/photo-1541544741938-0af808871cc0',
    creatorId: creator.id,
    creatorName: creator.name,
    creatorEmail: creator.email,
    status: 'approved',
  });

  const c2 = await Campaign.create({
    title: 'Solar Street Lights Project',
    story: 'Illuminate streets using solar panels.',
    category: 'Technology',
    fundingGoal: 1500,
    amountRaised: 1200,
    deadline: futureDeadline,
    imageUrl: 'https://images.unsplash.com/photo-1541544741938-0af808871cc0',
    creatorId: creator.id,
    creatorName: creator.name,
    creatorEmail: creator.email,
    status: 'approved',
  });

  const c3 = await Campaign.create({
    title: 'Community School Repair Drive',
    story: 'Fixing roofs for rural primary school.',
    category: 'Education',
    fundingGoal: 800,
    amountRaised: 100,
    deadline: futureDeadline,
    imageUrl: 'https://images.unsplash.com/photo-1541544741938-0af808871cc0',
    creatorId: creator.id,
    creatorName: creator.name,
    creatorEmail: creator.email,
    status: 'approved',
  });

  // Non-discoverable campaign (expired)
  await Campaign.create({
    title: 'Expired Solar Initiative',
    story: 'Old solar panel project.',
    category: 'Technology',
    fundingGoal: 1000,
    amountRaised: 0,
    deadline: pastDeadline,
    imageUrl: 'https://images.unsplash.com/photo-1541544741938-0af808871cc0',
    creatorId: creator.id,
    creatorName: creator.name,
    creatorEmail: creator.email,
    status: 'approved',
  });

  // Non-discoverable campaign (pending)
  await Campaign.create({
    title: 'Pending Solar Draft',
    story: 'Draft solar project.',
    category: 'Technology',
    fundingGoal: 1000,
    amountRaised: 0,
    deadline: futureDeadline,
    imageUrl: 'https://images.unsplash.com/photo-1541544741938-0af808871cc0',
    creatorId: creator.id,
    creatorName: creator.name,
    creatorEmail: creator.email,
    status: 'pending',
  });

  // 3. Test Search & Category Filter (/api/campaigns?search=solar&category=Technology&page=1&limit=12)
  const res1 = await campaignService.getPublicCampaigns({
    search: 'solar',
    category: 'Technology',
    page: 1,
    limit: 12,
  });

  console.log('✅ Query /api/campaigns?search=solar&category=Technology Count:', res1.data.length);
  console.log('✅ Response Pagination Payload Structure:', res1.pagination);

  if (res1.data.length !== 2 || res1.pagination.totalItems !== 2) {
    throw new Error('Search + Category filter count mismatch! Expired/Pending campaigns were erroneously returned!');
  }

  // 4. Test minGoal Filter (minGoal = 1000)
  const resMinGoal = await campaignService.getPublicCampaigns({
    minGoal: 1000,
  });

  console.log('✅ minGoal=1000 Query Count:', resMinGoal.data.length);
  if (resMinGoal.data.length !== 1 || resMinGoal.data[0].fundingGoal < 1000) {
    throw new Error('minGoal filtering failed!');
  }

  // 5. Test Sorting (highest_funded)
  const resHighest = await campaignService.getPublicCampaigns({
    search: 'solar',
    category: 'Technology',
    sort: 'highest_funded',
  });

  console.log('✅ First Item in highest_funded Sort:', resHighest.data[0].title, 'Amount:', resHighest.data[0].amountRaised);
  if (resHighest.data[0].title !== 'Solar Street Lights Project') {
    throw new Error('highest_funded sorting failed!');
  }

  // 6. Test Sorting (funding_goal)
  const resGoalSort = await campaignService.getPublicCampaigns({
    search: 'solar',
    category: 'Technology',
    sort: 'funding_goal',
  });

  console.log('✅ First Item in funding_goal Sort:', resGoalSort.data[0].title, 'Goal:', resGoalSort.data[0].fundingGoal);
  if (resGoalSort.data[0].title !== 'Solar Street Lights Project') {
    throw new Error('funding_goal sorting failed!');
  }

  console.log('🎉 Scalable Campaign Search, Filtering & Pagination Verification Completed Successfully!');
  process.exit(0);
}

testSearchApis().catch((err) => {
  console.error('💥 Campaign Search APIs Test Error:', err);
  process.exit(1);
});
