/**
 * `/api/lesson-studio` — LessonStudio, the teacher planning tool (spec: docs/tools/lesson-studio.md).
 *
 *   GET  /today                 the Today dashboard in one request
 *   GET  /profile               My Teaching Profile (defaults when never saved)
 *   PUT  /profile
 *   …    /classes               Class Profiles (`classes.ts`)
 *   …    /slots, /timetable     My Timetable (`timetable.ts`)
 *   …    /lessons               Lesson Planner and My Lessons (`lessons.ts`)
 *   …    /templates             Templates, and filling a lesson into one (`templates.ts`)
 *   …    /schemes               Schemes of Learning (`schemes.ts`)
 *   …    /evaluations           Lesson Evaluations, and a lesson's reflection (`evaluations.ts`)
 *
 * Every route sits behind sign-in, the plan and the `lesson-studio` flag (`access.ts`), and every
 * record is the signed-in teacher's own. AI work is the engine tool `lesson-studio`, reached only
 * through the engine gateway.
 */

import { Router } from 'express';
import type { ServerModule } from '../types.js';
import { FEATURE, studio } from './access.js';
import { classRoutes } from './classes.js';
import { evaluationRoutes } from './evaluations.js';
import { lessonRoutes } from './lessons.js';
import { profileRoutes } from './profile.js';
import { schemeRoutes } from './schemes.js';
import { solTemplateRoutes } from './solTemplates.js';
import { templateRoutes } from './templates.js';
import { timetableRoutes } from './timetable.js';
import { todayRoutes } from './today.js';

export { FEATURE } from './access.js';

export const lessonStudioModule: ServerModule = {
  key: 'lesson-studio',
  feature: FEATURE,
  mount(app, ctx) {
    const router = Router();
    router.use(...studio);
    todayRoutes(router);
    profileRoutes(router);
    classRoutes(router, ctx.engine ?? null);
    timetableRoutes(router);
    lessonRoutes(router, ctx.engine ?? null);
    templateRoutes(router, ctx.engine ?? null);
    schemeRoutes(router, ctx.engine ?? null);
    solTemplateRoutes(router, ctx.engine ?? null);
    evaluationRoutes(router);
    app.use('/api/lesson-studio', router);
  },
};
