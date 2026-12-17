// API utility functions
const __cache = new Map();
const __ttl = 5 * 60 * 1000;

/**
 * Which session the cached answers belong to (#602).
 *
 * The cache used to be keyed by url alone, which meant it had no idea whose data it held. Sign
 * out, sign in as somebody else within five minutes, and `authMe()` — called without
 * `skipCache` by the subscription guard, the topic page, the quiz page, Pack Details, Subject
 * and Past Papers — answered with the *previous* user. The wrong name in the corner was the
 * polite version; the guard deciding what a learner may read from the previous user's plan was
 * not.
 *
 * Every key carries this number, and it goes up whenever the session changes. A response that
 * was already in flight when the account changed therefore writes into an epoch nobody will read
 * again, which also closes the race in `__inflight` where a request begun as one person could be
 * handed to a caller that ran as another.
 */
let __epoch = 0;

const __key = (url) => `${__epoch} ${url}`;
const __get = (k) => {
  const v = __cache.get(k);
  if (!v) return null;
  if ((Date.now() - v.ts) > __ttl) { __cache.delete(k); return null; }
  return v.data;
};
const __set = (k, data) => { __cache.set(k, { ts: Date.now(), data }); };
// GETs already in flight, so a second caller (React's double-mounted effects, two components
// wanting the same list) waits for the first answer instead of opening another round trip.
const __inflight = new Map();

/**
 * Forget everything the last session cached.
 *
 * Called on sign-in, registration, sign-out and a refresh that failed — every point where the
 * person behind the cookie may have changed. A *successful* refresh deliberately does not call
 * it: that is the same person with a new access token, and dropping a warm cache every fifteen
 * minutes would cost more than it protects.
 */
export function resetApiCache() {
  __epoch += 1;
  __cache.clear();
  __inflight.clear();
}

/** Identity is never served from a cache, whatever the caller asks for. */
const NEVER_CACHED = new Set(['/api/auth/me', '/api/admin/me']);

export const resolveAssetUrl = (url) => {
  if (!url) return '';
  const s = String(url).trim();
  if (!s) return '';
  if (/^(https?:|data:|blob:)/i.test(s)) return s;
  if (s.startsWith('/uploads/')) return `/api${s}`;
  return s;
};

// Signing in, out or refreshing must never trigger another refresh; everything else may,
// including `/api/auth/me`, which is where an expired access token usually shows up first.
const NO_REFRESH_PATHS = new Set([
  '/api/auth/refresh',
  '/api/auth/login',
  '/api/auth/register',
  '/api/auth/logout',
  '/api/auth/logout-all',
]);

// One refresh at a time: a page that fires five calls must not fire five rotations, and a
// rotation that has already failed must not be retried by every one of them.
let __refreshing = null;

async function refreshSession() {
  if (__refreshing) return __refreshing;
  __refreshing = (async () => {
    try {
      const res = await fetch('/api/auth/refresh', { method: 'POST', credentials: 'include' });
      // A rejected refresh means the session is over. Anything else (a dropped request, a 503)
      // means we could not tell, and the account must stay as it was.
      if (res.ok) return 'ok';
      if (res.status === 401 || res.status === 403) return 'rejected';
      return 'unavailable';
    } catch {
      return 'unavailable';
    } finally {
      // Let the next 401 try again rather than caching a stale verdict.
      setTimeout(() => { __refreshing = null; }, 0);
    }
  })();
  return __refreshing;
}

// Generic API request function
const apiRequest = async (url, method = 'GET', data = null, requestOptions = {}) => {
  try {
    const skipCache = !!requestOptions.skipCache;
    const headers = {
      'Content-Type': 'application/json',
    };
    
    const cacheable = method === 'GET' && !skipCache && !NEVER_CACHED.has(url);
    const key = __key(url);
    if (cacheable) {
      const cached = __get(key);
      if (cached !== null && cached !== undefined) return cached;
    }
    if (method === 'GET') {
      const pending = __inflight.get(key);
      if (pending) return await pending;
    }

    const fetchOptions = {
      method,
      headers,
      credentials: 'include', // Important for cookies
    };
    
    if (data && method !== 'GET') {
      fetchOptions.body = JSON.stringify(data);
    }
    
    const send = (async () => {
      let response = await fetch(url, fetchOptions);
      // The access token lasts fifteen minutes; when it runs out the refresh token quietly gets
      // another one, and the call is retried once. A learner mid-worksheet never notices.
      if (response.status === 401 && !requestOptions.noRefresh && !NO_REFRESH_PATHS.has(url)) {
        const refreshed = await refreshSession();
        if (refreshed === 'ok') {
          response = await fetch(url, fetchOptions);
        } else if (refreshed === 'rejected') {
          // The session is gone. Whatever is cached belongs to somebody who is no longer here.
          resetApiCache();
        } else {
          const error = new Error('Could not refresh the session');
          error.transient = true;
          throw error;
        }
      }
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        const error = new Error(errorData.message || `API request failed with status ${response.status}`);
        // The status and the code travel with the error, so a caller can tell a plan refusal
        // (402 `PLAN_REQUIRED`, #562) from a page that simply failed to load. Thrown as a plain
        // Error with fields rather than a class, because every legacy caller catches on shape.
        error.status = response.status;
        if (errorData.code) error.code = errorData.code;
        if (errorData.details) error.details = errorData.details;
        throw error;
      }
      return response.json();
    })();

    if (method !== 'GET') return await send;

    __inflight.set(key, send);
    try {
      const json = await send;
      if (cacheable) { __set(key, json); }
      return json;
    } finally {
      __inflight.delete(key);
    }
  } catch (error) {
    console.error(`Error in ${method} request to ${url}:`, error);
    throw error;
  }
};

// File upload function (doesn't use CSRF token as it's multipart/form-data)
export const uploadFile = async (file, folder = 'files') => {
  try {
    const formData = new FormData();
    formData.append('file', file);
    const qs = folder ? `?folder=${encodeURIComponent(folder)}` : '';
    
    const response = await fetch(`/api/upload${qs}`, {
      method: 'POST',
      credentials: 'include',
      body: formData,
    });
    
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      const detail = errorData.error || errorData.message;
      throw new Error(detail || `File upload failed with status ${response.status}`);
    }
    
    return await response.json();
  } catch (error) {
    console.error('Error uploading file:', error);
    throw error;
  }
};

// Auth helpers (student)
/**
 * Signing in, registering and signing out all change who the cached answers belong to, so each
 * of them empties the cache (#602). Doing it here rather than at the call sites means the legacy
 * navbar, the admin console and anything added later cannot forget.
 */
export const authLogin = async (email, password, role) => {
  resetApiCache();
  const result = await apiRequest('/api/auth/login', 'POST', { email, password, role });
  resetApiCache();
  return result;
};
export const authMe = (options = {}) => apiRequest('/api/auth/me', 'GET', null, options);
export const authLogout = async () => {
  try {
    return await apiRequest('/api/auth/logout', 'POST');
  } finally {
    // Even a logout that failed on the server must leave nothing of this person behind here.
    resetApiCache();
  }
};
export const authRegister = async (name, email, password, role, extras = {}) => {
  const payload = typeof extras === 'string' ? { displayName: extras } : (extras || {});
  resetApiCache();
  const result = await apiRequest('/api/auth/register', 'POST', { name, email, password, role, ...payload });
  resetApiCache();
  return result;
};
export const authUpdateProfile = (name) => apiRequest('/api/auth/profile', 'PUT', { name });

// Admin Auth helpers
export const adminLogin = async (email, password) => {
  resetApiCache();
  const result = await apiRequest('/api/admin/login', 'POST', { email, password });
  resetApiCache();
  return result;
};
export const adminLogout = async () => {
  try {
    return await apiRequest('/api/admin/logout');
  } finally {
    resetApiCache();
  }
};
export const adminMe = (options = {}) => apiRequest('/api/admin/me', 'GET', null, options);

// Admin Content Management
export const getGrades = (keyStageId) => {
  const qs = keyStageId ? `?keyStageId=${encodeURIComponent(keyStageId)}` : '';
  return apiRequest(`/api/admin/grades${qs}`);
};
export const createGrade = (data) => apiRequest('/api/admin/grades', 'POST', data);
export const updateGrade = (id, data) => apiRequest(`/api/admin/grades/${id}`, 'PUT', data);
export const deleteGrade = (id) => apiRequest(`/api/admin/grades/${id}`, 'DELETE');

export const getAdminKeyStages = () => apiRequest('/api/admin/key-stages');
export const createKeyStage = (data) => apiRequest('/api/admin/key-stages', 'POST', data);
export const updateKeyStage = (id, data) => apiRequest(`/api/admin/key-stages/${id}`, 'PUT', data);
export const deleteKeyStage = (id) => apiRequest(`/api/admin/key-stages/${id}`, 'DELETE');

export const getSubjects = (gradeId) => {
  const qs = gradeId ? `?gradeId=${encodeURIComponent(gradeId)}` : '';
  return apiRequest(`/api/admin/subjects${qs}`, 'GET', null, { skipCache: true });
};
export const createSubject = (data) => apiRequest('/api/admin/subjects', 'POST', data);
export const migrateSubjectsToGrade = () => apiRequest('/api/admin/subjects/migrate-to-grade', 'POST', {});
export const updateSubject = (id, data) => apiRequest(`/api/admin/subjects/${id}`, 'PUT', data);
export const deleteSubject = (id) => apiRequest(`/api/admin/subjects/${id}`, 'DELETE');

export const getUnits = () => apiRequest('/api/admin/units');
export const createUnit = (data) => apiRequest('/api/admin/units', 'POST', data);
export const updateUnit = (id, data) => apiRequest(`/api/admin/units/${id}`, 'PUT', data);
export const deleteUnit = (id) => apiRequest(`/api/admin/units/${id}`, 'DELETE');

export const getTopics = () => apiRequest('/api/admin/topics');
export const createTopic = (data) => apiRequest('/api/admin/topics', 'POST', data);
export const updateTopic = (id, data) => apiRequest(`/api/admin/topics/${id}`, 'PUT', data);
export const deleteTopic = (id) => apiRequest(`/api/admin/topics/${id}`, 'DELETE');

// Admin API Key management
export const getApiKeys = () => apiRequest('/api/admin/api-keys', 'GET', null, { skipCache: true });
export const createApiKey = (data) => apiRequest('/api/admin/api-keys', 'POST', data);
export const revokeApiKey = (id) => apiRequest(`/api/admin/api-keys/${id}/revoke`, 'POST');
export const deleteApiKey = (id) => apiRequest(`/api/admin/api-keys/${id}`, 'DELETE');

export const getQuizzes = () => apiRequest('/api/admin/quizzes');
export const createQuiz = (data) => apiRequest('/api/admin/quizzes', 'POST', data);
export const getAdminQuiz = (id) => apiRequest(`/api/admin/quizzes/${id}`);
export const updateQuiz = (id, data) => apiRequest(`/api/admin/quizzes/${id}`, 'PUT', data);
export const deleteQuiz = (id) => apiRequest(`/api/admin/quizzes/${id}`, 'DELETE');

// Skill Quest API
export const getSkillQuestSubjects = (gradeId = '') => {
  const qs = gradeId ? `?gradeId=${encodeURIComponent(gradeId)}` : '';
  return apiRequest(`/api/skillquest/subjects${qs}`, 'GET', null, { skipCache: true });
};
export const getSkillsByUnit = (subjectOrParams, unit) => {
  // Support both legacy (subject, unit) and new ({ subjectId, unitId }) usage
  if (typeof subjectOrParams === 'object' && subjectOrParams !== null) {
    const { subjectId = '', unitId = '' } = subjectOrParams;
    const params = [];
    if (subjectId) params.push(`subjectId=${encodeURIComponent(subjectId)}`);
    if (unitId) params.push(`unitId=${encodeURIComponent(unitId)}`);
    const qs = params.length ? `?${params.join('&')}` : '';
    return apiRequest(`/api/skillquest/skills${qs}`);
  }
  return apiRequest(`/api/skillquest/skills?subject=${encodeURIComponent(subjectOrParams)}&unit=${encodeURIComponent(unit || '')}`);
};
export const updateSkillProgress = (skillId, status) => apiRequest('/api/skillquest/progress', 'POST', { skillId, status });
export const getSkillQuestSummary = () => apiRequest('/api/skillquest/summary');
export const getSkillQuestLeaderboard = (limit = 10) => apiRequest(`/api/skillquest/leaderboard?limit=${encodeURIComponent(limit)}`);
export const getSkillQuestQuizForUnit = (unitId) => apiRequest(`/api/skillquest/quiz?unitId=${encodeURIComponent(unitId)}`);
export const reportStudySeconds = (seconds) =>
  apiRequest('/api/learning/study-time', 'POST', { seconds }).catch(() => null);

export const getSkillQuestTopicDetail = (id) =>
  apiRequest(`/api/skillquest/topic/${encodeURIComponent(id)}`, 'GET', null, { skipCache: true });

// Quizzes API
// Never cache: each GET opens or resumes a live session; a cached payload after submit would
// leave Try again answering against a closed session (#767).
export const getQuiz = (id) =>
  apiRequest(`/api/quizzes/${id}`, 'GET', null, { skipCache: true });
export const submitQuizAttempt = (id, answers) => apiRequest(`/api/quizzes/${id}/attempt`, 'POST', { answers });
export const getMyLastQuizAttempt = (id) => apiRequest(`/api/quizzes/${id}/attempt/last`);

// Admin Dashboard: Metrics
export const getAdminMetrics = () => apiRequest('/api/admin/metrics');

// Study Packs (public)
export const getStudyPacks = (gradeId, subjectId, recommended) => {
  const params = [];
  if (gradeId) params.push(`grade=${encodeURIComponent(gradeId)}`);
  if (subjectId) params.push(`subject=${encodeURIComponent(subjectId)}`);
  if (recommended) params.push(`recommended=true`);
  const qs = params.length ? `?${params.join('&')}` : '';
  return apiRequest(`/api/studypacks${qs}`);
};
export const getStudyPack = (id) => apiRequest(`/api/studypacks/${id}`);
export const getStudyPackProgress = (id) => apiRequest(`/api/studypacks/${id}/progress`);
export const getPublicKeyStages = () => apiRequest('/api/key-stages');

// Study Packs (admin)
export const adminGetStudyPacks = () => apiRequest('/api/admin/studypacks');
export const adminCreateStudyPack = (data) => apiRequest('/api/admin/studypacks', 'POST', data);
export const adminUpdateStudyPack = (id, data) => apiRequest(`/api/admin/studypacks/${id}`, 'PUT', data);
export const adminDeleteStudyPack = (id) => apiRequest(`/api/admin/studypacks/${id}`, 'DELETE');

// Resources Manager
export const getResources = (params = {}) => {
  const q = new URLSearchParams(params).toString();
  return apiRequest(`/api/admin/resources${q ? `?${q}` : ''}`);
};
export const createResource = (data) => apiRequest('/api/admin/resources', 'POST', data);
export const updateResource = (id, data) => apiRequest(`/api/admin/resources/${id}`, 'PUT', data);
export const deleteResource = (id) => apiRequest(`/api/admin/resources/${id}`, 'DELETE');
export const toggleResourceVisibility = (id, isPublic) => apiRequest(`/api/admin/resources/${id}/visibility`, 'PUT', { isPublic });

// Public Resources
export const getPublicResources = (params = {}) => {
  const q = new URLSearchParams(params).toString();
  return apiRequest(`/api/resources${q ? `?${q}` : ''}`);
};

// Public Flashcards & Past Papers
export const getPublicFlashcardDecks = (params = {}) => {
  const q = new URLSearchParams(params).toString();
  return apiRequest(`/api/flashcard-decks${q ? `?${q}` : ''}`);
};
export const getPublicPastPapers = (params = {}) => {
  const q = new URLSearchParams(params).toString();
  return apiRequest(`/api/past-papers${q ? `?${q}` : ''}`, 'GET', null, { skipCache: true });
};
export const getPastPaperFilters = (params = {}) => {
  const q = new URLSearchParams(params).toString();
  return apiRequest(`/api/past-papers/filters${q ? `?${q}` : ''}`, 'GET', null, { skipCache: true });
};

// Promo (public)
export const getPromo = (slug = 'packs-collections') => apiRequest(`/api/promo?slug=${encodeURIComponent(slug)}`);

// Site settings (public + admin)
export const getSiteSettings = () => apiRequest('/api/site-settings', 'GET', null, { skipCache: true });
export const adminGetSiteSettings = () => apiRequest('/api/admin/site-settings', 'GET', null, { skipCache: true });
export const adminUpdateSiteSettings = (data) => apiRequest('/api/admin/site-settings', 'PUT', data);

// Admin Promos
export const adminGetPromos = (params = {}) => {
  const q = new URLSearchParams(params).toString();
  return apiRequest(`/api/admin/promos${q ? `?${q}` : ''}`);
};
export const adminCreatePromo = (data) => apiRequest('/api/admin/promos', 'POST', data);
export const adminUpdatePromo = (id, data) => apiRequest(`/api/admin/promos/${id}`, 'PUT', data);
export const adminDeletePromo = (id) => apiRequest(`/api/admin/promos/${id}`, 'DELETE');
export const adminTogglePromoActive = (id, isActive) => apiRequest(`/api/admin/promos/${id}/active`, 'PUT', { isActive });
export const adminFetchYouTubeMetadata = (url) =>
  apiRequest(`/api/admin/youtube/metadata?url=${encodeURIComponent(url)}`, 'GET', null, { skipCache: true });

// Flashcards
export const getFlashcardDecks = () => apiRequest('/api/admin/flashcard-decks');

// Smart Flashcards, learner side (#129). Never cached: "what is due" changes the moment they
// finish a sitting, and a five-minute stale answer would send them back through cards they just
// did.
export const listFlashcardDecks = (params = {}) => {
  const qs = new URLSearchParams(
    Object.entries(params).filter(([, value]) => value !== undefined && value !== ''),
  ).toString();
  return apiRequest(`/api/flashcards/decks${qs ? `?${qs}` : ''}`, 'GET', null, { skipCache: true });
};
export const getFlashcardDeck = (id) =>
  apiRequest(`/api/flashcards/decks/${encodeURIComponent(id)}`, 'GET', null, { skipCache: true });
export const reviewFlashcards = (id, body) =>
  apiRequest(`/api/flashcards/decks/${encodeURIComponent(id)}/review`, 'POST', body);
export const getFlashcardProgress = () =>
  apiRequest('/api/flashcards/progress', 'GET', null, { skipCache: true });
// Write me a deck for this topic. Named `generate` so it is never confused with the admin CMS
// helpers below, which write the published catalogue and need an admin cookie.
export const generateFlashcardDeck = (body) =>
  apiRequest('/api/flashcards/decks/generate', 'POST', body);
/**
 * The Explore shelf: decks already written and waiting in the engine's pool (#1009).
 *
 * `keyStage` is the learner's own, sent from their profile because that is still where it lives.
 * The server ignores it for a teacher or parent, who browse the whole library.
 */
export const exploreFlashcards = (params = {}) => {
  const qs = new URLSearchParams(
    Object.entries(params).filter(([, value]) => value !== undefined && value !== ''),
  ).toString();
  return apiRequest(`/api/flashcards/explore${qs ? `?${qs}` : ''}`, 'GET', null, { skipCache: true });
};

export const createFlashcardDeck = (data) => apiRequest('/api/admin/flashcard-decks', 'POST', data);
export const updateFlashcardDeck = (id, data) => apiRequest(`/api/admin/flashcard-decks/${id}`, 'PUT', data);
export const deleteFlashcardDeck = (id) => apiRequest(`/api/admin/flashcard-decks/${id}`, 'DELETE');
export const getFlashcards = (deckId) => apiRequest(`/api/admin/flashcards?deckId=${encodeURIComponent(deckId)}`);
export const createFlashcard = (data) => apiRequest('/api/admin/flashcards', 'POST', data);
export const updateFlashcard = (id, data) => apiRequest(`/api/admin/flashcards/${id}`, 'PUT', data);
export const deleteFlashcard = (id) => apiRequest(`/api/admin/flashcards/${id}`, 'DELETE');

// Past Papers
export const getPastPapers = (params = {}) => {
  const q = new URLSearchParams(params).toString();
  return apiRequest(`/api/admin/past-papers${q ? `?${q}` : ''}`);
};
export const createPastPaper = (data) => apiRequest('/api/admin/past-papers', 'POST', data);
export const updatePastPaper = (id, data) => apiRequest(`/api/admin/past-papers/${id}`, 'PUT', data);
export const deletePastPaper = (id) => apiRequest(`/api/admin/past-papers/${id}`, 'DELETE');

// Users — always fresh; a warm GET cache made role changes look like they failed after reload.
export const getUsers = () => apiRequest('/api/admin/users', 'GET', null, { skipCache: true });
export const updateUserRole = (id, role) => apiRequest(`/api/admin/users/${id}/role`, 'PUT', { role });

// Plans given by hand from the admin console (#598). Stripe is untouched by these.
export const getUserPlan = (id) => apiRequest(`/api/admin/plans/users/${id}`, 'GET', null, { skipCache: true });
export const grantUserPlan = (id, body) => apiRequest(`/api/admin/plans/users/${id}`, 'PUT', body);
export const revokeUserPlan = (id, reason) => apiRequest(`/api/admin/plans/users/${id}`, 'DELETE', { reason });
export const getPlanGrants = () => apiRequest('/api/admin/plans/grants', 'GET', null, { skipCache: true });
export const getUserProgressSummary = (id) => apiRequest(`/api/admin/users/${id}/progress-summary`);
export const createUser = (data) => apiRequest('/api/admin/users', 'POST', data);
export const deleteUser = (id) => apiRequest(`/api/admin/users/${id}`, 'DELETE');
export const updateUser = (id, data) => apiRequest(`/api/admin/users/${id}`, 'PUT', data);

// Reports
export const getProgressReportSummary = () => apiRequest('/api/admin/reports/progress');
export const getMistakeReports = async (params = {}) => {
  const q = new URLSearchParams(params).toString();
  const data = await apiRequest(`/api/admin/mistake-reports${q ? `?${q}` : ''}`, 'GET', null, { skipCache: true });
  if (!Array.isArray(data)) {
    throw new Error(data?.message || 'Unexpected response loading mistake reports');
  }
  return data;
};
export const updateMistakeReportStatus = (id, status) =>
  apiRequest(`/api/admin/mistake-reports/${id}`, 'PATCH', { status });

// Mistake reports (student or admin)
export const submitMistakeReport = async (data) => {
  const result = await apiRequest('/api/mistake-reports', 'POST', data);
  if (!result?.id) {
    throw new Error(result?.message || 'Report was not saved');
  }
  return result;
};

// Subscription API
export const getSubscriptionStatus = () => apiRequest('/api/subscription/status', 'GET', null, { skipCache: true });
export const createCheckoutSession = (data) => apiRequest('/api/subscription/create-checkout-session', 'POST', data);
export const createPortalSession = () => apiRequest('/api/subscription/create-portal-session', 'POST');
// Whether this account may buy the insider plan. The list itself never leaves the server (#696).
export const getInsiderEligibility = () => apiRequest('/api/subscription/insider', 'GET', null, { skipCache: true });
export const verifyCheckoutSession = (sessionId) => apiRequest(`/api/subscription/verify-session?session_id=${encodeURIComponent(sessionId)}`);
export const cancelSubscription = () => apiRequest('/api/subscription/cancel', 'POST');

// Email verification (#636, #814). The token only ever travels in the link from the email —
// never in a response, or verification would prove nothing.
export const requestEmailVerification = () => apiRequest('/api/auth/verify/request', 'POST');

// Forgot password (#883). `forgot` answers 202 whether or not the address has an account, so
// there is nothing in the response worth branching on — the screen says the same either way.
export const requestPasswordReset = (email) =>
  apiRequest('/api/auth/password/forgot', 'POST', { email });
export const resetPassword = (token, password) =>
  apiRequest('/api/auth/password/reset', 'POST', { token, password });
export const confirmEmailVerification = (token) =>
  apiRequest('/api/auth/verify/confirm', 'POST', { token });

// Billing centre (#780). Never cached: these answer about money, and a stale number here is
// worse than a slow one — the page is read precisely when somebody has just changed something.
export const getBillingOverview = () => apiRequest('/api/billing/overview', 'GET', null, { skipCache: true });
export const getBillingInvoices = (limit) =>
  apiRequest(`/api/billing/invoices${limit ? `?limit=${encodeURIComponent(limit)}` : ''}`, 'GET', null, { skipCache: true });
export const setBillingAutoRenew = (enabled) => apiRequest('/api/billing/auto-renew', 'POST', { enabled });
export const cancelBillingSubscription = () => apiRequest('/api/billing/cancel', 'POST');
export const acceptBillingOffer = () => apiRequest('/api/billing/offer/accept', 'POST');
export const setBillingInterval = (interval) => apiRequest('/api/billing/interval', 'POST', { interval });
// Swaps the price on the subscription they already have (#788). Never a second checkout: that
// would create a second subscription and bill them twice.
export const changeBillingPlan = (body) => apiRequest('/api/billing/plan', 'POST', body);
