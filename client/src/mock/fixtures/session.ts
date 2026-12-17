/** Signed-in learner and admin used when VITE_MOCK_API=true so the app and admin shells render. */
export const mockLearner = {
  id: 'usr_mock_student',
  name: 'Amaan Khan',
  email: 'amaan@example.com',
  role: 'student',
};

export const mockAuthMe = { loggedIn: true, user: mockLearner };
export const mockAdminMe = { loggedIn: true, userId: 'usr_mock_admin' };
export const mockSkillQuestSummary = { totalPoints: 1240, potentialPoints: 5000 };
