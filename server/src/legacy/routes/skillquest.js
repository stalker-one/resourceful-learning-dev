import express from 'express';
import Skill from '../models/Skill.js';
import SkillProgress from '../models/SkillProgress.js';
import Grade from '../models/Grade.js';
import SchoolSubject from '../models/SchoolSubject.js';
import Unit from '../models/Unit.js';
import Topic from '../models/Topic.js';
import Quiz from '../models/Quiz.js';
import Resource from '../models/Resource.js';
import mongoose from 'mongoose';
import User from '../models/User.js';
import { requireStudentAccount, studentAuth } from '../middleware/studentAuth.js';
import { STATUS_POINTS } from '../utils/skillPoints.js';
import { canonicalQuizSubject } from '../utils/canonicalSubject.js';
import { refuseWrongSubject } from '../../core/entitlements/refuse.js';
import { requireSubscription } from '../../core/entitlements/subscription.js';
import { isFeatureOn } from '../../core/features/index.js';
import { gameXpByUser, gameXpOf } from '../../core/xp/index.js';

const router = express.Router();

// Fallback subjects/units if DB empty
const SUBJECT_UNITS_FALLBACK = {
  maths: ['Numbers', 'Algebra'],
  english: ['Grammar', 'Comprehension'],
  science: ['Biology', 'Chemistry'],
};

const STATUS_EMOJI = {
  not_started: '🕳️',
  learning: '📘',
  stronger: '💪',
  champion: '👑',
};


/** Match Resource.subject enum (maths | english | science) from any subject key/name. */
const canonicalResourceSubject = canonicalQuizSubject;

// GET /api/skillquest/subjects?gradeId=
router.get('/subjects', async (req, res) => {
  try {
    const gradeId = req.query.gradeId || '';
    const subjQuery = gradeId ? { gradeId } : {};
    const subjects = await SchoolSubject.find(subjQuery).sort({ createdAt: 1 }).lean();
    const units = await Unit.find(gradeId ? { gradeId } : {}).sort({ createdAt: 1 }).lean();
    if (!subjects.length && !units.length) {
      return res.json({ subjects: Object.keys(SUBJECT_UNITS_FALLBACK).map(s => ({ key: s, units: SUBJECT_UNITS_FALLBACK[s] })) });
    }
    // Map subjectId -> key for unit grouping
    const keyById = new Map(subjects.map(s => [s._id.toString(), String(s.key || (s.name || '')).toLowerCase()]));
    // Group units by subject key (combines across duplicate subject docs)
    const unitsByKey = new Map();
    units.forEach(u => {
      const sid = (u.subjectId || '').toString();
      const skey = keyById.get(sid);
      if (!skey) return;
      const list = unitsByKey.get(skey) || [];
      list.push({ id: u._id.toString(), name: u.name });
      unitsByKey.set(skey, list);
    });
    // Deduplicate subjects by key, keeping earliest-created doc for each key
    const seen = new Set();
    const uniqueSubjects = [];
    subjects.forEach(s => {
      const skey = String(s.key || (s.name || '')).toLowerCase();
      if (seen.has(skey)) return;
      seen.add(skey);
      uniqueSubjects.push(s);
    });
    const payload = uniqueSubjects.map(s => {
      const skey = String(s.key || (s.name || '')).toLowerCase();
      const unitList = unitsByKey.get(skey) || [];
      return {
        id: s._id.toString(),
        key: skey,
        name: s.name,
        imageUrl: s.imageUrl || '',
        units: unitList.map(u => u.name),
        unitObjs: unitList,
      };
    });
    res.json({ subjects: payload });
  } catch (err) {
    res.status(500).json({ message: 'subjects error', error: err.message });
  }
});

router.get('/skills', studentAuth, async (req, res) => {
  try {
    const { unitId, subject, unit } = req.query;
    const userId = req.student.id;

    // If IDs provided, return topics as skill blocks for the unit
    if (unitId) {
      const topics = await Topic.find({ unitId }).sort({ createdAt: 1 }).lean();
      const progress = await SkillProgress.find({ userId, skillId: { $in: topics.map(t => t._id) } }).lean();
      const progressMap = new Map(progress.map(p => [p.skillId.toString(), p]));
      const rows = topics.map(t => {
        const p = progressMap.get(t._id.toString());
        const status = p?.status || 'not_started';
        return {
          id: t._id.toString(),
          key: t.key,
          name: t.name,
          emoji: STATUS_EMOJI[status],
          status,
          points: p?.points || 0,
          trophyImageUrl: t.trophyImageUrl || '',
          resources: {
            videoUrl: t.videoUrl || '',
            videos: Array.isArray(t.resources?.videos) ? t.resources.videos : [],
            worksheets: Array.isArray(t.resources?.worksheets) ? t.resources.worksheets : [],
          },
        };
      });
      return res.json({ skills: rows });
    }

    // Fallback: use legacy skills collection by subject/unit name
    if (!subject || !unit) return res.status(400).json({ message: 'subject/unit or unitId required' });
    const skills = await Skill.find({ subject, unit }).sort({ order: 1 }).lean();
    const progress = await SkillProgress.find({ userId, skillId: { $in: skills.map(s => s._id) } }).lean();
    const progressMap = new Map(progress.map(p => [p.skillId.toString(), p]));
    const rows = skills.map(s => {
      const p = progressMap.get(s._id.toString());
      const status = p?.status || 'not_started';
      return {
        id: s._id.toString(),
        key: s.key,
        name: s.name,
        emoji: STATUS_EMOJI[status],
        status,
        points: p?.points || 0,
        resources: s.resources || {},
      };
    });
    res.json({ skills: rows });
  } catch (err) {
    res.status(500).json({ message: 'skills error', error: err.message });
  }
});

// POST /api/skillquest/progress { skillId, status }
router.post('/progress', studentAuth, requireStudentAccount, async (req, res) => {
  try {
    const { skillId, status } = req.body;
    if (!skillId || !status) return res.status(400).json({ message: 'skillId and status required' });
    if (!Object.hasOwn(STATUS_POINTS, status)) return res.status(400).json({ message: 'invalid status' });

    // Ensure the referenced skill/topic exists to prevent arbitrary ID updates
    const isSkill = await Skill.exists({ _id: skillId });
    const isTopic = await Topic.exists({ _id: skillId });
    if (!isSkill && !isTopic) {
      return res.status(404).json({ message: 'skill/topic not found' });
    }

    const userId = req.student.id;
    const points = STATUS_POINTS[status];
    const doc = await SkillProgress.findOneAndUpdate(
      { userId, skillId },
      { $set: { status, points } },
      { upsert: true, new: true }
    );
    res.json({ success: true, progress: { id: doc._id, skillId: doc.skillId, status: doc.status, points: doc.points } });
  } catch (err) {
    res.status(500).json({ message: 'progress error', error: err.message });
  }
});

// GET /api/skillquest/summary
router.get('/summary', studentAuth, requireStudentAccount, async (req, res) => {
  try {
    const userId = req.student.id;
    const progress = await SkillProgress.find({ userId }).lean();
    // Game XP counts in the same total (#993).
    const totalEarned = progress.reduce((sum, p) => sum + (p.points || 0), 0) + (await gameXpOf(userId));

    // Compute potential based on Topics count if available, otherwise fall back to Skills
    const [topicCount, skillCount] = await Promise.all([
      Topic.countDocuments({}),
      Skill.countDocuments({}),
    ]);
    const potentialBase = topicCount > 0 ? topicCount : skillCount;
    const potential = potentialBase * STATUS_POINTS.champion;

    res.json({ totalPoints: totalEarned, potentialPoints: potential });
  } catch (err) {
    res.status(500).json({ message: 'summary error', error: err.message });
  }
});

function startOfWeekUtc() {
  const now = new Date();
  const day = now.getUTCDay();
  const diff = day === 0 ? -6 : 1 - day;
  const monday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + diff));
  monday.setUTCHours(0, 0, 0, 0);
  return monday;
}

// GET /api/skillquest/leaderboard
router.get('/leaderboard', studentAuth, requireStudentAccount, async (req, res) => {
  try {
    const meId = String(req.student.id);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 100);
    const weekStart = startOfWeekUtc();

    const [skillRows, weekRows, gameAllTime, gameWeek] = await Promise.all([
      SkillProgress.aggregate([
        { $group: { _id: '$userId', pointsAllTime: { $sum: '$points' } } },
      ]),
      SkillProgress.aggregate([
        { $match: { updatedAt: { $gte: weekStart } } },
        { $group: { _id: '$userId', pointsWeek: { $sum: '$points' } } },
      ]),
      gameXpByUser(),
      gameXpByUser(undefined, weekStart),
    ]);

    // Game XP counts in the same totals (#993); a student with only game XP is on the board too.
    const allTimeMap = new Map(skillRows.map((r) => [String(r._id), r.pointsAllTime || 0]));
    for (const [uid, xp] of gameAllTime) allTimeMap.set(uid, (allTimeMap.get(uid) || 0) + xp);
    const allTimeRows = [...allTimeMap].map(([uid, pointsAllTime]) => ({ _id: uid, pointsAllTime }));
    const weekMap = new Map(weekRows.map((r) => [String(r._id), r.pointsWeek || 0]));
    for (const [uid, xp] of gameWeek) weekMap.set(uid, (weekMap.get(uid) || 0) + xp);
    const userIds = [...new Set(allTimeRows.map((r) => r._id))];

    // Test accounts made for the game integration never appear on a leaderboard (#993).
    const users = userIds.length
      ? await User.find({ _id: { $in: userIds }, role: 'student', isTestAccount: { $ne: true } })
          .select('name createdAt')
          .lean()
      : [];
    const userMap = new Map(users.map((u) => [String(u._id), u]));

    const Settings = mongoose.models.LeaderboardSettings;
    const hiddenAll = Settings
      ? new Set(
          (await Settings.find({ 'privacy.all': false }).select('userId').lean()).map((row) => String(row.userId)),
        )
      : new Set();

    const students = allTimeRows
      .filter((r) => userMap.has(String(r._id)))
      .filter((r) => !hiddenAll.has(String(r._id)) || String(r._id) === meId)
      .map((r) => {
        const uid = String(r._id);
        const u = userMap.get(uid);
        const pointsAllTime = r.pointsAllTime || 0;
        const pointsWeek = weekMap.get(uid) || 0;
        return {
          userId: uid,
          name: u?.name || 'Student',
          pointsAllTime,
          pointsWeek,
          points: pointsAllTime,
          trophiesWeek: Math.max(0, Math.floor(pointsWeek / 25)),
          trophiesAllTime: Math.max(0, Math.floor(pointsAllTime / 80)),
        };
      })
      .sort((a, b) => b.pointsAllTime - a.pointsAllTime || String(a.name).localeCompare(String(b.name)));

    const withRank = students.map((r, i) => ({ ...r, rank: i + 1 }));
    const top = withRank.slice(0, limit);

    let me = withRank.find((r) => r.userId === meId) || null;
    // Only students belong on the board. Parents / teachers must not get a synthesised "me" row (#426, #430).
    if (!me) {
      const caller = await User.findById(meId).select('role name').lean();
      if (caller?.role === 'student') {
        const myProgress = await SkillProgress.find({ userId: meId }).lean();
        const pointsAllTime = myProgress.reduce((sum, p) => sum + (p.points || 0), 0) + (await gameXpOf(meId));
        const pointsWeek =
          myProgress
            .filter((p) => p.updatedAt && new Date(p.updatedAt) >= weekStart)
            .reduce((sum, p) => sum + (p.points || 0), 0) + (await gameXpOf(meId, weekStart));
        me = {
          userId: meId,
          name: caller.name || req.student.name || '',
          pointsAllTime,
          pointsWeek,
          points: pointsAllTime,
          trophiesWeek: Math.max(0, Math.floor(pointsWeek / 25)),
          trophiesAllTime: Math.max(0, Math.floor(pointsAllTime / 80)),
          rank: withRank.length + 1,
        };
      }
    }

    res.json({ top, students: withRank, me, totalStudents: withRank.length });
  } catch (err) {
    res.status(500).json({ message: 'leaderboard error', error: err.message });
  }
});

// GET /api/skillquest/quiz?unitId=
router.get('/quiz', studentAuth, requireSubscription(), async (req, res) => {
  try {
    const { unitId } = req.query;
    if (!unitId) return res.status(400).json({ message: 'unitId required' });
    const unit = await Unit.findById(unitId).lean();
    if (!unit) return res.status(404).json({ message: 'Unit not found' });
    const subject = await SchoolSubject.findById(unit.subjectId).lean();
    const subjectKey = String(subject?.key || (subject?.name || '')).toLowerCase();
    if (await refuseWrongSubject(req, res, subjectKey)) return undefined;
    // Try to match by unit name first, then fall back to unit key
    let quiz = await Quiz.findOne({ subject: subjectKey, unit: unit.name }).lean();
    if (!quiz && unit.key) {
      quiz = await Quiz.findOne({ subject: subjectKey, unit: unit.key }).lean();
    }
    if (!quiz) return res.status(404).json({ message: 'Quiz not found for this unit' });
    res.json({ id: quiz._id.toString(), title: quiz.title, unit: unit.name, subject: subjectKey });
  } catch (err) {
    res.status(500).json({ message: 'quiz lookup error', error: err.message });
  }
});

router.get('/topic/:id', studentAuth, requireSubscription(), async (req, res) => {
  try {
    const topicId = req.params.id;
    const topic = await Topic.findById(topicId).lean();
    if (!topic) return res.status(404).json({ message: 'Topic not found' });
    const [unit, subject] = await Promise.all([
      Unit.findById(topic.unitId).lean(),
      SchoolSubject.findById(topic.subjectId).lean(),
    ]);
    const subjectKey = canonicalResourceSubject(subject?.key || subject?.name || '');
    // A One Subject plan is bought for a subject, and Skill Quest is the content it buys (#562).
    if (await refuseWrongSubject(req, res, subjectKey)) return undefined;
    const topicTag = `topic:${topic._id.toString()}`;
    // Topic tag is authoritative; do not filter by subject key (admin may store "science"
    // while SchoolSubject.key is e.g. "science-chemistry").
    const rows = await Resource.find({
      isPublic: true,
      tags: { $in: [topicTag] },
    }).sort({ createdAt: -1 }).lean();
    const resources = (rows || []).map(r => ({
      id: r._id.toString(),
      title: r.title,
      type: r.type,
      url: r.url,
      format: r.format,
      unit: r.unit || '',
      subject: r.subject || '',
      rating: typeof r.rating === 'number' ? r.rating : null,
      imageUrl: r.imageUrl || '',
      tags: Array.isArray(r.tags) ? r.tags : [],
    }));
    const quiz = await Quiz.findOne({ topicId: topic._id }).lean();
    // A generated quiz means every topic has one, so the button no longer depends on an admin
    // having typed questions for this topic. Where an admin quiz exists the id stays theirs, so
    // links and bookmarks keep working; the questions come from the generator either way (#638).
    const quizEntry = quiz
      ? { id: quiz._id.toString(), title: quiz.title }
      : isFeatureOn('skill-quest-quiz')
        ? { id: topic._id.toString(), title: `${topic.name} quiz`, generated: true }
        : null;
    const grade = topic.gradeId ? await Grade.findById(topic.gradeId).lean() : null;
    res.json({
      id: topic._id.toString(),
      name: topic.name,
      key: topic.key,
      gradeId: topic.gradeId ? topic.gradeId.toString() : '',
      grade: grade ? { id: grade._id.toString(), name: grade.name } : null,
      videoUrl: topic.videoUrl || '',
      overviewImageUrl: topic.overviewImageUrl || '',
      resources: {
        videos: Array.isArray(topic.resources?.videos) ? topic.resources.videos : [],
        worksheets: Array.isArray(topic.resources?.worksheets) ? topic.resources.worksheets : [],
      },
      subject: subjectKey,
      subjectId: subject?._id ? subject._id.toString() : (topic.subjectId ? topic.subjectId.toString() : ''),
      subjectKey: subject?.key || subjectKey,
      unit: unit ? { id: unit._id.toString(), name: unit.name, key: unit.key } : null,
      extraResources: resources,
      quiz: quizEntry,
    });
  } catch (err) {
    res.status(500).json({ message: 'topic detail error', error: err.message });
  }
});

export default router;
