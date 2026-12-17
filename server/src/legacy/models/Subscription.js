import mongoose from 'mongoose';

const SubscriptionSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  stripeCustomerId: { type: String, index: true },
  stripeSubscriptionId: { type: String, sparse: true, unique: true },
  /** One-time licences have no subscription, so the Checkout session is what identifies them. */
  stripeCheckoutSessionId: { type: String, sparse: true, unique: true },
  
  plan: {
    type: String,
    enum: ['one-subject', 'full-access', 'family-access', 'teacher-individual', 'school-pro-teacher'],
    required: true
  },
  billing: {
    type: String,
    // `one-time` is the teacher and school licences: bought once, no renewal, no period end.
    enum: ['monthly', 'yearly', 'one-time'],
    default: 'monthly'
  },
  subject: { 
    type: String, 
    enum: ['maths', 'science', null], 
    default: null 
  },
  
  status: { 
    type: String, 
    enum: ['active', 'cancelled', 'past_due', 'trialing', 'incomplete', 'expired'], 
    default: 'incomplete' 
  },
  
  currentPeriodStart: { type: Date },
  currentPeriodEnd: { type: Date },
  cancelAtPeriodEnd: { type: Boolean, default: false },
  
  priceId: { type: String },
  amount: { type: Number },
  currency: { type: String, default: 'gbp' },
  
  familyMembers: [{
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    name: String,
    addedAt: { type: Date, default: Date.now }
  }],
  
  metadata: { type: mongoose.Schema.Types.Mixed },
}, { timestamps: true });

SubscriptionSchema.virtual('isActive').get(function() {
  return this.status === 'active' || this.status === 'trialing';
});

SubscriptionSchema.methods.hasAccessToSubject = function(subject) {
  if (this.status !== 'active' && this.status !== 'trialing') return false;
  if (this.plan === 'full-access' || this.plan === 'family-access') return true;
  if (this.plan === 'one-subject') return this.subject === subject;
  return false;
};

SubscriptionSchema.index({ userId: 1, status: 1 });

export default mongoose.model('Subscription', SubscriptionSchema);
