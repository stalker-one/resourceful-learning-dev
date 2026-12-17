import express from 'express';
import mongoose from 'mongoose';
import { apiKeyAuth } from '../middleware/apiKeyAuth.js';
import Grade from '../models/Grade.js';
import SchoolSubject from '../models/SchoolSubject.js';
import Unit from '../models/Unit.js';
import Topic from '../models/Topic.js';
import Resource from '../models/Resource.js';
import Quiz from '../models/Quiz.js';
import { log } from '../../core/logger/index.js';

const router = express.Router();

const isObjectId = (s) => mongoose.Types.ObjectId.isValid(String(s || ''));
const slugify = (s) => String(s || '').trim().toLowerCase().replace(/\s+/g, '-');
const ciExact = (s) => {
  const escaped = String(s || '').trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`^${escaped}$`, 'i');
};

async function resolveGrade(input) {
  if (!input) return null;
  if (isObjectId(input)) {
    const direct = await Grade.findById(input).lean();
    if (direct) return direct;
  }
  const byKey = await Grade.findOne({ key: slugify(input) }).lean();
  if (byKey) return byKey;
  return Grade.findOne({ name: ciExact(input) }).lean();
}

async function resolveSubject(gradeId, input) {
  if (!input) return null;
  const base = { gradeId };
  if (isObjectId(input)) {
    const direct = await SchoolSubject.findOne({ ...base, _id: input }).lean();
    if (direct) return direct;
  }
  const byKey = await SchoolSubject.findOne({ ...base, key: slugify(input) }).lean();
  if (byKey) return byKey;
  return SchoolSubject.findOne({ ...base, name: ciExact(input) }).lean();
}

async function resolveUnit(gradeId, subjectId, input) {
  if (!input) return null;
  const base = { gradeId, subjectId };
  if (isObjectId(input)) {
    const direct = await Unit.findOne({ ...base, _id: input }).lean();
    if (direct) return direct;
  }
  const byKey = await Unit.findOne({ ...base, key: slugify(input) }).lean();
  if (byKey) return byKey;
  return Unit.findOne({ ...base, name: ciExact(input) }).lean();
}

async function resolveTopic({ gradeId, subjectId, unitId, input }) {
  if (!input) return null;
  const base = { gradeId, subjectId };
  if (unitId) base.unitId = unitId;
  if (isObjectId(input)) {
    const direct = await Topic.findOne({ ...base, _id: input }).lean();
    if (direct) return direct;
  }
  const byKey = await Topic.findOne({ ...base, key: slugify(input) }).lean();
  if (byKey) return byKey;
  return Topic.findOne({ ...base, name: ciExact(input) }).lean();
}

function categoriseResources(rows = []) {
  const buckets = {
    googleSlides: [],
    worksheets: [],
    videos: [],
    pastPapers: [],
    other: [],
  };
  rows.forEach((r) => {
    const item = {
      id: r._id?.toString(),
      title: r.title || '',
      url: r.url || '',
      type: r.type || 'other',
      format: r.format || '',
      tags: Array.isArray(r.tags) ? r.tags : [],
      rating: typeof r.rating === 'number' ? r.rating : null,
      imageUrl: r.imageUrl || '',
    };
    switch (r.type) {
      case 'google_slide':
        buckets.googleSlides.push(item);
        break;
      case 'worksheet':
        buckets.worksheets.push(item);
        break;
      case 'video':
      case 'youtube_video':
        buckets.videos.push(item);
        break;
      case 'past_paper':
        buckets.pastPapers.push(item);
        break;
      default:
        buckets.other.push(item);
    }
  });
  return buckets;
}

/**
 * GET /api/v1/study-materials
 *
 * Query params (all required unless noted):
 *   year     – Grade key (e.g. "year-1"), name ("Year 1") or Mongo id
 *   subject  – Subject key, name or id (scoped to the given year)
 *   topic    – Topic key, name or id (scoped to year + subject, and unit if provided)
 *   unit     – Optional unit key/name/id to disambiguate when topic names collide
 *
 * Auth: send the API key in the `x-api-key` header (or `Authorization: Bearer <key>`).
 *       The key must have the `study-materials:read` scope.
 */
router.get('/study-materials', apiKeyAuth('study-materials:read'), async (req, res) => {
  try {
    const { year, subject, topic, unit } = req.query;
    if (!year || !subject || !topic) {
      return res.status(400).json({
        message: 'Missing required query params: year, subject, topic',
        example: '/api/v1/study-materials?year=year-1&subject=maths&topic=numbers-1',
      });
    }

    const grade = await resolveGrade(year);
    if (!grade) return res.status(404).json({ message: `Year not found: ${year}` });

    const subjectDoc = await resolveSubject(grade._id, subject);
    if (!subjectDoc) {
      return res.status(404).json({ message: `Subject "${subject}" not found in ${grade.name}` });
    }

    let unitDoc = null;
    if (unit) {
      unitDoc = await resolveUnit(grade._id, subjectDoc._id, unit);
      if (!unitDoc) {
        return res.status(404).json({ message: `Unit "${unit}" not found` });
      }
    }

    const topicDoc = await resolveTopic({
      gradeId: grade._id,
      subjectId: subjectDoc._id,
      unitId: unitDoc?._id,
      input: topic,
    });
    if (!topicDoc) return res.status(404).json({ message: `Topic "${topic}" not found` });

    if (!unitDoc && topicDoc.unitId) {
      unitDoc = await Unit.findById(topicDoc.unitId).lean();
    }

    const topicTag = `topic:${topicDoc._id.toString()}`;
    const resourceRows = await Resource.find({
      isPublic: true,
      tags: { $in: [topicTag] },
    }).sort({ createdAt: -1 }).lean();

    const materials = categoriseResources(resourceRows);

    // Merge admin-curated inline worksheets/videos saved on the topic itself
    (topicDoc.resources?.worksheets || []).forEach((w) => {
      if (w?.url) {
        materials.worksheets.push({
          id: null,
          title: w.title || 'Worksheet',
          url: w.url,
          type: 'worksheet',
          format: '',
          tags: [],
          rating: null,
          imageUrl: '',
        });
      }
    });
    (topicDoc.resources?.videos || []).forEach((v) => {
      if (v?.url) {
        materials.videos.push({
          id: null,
          title: v.title || 'Video',
          url: v.url,
          type: 'video',
          format: '',
          tags: [],
          rating: null,
          imageUrl: '',
        });
      }
    });

    const quiz = await Quiz.findOne({ topicId: topicDoc._id }).lean();

    res.json({
      year: { id: grade._id.toString(), key: grade.key, name: grade.name },
      subject: { id: subjectDoc._id.toString(), key: subjectDoc.key, name: subjectDoc.name },
      unit: unitDoc
        ? { id: unitDoc._id.toString(), key: unitDoc.key, name: unitDoc.name }
        : null,
      topic: {
        id: topicDoc._id.toString(),
        key: topicDoc.key,
        name: topicDoc.name,
        overviewImageUrl: topicDoc.overviewImageUrl || '',
        lessonVideoUrl: topicDoc.videoUrl || '',
      },
      materials,
      quiz: quiz
        ? { id: quiz._id.toString(), title: quiz.title }
        : null,
    });
  } catch (err) {
    log.error('study-materials error:', err);
    res.status(500).json({ message: 'study-materials error', error: err.message });
  }
});

/**
 * Convenience listing endpoints so integrators can discover what values to
 * pass for year / subject / topic. Each requires the same scope.
 */

// GET /api/v1/years
router.get('/years', apiKeyAuth('study-materials:read'), async (req, res) => {
  try {
    const grades = await Grade.find().sort({ name: 1 }).lean();
    res.json({
      years: grades.map((g) => ({ id: g._id.toString(), key: g.key, name: g.name })),
    });
  } catch (err) {
    res.status(500).json({ message: 'years error', error: err.message });
  }
});

// GET /api/v1/subjects?year=...
router.get('/subjects', apiKeyAuth('study-materials:read'), async (req, res) => {
  try {
    const { year } = req.query;
    if (!year) return res.status(400).json({ message: 'year required' });
    const grade = await resolveGrade(year);
    if (!grade) return res.status(404).json({ message: `Year not found: ${year}` });
    const subjects = await SchoolSubject.find({ gradeId: grade._id }).sort({ name: 1 }).lean();
    res.json({
      year: { id: grade._id.toString(), key: grade.key, name: grade.name },
      subjects: subjects.map((s) => ({ id: s._id.toString(), key: s.key, name: s.name, imageUrl: s.imageUrl || '' })),
    });
  } catch (err) {
    res.status(500).json({ message: 'subjects error', error: err.message });
  }
});

// GET /api/v1/topics?year=...&subject=...[&unit=...]
router.get('/topics', apiKeyAuth('study-materials:read'), async (req, res) => {
  try {
    const { year, subject, unit } = req.query;
    if (!year || !subject) return res.status(400).json({ message: 'year and subject required' });
    const grade = await resolveGrade(year);
    if (!grade) return res.status(404).json({ message: `Year not found: ${year}` });
    const subjectDoc = await resolveSubject(grade._id, subject);
    if (!subjectDoc) return res.status(404).json({ message: `Subject not found: ${subject}` });

    const filter = { gradeId: grade._id, subjectId: subjectDoc._id };
    if (unit) {
      const unitDoc = await resolveUnit(grade._id, subjectDoc._id, unit);
      if (!unitDoc) return res.status(404).json({ message: `Unit not found: ${unit}` });
      filter.unitId = unitDoc._id;
    }
    const topics = await Topic.find(filter).sort({ name: 1 }).lean();
    res.json({
      year: { id: grade._id.toString(), key: grade.key, name: grade.name },
      subject: { id: subjectDoc._id.toString(), key: subjectDoc.key, name: subjectDoc.name },
      topics: topics.map((t) => ({
        id: t._id.toString(),
        key: t.key,
        name: t.name,
        unitId: t.unitId?.toString() || null,
      })),
    });
  } catch (err) {
    res.status(500).json({ message: 'topics error', error: err.message });
  }
});

export default router;
