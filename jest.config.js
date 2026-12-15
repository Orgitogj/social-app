module.exports = {
  preset: 'jest-expo',
  testMatch: ['**/__tests__/**/*.test.[jt]s?(x)'],
  setupFilesAfterEnv: ['<rootDir>/__tests__/setup.ts'],
  collectCoverageFrom: ['helpers/**/*.{ts,tsx}', 'services/**/*.{ts,tsx}', 'contexts/**/*.{ts,tsx}'],
  moduleNameMapper: { '^@hugeicons/core-free-icons/dist/esm/([^/]+)$': '<rootDir>/node_modules/@hugeicons/core-free-icons/dist/esm/$1.js' },
  transformIgnorePatterns: ['node_modules/(?!((jest-)?react-native|@react-native(-community)?|expo(nent)?|@expo(nent)?/.*|@supabase|@hugeicons/core-free-icons|xss|zod))'],
};
