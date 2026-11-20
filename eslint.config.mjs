import nextCoreWebVitals from 'eslint-config-next/core-web-vitals';
import nextTypeScript from 'eslint-config-next/typescript';

/**
 * Flat ESLint config. eslint-config-next 16 ships native flat configs.
 *
 * The `no-restricted-syntax` block enforces CLAUDE.md principle 02: components
 * use design tokens, never hard-coded colours. A raw hex, rgb(), hsl() or
 * oklch() value inside a className is a lint error. Raw colour values live in
 * src/app/globals.css and nowhere else.
 */
const COLOUR_LITERAL = /(#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(|oklch\()/;
const TOKEN_MESSAGE =
  'Use a design token (bg-surface, text-fg, border-line ...) instead of a hard-coded colour.';

const config = [
  {
    ignores: [
      'src/generated/**',
      '.next/**',
      'coverage/**',
      'playwright-report/**',
      'test-results/**',
      'next-env.d.ts',
    ],
  },
  ...nextCoreWebVitals,
  ...nextTypeScript,
  {
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' },
      ],
      'no-console': ['warn', { allow: ['warn', 'error', 'info', 'debug'] }],
      eqeqeq: ['error', 'always', { null: 'ignore' }],
      'prefer-const': 'error',
      'no-var': 'error',
    },
  },
  {
    files: ['src/**/*.tsx'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: `JSXAttribute[name.name='className'] Literal[value=${COLOUR_LITERAL}]`,
          message: TOKEN_MESSAGE,
        },
        {
          selector: `JSXAttribute[name.name='className'] TemplateElement[value.raw=${COLOUR_LITERAL}]`,
          message: TOKEN_MESSAGE,
        },
      ],
    },
  },
  {
    files: ['tests/**/*.{ts,tsx}', 'scripts/**/*.mjs', 'prisma/**/*.ts'],
    rules: {
      'no-console': 'off',
      '@typescript-eslint/no-explicit-any': 'off',
    },
  },
];

export default config;
