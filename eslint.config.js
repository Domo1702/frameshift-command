import { defineConfig } from 'eslint/config';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';
import { notYetLinted } from './eslint-pending.js';

export default defineConfig(
  {
    ignores: [
      'dist/**',
      'dist-preview/**',
      'src-tauri/**',
      'node_modules/**',
      '.tools/**',
      'src/lib/generated/**',
      ...notYetLinted,
    ],
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    extends: [tseslint.configs.recommendedTypeChecked, reactHooks.configs.flat.recommended],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
  },
);
