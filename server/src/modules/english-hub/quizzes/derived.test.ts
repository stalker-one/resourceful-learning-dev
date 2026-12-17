import { describe, expect, it } from 'vitest';
import { keepPictures } from '../sections/pictures.js';
import { derivedQuiz } from './derived.js';

const quotations = {
  practice: [
    { key: 'finish', icon: 'finish', title: 'Finish the Quote', quizKey: 'quote-finish' },
    { key: 'meaning', icon: 'meaning', title: 'What Does It Show?', quizKey: 'quote-meaning' },
    { key: 'exam', icon: 'exam', title: 'Use It in an Exam', quizKey: 'quote-exam' },
  ],
  quotations: [
    { key: 'q1', text: 'A pair of star-crossed lovers take their life', speaker: 'Chorus', ref: 'Prologue', simple: 'Their love is doomed by fate', usefulFor: ['Fate'], essential: true },
    { key: 'q2', text: 'My only love sprung from my only hate', speaker: 'Juliet', ref: 'Act 1, Scene 5', simple: 'She loves her enemy', usefulFor: ['Love and hate'] },
    { key: 'q3', text: 'A plague o’ both your houses', speaker: 'Mercutio', ref: 'Act 3, Scene 1', simple: 'He curses both families', usefulFor: ['Conflict'] },
  ],
};

describe('quizzes built from published content (#1134)', () => {
  it('builds each quote practice with the content’s own answers, the same every time', () => {
    const finish = derivedQuiz({ quotations }, 'quote-finish')!;
    expect(finish.questions[0]!.prompt).toContain('A pair of star-crossed');
    const q = finish.questions[0]!;
    expect(q.options.find((o) => o.id === q.answerId)!.label).toBe('their life');
    expect(derivedQuiz({ quotations }, 'quote-finish')).toEqual(finish);

    const meaning = derivedQuiz({ quotations }, 'quote-meaning')!;
    const m = meaning.questions[0]!;
    expect(m.options.find((o) => o.id === m.answerId)!.label).toBe('Their love is doomed by fate');

    const exam = derivedQuiz({ quotations }, 'quote-exam')!;
    const e = exam.questions[0]!;
    expect(e.options.find((o) => o.id === e.answerId)!.label).toBe('Fate');
    expect(derivedQuiz({ quotations }, 'unknown')).toBeNull();
  });

  it('builds the context Quick Check from the topics', () => {
    const context = {
      quizKey: 'context-check',
      topics: [
        { title: 'Verona and honour', summary: 'Family honour drove street violence.', takeaway: 'Honour fuels the feud.' },
        { title: 'Arranged marriage', summary: 'Daughters married to suit their fathers.' },
      ],
    };
    const quiz = derivedQuiz({ context }, 'context-check')!;
    expect(quiz.questions).toHaveLength(2);
    const q = quiz.questions[0]!;
    expect(q.options.find((o) => o.id === q.answerId)!.label).toBe('Verona and honour');
  });
});

describe('a new import keeps uploaded pictures (#1134)', () => {
  it('carries pictures across by item and field', () => {
    const before = { bannerImageUrl: '/api/uploads/english-hub/b.png', themes: [{ key: 'love', imageUrl: '/api/uploads/english-hub/love.png', title: 'Love' }] };
    const after = { bannerImageUrl: '', themes: [{ key: 'fate', imageUrl: '', title: 'Fate' }, { key: 'love', imageUrl: '', title: 'Love, again' }] };
    expect(keepPictures(before, after)).toEqual({
      bannerImageUrl: '/api/uploads/english-hub/b.png',
      themes: [
        { key: 'fate', imageUrl: '', title: 'Fate' },
        { key: 'love', imageUrl: '/api/uploads/english-hub/love.png', title: 'Love, again' },
      ],
    });
  });
});
