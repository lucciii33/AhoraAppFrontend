module.exports = {
  preset: 'react-native',
  setupFiles: ['<rootDir>/jest/setup.js'],
  testMatch: ['<rootDir>/__tests__/**/*.test.{ts,tsx}'],
  // Paquetes que llegan sin transpilar (ESM / Flow) y Jest no sabe leer.
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native(-[a-z-]+)?|@react-native(-community)?|@react-navigation|@notifee|@react-native-firebase)/)',
  ],
  collectCoverageFrom: ['src/**/*.{ts,tsx}', '!src/api/types.ts'],
};
