/**
 * Grant complimentary Family Access to a parent (and linked children).
 *
 * Usage (from server/, with repository-root .env loaded):
 *   node scripts/grantFamilyAccess.js saira19786@hotmail.com
 *
 * Sets hasActiveSubscription + subscriptionPlan=family-access on the parent and every
 * user whose familyOwnerId points at them. Safe to re-run.
 */
import '../src/legacy/config/env.js';
import mongoose from 'mongoose';
import User from '../src/legacy/models/User.js';
import Subscription from '../src/legacy/models/Subscription.js';

const email = (process.argv[2] || '').trim().toLowerCase();
if (!email) {
  console.error('Usage: node scripts/grantFamilyAccess.js <parent-email>');
  process.exit(1);
}

const mongoUri = process.env.MONGODB_URI;
if (!mongoUri) {
  console.error('MONGODB_URI is required in the repository-root .env');
  process.exit(1);
}

async function grant(user) {
  user.hasActiveSubscription = true;
  user.subscriptionPlan = 'family-access';
  user.subscriptionSubject = null;
  user.subscriptionExpiresAt = undefined;
  await user.save();

  const existing = await Subscription.findOne({ userId: user._id, status: { $in: ['active', 'trialing'] } });
  if (!existing) {
    await Subscription.create({
      userId: user._id,
      plan: 'family-access',
      billing: 'monthly',
      status: 'active',
      currentPeriodStart: new Date(),
      currentPeriodEnd: new Date(Date.now() + 365 * 86_400_000),
      metadata: { source: 'complimentary-tester', grantedBy: 'grantFamilyAccess.js' },
    });
  }
}

async function main() {
  await mongoose.connect(mongoUri, process.env.MONGODB_DB_NAME ? { dbName: process.env.MONGODB_DB_NAME } : undefined);

  const parent = await User.findOne({ email: new RegExp(`^${email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') });
  if (!parent) {
    console.error(`No user found for ${email}`);
    await mongoose.disconnect();
    process.exit(1);
  }

  await grant(parent);
  console.log(`Granted family-access: ${parent.email} (${parent._id}) role=${parent.role}`);

  const children = await User.find({ familyOwnerId: parent._id });
  for (const child of children) {
    await grant(child);
    console.log(`  child: ${child.email} (${child._id})`);
  }
  if (children.length === 0) {
    console.log('  (no linked children via familyOwnerId yet)');
  }

  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
