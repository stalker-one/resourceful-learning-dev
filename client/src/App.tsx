import { Suspense, lazy, useMemo } from 'react';
import { StudyHeartbeat } from './core/shell/useStudyHeartbeat';
import { RevisionPlanSync } from './core/revisionPlans/sync';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import ScrollToTop from './components/ScrollToTop.jsx';
const AdminDashboard = lazy(() => import('./features/admin/pages/DashboardPage'));
const AdminUsers = lazy(() => import('./features/admin/pages/UsersPage'));
const AdminResources = lazy(() => import('./features/admin/pages/ResourcesPage'));
const AdminFlashcards = lazy(() => import('./features/admin/pages/FlashcardsPage'));
const AdminContentManager = lazy(() => import('./features/admin/pages/ContentManagerPage'));
const AdminStudyPacks = lazy(() => import('./features/admin/pages/StudyPacksPage'));
const AdminPacksList = lazy(() => import('./features/admin/pages/PacksListPage'));
const AdminPackManager = lazy(() => import('./features/admin/pages/PackManagerPage'));
const HomePage = lazy(() => import('./Pages/HomePage.jsx'));
const Packs = lazy(() => import('./Pages/Packs.jsx'));
const SkillQuestPage = lazy(() => import('./features/skill-quest/pages/SkillQuestPage'));
const TopicSkillQuestPage = lazy(() => import('./features/topic/pages/TopicPage'));
const PackDetails = lazy(() => import('./Pages/PackDetails.jsx'));
const SubjectPage = lazy(() => import('./Pages/SubjectPage.jsx'));
const AdminSkillQuest = lazy(() => import('./features/admin/pages/AdminSkillQuestPage'));
const AdminSkillQuestBrowse = lazy(() => import('./features/admin/pages/SkillQuestBrowsePage'));
const ProfilePage = lazy(() => import('./features/profile/pages/ProfilePage'));
const OnboardingPage = lazy(() => import('./features/learner-onboarding/pages/OnboardingPage'));
const InvitePage = lazy(() => import('./Pages/Invite.jsx'));
const LeaderboardPage = lazy(() => import('./features/leaderboard/pages/LeaderboardPage'));
const HowItWorks = lazy(() => import('./Pages/HowItWorks'));
const About = lazy(() => import('./Pages/About'));
const ForParents = lazy(() => import('./Pages/ForParents'));
const ForSchools = lazy(() => import('./Pages/ForSchools'));
const Pricing = lazy(() => import('./Pages/Pricing'));
const PrivacyPolicy = lazy(() => import('./Pages/PrivacyPolicy'));
const TermsAndConditions = lazy(() => import('./Pages/TermsAndConditions'));
const AdminPromos = lazy(() => import('./features/admin/pages/PromosPage'));
const AdminApiKeys = lazy(() => import('./features/admin/pages/ApiKeysPage'));
// Game integration (#993): its panel sits on the API Keys page; its developer portal and the
// student's sign-in page are routes of their own.
const GameIntegrationPanel = lazy(() =>
  import('./features/game-integration/components/GameIntegrationPanel').then((m) => ({ default: m.GameIntegrationPanel })),
);
const GameDeveloperPage = lazy(() => import('./features/game-integration/pages/GameDeveloperPage'));
const GameAuthorizePage = lazy(() => import('./features/game-integration/pages/GameAuthorizePage'));
const AdminMistakeReports = lazy(() => import('./features/admin/pages/MistakeReportsPage'));
const AdminSiteSettings = lazy(() => import('./features/admin/pages/SiteSettingsPage'));
const AdminPastPapers = lazy(() => import('./features/admin/pages/PastPapersPage'));
const AdminWorksheetTemplates = lazy(() => import('./features/worksheet-templates/pages/WorksheetTemplatesPage'));
const AdminTemplateBuilder = lazy(() => import('./features/worksheet-templates/pages/TemplateBuilderPage'));
const AdminSchoolsPlaceholder = lazy(() => import('./features/admin/pages/PlaceholderPage').then((mod) => ({ default: mod.SchoolsPlaceholderPage })));
const AdminFeatureFlagsPlaceholder = lazy(() => import('./features/admin/pages/PlaceholderPage').then((mod) => ({ default: mod.FeatureFlagsPlaceholderPage })));
const AdminEngineStatusPlaceholder = lazy(() => import('./features/admin/pages/PlaceholderPage').then((mod) => ({ default: mod.EngineStatusPlaceholderPage })));
const PastPapersPage = lazy(() => import('./Pages/PastPapers.jsx'));
const SettingsPage = lazy(() => import('./features/settings/pages/SettingsPage'));
const BillingPage = lazy(() => import('./features/billing/pages/BillingPage'));
const SettingsAccountPage = lazy(() => import('./features/settings/pages/AccountPage'));
const SettingsNotificationsPage = lazy(() => import('./features/settings/pages/NotificationsPage'));
const SettingsPreferencesPage = lazy(() => import('./features/settings/pages/PreferencesPage'));
const SubscriptionSuccess = lazy(() => import('./Pages/SubscriptionSuccess.jsx'));

import QuizPage from './features/quiz/pages/QuizPage';
import ComingSoon from './Pages/ComingSoon.jsx';
import SiteBannerGate from './components/SiteBannerGate.jsx';
import { AnalyticsRouteTracker, CookieBanner } from './core/consent';
import { AppLoadingScreen } from './components/AppLoadingScreen';
import { RouteLoadingFallback } from './components/RouteLoadingFallback';
import { listFeatures, useRegistryRoutes } from './features/registry';
import { LearningAssistant, type AssistantTool } from './features/learning-assistant';
import { buildToolCards } from './features/tools-hub/catalogue';
import { useFeatureFlags } from './core/features';
import RequireSubscription from './components/RequireSubscription';
import { RequireAuth, RequireRole, useSession } from './core/session';
import { AdminShell, FocusedLayout, MarketingLayout, ProductLayout } from './core/shell';

const TokensPage = lazy(() => import('./ui/TokensPage'));
const GalleryPage = lazy(() => import('./ui/gallery/UiGalleryPage'));
const LoginPage = lazy(() => import('./features/auth/pages/LoginPage'));
const SignupPage = lazy(() => import('./features/auth/pages/SignupPage'));
const ForgotPasswordPage = lazy(() => import('./features/auth/pages/ForgotPasswordPage'));
const ResetPasswordPage = lazy(() => import('./features/auth/pages/ResetPasswordPage'));
const VerifyEmailPage = lazy(() => import('./features/auth/pages/VerifyEmailPage'));
const CurriculumPickerPlayground = lazy(() => import('./ui/CurriculumPicker/CurriculumPickerPlayground'));
import { VerifyEmailGate } from './features/auth/components/VerifyEmailGate';

/** Pages the Learning Assistant stays off: admin, signing in, and focused runners (#1254). */
const NO_ASSISTANT = /^\/(admin|login|signup|forgot-password|reset-password|verify-email|game|dev|quiz\/|test-me\/[^/]+)/;

/**
 * The RL Learning Assistant, once for the whole site (#1254). Composed here rather than inside
 * the feature, so it can be handed the tools that are switched on without reaching into the
 * Tools & Games feature.
 */
function SiteAssistant() {
  const { pathname } = useLocation();
  const { features } = useFeatureFlags();
  const { user } = useSession();
  const tools = useMemo<AssistantTool[]>(
    () =>
      buildToolCards(features, listFeatures())
        .filter((card) => card.enabled)
        // Games say so, so "a spelling bee game" finds BuzzOff and not a spelling topic.
        .map((card) => ({
          key: card.key,
          title: card.title,
          blurb: (card.blurb || card.tagline || '').slice(0, 200),
          path: card.path,
          tags: card.group === 'play' ? [...card.tags, 'Game'] : card.tags,
          art: card.art,
        })),
    [features],
  );
  if (!features['learning-assistant']?.enabled || NO_ASSISTANT.test(pathname)) return null;
  return <LearningAssistant tools={tools} role={user?.role ?? null} />;
}

function App() {
  const { status } = useSession();
  const featureRoutes = useRegistryRoutes();
  const publicFeatureRoutes = featureRoutes.filter((route) => route.area !== 'admin' && route.layout !== 'focused' && route.layout !== 'standalone');
  const focusedFeatureRoutes = featureRoutes.filter((route) => route.area !== 'admin' && route.layout === 'focused');
  const standaloneFeatureRoutes = featureRoutes.filter((route) => route.area !== 'admin' && route.layout === 'standalone');
  const adminFeatureRoutes = featureRoutes.filter((route) => route.area === 'admin');
  return (
    <BrowserRouter>
      <ScrollToTop />
      <AnalyticsRouteTracker />
      {/* Study time from every learner page, for the Parent Hub (#1071). */}
      <StudyHeartbeat />
      <RevisionPlanSync />
      <div className="app font-sans">
        <CookieBanner />
        {/* The verify-email nudge, mounted once at the root (#814). It belongs to the account,
            not to a shell: product pages render MarketingFrame and the hubs render LearnerShell,
            and somebody who has just signed in may land in either. */}
        <VerifyEmailGate />
        <SiteBannerGate>
        {status === 'loading' ? <AppLoadingScreen /> : (
        <Suspense fallback={<RouteLoadingFallback />}>
        <Routes>
          {/* Marketing: public navbar + footer for everyone, signed in or not. */}
          <Route element={<MarketingLayout />}>
            <Route path="/" element={<HomePage />} />
            <Route path="/coming-soon" element={<ComingSoon />} />
            <Route path="/how-it-works" element={<HowItWorks />} />
            <Route path="/about" element={<About />} />
            <Route path="/for-parents" element={<ForParents />} />
            <Route path="/for-schools" element={<ForSchools />} />
            <Route path="/pricing" element={<Pricing />} />
            <Route path="/privacy" element={<PrivacyPolicy />} />
            <Route path="/terms" element={<TermsAndConditions />} />
            <Route path="/subscription/success" element={<SubscriptionSuccess />} />
          </Route>

          {/* Product: marketing frame when logged out, learner app shell once signed in. */}
          <Route element={<ProductLayout />}>
            {/* Paid content. Skill Quest, a topic, a quiz and a pack carry their own
                subscription guard; the browsers around them did not, so they are grouped
                behind one here and the next paid page added inherits it (#564). */}
            {/* Past Papers is a free funnel: browse and open papers without login or a plan (#885). */}
            <Route path="/past-papers" element={<PastPapersPage />} />
            <Route element={<RequireSubscription />}>
              <Route path="/packs" element={<Packs />} />
              <Route path="/subject" element={<SubjectPage />} />
            </Route>
            <Route path="/packs/:id" element={<PackDetails />} />
            <Route path="/skill-quest" element={<SkillQuestPage />} />
            <Route path="/skill-quest/topic/:id" element={<TopicSkillQuestPage />} />
            <Route path="/invite/:code" element={<InvitePage />} />
            {publicFeatureRoutes.map((route) => (
              <Route key={route.path} path={route.path} element={route.element} />
            ))}
            <Route element={<RequireAuth />}>
              <Route element={<RequireRole allow={['student', 'platform_admin']} />}>
                <Route path="/profile" element={<ProfilePage />} />
              </Route>
              <Route path="/leaderboard" element={<LeaderboardPage />} />
              <Route path="/onboarding" element={<OnboardingPage />} />
              <Route path="/settings" element={<SettingsPage />} />
              {/* Deliberately not inside `RequireSubscription`: the account that most needs the
                  billing page is the one whose plan has lapsed (#780). */}
              <Route path="/billing" element={<BillingPage />} />
              <Route path="/settings/account" element={<SettingsAccountPage />} />
              <Route path="/settings/notifications" element={<SettingsNotificationsPage />} />
              <Route path="/settings/preferences" element={<SettingsPreferencesPage />} />
            </Route>
          </Route>

          {/* Runners: focused shell (title + exit) for signed-in learners. */}
          <Route element={<FocusedLayout title="Quiz" exitTo="/skill-quest" />}>
            <Route path="/quiz/:id" element={<QuizPage />} />
          </Route>
          {focusedFeatureRoutes.map((route) => (
            <Route key={route.path} element={<FocusedLayout title={route.focus?.title} exitTo={route.focus?.exitTo} exitLabel={route.focus?.exitLabel} />}>
              <Route path={route.path} element={route.element} />
            </Route>
          ))}

          {/* Standalone tools draw their own shell (LessonStudio, #1234): signed in, nothing else around them. */}
          <Route element={<RequireAuth />}>
            {standaloneFeatureRoutes.map((route) => (
              <Route key={route.path} path={route.path} element={route.element} />
            ))}
          </Route>

          {/* Admin console: sidebar shell replaces the per-page sidebar. */}
          <Route path="/admin" element={<Navigate to="/admin/login" replace />} />
          <Route path="/admin/login" element={<Navigate to="/login?role=admin" replace />} />
          <Route element={<AdminShell />}>
            <Route path="/admin/dashboard" element={<AdminDashboard />} />
            <Route path="/admin/users" element={<AdminUsers />} />
            <Route path="/admin/resources" element={<AdminResources />} />
            <Route path="/admin/flashcards" element={<AdminFlashcards />} />
            <Route path="/admin/content" element={<AdminContentManager />} />
            <Route path="/admin/promos" element={<AdminPromos />} />
            <Route path="/admin/skill-quest" element={<AdminSkillQuest />} />
            <Route path="/admin/skill-quest/browse" element={<AdminSkillQuestBrowse />} />
            <Route path="/admin/packs" element={<AdminStudyPacks />} />
            <Route path="/admin/manage-packs" element={<AdminPacksList />} />
            <Route path="/admin/packs/:id" element={<AdminPackManager />} />
            <Route
              path="/admin/api-keys"
              element={
                <AdminApiKeys>
                  <GameIntegrationPanel />
                </AdminApiKeys>
              }
            />
            <Route path="/admin/mistake-reports" element={<AdminMistakeReports />} />
            <Route path="/admin/site-settings" element={<AdminSiteSettings />} />
            <Route path="/admin/past-papers" element={<AdminPastPapers />} />
            <Route path="/admin/worksheet-templates" element={<AdminWorksheetTemplates />} />
            <Route path="/admin/worksheet-templates/new" element={<AdminTemplateBuilder />} />
            <Route path="/admin/worksheet-templates/:id" element={<AdminTemplateBuilder />} />
            <Route path="/admin/schools" element={<AdminSchoolsPlaceholder />} />
            <Route path="/admin/feature-flags" element={<AdminFeatureFlagsPlaceholder />} />
            <Route path="/admin/engine-status" element={<AdminEngineStatusPlaceholder />} />
            <Route path="/admin/ui/tokens" element={<TokensPage />} />
            <Route path="/admin/ui" element={<GalleryPage />} />
            <Route path="/admin/ui/curriculum-picker" element={<CurriculumPickerPlayground />} />
            {adminFeatureRoutes.map((route) => (
              <Route key={route.path} path={route.path} element={route.element} />
            ))}
          </Route>
          <Route path="/tools-hub" element={<Navigate to="/admin/tools-hub" replace />} />
          <Route path="/dev/ui/tokens" element={<Navigate to="/admin/ui/tokens" replace />} />
          <Route path="/dev/ui" element={<Navigate to="/admin/ui" replace />} />
          <Route path="/dev/curriculum-picker" element={<Navigate to="/admin/ui/curriculum-picker" replace />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/game/authorize" element={<GameAuthorizePage />} />
          <Route path="/game-developer" element={<GameDeveloperPage />} />
          <Route path="/signup" element={<SignupPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/verify-email" element={<VerifyEmailPage />} />
        </Routes>
        </Suspense>
        )}
        </SiteBannerGate>
        {status === 'loading' ? null : <SiteAssistant />}
      </div>
    </BrowserRouter>
  );
}

export default App;
