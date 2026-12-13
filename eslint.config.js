const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  { ignores: ['dist/**', 'coverage/**', '.history/**', 'supabase/functions/**', 'types/database.ts'] },
  { rules: { '@typescript-eslint/no-explicit-any': 'off', '@typescript-eslint/no-unused-vars': 'off', 'react-hooks/exhaustive-deps': 'off', 'import/no-duplicates': 'off' } },
  {
    files: ['services/postService.ts', 'services/profileImageService.ts', 'services/userService.ts', 'services/notificationsService.ts'],
    rules: { '@typescript-eslint/no-explicit-any': 'error', '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }], 'import/no-duplicates': 'error' },
  },
]);
