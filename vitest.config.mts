import { fileURLToPath } from 'node:url';

import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

/**
 * Three Vitest projects with different costs:
 *
 *  - `unit`: pure functions. No database, no DOM.
 *  - `components`: React components in jsdom.
 *  - `integration`: the service layer against a real PostgreSQL database
 *    (`novahill_test`). `tests/integration/setup.ts` refuses to run unless the
 *    database name ends in `_test`, so a stray URL cannot truncate real data.
 */

const alias = {
  '@': fileURLToPath(new URL('./src', import.meta.url)),
  // `server-only` throws when imported outside a React Server environment.
  // Tests run the server modules directly, so it is replaced with a no-op.
  'server-only': fileURLToPath(new URL('./tests/stubs/server-only.ts', import.meta.url)),
};

const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  'postgresql://novahill:novahill_dev_password@localhost:5437/novahill_test?schema=public';

const baseEnv = {
  NODE_ENV: 'test' as const,
  APP_URL: 'http://localhost:3000',
  AUTH_SECRET: 'test-secret-value-that-is-long-enough-to-pass-validation',
  MAIL_TRANSPORT: 'log',
  BCRYPT_COST: '4',
  DATABASE_URL: TEST_DATABASE_URL,
};

export default defineConfig({
  resolve: { alias },
  test: {
    projects: [
      {
        resolve: { alias },
        test: {
          name: 'unit',
          environment: 'node',
          include: ['tests/unit/**/*.test.ts'],
          env: baseEnv,
        },
      },
      {
        plugins: [react()],
        resolve: { alias },
        test: {
          name: 'components',
          environment: 'jsdom',
          include: ['tests/components/**/*.test.tsx'],
          setupFiles: ['tests/components/setup.ts'],
          env: baseEnv,
        },
      },
      {
        resolve: { alias },
        test: {
          name: 'integration',
          environment: 'node',
          include: ['tests/integration/**/*.test.ts'],
          setupFiles: ['tests/integration/setup.ts'],
          fileParallelism: false,
          testTimeout: 30_000,
          hookTimeout: 60_000,
          env: baseEnv,
        },
      },
    ],
  },
});
