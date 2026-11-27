import { builtinModules } from 'node:module'
import js from '@eslint/js'
import reactHooks from 'eslint-plugin-react-hooks'
import globals from 'globals'
import tseslint from 'typescript-eslint'

const nodeBuiltins = builtinModules.filter((name) => !name.startsWith('_'))

export default tseslint.config(
  {
    ignores: ['node_modules/**', 'out/**', 'release/**', 'coverage/**', 'openspec/**', '.claude/**']
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{ts,tsx,mts}'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }]
    }
  },
  {
    files: [
      'src/main/**/*.ts',
      'src/preload/**/*.ts',
      'src/shared/**/*.ts',
      'scripts/**/*.{ts,mjs}',
      '*.{mjs,mts}'
    ],
    languageOptions: { globals: globals.node }
  },
  {
    files: ['src/renderer/**/*.{ts,tsx}'],
    languageOptions: { globals: globals.browser },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'no-restricted-imports': [
        'error',
        {
          paths: [
            'electron',
            ...nodeBuiltins.map((name) => ({
              name,
              message: 'The renderer must not use Node.js APIs. Use window.api instead.'
            }))
          ],
          patterns: [
            {
              group: ['electron/*', 'node:*'],
              message: 'The renderer must not import Electron or Node.js APIs.'
            },
            {
              group: ['**/main', '**/main/**', '**/preload', '**/preload/**'],
              message: 'The renderer must not import from src/main or src/preload.'
            }
          ]
        }
      ]
    }
  },
  {
    files: ['src/**/*.test.ts', 'scripts/**/*.test.ts'],
    rules: { '@typescript-eslint/no-explicit-any': 'off' }
  }
)
