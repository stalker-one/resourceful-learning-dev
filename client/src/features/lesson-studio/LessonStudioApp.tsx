import { Navigate, Route, Routes } from 'react-router-dom';
import { StudioProvider } from './shell/StudioContext';
import { StudioShell } from './shell/StudioShell';
import { ClassPage } from './pages/ClassPage';
import { ClassesPage } from './pages/ClassesPage';
import { ClassWizardPage } from './pages/ClassWizardPage';
import { EvaluationsPage } from './pages/EvaluationsPage';
import { MyLessonsPage } from './pages/MyLessonsPage';
import { MySchemesPage } from './pages/MySchemesPage';
import { PlannerPage, PlannerStartPage } from './pages/PlannerPage';
import { ProfilePage } from './pages/ProfilePage';
import { SchemePage } from './pages/SchemePage';
import { SchemesPage } from './pages/SchemesPage';
import { SchemeWizardPage } from './pages/SchemeWizardPage';
import { TemplateEditorPage } from './pages/TemplateEditorPage';
import { GuidePage } from './pages/GuidePage';
import { TemplatesPage } from './pages/TemplatesPage';
import { TimetablePage } from './pages/TimetablePage';
import { TodayPage } from './pages/TodayPage';

/** Everything under `/lesson-studio`: one shell, the pages nested inside it. */
export function LessonStudioApp() {
  return (
    <StudioProvider>
      <StudioShell>
        <Routes>
          <Route index element={<TodayPage />} />
          <Route path="profile" element={<ProfilePage />} />
          <Route path="plan" element={<PlannerStartPage />} />
          <Route path="lessons" element={<MyLessonsPage />} />
          <Route path="lessons/:id/plan" element={<PlannerPage />} />
          <Route path="schemes" element={<SchemesPage />} />
          <Route path="my-schemes" element={<MySchemesPage />} />
          <Route path="schemes/new" element={<SchemeWizardPage />} />
          <Route path="schemes/:id" element={<SchemePage />} />
          <Route path="timetable" element={<TimetablePage />} />
          <Route path="classes" element={<ClassesPage />} />
          <Route path="evaluations" element={<EvaluationsPage />} />
          <Route path="templates" element={<TemplatesPage />} />
          <Route path="guide" element={<GuidePage />} />
          <Route path="templates/new" element={<TemplateEditorPage key="new" />} />
          <Route path="templates/:id" element={<TemplateEditorPage key="edit" />} />
          <Route path="classes/new" element={<ClassWizardPage />} />
          <Route path="classes/:id" element={<ClassPage />} />
          <Route path="classes/:id/edit" element={<ClassWizardPage key="edit" />} />
          <Route path="*" element={<Navigate to="/lesson-studio" replace />} />
        </Routes>
      </StudioShell>
    </StudioProvider>
  );
}

export default LessonStudioApp;
