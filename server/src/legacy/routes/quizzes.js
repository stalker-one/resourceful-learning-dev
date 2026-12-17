import express from 'express';
import Quiz from '../models/Quiz.js';
import Skill from '../models/Skill.js';
import SkillProgress from '../models/SkillProgress.js';
import QuizAttempt from '../models/QuizAttempt.js';
import SchoolSubject from '../models/SchoolSubject.js';
import Unit from '../models/Unit.js';
import Topic from '../models/Topic.js';
import { isStudentAccount, studentAuth } from '../middleware/studentAuth.js';
import { STATUS_POINTS } from '../utils/skillPoints.js';
import { refuseWrongSubject } from '../../core/entitlements/refuse.js';
import { requireSubscription } from '../../core/entitlements/subscription.js';

const router = express.Router();

const statusForScore = (pct) => {
  if (pct >= 90) return 'champion';
  if (pct >= 70) return 'stronger';
  if (pct >= 1) return 'learning';
  return 'not_started';
};


// GET /api/quizzes/:id
router.get('/:id', studentAuth, requireSubscription(), async (req, res) => {
  try {
    const quiz = await Quiz.findById(req.params.id).lean();
    if (!quiz) return res.status(404).json({ message: 'Quiz not found' });
    // A quiz is reachable by its own url, so the plan's subject is checked here too (#562).
    if (await refuseWrongSubject(req, res, quiz.subject)) return undefined;
    // Return without correctIndex/explanation to prevent leaking answers before submit
    const safeQuestions = (quiz.questions || []).map(q => ({
      text: q.text,
      choices: q.choices,
      imageUrl: q.imageUrl || '',
    }));
    res.json({ id: quiz._id.toString(), title: quiz.title, subject: quiz.subject, unit: quiz.unit, questions: safeQuestions });
  } catch (err) {
    res.status(500).json({ message: 'quiz error', error: err.message });
  }
});

// POST /api/quizzes/:id/attempt { answers: number[] }
router.post('/:id/attempt', studentAuth, requireSubscription(), async (req, res) => {
  try {
    const quiz = await Quiz.findById(req.params.id);
    if (!quiz) return res.status(404).json({ message: 'Quiz not found' });
    // Points and progress for a subject the plan does not cover would be the way around it.
    if (await refuseWrongSubject(req, res, quiz.subject)) return undefined;

    const answers = Array.isArray(req.body.answers) ? req.body.answers : [];
    const total = quiz.questions.length;
    let correct = 0;
    quiz.questions.forEach((q, idx) => {
      if (answers[idx] === q.correctIndex) correct++;
    });
    const pct = total > 0 ? Math.round((correct / total) * 100) : 0;
    const passed = pct >= quiz.passThresholdPct;

    const attempt = await QuizAttempt.create({
      userId: req.student.id,
      quizId: quiz._id,
      answers,
      correctCount: correct,
      totalQuestions: total,
      scorePct: pct,
      passed,
    });

    const status = statusForScore(pct);
    const points = STATUS_POINTS[status];

    const review = quiz.questions.map((q, idx) => {
      const yourIndex = answers[idx];
      const correctIndex = Number(q.correctIndex ?? 0);
      const isCorrect = yourIndex === correctIndex;
      return {
        qi: idx,
        isCorrect,
        correctIndex,
        correctText: (q.choices || [])[correctIndex] || '',
        yourIndex: yourIndex ?? null,
        yourText: yourIndex != null && yourIndex !== undefined ? ((q.choices || [])[yourIndex] || '') : '',
        explanation: q.explanation || '',
      };
    });

    if (await isStudentAccount(req.student.id)) {
      if (quiz.topicId) {
        await SkillProgress.findOneAndUpdate(
          { userId: req.student.id, skillId: quiz.topicId },
          { $set: { status, points } },
          { upsert: true }
        );
      } else {
        const skill = await Skill.findOne({ 'resources.quizId': quiz._id });
        if (skill) {
          await SkillProgress.findOneAndUpdate(
            { userId: req.student.id, skillId: skill._id },
            { $set: { status, points } },
            { upsert: true }
          );
        } else if (!quiz.topicId) {
          try {
            const subject = await SchoolSubject.findOne({ key: quiz.subject }).lean();
            const subj = subject || await SchoolSubject.findOne({ name: quiz.subject }).lean();
            if (subj) {
              const unit = await Unit.findOne({ name: quiz.unit, subjectId: subj._id }).lean();
              if (unit) {
                const topics = await Topic.find({ unitId: unit._id }).lean();
                await Promise.all((topics || []).map(t => (
                  SkillProgress.findOneAndUpdate(
                    { userId: req.student.id, skillId: t._id },
                    { $set: { status, points } },
                    { upsert: true }
                  )
                )));
              }
            }
          } catch {}
        }
      }
    }

    res.json({
      success: true,
      attempt: {
        id: attempt._id.toString(),
        correct,
        total,
        scorePct: pct,
        passed,
      },
      review,
    });
  } catch (err) {
    res.status(500).json({ message: 'attempt error', error: err.message });
  }
});

// GET /api/quizzes/:id/attempt/last — current user's latest attempt summary with derived status
router.get('/:id/attempt/last', studentAuth, async (req, res) => {
  try {
    const quiz = await Quiz.findById(req.params.id).lean();
    if (!quiz) return res.status(404).json({ message: 'Quiz not found' });
    const attempt = await QuizAttempt.findOne({ userId: req.student.id, quizId: quiz._id }).sort({ createdAt: -1 }).lean();
    if (!attempt) {
      return res.json({ attempt: null, status: 'not_started' });
    }
    const status = statusForScore(attempt.scorePct || 0);
    res.json({ attempt: {
      id: attempt._id.toString(),
      correct: attempt.correctCount || 0,
      total: attempt.totalQuestions || 0,
      scorePct: attempt.scorePct || 0,
      passed: !!attempt.passed,
      ts: attempt.createdAt,
    }, status });
  } catch (err) {
    res.status(500).json({ message: 'last attempt error', error: err.message });
  }
});

export default router;
