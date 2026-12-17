import '../src/legacy/config/env.js';

function requireVar(name) {
  const value = process.env[name];
  if (!value) {
    console.error(`${name} is required. Set it in the repository-root .env (see .env.example).`);
    process.exit(1);
  }
  return value;
}

function optionalPair(emailName, passwordName) {
  const email = process.env[emailName];
  const password = process.env[passwordName];
  if (!email && !password) {
    return null;
  }
  if (!email || !password) {
    console.error(`${emailName} and ${passwordName} must both be set, or both omitted.`);
    process.exit(1);
  }
  return { email, password };
}

async function createUserIfMissing(User, bcrypt, { email, password, fields }) {
  const existing = await User.findOne({ email });
  if (existing) {
    console.log(`User already exists, password unchanged: ${email}`);
    return existing;
  }
  const password_hash = await bcrypt.hash(password, 10);
  const user = await User.create({ email, password_hash, ...fields });
  console.log(`Created user: ${email}`);
  return user;
}

async function seedSampleContentIfEmpty(Skill, Quiz) {
  const existingSkills = await Skill.countDocuments({});
  if (existingSkills > 0) {
    console.log('Sample skills already present, skipping content seed');
    return;
  }

  const quiz = await Quiz.create({
    title: 'Maths — Fractions Basics',
    subject: 'maths',
    unit: 'Numbers',
    questions: [
      { text: 'Simplify 4/8', choices: ['1/2', '2/4', '4/8'], correctIndex: 0 },
      { text: 'Which is greater?', choices: ['3/4', '2/3', '1/2'], correctIndex: 0 },
      { text: 'Convert 0.5 to fraction', choices: ['1/2', '2/3', '5/10'], correctIndex: 0 },
    ],
    passThresholdPct: 70,
  });

  await Skill.insertMany([
    {
      subject: 'maths',
      unit: 'Numbers',
      key: 'fractions-basics',
      name: 'Fractions basics',
      resources: { quizId: quiz._id },
      order: 0,
    },
  ]);
  console.log('Seeded sample skills and quiz');
}

async function ensureSiteSettings(SiteSettings) {
  await SiteSettings.findOneAndUpdate(
    { key: 'global' },
    { $setOnInsert: { key: 'global', comingSoonBannerEnabled: false, maintenanceBannerEnabled: false } },
    { upsert: true },
  );
  console.log('Ensured site settings document');
}

async function main() {
  const adminEmail = requireVar('BOOTSTRAP_ADMIN_EMAIL');
  const adminPassword = requireVar('BOOTSTRAP_ADMIN_PASSWORD');
  const owner = optionalPair('BOOTSTRAP_OWNER_EMAIL', 'BOOTSTRAP_OWNER_PASSWORD');
  const mongoUri = requireVar('MONGODB_URI');

  const [
    { default: mongoose },
    { default: bcrypt },
    { default: User },
    { default: Quiz },
    { default: Skill },
    { default: SiteSettings },
  ] = await Promise.all([
    import('mongoose'),
    import('bcryptjs'),
    import('../src/legacy/models/User.js'),
    import('../src/legacy/models/Quiz.js'),
    import('../src/legacy/models/Skill.js'),
    import('../src/legacy/models/SiteSettings.js'),
  ]);

  await mongoose.connect(mongoUri);

  await createUserIfMissing(User, bcrypt, {
    email: adminEmail,
    password: adminPassword,
    fields: { name: 'Admin', role: 'admin' },
  });

  if (owner) {
    await createUserIfMissing(User, bcrypt, {
      email: owner.email,
      password: owner.password,
      fields: {
        name: 'Owner',
        role: 'student',
        isOwner: true,
        hasActiveSubscription: true,
        subscriptionPlan: 'full-access',
      },
    });
  }

  await seedSampleContentIfEmpty(Skill, Quiz);
  await ensureSiteSettings(SiteSettings);

  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
