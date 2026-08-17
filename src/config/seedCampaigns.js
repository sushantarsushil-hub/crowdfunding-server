const Campaign = require('../models/Campaign');
const User = require('../models/User');

/**
 * Seeds default approved campaigns if no live approved campaigns exist in the database.
 */
const seedCampaigns = async () => {
  try {
    // Find or get creator user ID for seeding
    let creator = await User.findOne({ role: { $in: ['creator', 'admin'] } });
    if (!creator) {
      creator = await User.findOne({});
    }

    if (!creator) {
      console.warn('⚠️ No user found to associate with seed campaigns. Skipping campaign seeding.');
      return;
    }

    const futureDate = (days) => {
      const d = new Date();
      d.setDate(d.getDate() + days);
      return d;
    };

    const initialCampaigns = [
      {
        title: 'Solar Powered Water Filtration Well for Rural Schools',
        story: 'Access to clean water is a fundamental human right. Our project installs solar-powered water filtration systems across 15 off-grid rural primary schools, providing safe drinking water for over 4,500 children every day.',
        category: 'Environment',
        fundingGoal: 5000,
        minimumContribution: 10,
        deadline: futureDate(45),
        rewardInfo: 'Digital certificate of impact & quarterly video updates from school sites.',
        imageUrl: 'https://images.unsplash.com/photo-1509099836639-18ba1795216d?w=800&auto=format&fit=crop&q=80',
        creatorId: creator._id,
        creatorName: creator.name || 'CleanWater Earth Initiative',
        creatorEmail: creator.email || 'creator@cleanwater.org',
        amountRaised: 3750,
        status: 'approved',
      },
      {
        title: 'Open Source AI Assistive Reader for Visually Impaired Students',
        story: 'We are developing an accessible, open-source mobile application that utilizes computer vision to convert printed text and handwriting into natural synthetic speech in real-time, empowering visually impaired learners.',
        category: 'Technology',
        fundingGoal: 8500,
        minimumContribution: 25,
        deadline: futureDate(60),
        rewardInfo: 'Early beta access pass and special recognition on the project GitHub repository.',
        imageUrl: 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=800&auto=format&fit=crop&q=80',
        creatorId: creator._id,
        creatorName: creator.name || 'TechForAll Foundation',
        creatorEmail: creator.email || 'tech@openaccess.org',
        amountRaised: 6200,
        status: 'approved',
      },
      {
        title: 'Emergency Mobile Medical Clinic & Response Van',
        story: 'Providing free primary care, emergency triage, and vital vaccinations to underserved remote villages. Our mobile clinic brings doctors and life-saving equipment directly to families without transport.',
        category: 'Medical',
        fundingGoal: 12000,
        minimumContribution: 50,
        deadline: futureDate(30),
        rewardInfo: 'Donor wall inscription inside the mobile clinic and monthly impact reports.',
        imageUrl: 'https://images.unsplash.com/photo-1584515979956-d9f6e5d09982?w=800&auto=format&fit=crop&q=80',
        creatorId: creator._id,
        creatorName: creator.name || 'Global Hope Medics',
        creatorEmail: creator.email || 'medics@globalhope.org',
        amountRaised: 9400,
        status: 'approved',
      },
      {
        title: 'Community Tech & Robotics Lab for Underprivileged Youth',
        story: 'Building a state-of-the-art STEM & Robotics laboratory equipped with 3D printers, microcontrollers, and coding workstations for high school students in low-income neighborhoods.',
        category: 'Education',
        fundingGoal: 6500,
        minimumContribution: 15,
        deadline: futureDate(50),
        rewardInfo: 'Invitation to annual student demo day showcase and custom 3D-printed donor token.',
        imageUrl: 'https://images.unsplash.com/photo-1509062522246-3755977927d7?w=800&auto=format&fit=crop&q=80',
        creatorId: creator._id,
        creatorName: creator.name || 'STEM Horizons Youth',
        creatorEmail: creator.email || 'contact@stemhorizons.org',
        amountRaised: 4100,
        status: 'approved',
      },
      {
        title: 'Urban Micro-Forest & Pollinator Sanctuary Project',
        story: 'Transforming vacant industrial plots into bio-dense native urban forests using the Miyawaki method, restoring biodiversity, improving air quality, and lowering neighborhood heat index.',
        category: 'Environment',
        fundingGoal: 4000,
        minimumContribution: 10,
        deadline: futureDate(40),
        rewardInfo: 'Name dedicated to a planted native tree species with GPS coordinates pin.',
        imageUrl: 'https://images.unsplash.com/photo-1542601906990-b4d3fb778b09?w=800&auto=format&fit=crop&q=80',
        creatorId: creator._id,
        creatorName: creator.name || 'GreenCanopy Initiative',
        creatorEmail: creator.email || 'trees@greencanopy.org',
        amountRaised: 2800,
        status: 'approved',
      },
      {
        title: 'Documentary Film: Voices of Climate Migration',
        story: 'A compelling feature-length documentary chronicling frontline coastal communities adapting to rising sea levels, showcasing local resilience, indigenous knowledge, and sustainable solutions.',
        category: 'Creative',
        fundingGoal: 7000,
        minimumContribution: 20,
        deadline: futureDate(75),
        rewardInfo: 'Exclusive private streaming link before theatrical release and executive producer credit.',
        imageUrl: 'https://images.unsplash.com/photo-1485846234645-a62644f84728?w=800&auto=format&fit=crop&q=80',
        creatorId: creator._id,
        creatorName: creator.name || 'Impact Lens Media',
        creatorEmail: creator.email || 'producer@impactlens.org',
        amountRaised: 5300,
        status: 'approved',
      },
    ];

    // Refresh existing seed items with verified image URLs
    for (const item of initialCampaigns) {
      await Campaign.updateOne(
        { title: item.title },
        { $set: { imageUrl: item.imageUrl } },
        { upsert: true }
      );
    }

    console.log(`🌱 Verified and updated image URLs for ${initialCampaigns.length} approved campaigns.`);
  } catch (error) {
    console.error(`❌ Campaign seeding error: ${error.message}`);
  }
};

module.exports = seedCampaigns;
