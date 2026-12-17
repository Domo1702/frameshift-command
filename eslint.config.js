import { defineConfig } from 'eslint/config';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

// The Node and browser globals the fixtures and smoke scripts use (no `globals` dependency for a short list).
const nodeAndPageGlobals = Object.fromEntries(
  [
    'process',
    'console',
    'Buffer',
    'URL',
    'setTimeout',
    'clearTimeout',
    'setInterval',
    'clearInterval',
    'fetch',
    'window',
    'document',
    'navigator',
    'localStorage',
    'structuredClone',
    'performance',
    'crypto',
    'TextEncoder',
    'TextDecoder',
    'Event',
    'CustomEvent',
    'AbortController',
    '__dirname',
    'require',
    'module',
  ].map((name) => [name, 'readonly']),
);
export default defineConfig(
  {
    ignores: [
      'dist/**',
      'dist-preview/**',
      'src-tauri/**',
      'node_modules/**',
      '.tools/**',
      'src/lib/generated/**',
      'test-results/**',
      'playwright-report/**',
    ],
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    extends: [tseslint.configs.recommendedTypeChecked, reactHooks.configs.flat.recommended],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      // `const { ok, ...rest } = value` is how a field is dropped from an object; the dropped field is not unused.
      '@typescript-eslint/no-unused-vars': ['error', { ignoreRestSiblings: true }],
    },
  },
  {
    // Production code: narrow instead of asserting (CODING_STANDARD.md; finding 20 removed every `!`). Unit tests may
    // still assert on fixtures they built.
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/**/*.test.{ts,tsx}', 'src/test/**'],
    rules: { '@typescript-eslint/no-non-null-assertion': 'error' },
  },
  {
    // Playwright specs and test helpers: the same type-aware rules as the app (tests/tsconfig.json).
    files: ['tests/**/*.{ts,tsx,mts}'],
    extends: [tseslint.configs.recommendedTypeChecked],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: { '@typescript-eslint/no-unused-vars': ['error', { ignoreRestSiblings: true }] },
  },
  {
    // Plain JavaScript fixtures and smoke scripts, which run in Node or inside the page.
    files: ['tests/**/*.mjs', 'scripts/**/*.{mjs,cjs}'],
    extends: [tseslint.configs.recommended],
    languageOptions: { globals: nodeAndPageGlobals },
    rules: { '@typescript-eslint/no-unused-vars': ['error', { ignoreRestSiblings: true }] },
  },
  {
    // CommonJS scripts load modules with `require`; that is the module system, not a style choice.
    files: ['scripts/**/*.cjs'],
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },
);
