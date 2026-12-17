import { randomBytes } from 'node:crypto';
import { AppError } from '../../core/errors/index.js';
import SkillProgress from '../../legacy/models/SkillProgress.js';
import User from '../../legacy/models/User.js';
import { gameXpOf } from '../../core/xp/index.js';
import { DEFAULT_REWARDS, UNLOCK_EXAMPLE, type RewardDefinition } from './catalogue.js';
import { assertClaimEligibility } from './eligibility.js';
import { buildGrant, type RewardGrantDto } from './grants.js';
import { Reward, RewardAudit, RewardClaim, type ClaimDoc, type RewardDoc } from './model.js';

export type RewardView = RewardDefinition & {
  status: 'locked' | 'unlocked' | 'claimed' | 'expired' | 'disabled';
  earnedXp: number;
  remainingXp: number;
  percent: number;
};

export type ClaimDto = {
  id: string;
  rewardId: string;
  studentId: string;
  code?: string;
  status: 'claimed' | 'redeemed' | 'expired';
  claimedAt: string;
  expiresAt?: string;
  redeemedAt?: string;
  grant?: RewardGrantDto;
};

function toDefinition(doc: RewardDoc): RewardDefinition {
  return {
    id: doc._key,
    title: doc.title,
    description: doc.description,
    type: doc.type as RewardDefinition['type'],
    requiredXp: doc.requiredXp,
    enabled: doc.enabled,
    featured: doc.featured || undefined,
    discountPercent: doc.discountPercent ?? undefined,
    expiryDays: doc.expiryDays ?? undefined,
    dailyLimit: doc.dailyLimit ?? undefined,
    servicePath: doc.servicePath || undefined,
    eligibility: {
      firstTopic: doc.eligibility?.firstTopic ?? undefined,
      perfectQuizzes: doc.eligibility?.perfectQuizzes ?? undefined,
      guardianApproval: doc.eligibility?.guardianApproval ?? undefined,
      eligibleServices: doc.eligibility?.eligibleServices?.length
        ? [...doc.eligibility.eligibleServices]
        : undefined,
      minAccountAgeDays: doc.eligibility?.minAccountAgeDays ?? undefined,
      stackable: doc.eligibility?.stackable ?? undefined,
    },
  };
}

function toClaim(doc: ClaimDoc): ClaimDto {
  const stored = doc.grant;
  const grant: RewardGrantDto | undefined = stored
    ? {
        rewardId: doc.rewardId,
        type: stored.type as RewardDefinition['type'],
        assetKey: stored.assetKey,
        label: stored.label,
        code: doc.code || undefined,
      }
    : undefined;
  return {
    id: doc._id.toString(),
    rewardId: doc.rewardId,
    studentId: doc.studentId,
    code: doc.code || undefined,
    status: doc.status as ClaimDto['status'],
    claimedAt: new Date(doc.claimedAt).toISOString(),
    expiresAt: doc.expiresAt ? new Date(doc.expiresAt).toISOString() : undefined,
    redeemedAt: doc.redeemedAt ? new Date(doc.redeemedAt).toISOString() : undefined,
    grant,
  };
}

/** Lean `User.rewardGrants` rows — Mongoose subdocuments have no string index signature. */
type StoredUserGrant = {
  rewardId?: unknown;
  type?: unknown;
  assetKey?: unknown;
  code?: unknown;
  label?: unknown;
};

function grantDtosFromUser(user: { rewardGrants?: StoredUserGrant[] | null } | null): RewardGrantDto[] {
  const rows = user?.rewardGrants;
  if (!Array.isArray(rows)) return [];
  return rows.map((row) => ({
    rewardId: String(row.rewardId),
    type: row.type as RewardDefinition['type'],
    assetKey: String(row.assetKey),
    label: String(row.label || row.rewardId),
    code: row.code ? String(row.code) : undefined,
  }));
}

async function persistUserGrant(studentId: string, grant: RewardGrantDto): Promise<void> {
  await User.findByIdAndUpdate(studentId, {
    $push: {
      rewardGrants: {
        rewardId: grant.rewardId,
        type: grant.type,
        assetKey: grant.assetKey,
        code: grant.code,
        label: grant.label,
        grantedAt: new Date(),
      },
    },
  });
}

export async function ensureSeeded(): Promise<void> {
  const count = await Reward.countDocuments();
  if (count > 0) return;
  await Reward.insertMany(
    DEFAULT_REWARDS.map((item) => ({
      _key: item.id,
      title: item.title,
      description: item.description,
      type: item.type,
      requiredXp: item.requiredXp,
      enabled: item.enabled,
      featured: item.featured ?? false,
      discountPercent: item.discountPercent,
      expiryDays: item.expiryDays,
      dailyLimit: item.dailyLimit,
      servicePath: item.servicePath,
      eligibility: item.eligibility ?? {},
    })),
  );
}

export async function listDefinitions(): Promise<RewardDefinition[]> {
  await ensureSeeded();
  const rows = await Reward.find().sort({ requiredXp: 1, title: 1 });
  return rows.map((row) => toDefinition(row as RewardDoc));
}

export async function saveDefinition(id: string, input: RewardDefinition, adminId?: string): Promise<RewardDefinition> {
  await ensureSeeded();
  const next = { ...input, id };
  const doc = await Reward.findOneAndUpdate(
    { _key: id },
    {
      $set: {
        _key: id,
        title: next.title,
        description: next.description,
        type: next.type,
        requiredXp: next.requiredXp,
        enabled: next.enabled,
        featured: next.featured ?? false,
        discountPercent: next.discountPercent,
        expiryDays: next.expiryDays,
        dailyLimit: next.dailyLimit,
        servicePath: next.servicePath,
        eligibility: next.eligibility ?? {},
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
  await RewardAudit.create({
    at: new Date(),
    adminId,
    rewardId: id,
    action: 'admin_update',
    details: { enabled: next.enabled, requiredXp: next.requiredXp, title: next.title },
  });
  return toDefinition(doc as RewardDoc);
}

export async function listAudit(limit = 50) {
  const rows = await RewardAudit.find().sort({ at: -1 }).limit(limit).lean();
  return rows.map((row) => ({
    id: String(row._id),
    at: new Date(row.at).toISOString(),
    studentId: row.studentId || undefined,
    adminId: row.adminId || undefined,
    rewardId: row.rewardId,
    action: row.action,
    details: (row.details as Record<string, unknown>) || {},
  }));
}

export async function totalXpFor(userId: string): Promise<number> {
  const progress = await SkillProgress.find({ userId }).select('points').lean();
  // Game XP counts towards rewards like any other XP (#993).
  return progress.reduce((sum, row) => sum + (Number(row.points) || 0), 0) + (await gameXpOf(userId));
}

function viewFor(reward: RewardDefinition, totalXp: number, claims: ClaimDto[], now = new Date()): RewardView {
  const earned = Math.max(0, Math.floor(totalXp));
  const required = Math.max(0, Math.floor(reward.requiredXp));
  const remaining = Math.max(0, required - earned);
  const percent = required === 0 ? 100 : Math.min(100, (earned / required) * 100);
  const claim = claims.find((item) => item.rewardId === reward.id);
  let status: RewardView['status'] = 'locked';
  if (!reward.enabled) status = 'disabled';
  else if (claim?.status === 'expired' || (claim?.expiresAt && new Date(claim.expiresAt) < now)) status = 'expired';
  else if (claim) status = 'claimed';
  else if (earned >= required) status = 'unlocked';
  return { ...reward, status, earnedXp: earned, remainingXp: remaining, percent };
}

export async function centreFor(studentId: string) {
  const [rewards, claims, totalXp, user] = await Promise.all([
    listDefinitions(),
    RewardClaim.find({ studentId }).lean(),
    totalXpFor(studentId),
    User.findById(studentId).select('rewardGrants').lean(),
  ]);
  const claimDtos = claims.map((row) => toClaim(row as ClaimDoc));
  return {
    studentId,
    totalXp,
    grants: grantDtosFromUser(user),
    rewards: rewards
      .filter((reward) => reward.enabled)
      .map((reward) => viewFor(reward, totalXp, claimDtos))
      .sort((a, b) => a.requiredXp - b.requiredXp || a.title.localeCompare(b.title)),
    history: claimDtos.filter((item) => item.studentId === studentId),
  };
}

function issueCode(reward: RewardDefinition): string | undefined {
  if (reward.type !== 'tuition_discount' && reward.type !== 'free_session') return undefined;
  const token = randomBytes(3).toString('hex').toUpperCase();
  return `RL-${reward.id.toUpperCase()}-${token}`;
}

export async function claimReward(studentId: string, rewardId: string) {
  await ensureSeeded();
  const rewardDoc = await Reward.findOne({ _key: rewardId });
  if (!rewardDoc || !rewardDoc.enabled) {
    throw new AppError('REWARDS_NOT_FOUND', 404, 'Reward is not available.');
  }
  const reward = toDefinition(rewardDoc as RewardDoc);
  const totalXp = await totalXpFor(studentId);
  if (totalXp < reward.requiredXp) {
    throw new AppError('REWARDS_NOT_ELIGIBLE', 409, 'XP milestone has not been reached.');
  }
  await assertClaimEligibility(studentId, reward);

  const existing = await RewardClaim.findOne({
    studentId,
    rewardId,
    status: { $ne: 'expired' },
  });
  if (existing) {
    throw new AppError('REWARDS_ALREADY_CLAIMED', 409, 'This reward was already claimed.');
  }

  const now = new Date();
  const expiresAt = reward.expiryDays
    ? new Date(now.getTime() + reward.expiryDays * 24 * 60 * 60 * 1000)
    : undefined;
  const code = issueCode(reward);

  const grant = buildGrant(reward, code);

  let claim: ClaimDoc;
  try {
    claim = (await RewardClaim.create({
      rewardId,
      studentId,
      code,
      status: 'claimed',
      claimedAt: now,
      expiresAt,
      grant: { type: grant.type, assetKey: grant.assetKey, label: grant.label },
    })) as ClaimDoc;
  } catch (err) {
    const codeName = (err as { code?: number }).code;
    if (codeName === 11000) {
      throw new AppError('REWARDS_ALREADY_CLAIMED', 409, 'This reward was already claimed.');
    }
    throw err;
  }

  await persistUserGrant(studentId, grant);

  await RewardAudit.create({
    at: now,
    studentId,
    rewardId,
    action: 'claim',
    details: { codeIssued: Boolean(code), totalXp, assetKey: grant.assetKey },
  });

  const claimDto = toClaim(claim);
  return {
    claim: claimDto,
    grant,
    reward: viewFor(reward, totalXp, [claimDto]),
    totalXp,
  };
}

export function unlockExample() {
  return UNLOCK_EXAMPLE;
}
