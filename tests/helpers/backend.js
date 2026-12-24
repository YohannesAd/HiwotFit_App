import { createLoader, memoryRepository, userId } from './security.js';

export const calculation = {
  personalInfo: { age: 30, weight: 70, height: 175, weightUnit: 'kg', heightUnit: 'cm', gender: 'male', activity: 'moderate', goal: 'maintain' },
  results: { calorieNeed: 2200, protein: 150, carbs: 250, fat: 70, calorieBurn: 300, deficitInfo: '' },
};
export const workout = {
  name: 'Workout', primaryMuscleGroup: 'chest',
  startTime: '2026-01-01T12:00:00Z', endTime: '2026-01-01T12:30:00Z',
};
export const favorite = { exerciseId: 'push-up', title: 'Push up', category: 'chest', path: '/features/workout', embedUrl: 'https://www.youtube.com/embed/example' };

export function backendFixture() {
  const owner = { _id: userId, email: 'member@example.com', name: 'Member', username: 'member', favoriteExercises: [], authVersion: 5 };
  const repositories = Object.fromEntries(['User', 'Note', 'WorkoutSession', 'CalorieCalculation', 'UserActivity'].map(name => [name, memoryRepository(name === 'User' ? [owner] : [])]));
  let connections = 0;
  const messages = [];
  const overrides = {
    ...Object.fromEntries(Object.entries(repositories).map(([name, repository]) => ['@/lib/db/models/' + name, { default: repository }])),
    '@/lib/db/connect': { default: async () => { connections++; } },
    '@/lib/auth/jwt': {
      getCurrentUser: async () => ({ id: userId }), generateToken: () => 'test-token',
      setAuthCookie: () => {}, removeAuthCookie: () => {},
    },
    '@/lib/auth/auth': { verifyAuth: async () => ({ isAuthenticated: true, userId }) },
    '@/lib/auth/rateLimit': { limitAuthRequest: async () => true, consumeLimit: async () => true },
    '@/lib/email/sendEmail': { sendEmail: async message => { messages.push(message); return true; } },
  };
  return { repositories, loader: createLoader(overrides), overrides, messages, connections: () => connections };
}
